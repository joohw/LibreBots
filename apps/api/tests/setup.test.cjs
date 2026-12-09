const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createSetupRoutes } = require('../dist/services/setup');

const id = '8b412c2a-4c74-4e90-a6c9-688c38425ac0';
const row = { id, name: 'Test model', magpie_model_id: 'codex/test',
  magpie_gateway_url: 'http://magpie.test:3425', created_at: new Date() };
const realFetch = global.fetch;

test('setup validates credentials before saving shared completion', async (t) => {
  const original = { key: process.env.MAGPIE_GATEWAY_KEY, url: process.env.MAGPIE_GATEWAY_URL };
  process.env.MAGPIE_GATEWAY_URL = row.magpie_gateway_url;
  process.env.MAGPIE_GATEWAY_KEY = 'test-only-secret';
  let saved = null;
  let models = [row];
  let upstreamCalls = 0;
  let upstream = () => new Response(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }));
  global.fetch = async (url, options) => {
    upstreamCalls++;
    assert.equal(url, row.magpie_gateway_url + '/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer test-only-secret');
    return upstream();
  };
  const db = {
    getPool() { return this; },
    async query(sql, params) {
      if (sql.startsWith('SELECT model_binding_id')) return { rows: saved ? [{ model_binding_id: saved }] : [] };
      if (sql.startsWith('SELECT * FROM model_bindings')) return { rows: models.filter((model) => !params || model.id === params[0]) };
      if (sql.startsWith('INSERT INTO app_setup')) { saved = params[0]; return { rows: [] }; }
      throw Error('Unexpected SQL');
    }
  };
  const app = express();
  app.use(express.json());
  app.use('/setup', createSetupRoutes(db));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/setup`;
  const complete = (body = { modelBindingId: id }) => realFetch(url + '/complete', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  t.after(async () => {
    global.fetch = realFetch;
    for (const [name, value] of Object.entries({ MAGPIE_GATEWAY_KEY: original.key, MAGPIE_GATEWAY_URL: original.url })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
    await new Promise((resolve) => server.close(resolve));
  });

  await t.test('new server is incomplete and exposes no secrets', async () => {
    const response = await realFetch(url);
    const data = await response.json();
    assert.equal(data.completed, false);
    assert.equal(data.verificationModelId, null);
    assert.equal(data.gatewayConfigured, true);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(Object.keys(data.bindings[0]).sort(), ['id', 'magpieModelId', 'name']);
    assert.equal(JSON.stringify(data).includes('test-only-secret'), false);
  });
  await t.test('missing key and malformed selection cannot finish setup', async () => {
    delete process.env.MAGPIE_GATEWAY_KEY;
    assert.equal((await complete()).status, 409);
    process.env.MAGPIE_GATEWAY_KEY = 'test-only-secret';
    assert.equal((await complete({ modelBindingId: 'invalid' })).status, 400);
    assert.equal(upstreamCalls, 0);
    assert.equal(saved, null);
  });
  await t.test('different gateway never receives the credential', async () => {
    models = [{ ...row, magpie_gateway_url: 'http://other.test' }];
    assert.equal((await complete()).status, 400);
    assert.equal(upstreamCalls, 0);
    models = [row];
  });
  await t.test('invalid authentication, empty replies and network failures do not save', async () => {
    upstream = () => new Response('{}', { status: 401 });
    assert.equal((await (await complete()).json()).error, 'setup.authFailed');
    upstream = () => new Response(JSON.stringify({ choices: [] }));
    assert.equal((await complete()).status, 502);
    upstream = () => { throw Error('network failure'); };
    assert.equal((await (await complete()).json()).error, 'setup.gatewayFailed');
    assert.equal(saved, null);
  });
  await t.test('successful verification persists completion across requests', async () => {
    upstream = () => new Response(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }));
    assert.equal((await complete()).status, 200);
    assert.equal(saved, id);
    assert.equal((await (await realFetch(url)).json()).completed, true);
    assert.equal((await (await realFetch(url)).json()).verificationModelId, row.magpie_model_id);
    assert.equal((await (await realFetch(url)).json()).completed, true);
  });
  await t.test('removed credentials or model invalidate completion', async () => {
    delete process.env.MAGPIE_GATEWAY_KEY;
    assert.equal((await (await realFetch(url)).json()).completed, false);
    process.env.MAGPIE_GATEWAY_KEY = 'test-only-secret';
    models = [];
    assert.equal((await (await realFetch(url)).json()).completed, false);
  });
});
