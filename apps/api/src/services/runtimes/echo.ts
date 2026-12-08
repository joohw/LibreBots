import Docker from 'dockerode';
import { Logger } from 'pino';
import { Bot, ModelBinding, BotCommand, BotEvent } from '@multi-agent/shared';
import { RuntimeAdapter } from './index';

export class EchoAdapter implements RuntimeAdapter {
  constructor(private docker: Docker, private logger: Logger) {}

  async create(bot: Bot, modelBinding: ModelBinding | null): Promise<string> {
    this.logger.info({ botId: bot.id }, 'Creating echo bot container');

    const container = await this.docker.createContainer({
      Image: 'multi-agent/echo-runtime:latest',
      name: `echo-bot-${bot.id}`,
      Env: [
        `BOT_ID=${bot.id}`,
        `BOT_NAME=${bot.name}`,
        `REDIS_URL=${process.env.REDIS_URL || 'redis://redis:6379'}`
      ],
      HostConfig: {
        NetworkMode: process.env.DOCKER_NETWORK || 'multi-agent-platform_default',
        RestartPolicy: {
          Name: 'unless-stopped'
        }
      }
    });

    return container.id;
  }

  async start(bot: Bot, containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId);
    await container.start();
    this.logger.info({ botId: bot.id, containerId }, 'Echo bot container started');
  }

  async stop(bot: Bot, containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId);
    await container.stop({ t: 10 });
    await container.remove();
    this.logger.info({ botId: bot.id, containerId }, 'Echo bot container stopped and removed');
  }

  async send(bot: Bot, containerId: string, command: BotCommand): Promise<void> {
    this.logger.debug({ botId: bot.id, command }, 'Sending command to echo bot');
  }

  async onEvent(bot: Bot, containerId: string, callback: (event: BotEvent) => void): Promise<void> {
    this.logger.debug({ botId: bot.id }, 'Subscribed to echo bot events');
  }

  async health(bot: Bot, containerId: string): Promise<any> {
    try {
      const container = this.docker.getContainer(containerId);
      const info = await container.inspect();
      return {
        status: info.State.Running ? 'healthy' : 'unhealthy',
        state: info.State.Status
      };
    } catch (err) {
      return { status: 'unhealthy', error: String(err) };
    }
  }
}
