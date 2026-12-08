const API_BASE = '/api';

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
  roles: {
    list: () => apiCall('/roles'),
    create: (data: { name: string; persona: string }) => apiCall('/roles', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  },
  
  modelBindings: {
    list: () => apiCall('/model-bindings'),
    create: (data: { name: string; magpieModelId: string; magpieGatewayUrl: string }) =>
      apiCall('/model-bindings', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  bots: {
    list: () => apiCall('/bots'),
    get: (id: string) => apiCall(`/bots/${id}`),
    create: (data: { name: string; roleId: string; runtimeType: string; modelBindingId?: string }) =>
      apiCall('/bots', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    start: (id: string) => apiCall(`/bots/${id}/start`, { method: 'POST' }),
    stop: (id: string) => apiCall(`/bots/${id}/stop`, { method: 'POST' }),
    health: (id: string) => apiCall(`/bots/${id}/health`),
  },

  channels: {
    list: () => apiCall('/channels'),
    get: (id: string) => apiCall(`/channels/${id}`),
    create: (data: { name: string }) => apiCall('/channels', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
    addMember: (channelId: string, botId: string) =>
      apiCall(`/channels/${channelId}/members`, {
        method: 'POST',
        body: JSON.stringify({ botId }),
      }),
    getMembers: (channelId: string) => apiCall(`/channels/${channelId}/members`),
    getMessages: (channelId: string, limit = 100) =>
      apiCall(`/channels/${channelId}/messages?limit=${limit}`),
    postMessage: (channelId: string, authorBotId: string, content: string) =>
      apiCall(`/channels/${channelId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ authorBotId, content }),
      }),
  },
};
