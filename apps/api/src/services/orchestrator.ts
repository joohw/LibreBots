import Docker from 'dockerode';
import { Logger } from 'pino';
import { DatabaseClient, BotRepository, ChannelRepository, ModelBindingRepository } from '@multi-agent/database';
import { RedisClient, MessageBus } from './redis';
import { Bot, BotStatus, RuntimeType } from '@multi-agent/shared';
import { RuntimeAdapter, createRuntimeAdapter } from './runtimes';

export class BotOrchestrator {
  private docker: Docker;
  private messageBus: MessageBus;
  private botRepository: BotRepository;
  private channelRepository: ChannelRepository;
  private modelBindingRepository: ModelBindingRepository;
  private runningBots: Map<string, RuntimeAdapter> = new Map();

  constructor(
    private db: DatabaseClient,
    private redis: RedisClient,
    private logger: Logger
  ) {
    this.docker = new Docker({ socketPath: '/var/run/docker.sock' });
    this.messageBus = new MessageBus(redis);
    this.botRepository = new BotRepository(db.getPool());
    this.channelRepository = new ChannelRepository(db.getPool());
    this.modelBindingRepository = new ModelBindingRepository(db.getPool());
  }

  async initialize(): Promise<void> {
    this.logger.info('Orchestrator initializing...');
    
    const bots = await this.botRepository.findAll();
    for (const bot of bots) {
      if (bot.status === BotStatus.RUNNING && bot.containerId) {
        try {
          const container = this.docker.getContainer(bot.containerId);
          const info = await container.inspect();
          if (info.State.Running) {
            this.logger.info({ botId: bot.id, containerId: bot.containerId }, 'Found running bot container');
          } else {
            await this.botRepository.updateStatus(bot.id, BotStatus.STOPPED);
          }
        } catch (err) {
          this.logger.warn({ botId: bot.id, err }, 'Bot container not found, marking as stopped');
          await this.botRepository.updateStatus(bot.id, BotStatus.STOPPED);
        }
      }
    }

    this.logger.info('Orchestrator initialized');
  }

  async startBot(botId: string): Promise<void> {
    const bot = await this.botRepository.findById(botId);
    if (!bot) {
      throw new Error(`Bot ${botId} not found`);
    }

    if (bot.status === BotStatus.RUNNING) {
      this.logger.info({ botId }, 'Bot already running');
      return;
    }

    this.logger.info({ botId, runtimeType: bot.runtimeType }, 'Starting bot');
    await this.botRepository.updateStatus(botId, BotStatus.STARTING);

    try {
      let modelBinding = null;
      if (bot.modelBindingId) {
        modelBinding = await this.modelBindingRepository.findById(bot.modelBindingId);
      }

      const adapter = createRuntimeAdapter(bot.runtimeType, this.docker, this.logger);
      const containerId = await adapter.create(bot, modelBinding);
      
      await adapter.start(bot, containerId);
      await this.botRepository.updateStatus(botId, BotStatus.RUNNING, containerId);
      
      this.runningBots.set(botId, adapter);
      await adapter.onEvent(bot, containerId, (event) => {
        this.handleBotEvent(bot, event);
      });

      this.logger.info({ botId, containerId }, 'Bot started successfully');
    } catch (err) {
      this.logger.error({ botId, err }, 'Failed to start bot');
      await this.botRepository.updateStatus(botId, BotStatus.ERROR);
      throw err;
    }
  }

  async stopBot(botId: string): Promise<void> {
    const bot = await this.botRepository.findById(botId);
    if (!bot) {
      throw new Error(`Bot ${botId} not found`);
    }

    if (bot.status === BotStatus.STOPPED) {
      this.logger.info({ botId }, 'Bot already stopped');
      return;
    }

    this.logger.info({ botId }, 'Stopping bot');

    try {
      const adapter = this.runningBots.get(botId);
      if (adapter && bot.containerId) {
        await adapter.stop(bot, bot.containerId);
      }

      this.runningBots.delete(botId);
      await this.botRepository.updateStatus(botId, BotStatus.STOPPED);

      this.logger.info({ botId }, 'Bot stopped successfully');
    } catch (err) {
      this.logger.error({ botId, err }, 'Failed to stop bot');
      throw err;
    }
  }

  async sendMessage(botId: string, channelId: string, messageId: string, content: string, mentions: string[]): Promise<void> {
    const adapter = this.runningBots.get(botId);
    if (!adapter) {
      this.logger.warn({ botId, channelId }, 'Bot not running, cannot send message');
      return;
    }

    const bot = await this.botRepository.findById(botId);
    if (!bot || !bot.containerId) {
      return;
    }

    await adapter.send(bot, bot.containerId, {
      type: 'message',
      channelId,
      messageId,
      content,
      mentions
    });
  }

  async getBotHealth(botId: string): Promise<any> {
    const bot = await this.botRepository.findById(botId);
    if (!bot) {
      throw new Error(`Bot ${botId} not found`);
    }

    if (bot.status !== BotStatus.RUNNING || !bot.containerId) {
      return { status: 'stopped' };
    }

    const adapter = this.runningBots.get(botId);
    if (!adapter) {
      return { status: 'unknown' };
    }

    return await adapter.health(bot, bot.containerId);
  }

  private async handleBotEvent(bot: Bot, event: any): Promise<void> {
    this.logger.info({ botId: bot.id, event }, 'Bot event received');

    if (event.type === 'response' && event.channelId && event.content) {
      await this.messageBus.publishMessage(event.channelId, {
        type: 'bot_response',
        botId: bot.id,
        content: event.content,
        timestamp: new Date().toISOString()
      });
    } else if (event.type === 'error') {
      this.logger.error({ botId: bot.id, error: event.error }, 'Bot reported error');
      await this.botRepository.updateStatus(bot.id, BotStatus.ERROR);
    }
  }

  async shutdown(): Promise<void> {
    this.logger.info('Shutting down orchestrator');
    
    for (const [botId, adapter] of this.runningBots.entries()) {
      try {
        const bot = await this.botRepository.findById(botId);
        if (bot && bot.containerId) {
          await adapter.stop(bot, bot.containerId);
        }
      } catch (err) {
        this.logger.error({ botId, err }, 'Error stopping bot during shutdown');
      }
    }

    this.runningBots.clear();
    this.logger.info('Orchestrator shutdown complete');
  }
}
