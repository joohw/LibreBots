import http from 'node:http';
import https from 'node:https';
import { z } from 'zod';
import { configuredMagpieGateway } from './runtimes/magpie';

const providerSchema = z.object({
  providers: z.array(z.object({
    id: z.string(), name: z.string(), preset: z.string().optional(), off: z.boolean().optional(), noModels: z.boolean().optional(),
    models: z.array(z.object({ id: z.string(), name: z.string().optional(), on: z.boolean(), noAPI: z.boolean().optional(),
      kind: z.string().optional() })).nullable().optional(),
    account: z.object({ agent: z.string(), user: z.string().optional(), plan: z.string().optional(),
      logins: z.array(z.object({ user: z.string(), plan: z.string().optional(), on: z.boolean().optional() })).optional()
    }).optional()
  })).nullable()
});
const signInSchema = z.object({
  id: z.string(), agent: z.enum(['codex', 'claude', 'gemini']), state: z.string(),
  url: z.string().optional(), code: z.string().optional(), pasteCallback: z.boolean().optional(),
  pasteCode: z.boolean().optional(), user: z.string().optional()
});

export type SignIn = z.infer<typeof signInSchema>;
export type Connections = {
  connections: { id: string; name: string; vendor: string; kind: 'subscription' | 'api'; accounts: { user: string; plan?: string }[] }[];
  models: { id: string; name: string; providerId: string }[];
};
export type ProviderInput = { name: string; key: string; modelId?: string } & (
  { preset?: undefined; protocol: 'openai' | 'responses' | 'anthropic' | 'gemini'; baseUrl: string }
  | { preset: 'openrouter' | 'opencode-go'; region?: undefined }
  | { preset: 'volcengine'; region: 'api' | 'coding' | 'agent' }
);
export interface MagpieSetup {
  list(): Promise<Connections>;
  start(agent: 'codex' | 'claude' | 'gemini'): Promise<SignIn>;
  poll(id: string): Promise<SignIn>;
  cancel(id: string): Promise<void>;
  callback(id: string, url: string): Promise<void>;
  addProvider(id: string, input: ProviderInput): Promise<void>;
}

// The management credential stays on the server. Forward no browser headers,
// and expose only the small set of setup operations through our own routes.
export class MagpieSetupClient implements MagpieSetup {
  private request(path: string, method = 'GET', body?: unknown): Promise<unknown> {
    const key = process.env.MAGPIE_ADMIN_KEY?.trim();
    if (!key) return Promise.reject(new Error('setup.managementUnavailable'));
    const url = new URL(`${configuredMagpieGateway()}/v1/magpie/admin${path}`);
    const data = body === undefined ? undefined : JSON.stringify(body);
    return new Promise((resolve, reject) => {
      const request = (url.protocol === 'https:' ? https : http).request(url, {
        method, headers: { Authorization: `Bearer ${key}`, Accept: 'application/json',
          ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}) }
      }, (response) => {
        let size = 0;
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > 16 * 1024 * 1024) { response.destroy(); reject(new Error('setup.connectionFailed')); }
          else chunks.push(chunk);
        });
        response.on('error', () => reject(new Error('setup.connectionFailed')));
        response.on('end', () => {
          if (!response.statusCode || response.statusCode >= 300) {
            reject(new Error(response.statusCode === 401 || response.statusCode === 403
              ? 'setup.managementUnavailable' : 'setup.connectionFailed'));
            return;
          }
          const text = Buffer.concat(chunks).toString('utf8');
          try { resolve(text.trim() ? JSON.parse(text) : null); }
          catch { reject(new Error('setup.connectionFailed')); }
        });
      });
      request.setTimeout(60_000, () => request.destroy(new Error('setup.connectionFailed')));
      request.on('error', () => reject(new Error('setup.connectionFailed')));
      request.end(data);
    });
  }

  async list(): Promise<Connections> {
    const result = providerSchema.parse(await this.request('/providers'));
    const providers = (result.providers ?? []).filter((provider) => !provider.off);
    return {
      connections: providers.map((provider) => ({
        id: provider.id, name: provider.name, vendor: provider.account?.agent || provider.preset || provider.id,
        kind: provider.account ? 'subscription' : 'api',
        accounts: provider.account?.logins?.filter((login) => login.on !== false)
          .map(({ user, plan }) => ({ user, plan }))
          ?? (provider.account?.user ? [{ user: provider.account.user, plan: provider.account.plan }] : [])
      })),
      models: providers.flatMap((provider) => provider.noModels ? [] : (provider.models ?? [])
        .filter((model) => model.on && !model.noAPI && (!model.kind || model.kind === 'chat'))
        .map((model) => ({ id: `${provider.id}/${model.id}`, name: model.name || model.id, providerId: provider.id })))
    };
  }
  private signIn(value: unknown): SignIn {
    const state = signInSchema.parse(value);
    if (state.url) {
      const url = new URL(state.url);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('setup.signInFailed');
    }
    return state;
  }
  async start(agent: 'codex' | 'claude' | 'gemini') { return this.signIn(await this.request('/signin', 'POST', { agent })); }
  async poll(id: string) { return this.signIn(await this.request(`/signin/${encodeURIComponent(id)}`)); }
  async cancel(id: string) { await this.request(`/signin/${encodeURIComponent(id)}/cancel`, 'POST'); }
  async callback(id: string, url: string) { await this.request(`/signin/${encodeURIComponent(id)}/callback`, 'POST', { url }); }
  async addProvider(id: string, input: ProviderInput) {
    if (input.preset) {
      let regionFields = {};
      if (input.preset === 'volcengine') {
        // Read endpoints and default models from Magpie's own current preset.
        const result = z.object({ presets: z.array(z.object({ id: z.string(), regions: z.array(z.object({
          id: z.string(), chat: z.string().optional(), responses: z.string().optional(),
          anthropic: z.string().optional(), catalog: z.string().optional(), models: z.array(z.string()).optional()
        })).optional() })) }).parse(await this.request('/providers'));
        const region = result.presets.find((preset) => preset.id === 'volcengine')?.regions
          ?.find((region) => region.id === input.region);
        if (!region) throw new Error('setup.invalidProvider');
        const { id: _regionId, ...fields } = region;
        regionFields = fields;
      }
      await this.request('/provider/save', 'POST', {
        id, new: true, preset: input.preset, name: input.name, key: input.key, ...regionFields,
        ...(input.modelId ? { models: [input.modelId], listOff: true } : {})
      });
      return;
    }
    const field = { openai: 'chat', responses: 'responses', anthropic: 'anthropic', gemini: 'gemini' }[input.protocol];
    await this.request('/provider/save', 'POST', {
      id, new: true, name: input.name, key: input.key, [field]: input.baseUrl,
      ...(input.modelId ? { models: [input.modelId], listOff: true } : {})
    });
  }
}
