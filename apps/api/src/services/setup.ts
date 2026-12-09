import { Router } from 'express';
import { z } from 'zod';
import { DatabaseClient, ModelBindingRepository } from '@multi-agent/database';
import { trustedMagpieGateway } from './runtimes/magpie';
import { createSetupConnectionRoutes } from './setup-connections';

export function createSetupRoutes(db: DatabaseClient): Router {
  const router = Router();
  const bindings = new ModelBindingRepository(db.getPool());
  router.use('/connections', createSetupConnectionRoutes(db));

  router.get('/', async (_req, res, next) => {
    try {
      const saved = await db.query('SELECT model_binding_id FROM app_setup WHERE id = TRUE');
      const models = await bindings.findAll();
      const available = models.filter((binding) => {
        try { trustedMagpieGateway(binding.magpieGatewayUrl); return true; } catch { return false; }
      });
      const gatewayConfigured = Boolean(process.env.MAGPIE_GATEWAY_KEY?.trim());
      const verified = available.find((binding) => binding.id === saved.rows[0]?.model_binding_id);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        completed: gatewayConfigured && Boolean(verified),
        verificationModelId: verified?.magpieModelId ?? null,
        gatewayConfigured,
        bindings: available.map(({ id, name, magpieModelId }) => ({ id, name, magpieModelId }))
      });
    } catch (error) { next(error); }
  });

  router.post('/complete', async (req, res, next) => {
    const input = z.object({ modelBindingId: z.string().uuid() }).safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: 'setup.selectModel' });
    const key = process.env.MAGPIE_GATEWAY_KEY?.trim();
    if (!key) return res.status(409).json({ error: 'setup.missingKey' });
    try {
      const binding = await bindings.findById(input.data.modelBindingId);
      if (!binding) return res.status(400).json({ error: 'setup.selectModel' });
      let gateway: string;
      try { gateway = trustedMagpieGateway(binding.magpieGatewayUrl); }
      catch { return res.status(400).json({ error: 'setup.wrongGateway' }); }

      // A model listing can be public. A real response verifies the account and key.
      try {
        const response = await fetch(`${gateway}/v1/chat/completions`, {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60_000),
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: binding.magpieModelId,
            messages: [{ role: 'user', content: 'Reply with OK.' }], max_tokens: 16 })
        });
        if (!response.ok) {
          return res.status(502).json({ error: response.status === 401 || response.status === 403
            ? 'setup.authFailed' : 'setup.modelFailed' });
        }
        const result = await response.json() as { choices?: { message?: { content?: unknown } }[] };
        const content = result.choices?.[0]?.message?.content;
        if (typeof content !== 'string' || !content.trim()) {
          return res.status(502).json({ error: 'setup.modelFailed' });
        }
      } catch { return res.status(502).json({ error: 'setup.gatewayFailed' }); }

      await db.query(`INSERT INTO app_setup (id, model_binding_id) VALUES (TRUE, $1)
        ON CONFLICT (id) DO UPDATE SET model_binding_id = $1, completed_at = NOW()`, [binding.id]);
      res.json({ completed: true });
    } catch (error) { next(error); }
  });
  return router;
}
