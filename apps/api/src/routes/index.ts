import { Router, type Request, type RequestHandler } from 'express';
import { Logger } from 'pino';
import { DatabaseClient, RoleRepository, BotRepository, ChannelRepository, MessageRepository, ModelBindingRepository } from '@multi-agent/database';
import { z } from 'zod';
import { BotOrchestrator } from '../services/orchestrator';
import { parseChannelMessage } from '../services/channel-routing';
import { decodeAttachments } from '../services/message-attachments';
import { configuredMagpieGateway } from '../services/runtimes/magpie';
import { MessageBus } from '../services/redis';
import { createSetupRoutes } from '../services/setup';
import { createModelCatalogRoutes } from '../services/model-catalog';
import {
  CreateRoleSchema,
  CreateBotSchema,
  CreateChannelSchema,
  RenameChannelSchema,
  AddChannelMemberSchema,
  BotAvatarSchema,
  PostMessageSchema,
  CreateModelBindingSchema,
  RuntimeType
} from '@multi-agent/shared';

export function createRoutes(db: DatabaseClient, orchestrator: BotOrchestrator, logger: Logger): Router {
  const router = Router();
  const pool = db.getPool();
  router.use('/setup', createSetupRoutes(db));
  router.use('/model-catalog', createModelCatalogRoutes(db));

  const roleRepo = new RoleRepository(pool);
  const botRepo = new BotRepository(pool);
  const channelRepo = new ChannelRepository(pool);
  const messageRepo = new MessageRepository(pool);
  const modelBindingRepo = new ModelBindingRepository(pool);

  const scheduled = (build: (req: Request) => unknown, status = 200): RequestHandler =>
    async (req, res, next) => {
      try {
        res.status(status).json(await orchestrator.scheduledJobs.manage(build(req)));
      } catch (error) {
        if (error instanceof z.ZodError) return res.status(400).json({ error: error.issues.map((issue) => issue.message).join(', ') });
        next(error);
      }
    };
  router.get('/scheduled-jobs', scheduled(() => ({ action: 'list' })));
  router.post('/scheduled-jobs', scheduled((req) => ({ action: 'create',
    target: req.body?.target, job: req.body?.job
  }), 201));
  router.patch('/scheduled-jobs/:id', scheduled((req) => ({ action: 'update', id: req.params.id, job: req.body })));
  router.delete('/scheduled-jobs/:id', scheduled((req) => ({ action: 'remove', id: req.params.id })));
  router.post('/scheduled-jobs/:id/pause', scheduled((req) => ({ action: 'pause', id: req.params.id })));
  router.post('/scheduled-jobs/:id/resume', scheduled((req) => ({ action: 'resume', id: req.params.id })));
  router.get('/scheduled-jobs/:id/runs', scheduled((req) => ({ action: 'runs', id: req.params.id })));

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  router.post('/roles', async (req, res, next) => {
    try {
      const data = CreateRoleSchema.parse(req.body);
      const role = await roleRepo.create(data.name, data.persona);
      res.status(201).json(role);
    } catch (err) {
      next(err);
    }
  });

  router.get('/roles', async (req, res, next) => {
    try {
      const roles = await roleRepo.findAll();
      res.json(roles);
    } catch (err) {
      next(err);
    }
  });

  router.get('/roles/:id', async (req, res, next) => {
    try {
      const role = await roleRepo.findById(req.params.id);
      if (!role) {
        return res.status(404).json({ error: 'Role not found' });
      }
      res.json(role);
    } catch (err) {
      next(err);
    }
  });

  router.post('/model-bindings', async (req, res, next) => {
    try {
      const data = CreateModelBindingSchema.parse(req.body);
      const binding = await modelBindingRepo.create(
        data.name,
        data.magpieModelId,
        data.magpieGatewayUrl ?? configuredMagpieGateway()
      );
      res.status(201).json(binding);
    } catch (err) {
      next(err);
    }
  });

  router.get('/model-bindings', async (req, res, next) => {
    try {
      const bindings = await modelBindingRepo.findAll();
      res.json(bindings);
    } catch (err) {
      next(err);
    }
  });

  router.post('/bots', async (req, res, next) => {
    try {
      const request = CreateBotSchema.safeParse(req.body);
      if (!request.success) return res.status(400).json({ error: request.error.issues[0].message });
      const data = request.data;
      const welcomeMessage = req.acceptsLanguages('en', 'zh-CN') === 'zh-CN'
        ? `你好，我是${data.name}。有什么我可以帮你的吗？`
        : undefined;
      const bot = await botRepo.create(
        data.name,
        data.roleId,
        data.runtimeType,
        data.modelBindingId,
        data.avatarId,
        welcomeMessage
      );
      res.status(201).json(bot);
    } catch (err) {
      next(err);
    }
  });

  router.get('/bots', async (req, res, next) => {
    try {
      const bots = await botRepo.findAll();
      res.json(bots);
    } catch (err) {
      next(err);
    }
  });

  router.get('/agent-activity', (_req, res) => {
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    const unsubscribe = orchestrator.agentActivity.subscribe((snapshot) => {
      res.write(`data: ${snapshot}\n\n`);
    });
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 15000);
    res.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  router.get('/bots/:id', async (req, res, next) => {
    try {
      const bot = await botRepo.findById(req.params.id);
      if (!bot) {
        return res.status(404).json({ error: 'Bot not found' });
      }
      res.json(bot);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/bots/:id/model', async (req, res, next) => {
    const input = z.object({ modelBindingId: z.string().uuid() }).strict().safeParse(req.body);
    if (!input.success || !z.string().uuid().safeParse(req.params.id).success) {
      return res.status(400).json({ error: 'bots.invalidModel' });
    }
    try {
      const bot = await botRepo.findById(req.params.id);
      if (!bot) return res.status(404).json({ error: 'Bot not found' });
      if (![RuntimeType.CODEX, RuntimeType.CLAUDE_CODE, RuntimeType.OPENCODE].includes(bot.runtimeType)) {
        return res.status(400).json({ error: 'bots.modelUnsupported' });
      }
      const binding = await modelBindingRepo.findById(input.data.modelBindingId);
      if (!binding) return res.status(404).json({ error: 'bots.modelNotFound' });
      const updated = await botRepo.updateModelBinding(bot.id, binding.id);
      if (!updated) return res.status(404).json({ error: 'Bot not found' });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/bots/:id/avatar', async (req, res, next) => {
    try {
      const avatarId = BotAvatarSchema.safeParse(req.body?.avatarId);
      if (!avatarId.success) return res.status(400).json({ error: 'Select an available avatar preset' });
      const bot = await botRepo.updateAvatar(req.params.id, avatarId.data);
      if (!bot) return res.status(404).json({ error: 'Bot not found' });
      res.json(bot);
    } catch (err) {
      next(err);
    }
  });

  router.post('/bots/:id/start', async (req, res, next) => {
    try {
      await orchestrator.startBot(req.params.id);
      res.json({ message: 'Bot started' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/bots/:id/stop', async (req, res, next) => {
    try {
      await orchestrator.stopBot(req.params.id);
      res.json({ message: 'Bot stopped' });
    } catch (err) {
      next(err);
    }
  });

  router.get('/bots/:id/health', async (req, res, next) => {
    try {
      const health = await orchestrator.getBotHealth(req.params.id);
      res.json(health);
    } catch (err) {
      next(err);
    }
  });

  router.post('/channels', async (req, res, next) => {
    try {
      const data = CreateChannelSchema.parse(req.body);
      const channel = await channelRepo.create(data.name, data.includeUser);
      res.status(201).json(channel);
    } catch (err) {
      next(err);
    }
  });

  router.get('/channels', async (req, res, next) => {
    try {
      const channels = await channelRepo.findAll();
      res.json(channels);
    } catch (err) {
      next(err);
    }
  });

  router.get('/channels/:id', async (req, res, next) => {
    try {
      const channel = await channelRepo.findById(req.params.id);
      if (!channel) {
        return res.status(404).json({ error: 'Channel not found' });
      }
      res.json(channel);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/channels/:id/name', async (req, res, next) => {
    const data = RenameChannelSchema.safeParse(req.body);
    if (!data.success || !z.string().uuid().safeParse(req.params.id).success) {
      return res.status(400).json({ error: 'Enter a channel name between 1 and 100 characters' });
    }
    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const channels = new ChannelRepository(client);
        const channel = await channels.rename(req.params.id, data.data.name, data.data.renameBot);
        await client.query('COMMIT');
        if (!channel) return res.status(404).json({ error: 'Channel not found' });
        res.json(channel);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      next(err);
    }
  });

  router.patch('/channels/:id/read-state', async (req, res, next) => {
    const data = z.discriminatedUnion('unread', [
      z.object({ unread: z.literal(true) }).strict(),
      z.object({
        unread: z.literal(false),
        cursor: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/).nullable(),
      }).strict(),
    ]).safeParse(req.body);
    if (!data.success || !z.string().uuid().safeParse(req.params.id).success) {
      return res.status(400).json({ error: 'Invalid channel read state' });
    }
    try {
      const state = await channelRepo.updateReadState(
        req.params.id, data.data.unread, data.data.unread ? null : data.data.cursor
      );
      if (!state) return res.status(404).json({ error: 'Channel or message not found' });
      res.json(state);
    } catch (error) {
      next(error);
    }
  });

  router.delete('/channels/:id', async (req, res, next) => {
    if (!z.string().uuid().safeParse(req.params.id).success) {
      return res.status(400).json({ error: 'Invalid channel ID' });
    }
    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await new ChannelRepository(client).delete(req.params.id);
        await client.query('COMMIT');
        if (!result) return res.status(404).json({ error: 'Channel not found' });
        res.json({ id: req.params.id, ...result });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      next(err);
    }
  });

  router.post('/channels/:id/members', async (req, res, next) => {
    try {
      const data = AddChannelMemberSchema.parse(req.body);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const channels = new ChannelRepository(client);
        await channels.addMember(req.params.id, data.botId);
        const channel = await channels.findById(req.params.id);
        await client.query('COMMIT');
        res.json({ message: 'Bot added to channel', channel });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      next(err);
    }
  });

  router.delete('/channels/:id/members/:botId', async (req, res, next) => {
    const uuid = z.string().uuid();
    const { id, botId } = req.params;
    if (!uuid.safeParse(id).success || !uuid.safeParse(botId).success) {
      return res.status(400).json({ error: 'Invalid channel or Bot ID' });
    }
    try {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const channels = new ChannelRepository(client);
        await channels.removeMember(id, botId);
        const channel = await channels.findById(id);
        await client.query('COMMIT');
        res.json({ channel });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      next(err);
    }
  });

  router.get('/channels/:id/members', async (req, res, next) => {
    try {
      const members = await channelRepo.getMembers(req.params.id);
      res.json(members);
    } catch (err) {
      next(err);
    }
  });

  router.post('/channels/:id/messages', async (req, res, next) => {
    try {
      const request = PostMessageSchema.safeParse(req.body);
      if (!request.success) return res.status(400).json({ error: request.error.issues[0].message });
      const data = request.data;
      const channel = await channelRepo.findById(req.params.id);
      if (!channel) return res.status(404).json({ error: 'Channel not found' });
      if (!channel.includeUser) return res.status(403).json({ error: 'This channel is read-only for users' });
      
      if (data.authorBotId && !(await channelRepo.isMember(req.params.id, data.authorBotId))) {
        return res.status(403).json({ error: 'Bot is not a member of this channel' });
      }

      const content = data.parts?.map((part) => part.type === 'text' ? part.text : part.type === 'mention' ? '@' + part.id : '').join('') ?? data.content;
      const targets = data.parts
        ? [...new Set(data.parts.flatMap((part) => part.type === 'mention' ? [part.id.toLowerCase()] : []))]
        : parseChannelMessage(content).targets;
      const mentions = targets.filter((target) => target !== 'everyone');

      const attachments = decodeAttachments(data.attachments);
      const client = await pool.connect();
      let message;
      try {
        await client.query('BEGIN');
        const messages = new MessageRepository(client);
        message = data.authorBotId
          ? await messages.create(req.params.id, data.authorBotId, content, mentions)
          : await messages.createFromPrimaryUser(req.params.id, content, mentions);
        if (data.parts) {
          await client.query('UPDATE messages SET parts = $2 WHERE id = $1', [message.id, JSON.stringify(data.parts)]);
          message.parts = data.parts;
        }
        if (attachments.length) message.attachments = await messages.addAttachments(message.id, attachments);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }

      await orchestrator.dispatchChannelMessage(message, targets);

      res.status(201).json(message);
    } catch (err) {
      next(err);
    }
  });

  router.post('/channels/:id/messages/:messageId/retry', async (req, res, next) => {
    const uuid = z.string().uuid();
    const input = z.object({ botId: uuid, attempts: z.number().int().positive() }).strict().safeParse(req.body);
    if (!input.success || !uuid.safeParse(req.params.id).success || !uuid.safeParse(req.params.messageId).success) {
      return res.status(400).json({ error: 'chat.retryUnavailable' });
    }
    try {
      await orchestrator.retryReply(req.params.id, req.params.messageId, input.data.botId, input.data.attempts);
      res.status(202).json({ accepted: true });
    } catch (error) { next(error); }
  });

  router.get('/channels/:id/attachments/:attachmentId', async (req, res, next) => {
    try {
      const { id, attachmentId } = req.params;
      const uuid = z.string().uuid();
      if (!uuid.safeParse(id).success || !uuid.safeParse(attachmentId).success) return res.sendStatus(404);
      const file = await messageRepo.getAttachment(id, attachmentId);
      if (!file) return res.sendStatus(404);
      res.set('X-Content-Type-Options', 'nosniff');
      if (req.query.download === '1' || !file.mediaType.startsWith('image/')) res.attachment(file.name);
      res.type(file.mediaType).send(file.data);
    } catch (err) {
      next(err);
    }
  });

  router.get('/channels/:id/messages', async (req, res, next) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const includePending = req.query.includePending === 'true';
      const messages = await messageRepo.findByChannel(req.params.id, limit);
      if (includePending) {
        const members = await channelRepo.getMembers(req.params.id);
        const pendingReplies = orchestrator.getPendingReplies(req.params.id).filter(({ id }) => members.includes(id));
        const replies = await orchestrator.chatReplies.list(req.params.id, messages.map((message) => message.id));
        res.set('Cache-Control', 'no-store').json({ messages, pendingReplies, replies });
      } else {
        res.json(messages);
      }
    } catch (err) {
      next(err);
    }
  });

  return router;
}
