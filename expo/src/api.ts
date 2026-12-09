import type { Channel as ChannelRecord, Message as MessageRecord, MessageAttachment, MessagePart } from '../../packages/shared/src/types';

export type Channel = Omit<ChannelRecord, 'createdAt'>;
export type Message = Omit<MessageRecord, 'createdAt'> & { createdAt: string };
export type Attachment = Pick<MessageAttachment, 'id' | 'name' | 'mediaType'>;
export type Bot = { id: string; name: string; avatarId?: number; runtimeType?: string; modelBindingId?: string | null };
export type ChatReply = { messageId: string; botId: string; state: 'queued' | 'running' | 'failed'; attempts: number; errorCode: string | null; errorDetail: string | null; canRetry: boolean };
export type Conversation = { messages: Message[]; pendingReplies: Bot[]; replies: ChatReply[] };
export type ModelOption = { id: string; bindingId?: string; name: string; magpieModelId: string };
export type ModelCatalog = { options: ModelOption[]; catalogUnavailable: boolean };
export type SetupStatus = { completed: boolean; verificationModelId: string | null; gatewayConfigured: boolean; bindings: ModelBinding[] };
export type SetupConnections = { connections: { id: string; name: string; vendor: string; kind: 'subscription' | 'api'; accounts: { user: string; plan?: string }[] }[]; models: { id: string; name: string; providerId: string }[] };
export type SetupSignIn = { id: string; agent: 'codex' | 'claude' | 'gemini'; state: string; url?: string; code?: string; pasteCallback?: boolean; pasteCode?: boolean; user?: string };
export type SetupProvider = { name: string; key: string; protocol: 'openai' | 'responses' | 'anthropic' | 'gemini'; baseUrl: string; modelId?: string; preset?: 'openrouter' | 'opencode-go' | 'volcengine'; region?: 'api' | 'coding' | 'agent' };
export type OutgoingMessage = { content: string; parts: MessagePart[]; attachments: { name: string; data: string }[] };
export type ModelBinding = { id: string; name: string; magpieModelId: string };
export type Runtime = 'codex' | 'claude_code' | 'opencode';
export type Schedule = { kind: 'once'; at: string } | { kind: 'cron'; expression: string };
export type JobFields = { name: string; prompt: string; timezone: string; schedule: Schedule };
export type Job = JobFields & { id: string; channelId: string; botId: string; state: string; nextRunAt: string | null };
export type JobRun = { id: string; scheduledAt: string; agentStatus: string; deliveryStatus: string; agentError: string | null; deliveryError: string | null };

export function createApi(server: URL) {
  const base = new URL('/api/', server).href;

  async function request<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await fetch(base + path, {
      ...options,
      signal: options?.signal ?? AbortSignal.timeout(70_000),
      headers: { ...(options?.body ? { 'Content-Type': 'application/json' } : {}), ...options?.headers },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(typeof body?.error === 'string' ? body.error : `HTTP ${response.status}`);
    }
    return response.json();
  }

  return {
    desktopViewer: (locale: string) => `${base}desktop/viewer?lang=${encodeURIComponent(locale)}`,
    setup: (signal: AbortSignal) => request<SetupStatus>('setup', { signal }),
    connections: (signal: AbortSignal) => request<SetupConnections>('setup/connections', { signal }),
    completeSetup: (modelBindingId: string) => request('setup/complete', { method: 'POST', body: JSON.stringify({ modelBindingId }) }),
    signIn: (agent: SetupSignIn['agent']) => request<SetupSignIn>('setup/connections/signin', { method: 'POST', body: JSON.stringify({ agent }) }),
    signInStatus: (id: string, signal: AbortSignal) => request<SetupSignIn>(`setup/connections/signin/${encodeURIComponent(id)}`, { signal }),
    signInCallback: (id: string, url: string) => request(`setup/connections/signin/${encodeURIComponent(id)}/callback`, { method: 'POST', body: JSON.stringify({ url }) }),
    cancelSignIn: (id: string) => request(`setup/connections/signin/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
    addProvider: (data: SetupProvider) => request('setup/connections/provider', { method: 'POST', body: JSON.stringify(data) }),
    bindModel: (modelId: string) => request<{ id: string }>('setup/connections/model', { method: 'POST', body: JSON.stringify({ modelId }) }),
    catalog: (signal: AbortSignal) => request<ModelCatalog>('model-catalog', { signal }),
    resolveModel: async (option: ModelOption) => option.bindingId ?? (await request<{ id: string }>('setup/connections/model', { method: 'POST', body: JSON.stringify({ modelId: option.magpieModelId }) })).id,
    bot: (id: string, signal: AbortSignal) => request<Bot>(`bots/${id}`, { signal }),
    updateBotModel: (id: string, modelBindingId: string) => request<Bot>(`bots/${id}/model`, { method: 'PATCH', body: JSON.stringify({ modelBindingId }) }),
    retryReply: (channelId: string, reply: ChatReply) => request(`channels/${channelId}/messages/${reply.messageId}/retry`, { method: 'POST', body: JSON.stringify({ botId: reply.botId, attempts: reply.attempts }) }),
    activity: base + 'agent-activity',
    channels: (signal: AbortSignal) => request<Channel[]>('channels', { signal }),
    bots: (signal: AbortSignal) => request<Bot[]>('bots', { signal }),
    models: (signal: AbortSignal) => request<ModelBinding[]>('model-bindings', { signal }),
    createBot: (bot: { name: string; runtimeType: Runtime; modelBindingId?: string; avatarId: number }, locale: string) =>
      request<{ defaultChannel: Channel }>('bots', { method: 'POST', body: JSON.stringify(bot), headers: { 'Accept-Language': locale } }),
    createChannel: (name: string, includeUser: boolean) =>
      request<Channel>('channels', { method: 'POST', body: JSON.stringify({ name, includeUser }) }),
    renameChannel: (id: string, name: string, renameBot = false) =>
      request<Channel>(`channels/${id}/name`, { method: 'PATCH', body: JSON.stringify({ name, renameBot }) }),
    addMember: (channelId: string, botId: string) =>
      request<{ channel: Channel }>(`channels/${channelId}/members`, { method: 'POST', body: JSON.stringify({ botId }) }),
    createModel: (name: string, magpieModelId: string) =>
      request<ModelBinding>('model-bindings', { method: 'POST', body: JSON.stringify({ name, magpieModelId }) }),
    jobs: (signal: AbortSignal) => request<Job[]>('scheduled-jobs', { signal }),
    createJob: (channelId: string, botId: string, job: JobFields) =>
      request<Job>('scheduled-jobs', { method: 'POST', body: JSON.stringify({ target: { channelId, botId }, job }) }),
    updateJob: (id: string, job: Partial<JobFields>) =>
      request<Job>(`scheduled-jobs/${id}`, { method: 'PATCH', body: JSON.stringify(job) }),
    setJobEnabled: (id: string, enabled: boolean) =>
      request<Job>(`scheduled-jobs/${id}/${enabled ? 'resume' : 'pause'}`, { method: 'POST' }),
    removeJob: (id: string) => request<Job>(`scheduled-jobs/${id}`, { method: 'DELETE' }),
    jobRuns: (id: string) => request<JobRun[]>(`scheduled-jobs/${id}/runs`),
    conversation: (id: string, signal: AbortSignal) =>
      request<Conversation>(`channels/${id}/messages?includePending=true`, { signal }),
    markRead: (id: string, cursor: string | null, signal: AbortSignal) =>
      request(`channels/${id}/read-state`, { method: 'PATCH', body: JSON.stringify({ unread: false, cursor }), signal }),
    send: (id: string, message: OutgoingMessage) =>
      request<Message>(`channels/${id}/messages`, { method: 'POST', body: JSON.stringify(message) }),
    attachment: (channelId: string, id: string) => `${base}channels/${channelId}/attachments/${id}`,
  };
}

export type Api = ReturnType<typeof createApi>;
