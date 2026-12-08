import Docker from 'dockerode';
import { Logger } from 'pino';
import { Bot, ModelBinding, BotCommand, BotEvent } from '@multi-agent/shared';
import { RuntimeAdapter } from './index';

export class OpenCodeAdapter implements RuntimeAdapter {
  constructor(private docker: Docker, private logger: Logger) {}

  async create(bot: Bot, modelBinding: ModelBinding | null): Promise<string> {
    this.logger.info({ botId: bot.id }, 'Creating OpenCode bot container');

    const env = [
      `BOT_ID=${bot.id}`,
      `BOT_NAME=${bot.name}`,
      `REDIS_URL=${process.env.REDIS_URL || 'redis://redis:6379'}`
    ];

    if (modelBinding) {
      env.push(`MAGPIE_GATEWAY_URL=${modelBinding.magpieGatewayUrl}`);
      env.push(`MAGPIE_MODEL_ID=${modelBinding.magpieModelId}`);
      env.push(`OPENAI_BASE_URL=${modelBinding.magpieGatewayUrl}/v1`);
    }

    const magpieGatewayKey = process.env.MAGPIE_GATEWAY_KEY;
    if (magpieGatewayKey) {
      env.push(`OPENAI_API_KEY=${magpieGatewayKey}`);
      env.push(`ANTHROPIC_API_KEY=${magpieGatewayKey}`);
    }

    const container = await this.docker.createContainer({
      Image: 'ghcr.io/anomalyco/opencode:2.4.3',
      name: `opencode-bot-${bot.id}`,
      Cmd: ['--standalone'],
      Env: env,
      HostConfig: {
        NetworkMode: process.env.DOCKER_NETWORK || 'multi-agent-platform_default',
        Binds: [
          `${bot.workspaceVolume}:/workspace`
        ],
        RestartPolicy: {
          Name: 'unless-stopped'
        }
      },
      WorkingDir: '/workspace'
    });

    return container.id;
  }

  async start(bot: Bot, containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId);
    await container.start();
    this.logger.info({ botId: bot.id, containerId }, 'OpenCode bot container started');
  }

  async stop(bot: Bot, containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId);
    try {
      await container.stop({ t: 10 });
    } catch (err) {
      this.logger.warn({ botId: bot.id, err }, 'Error stopping container, forcing removal');
    }
    await container.remove({ force: true });
    this.logger.info({ botId: bot.id, containerId }, 'OpenCode bot container stopped and removed');
  }

  async send(bot: Bot, containerId: string, command: BotCommand): Promise<void> {
    if (command.type !== 'message') {
      return;
    }

    this.logger.info({ botId: bot.id, command }, 'OpenCode bot received message command');
  }

  async onEvent(bot: Bot, containerId: string, callback: (event: BotEvent) => void): Promise<void> {
    this.logger.debug({ botId: bot.id }, 'Subscribed to OpenCode bot events');
  }

  async health(bot: Bot, containerId: string): Promise<any> {
    try {
      const container = this.docker.getContainer(containerId);
      const info = await container.inspect();
      
      const hasModelBinding = !!bot.modelBindingId;
      const hasGatewayKey = !!process.env.MAGPIE_GATEWAY_KEY;
      
      let status = 'healthy';
      let details = '';
      
      if (!info.State.Running) {
        status = 'unhealthy';
        details = 'Container not running';
      } else if (!hasModelBinding) {
        status = 'degraded';
        details = 'No model binding configured - bot cannot make LLM calls';
      } else if (!hasGatewayKey) {
        status = 'degraded';
        details = 'No Magpie gateway key configured - add MAGPIE_GATEWAY_KEY';
      }

      return {
        status,
        state: info.State.Status,
        details,
        hasModelBinding,
        hasGatewayKey
      };
    } catch (err) {
      return { status: 'unhealthy', error: String(err) };
    }
  }
}
