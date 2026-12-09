const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createRoutes } = require('../dist/routes');
const { BotOrchestrator } = require('../dist/services/orchestrator');
const codex = require('../dist/services/runtimes/codex');
const channelMcp = require('../dist/services/channel-mcp');

const botId = '8b412c2a-4c74-4e90-a6c9-688c38425ac0';
const modelId = 'ad51af33-4756-40a0-aaf1-95a82bce2181';
const missingId = '4532da11-58ed-4639-a893-e1980d734b24';

test('bot model endpoint validates and persists a selection', async (t) => {
  let bot = { id: botId, name: 'Bot', runtime_type: 'codex', model_binding_id: null };
  let writes = 0;
  const pool = {
    async query(sql, params) {
      if (sql.startsWith('SELECT * FROM bots')) return { rows: params[0] === botId ? [bot] : [] };
      if (sql.startsWith('SELECT * FROM model_bindings')) return { rows: params[0] === modelId ? [{ id: modelId }] : [] };
      if (sql.startsWith('UPDATE bots SET model_binding_id')) {
        writes++;
        bot = { ...bot, model_binding_id: params[1] };
        return { rows: [bot] };
      }
      throw Error(`Unexpected query: ${sql}`);
    }
  };
  const app = express();
  app.use(express.json());
  app.use(createRoutes({ getPool: () => pool }, {}, {}));
  app.use((error, _req, res, _next) => res.status(500).json({ error: error.message }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/bots`;
  const update = (id = botId, body = { modelBindingId: modelId }) => fetch(`${base}/${id}/model`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });

  await t.test('invalid IDs and payloads cannot write', async () => {
    assert.equal((await update('invalid')).status, 400);
    assert.equal((await update(botId, {})).status, 400);
    assert.equal((await update(botId, { modelBindingId: 'invalid' })).status, 400);
    assert.equal((await update(botId, { modelBindingId: null })).status, 400);
    assert.equal((await update(botId, { modelBindingId: modelId, runtimeType: 'pi' })).status, 400);
    assert.equal(writes, 0);
  });
  await t.test('missing bot or model cannot write', async () => {
    assert.equal((await update(missingId)).status, 404);
    assert.equal((await update(botId, { modelBindingId: missingId })).status, 404);
    assert.equal(writes, 0);
  });
  await t.test('unsupported runtimes cannot write', async () => {
    for (const runtime of ['echo', 'pi']) {
      bot.runtime_type = runtime;
      assert.equal((await update()).status, 400);
    }
    assert.equal(writes, 0);
  });
  await t.test('all model runtimes persist and return the selection', async () => {
    for (const runtime of ['codex', 'claude_code', 'opencode']) {
      bot.runtime_type = runtime;
      const response = await update();
      assert.equal(response.status, 200);
      assert.equal((await response.json()).modelBindingId, modelId);
      const saved = await (await fetch(`${base}/${botId}`)).json();
      assert.equal(saved.modelBindingId, modelId);
      assert.equal(saved.runtimeType, runtime);
    }
    assert.equal(writes, 3);
  });
});

test('a turn queued before a model change generates with the latest binding', async (t) => {
  const originalKey = process.env.MAGPIE_GATEWAY_KEY;
  process.env.MAGPIE_GATEWAY_KEY = 'test-key';
  t.after(() => {
    if (originalKey === undefined) delete process.env.MAGPIE_GATEWAY_KEY;
    else process.env.MAGPIE_GATEWAY_KEY = originalKey;
  });
  const staleBot = { id: botId, name: 'Bot', runtimeType: 'codex', modelBindingId: missingId };
  const currentBot = { ...staleBot, modelBindingId: modelId };
  const binding = { id: modelId, name: 'New model', magpieModelId: 'test/new' };
  const orchestrator = new BotOrchestrator({ getPool: () => ({}) }, {}, {});
  orchestrator.botRepository = { findById: async () => currentBot };
  orchestrator.modelBindingRepository = { findById: async (id) => {
    assert.equal(id, modelId);
    return binding;
  } };
  orchestrator.channelRepository = { findById: async () => ({ name: 'Channel' }), isMember: async () => true };
  t.mock.method(channelMcp, 'withChannelMcp', async (_tools, run) => run('test-mcp'));
  t.mock.method(codex, 'generateCodexReply', async (selected) => {
    assert.equal(selected, binding);
    return 'New model reply';
  });
  assert.equal(await orchestrator.generateModelResponse(staleBot, {
    source: 'scheduled', run: { channelId: 'channel', prompt: 'Hello' }
  }, false, 0), 'New model reply');
});
