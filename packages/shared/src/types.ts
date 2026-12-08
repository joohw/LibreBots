export interface Role {
  id: string;
  name: string;
  persona: string;
  kind: 'bot' | 'human';
  createdAt: Date;
}

export interface Bot {
  id: string;
  name: string;
  roleId: string | null;
  avatarId: number;
  runtimeType: RuntimeType;
  status?: BotStatus;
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

export function isMessageDrivenRuntime(runtime: RuntimeType): boolean {
  return runtime === RuntimeType.ECHO || runtime === RuntimeType.CODEX ||
    runtime === RuntimeType.CLAUDE_CODE || runtime === RuntimeType.OPENCODE;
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
  defaultBotId: string | null;
  includeUser: boolean;
  avatarIds: number[];
  avatarBotIds?: string[];
  latestMessagePreview: string | null;
  latestMessageCursor: string | null;
  readCursor: string | null;
  manuallyUnread: boolean;
  createdAt: Date;
}

export interface ChannelMember {
  channelId: string;
  botId: string;
  joinedAt: Date;
}

export interface Message {
  id: string;
  cursor?: string;
  channelId: string;
  authorBotId: string | null;
  authorUserId: string | null;
  authorUserName?: string;
  deletedBotName?: string;
  content: string;
  mentions: string[];
  attachments?: MessageAttachment[];
  parts?: MessagePart[];
  createdAt: Date;
}

export type MessagePart =
  | { type: 'text'; text: string }
  | { type: 'mention'; id: string }
  | { type: 'attachment'; index: number };

export interface MessageAttachment {
  id: string;
  name: string;
  mediaType: string;
  size: number;
  sha256: string;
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
