const API_BASE = '/api';

export interface ChannelReadState {
  readCursor: string | null;
  manuallyUnread: boolean;
}

export type ChannelReadUpdate = { unread: true } | { unread: false; cursor: string | null };

export interface Channel extends ChannelReadState {
  id: string;
  name: string;
  defaultBotId: string | null;
  includeUser: boolean;
  createdAt: string;
  avatarIds: number[];
  avatarBotIds: string[];
  latestMessagePreview: string | null;
  latestMessageCursor: string | null;
}

export type OnChannelCreated = (channel: Channel) => void;

export interface PendingReply {
  id: string;
  name: string;
  avatarId: number;
}

export interface ChatReply {
  messageId: string;
  botId: string;
  state: 'queued' | 'running' | 'failed';
  attempts: number;
  errorCode: string | null;
  errorDetail: string | null;
  canRetry: boolean;
}

export interface Conversation {
  messages: ChatMessage[];
  pendingReplies: PendingReply[];
  replies: ChatReply[];
}

export interface ChatMessage {
  id: string;
  cursor?: string;
  content: string;
  createdAt: string;
  authorUserId?: string | null;
  authorBotId?: string | null;
  deletedBotName?: string;
  attachments?: { id: string; name: string; mediaType: string; size: number }[];
  parts?: MessagePart[];
}

export type MessagePart =
  | { type: 'text'; text: string }
  | { type: 'mention'; id: string }
  | { type: 'attachment'; index: number };

export function attachmentUrl(channelId: string, attachmentId: string) {
  return `${API_BASE}/channels/${channelId}/attachments/${attachmentId}`;
}

export interface ModelBinding {
  id: string;
  name: string;
  magpieModelId: string;
}

export interface ModelOption {
  id: string;
  bindingId?: string;
  name: string;
  magpieModelId: string;
}

export interface ModelCatalog {
  options: ModelOption[];
  catalogUnavailable: boolean;
}

export async function resolveModelBinding(option: ModelOption): Promise<string> {
  return option.bindingId ?? (await api.setup.bindModel(option.magpieModelId)).id;
}

export interface Bot {
  id: string;
  name: string;
  avatarId: number;
  runtimeType: string;
  modelBindingId?: string | null;
}

export interface SetupStatus {
  completed: boolean;
  verificationModelId: string | null;
  gatewayConfigured: boolean;
  bindings: ModelBinding[];
}

export type SetupConnections = {
  connections: { id: string; name: string; vendor: string; kind: 'subscription' | 'api'; accounts: { user: string; plan?: string }[] }[];
  models: { id: string; name: string; providerId: string }[];
};
export type SetupSignIn = {
  id: string; agent: 'codex' | 'claude' | 'gemini'; state: string; url?: string; code?: string;
  pasteCallback?: boolean; pasteCode?: boolean; user?: string;
};
export type SetupProvider = {
  name: string; key: string; protocol: 'openai' | 'responses' | 'anthropic' | 'gemini'; baseUrl: string; modelId?: string;
  preset?: 'openrouter' | 'opencode-go' | 'volcengine';
  region?: 'api' | 'coding' | 'agent';
};

export type ScheduledJobFields = {
  name: string;
  prompt: string;
  timezone: string;
  schedule: { kind: 'once'; at: string } | { kind: 'cron'; expression: string };
};

export type ScheduledJob = ScheduledJobFields & {
  id: string;
  botId: string;
  channelId: string;
  state: 'active' | 'paused' | 'completed';
  nextRunAt: string | null;
};

export async function apiCall(endpoint: string, options?: RequestInit) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

export const api = {
  setup: {
    status: (): Promise<SetupStatus> => apiCall('/setup', { signal: AbortSignal.timeout(10_000) }),
    complete: (modelBindingId: string): Promise<{ completed: boolean }> =>
      apiCall('/setup/complete', { method: 'POST', body: JSON.stringify({ modelBindingId }), signal: AbortSignal.timeout(70_000) }),
    connections: (): Promise<SetupConnections> => apiCall('/setup/connections', { signal: AbortSignal.timeout(70_000) }),
    signIn: (agent: SetupSignIn['agent']): Promise<SetupSignIn> => apiCall('/setup/connections/signin', {
      method: 'POST', body: JSON.stringify({ agent }), signal: AbortSignal.timeout(70_000) }),
    signInStatus: (id: string): Promise<SetupSignIn> => apiCall(`/setup/connections/signin/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(15_000) }),
    signInCallback: (id: string, url: string) => apiCall(`/setup/connections/signin/${encodeURIComponent(id)}/callback`, {
      method: 'POST', body: JSON.stringify({ url }), signal: AbortSignal.timeout(70_000) }),
    cancelSignIn: (id: string) => apiCall(`/setup/connections/signin/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    addProvider: (data: SetupProvider): Promise<{ providerId: string }> => apiCall('/setup/connections/provider', {
      method: 'POST', body: JSON.stringify(data), signal: AbortSignal.timeout(70_000) }),
    bindModel: (modelId: string): Promise<{ id: string }> => apiCall('/setup/connections/model', {
      method: 'POST', body: JSON.stringify({ modelId }), signal: AbortSignal.timeout(70_000) }),
  },
  scheduledJobs: {
    list: (): Promise<ScheduledJob[]> => apiCall('/scheduled-jobs'),
    setEnabled: (id: string, enabled: boolean): Promise<ScheduledJob> =>
      apiCall(`/scheduled-jobs/${id}/${enabled ? 'resume' : 'pause'}`, { method: 'POST' }),
  },
  modelBindings: {
    catalog: (): Promise<ModelCatalog> => apiCall('/model-catalog', { signal: AbortSignal.timeout(70_000) }),
    list: (): Promise<ModelBinding[]> => apiCall('/model-bindings'),
    create: (data: { name: string; magpieModelId: string }): Promise<ModelBinding> =>
      apiCall('/model-bindings', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  bots: {
    list: () => apiCall('/bots'),
    get: (id: string): Promise<Bot> => apiCall(`/bots/${id}`),
    updateModel: (id: string, modelBindingId: string): Promise<Bot> => apiCall(`/bots/${id}/model`, {
      method: 'PATCH',
      body: JSON.stringify({ modelBindingId }),
    }),
    create: (data: { name: string; runtimeType: string; modelBindingId?: string; avatarId: number }, locale: string): Promise<{ defaultChannel: Channel }> =>
      apiCall('/bots', {
        method: 'POST',
        headers: { 'Accept-Language': locale },
        body: JSON.stringify(data),
      }),
    updateAvatar: (id: string, avatarId: number) => apiCall(`/bots/${id}/avatar`, {
      method: 'PATCH',
      body: JSON.stringify({ avatarId }),
    }),
  },

  channels: {
    list: (): Promise<Channel[]> => apiCall('/channels'),
    get: (id: string): Promise<Channel> => apiCall(`/channels/${id}`),
    updateReadState: (id: string, data: ChannelReadUpdate): Promise<ChannelReadState> =>
      apiCall(`/channels/${id}/read-state`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    create: (data: { name: string; includeUser: boolean }): Promise<Channel> => apiCall('/channels', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
    rename: (id: string, name: string, renameBot: boolean): Promise<Channel> =>
      apiCall(`/channels/${id}/name`, {
        method: 'PATCH',
        body: JSON.stringify({ name, renameBot }),
      }),
    delete: (id: string): Promise<{ id: string; deletedBotId: string | null }> =>
      apiCall(`/channels/${id}`, { method: 'DELETE' }),
    addMember: (channelId: string, botId: string): Promise<{ channel: Channel }> =>
      apiCall(`/channels/${channelId}/members`, {
        method: 'POST',
        body: JSON.stringify({ botId }),
      }),
    removeMember: (channelId: string, botId: string): Promise<{ channel: Channel }> =>
      apiCall(`/channels/${channelId}/members/${botId}`, { method: 'DELETE' }),
    getMembers: (channelId: string) => apiCall(`/channels/${channelId}/members`),
    getMessages: (channelId: string, limit = 100) =>
      apiCall(`/channels/${channelId}/messages?limit=${limit}`),
    getConversation: (channelId: string): Promise<Conversation> =>
      apiCall(`/channels/${channelId}/messages?includePending=true`),
    retryReply: (channelId: string, messageId: string, botId: string, attempts: number): Promise<{ accepted: boolean }> =>
      apiCall(`/channels/${channelId}/messages/${messageId}/retry`, {
        method: 'POST', body: JSON.stringify({ botId, attempts }),
      }),
    postMessage: (channelId: string, content: string, attachments: { name: string; data: string }[] = [], parts?: MessagePart[]) =>
      apiCall(`/channels/${channelId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content, attachments, parts }),
      }),
  },
};
