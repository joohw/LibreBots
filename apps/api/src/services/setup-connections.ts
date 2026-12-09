import { randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { DatabaseClient, ModelBindingRepository } from '@multi-agent/database';
import { MagpieSetupClient, type MagpieSetup } from './magpie-setup';
import { configuredMagpieGateway } from './runtimes/magpie';

export function createSetupConnectionRoutes(db: DatabaseClient, magpie: MagpieSetup = new MagpieSetupClient()): Router {
  const router = Router();
  const sessions = new Map<string, number>();
  const safeErrors = new Set(['setup.managementUnavailable', 'setup.connectionFailed', 'setup.signInFailed']);
  const handle = (action: RequestHandler): RequestHandler => async (req, res, next) => {
    try { await action(req, res, next); }
    catch (error) {
      const message = error instanceof Error && safeErrors.has(error.message) ? error.message : 'setup.connectionFailed';
      res.status(502).json({ error: message });
    }
  };

  router.use((req, res, next) => {
    // Reject cross-origin browser requests before touching account credentials.
    // Same-origin dev requests retain Sec-Fetch-Site through Vite's API proxy.
    const origin = req.get('Origin');
    const site = req.get('Sec-Fetch-Site');
    const allowed = (process.env.SETUP_ALLOWED_ORIGINS || '').split(',').map((value) => value.trim());
    let sameHost = false;
    try { sameHost = Boolean(origin && new URL(origin).host === req.get('host')); } catch { /* invalid origin */ }
    if ((site && site !== 'same-origin' && site !== 'none') ||
      (origin && site !== 'same-origin' && !sameHost && !allowed.includes(origin))) {
      return res.status(403).json({ error: 'setup.connectionFailed' });
    }
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.get('/', handle(async (_req, res) => { res.json(await magpie.list()); }));
  router.post('/signin', handle(async (req, res) => {
    const input = z.object({ agent: z.enum(['codex', 'claude', 'gemini']) }).safeParse(req.body);
    if (!input.success) { res.status(400).json({ error: 'setup.signInFailed' }); return; }
    for (const [id, expires] of sessions) if (expires < Date.now()) sessions.delete(id);
    if (sessions.size >= 3) { res.status(409).json({ error: 'setup.signInBusy' }); return; }
    const session = await magpie.start(input.data.agent);
    sessions.set(session.id, Date.now() + 20 * 60_000);
    res.json(session);
  }));
  router.use('/signin/:id', (req, res, next) => {
    if ((sessions.get(req.params.id) ?? 0) < Date.now()) return res.status(404).json({ error: 'setup.signInExpired' });
    next();
  });
  router.get('/signin/:id', handle(async (req, res) => {
    const state = await magpie.poll(req.params.id);
    if (['done', 'failed', 'canceled'].includes(state.state)) sessions.delete(req.params.id);
    res.json(state);
  }));
  router.post('/signin/:id/callback', handle(async (req, res) => {
    const input = z.object({ url: z.string().trim().min(1).max(16_000) }).safeParse(req.body);
    if (!input.success) { res.status(400).json({ error: 'setup.callbackFailed' }); return; }
    await magpie.callback(req.params.id, input.data.url);
    res.json({ ok: true });
  }));
  router.post('/signin/:id/cancel', handle(async (req, res) => {
    await magpie.cancel(req.params.id);
    sessions.delete(req.params.id);
    res.json({ ok: true });
  }));
  router.post('/provider', handle(async (req, res) => {
    const common = z.object({
      name: z.string().trim().min(1).max(100), key: z.string().trim().min(1).max(8192),
      modelId: z.string().trim().min(1).max(255).optional()
    });
    const input = z.union([common.extend({
      preset: z.enum(['openrouter', 'opencode-go']), region: z.undefined().optional()
    }), common.extend({
      preset: z.literal('volcengine'), region: z.enum(['api', 'coding', 'agent'])
    }), common.extend({
      preset: z.undefined().optional(),
      protocol: z.enum(['openai', 'responses', 'anthropic', 'gemini']),
      baseUrl: z.string().url().max(2000).refine((value) => {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash;
      })
    })]).safeParse(req.body);
    if (!input.success) { res.status(400).json({ error: 'setup.invalidProvider' }); return; }
    const id = `librebots-${randomUUID().slice(0, 8)}`;
    await magpie.addProvider(id, input.data);
    res.json({ providerId: id });
  }));
  router.post('/model', handle(async (req, res) => {
    const input = z.object({ modelId: z.string().min(1).max(500) }).safeParse(req.body);
    if (!input.success) { res.status(400).json({ error: 'setup.selectModel' }); return; }
    const state = await magpie.list();
    const model = state.models.find((item) => item.id === input.data.modelId);
    if (!model) { res.status(400).json({ error: 'setup.selectModel' }); return; }
    const repository = new ModelBindingRepository(db.getPool());
    const bindings = await repository.findAll();
    const provider = state.connections.find((item) => item.id === model.providerId);
    const binding = bindings.find((item) => item.magpieModelId === model.id &&
      item.magpieGatewayUrl === configuredMagpieGateway()) ??
      await repository.create(`${provider?.name ?? model.providerId} · ${model.name}`, model.id, configuredMagpieGateway());
    res.json({ id: binding.id });
  }));
  return router;
}
