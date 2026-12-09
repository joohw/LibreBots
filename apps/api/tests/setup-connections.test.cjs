const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createSetupConnectionRoutes } = require('../dist/services/setup-connections');
const { MagpieSetupClient } = require('../dist/services/magpie-setup');

async function serve(app) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

test('setup account operations are scoped and validated', async (t) => {
  let added;
  let callbacks = 0;
  const models = [{ id: 'codex/test', name: 'Test', providerId: 'codex' }];
  const magpie = {
    list: async () => ({ connections: [], models }),
    start: async (agent) => ({ id: 'own-session', agent, state: 'waiting', url: 'https://auth.openai.com/' }),
    poll: async (id) => ({ id, agent: 'codex', state: 'waiting' }),
    cancel: async () => {}, callback: async () => { callbacks++; },
    addProvider: async (id, input) => { added = { id, ...input }; }
  };
  const db = { async query() { return { rows: [] }; } };
  const app = express(); app.use(express.json()); app.use('/setup', createSetupConnectionRoutes(db, magpie));
  const { server, url } = await serve(app);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const post = (path, body, headers = {}) => fetch(url + '/setup' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });

  await t.test('foreign browser origins cannot access management', async () => {
    const response = await post('/signin', { agent: 'codex' }, { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' });
    assert.equal(response.status, 403);
  });
  await t.test('unsupported subscriptions and unknown sessions are rejected', async () => {
    assert.equal((await post('/signin', { agent: 'shell' })).status, 400);
    assert.equal((await fetch(url + '/setup/signin/unowned-session')).status, 404);
  });
  await t.test('owned sessions accept callback submission and cancellation', async () => {
    assert.equal((await post('/signin', { agent: 'codex' })).status, 200);
    assert.equal((await fetch(url + '/setup/signin/own-session')).status, 200);
    assert.equal((await post('/signin/own-session/callback', { url: '' })).status, 400);
    assert.equal((await post('/signin/own-session/callback', { url: 'http://localhost:1455/auth/callback?code=test' })).status, 200);
    assert.equal(callbacks, 1);
    assert.equal((await post('/signin/own-session/cancel', {})).status, 200);
    assert.equal((await fetch(url + '/setup/signin/own-session')).status, 404);
  });
  await t.test('all three supported subscription types can start and cancel', async () => {
    for (const agent of ['codex', 'claude', 'gemini']) {
      const response = await post('/signin', { agent });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).agent, agent);
      assert.equal((await post('/signin/own-session/cancel', {})).status, 200);
    }
  });
  await t.test('API keys create new providers and are never echoed to clients', async () => {
    const input = { name: 'Own API', key: 'test-secret', protocol: 'openai', baseUrl: 'https://api.example/v1', modelId: 'model-a' };
    assert.equal((await post('/provider', { ...input, baseUrl: 'file:///etc/passwd' })).status, 400);
    assert.equal((await post('/provider', { ...input, baseUrl: 'https://user:pass@api.example' })).status, 400);
    const response = await post('/provider', input);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.match(body.providerId, /^librebots-/);
    assert.equal(added.key, input.key);
    assert.equal(added.modelId, 'model-a');
    assert.equal(JSON.stringify(body).includes(input.key), false);
  });
  await t.test('named vendors use presets and require an explicit Volcengine service type', async () => {
    for (const preset of ['openrouter', 'opencode-go']) {
      const response = await post('/provider', { preset, name: preset, key: 'test-secret', baseUrl: 'https://untrusted.example' });
      assert.equal(response.status, 200);
      assert.equal(added.preset, preset);
      assert.equal(added.baseUrl, undefined);
    }
    assert.equal((await post('/provider', { preset: 'unknown', name: 'Invalid', key: 'test-secret' })).status, 400);
    assert.equal((await post('/provider', { preset: 'volcengine', name: 'Ark', key: 'test-secret' })).status, 400);
    assert.equal((await post('/provider', { preset: 'volcengine', region: 'invalid', name: 'Ark', key: 'test-secret' })).status, 400);
    for (const region of ['api', 'coding', 'agent']) {
      assert.equal((await post('/provider', { preset: 'volcengine', region, name: 'Ark', key: 'test-secret' })).status, 200);
      assert.equal(added.region, region);
    }
  });
  await t.test('only explicit setup operations are exposed', async () => {
    assert.equal((await fetch(url + '/setup/gateway-keys')).status, 404);
    assert.equal((await post('/login/delete', {})).status, 404);
    assert.equal((await post('/model', { modelId: 'other/not-listed' })).status, 400);
  });
});

test('Magpie adapter uses server credentials and returns only safe account/model fields', async (t) => {
  const previous = { key: process.env.MAGPIE_ADMIN_KEY, url: process.env.MAGPIE_GATEWAY_URL };
  let received;
  const app = express(); app.use(express.json());
  app.get('/v1/magpie/admin/providers', (req, res) => {
    assert.equal(req.get('Authorization'), 'Bearer admin-test-secret');
    assert.equal(req.get('Origin'), undefined);
    assert.equal(req.get('Sec-Fetch-Mode'), undefined);
    res.json({ presets: [{ id: 'volcengine', regions: [
      { id: 'api', chat: 'https://ark.example/api/v3', responses: 'https://ark.example/api/v3' },
      { id: 'coding', chat: 'https://ark.example/api/coding/v3', anthropic: 'https://ark.example/api/coding', models: ['coding-model'] },
      { id: 'agent', chat: 'https://ark.example/api/plan/v3', anthropic: 'https://ark.example/api/plan', models: ['agent-model'] }
    ] }], providers: [{ id: 'codex', name: 'ChatGPT', account: { agent: 'codex', user: 'test@example.com',
      logins: [{ user: 'test@example.com', plan: 'pro', on: true }] }, keyList: [{ secret: 'never-forward' }],
      headers: { Authorization: 'never-forward' }, models: [{ id: 'test', on: true }, { id: 'hidden', on: false }] }] });
  });
  app.post('/v1/magpie/admin/provider/save', (req, res) => { received = req.body; res.status(204).end(); });
  const { server, url } = await serve(app);
  t.after(async () => {
    for (const [key, value] of Object.entries({ MAGPIE_ADMIN_KEY: previous.key, MAGPIE_GATEWAY_URL: previous.url })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await new Promise((resolve) => server.close(resolve));
  });
  process.env.MAGPIE_ADMIN_KEY = 'admin-test-secret'; process.env.MAGPIE_GATEWAY_URL = url;
  const client = new MagpieSetupClient();
  const state = await client.list();
  assert.deepEqual(state.models, [{ id: 'codex/test', name: 'test', providerId: 'codex' }]);
  assert.equal(state.connections[0].accounts[0].plan, 'pro');
  assert.equal(state.connections[0].vendor, 'codex');
  assert.equal(JSON.stringify(state).includes('never-forward'), false);
  await client.addProvider('librebots-test', { name: '模型', key: 'provider-secret', protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta', modelId: 'gemini-test' });
  assert.equal(received.new, true);
  assert.equal(received.gemini, 'https://generativelanguage.googleapis.com/v1beta');
  assert.deepEqual(received.models, ['gemini-test']);
  assert.equal(received.listOff, true);
  for (const preset of ['openrouter', 'opencode-go']) {
    await client.addProvider('librebots-' + preset, { preset, name: preset, key: 'vendor-secret' });
    assert.equal(received.preset, preset);
    assert.equal(received.new, true);
    assert.equal(received.chat, undefined);
    assert.equal(received.key, 'vendor-secret');
  }
  for (const [region, chat] of [['api', 'https://ark.example/api/v3'],
    ['coding', 'https://ark.example/api/coding/v3'], ['agent', 'https://ark.example/api/plan/v3']]) {
    await client.addProvider('librebots-ark-' + region, { preset: 'volcengine', region, name: 'Ark', key: 'vendor-secret' });
    assert.equal(received.preset, 'volcengine');
    assert.equal(received.chat, chat);
    if (region !== 'api') assert.deepEqual(received.models, [region + '-model']);
  }
  await client.addProvider('librebots-ark-ep', { preset: 'volcengine', region: 'api', name: 'Ark', key: 'vendor-secret', modelId: 'ep-test' });
  assert.deepEqual(received.models, ['ep-test']);
  assert.equal(received.listOff, true);
});
