import Docker from 'dockerode';
import { Logger } from 'pino';
import { Bot, ModelBinding, RuntimeType, BotCommand, BotEvent } from '@multi-agent/shared';
import { EchoAdapter } from './echo';
import { OpenCodeAdapter } from './opencode';

export interface RuntimeAdapter {
  create(bot: Bot, modelBinding: ModelBinding | null): Promise<string>;
  start(bot: Bot, containerId: string): Promise<void>;
  stop(bot: Bot, containerId: string): Promise<void>;
  send(bot: Bot, containerId: string, command: BotCommand): Promise<void>;
  onEvent(bot: Bot, containerId: string, callback: (event: BotEvent) => void): Promise<void>;
  health(bot: Bot, containerId: string): Promise<any>;
}

export function createRuntimeAdapter(runtimeType: RuntimeType, docker: Docker, logger: Logger): RuntimeAdapter {
  switch (runtimeType) {
    case RuntimeType.ECHO:
      return new EchoAdapter(docker, logger);
    case RuntimeType.OPENCODE:
      return new OpenCodeAdapter(docker, logger);
    case RuntimeType.CLAUDE_CODE:
    case RuntimeType.CODEX:
    case RuntimeType.PI:
      throw new Error(`Runtime ${runtimeType} not yet implemented (stub only)`);
    default:
      throw new Error(`Unknown runtime type: ${runtimeType}`);
  }
}

export { EchoAdapter, OpenCodeAdapter };
