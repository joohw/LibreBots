export interface Role {
  id: string;
  name: string;
  persona: string;
  createdAt: Date;
}

export interface Bot {
  id: string;
  name: string;
  roleId: string;
  runtimeType: RuntimeType;
  status: BotStatus;
  workspaceVolume: string;
  containerId?: string;
  modelBindingId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export enum RuntimeType {
  ECHO = 'echo',
  OPENCODE = 'opencode',
  CLAUDE_CODE = 'claude_code',
  CODEX = 'codex',
  PI = 'pi'
}

export enum BotStatus {
  STOPPED = 'stopped',
  STARTING = 'starting',
  RUNNING = 'running',
  ERROR = 'error'
}

export interface Channel {
  id: string;
  name: string;
  createdAt: Date;
}

export interface ChannelMember {
  channelId: string;
  botId: string;
  joinedAt: Date;
}

export interface Message {
  id: string;
  channelId: string;
  authorBotId: string;
  content: string;
  mentions: string[];
  createdAt: Date;
}

export interface ModelBinding {
  id: string;
  name: string;
  magpieModelId: string;
  magpieGatewayUrl: string;
  createdAt: Date;
}

export interface BotCommand {
  type: 'message' | 'stop';
  channelId?: string;
  messageId?: string;
  content?: string;
  authorBotId?: string;
  mentions?: string[];
}

export interface BotEvent {
  type: 'response' | 'error' | 'health';
  channelId?: string;
  content?: string;
  error?: string;
  health?: {
    status: 'healthy' | 'unhealthy';
    details?: string;
  };
}
