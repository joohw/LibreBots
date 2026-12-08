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
  scheduledJobs: {
    list: (): Promise<ScheduledJob[]> => apiCall('/scheduled-jobs'),
    setEnabled: (id: string, enabled: boolean): Promise<ScheduledJob> =>
      apiCall(`/scheduled-jobs/${id}/${enabled ? 'resume' : 'pause'}`, { method: 'POST' }),
  },
  modelBindings: {
    list: (): Promise<ModelBinding[]> => apiCall('/model-bindings'),
    create: (data: { name: string; magpieModelId: string }): Promise<ModelBinding> =>
      apiCall('/model-bindings', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  bots: {
    list: () => apiCall('/bots'),
    get: (id: string) => apiCall(`/bots/${id}`),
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
    getConversation: (channelId: string): Promise<{ messages: ChatMessage[]; pendingReplies: PendingReply[] }> =>
      apiCall(`/channels/${channelId}/messages?includePending=true`),
    postMessage: (channelId: string, content: string, attachments: { name: string; data: string }[] = [], parts?: MessagePart[]) =>
      apiCall(`/channels/${channelId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content, attachments, parts }),
      }),
  },
};
