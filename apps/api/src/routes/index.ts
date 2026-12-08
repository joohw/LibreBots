import { Router } from 'express';
import { Logger } from 'pino';
import { DatabaseClient, RoleRepository, BotRepository, ChannelRepository, MessageRepository, ModelBindingRepository } from '@multi-agent/database';
import { BotOrchestrator } from '../services/orchestrator';
import { MessageBus } from '../services/redis';
import {
  CreateRoleSchema,
  CreateBotSchema,
  CreateChannelSchema,
  AddChannelMemberSchema,
  PostMessageSchema,
  CreateModelBindingSchema
} from '@multi-agent/shared';

export function createRoutes(db: DatabaseClient, orchestrator: BotOrchestrator, logger: Logger): Router {
  const router = Router();
  const pool = db.getPool();

  const roleRepo = new RoleRepository(pool);
  const botRepo = new BotRepository(pool);
  const channelRepo = new ChannelRepository(pool);
  const messageRepo = new MessageRepository(pool);
  const modelBindingRepo = new ModelBindingRepository(pool);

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
        data.magpieGatewayUrl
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
      const data = CreateBotSchema.parse(req.body);
      const bot = await botRepo.create(
        data.name,
        data.roleId,
        data.runtimeType,
        data.modelBindingId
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
      const channel = await channelRepo.create(data.name);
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

  router.post('/channels/:id/members', async (req, res, next) => {
    try {
      const data = AddChannelMemberSchema.parse(req.body);
      await channelRepo.addMember(req.params.id, data.botId);
      res.json({ message: 'Bot added to channel' });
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
      const data = PostMessageSchema.parse(req.body);
      
      const isMember = await channelRepo.isMember(req.params.id, data.authorBotId);
      if (!isMember) {
        return res.status(403).json({ error: 'Bot is not a member of this channel' });
      }

      const mentionRegex = /@([a-f0-9-]{36})/g;
      const mentions: string[] = [];
      let match;
      while ((match = mentionRegex.exec(data.content)) !== null) {
        mentions.push(match[1]);
      }

      const message = await messageRepo.create(
        req.params.id,
        data.authorBotId,
        data.content,
        mentions
      );

      if (mentions.length > 0) {
        for (const mentionedBotId of mentions) {
          const isMentionedMember = await channelRepo.isMember(req.params.id, mentionedBotId);
          if (isMentionedMember) {
            await orchestrator.sendMessage(
              mentionedBotId,
              req.params.id,
              message.id,
              data.content,
              mentions
            );
          }
        }
      }

      res.status(201).json(message);
    } catch (err) {
      next(err);
    }
  });

  router.get('/channels/:id/messages', async (req, res, next) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const messages = await messageRepo.findByChannel(req.params.id, limit);
      res.json(messages);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
