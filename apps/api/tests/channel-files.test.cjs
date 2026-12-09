const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { once } = require('node:events');
const express = require('express');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { withChannelMcp, channelToolNames } = require('../dist/services/channel-mcp');
const { readWorkspaceFiles } = require('../dist/services/workspace-files');
const { BotOrchestrator } = require('../dist/services/orchestrator');
const { DatabaseClient, BotRepository, MessageRepository, ModelBindingRepository } = require('@multi-agent/database');
const { runMigrations } = require('@multi-agent/database/dist/migrate');
const { createRoutes } = require('../dist/routes');

test('all runtimes discover file sending and invalid calls cannot invoke the action', async () => {
  assert.ok(channelToolNames.includes('send_channel_files'));
  let calls = 0;
  await withChannelMcp({ sendFiles: async (paths, content) => {
    calls++;
    assert.deepEqual(paths, ['/workspace/chart.png']);
    assert.equal(content, '图表');
    return { messageId: 'saved' };
  } }, async (url) => {
    const client = new Client({ name: 'test', version: '1' });
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(url)));
      for (const args of [{ paths: [] }, { paths: ['x'], recipientBotId: 'other' }, { paths: Array(7).fill('x') }]) {
        assert.equal((await client.callTool({ name: 'send_channel_files', arguments: args })).isError, true);
      }
      const sent = await client.callTool({ name: 'send_channel_files', arguments: {
        paths: ['/workspace/chart.png'], content: '图表'
      } });
      assert.equal(sent.isError, undefined);
      assert.equal(JSON.parse(sent.content[0].text).messageId, 'saved');
    } finally { await client.close(); }
  }, () => () => {});
  assert.equal(calls, 1);
});

test('AI sends real workspace files through MCP, persists attachments, and serves images after the turn', {
  skip: process.env.CHANNEL_FILES_TEST_DB !== '1'
}, async (t) => {
  const admin = new DatabaseClient();
  const savedEnv = Object.fromEntries(['POSTGRES_DB', 'MAGPIE_GATEWAY_URL', 'MAGPIE_GATEWAY_KEY'].map((key) => [key, process.env[key]]));
  const databaseName = 'files_test_' + randomUUID().replaceAll('-', '');
  const directory = '/workspace/.files-test-' + randomUUID();
  const image = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5ZkAAAAASUVORK5CYII=';
  let db, modelServer, apiServer;
  await admin.query(`CREATE DATABASE "${databaseName}"`);
  process.env.POSTGRES_DB = databaseName;
  t.after(async () => {
    for (const server of [modelServer, apiServer]) if (server) { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); }
    if (db) await db.close();
    for (const [key, value] of Object.entries(savedEnv)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
    await admin.query(`DROP DATABASE "${databaseName}" WITH (FORCE)`);
    await admin.close();
    execFileSync('docker', ['exec', 'multi-agent-workspace', 'python3', '-c', 'import shutil,sys; shutil.rmtree(sys.argv[1])', directory]);
  });
  execFileSync('docker', ['exec', 'multi-agent-workspace', 'python3', '-c', `
import os,sys,base64
root=sys.argv[1]
os.mkdir(root)
open(root+'/chart.png','wb').write(base64.b64decode(sys.argv[2]))
open(root+'/note.txt','w').write('File from AI')
open(root+'/empty','w').close()
open(root+'/large','wb').truncate(6*1024*1024+1)
os.symlink('/etc/hosts',root+'/outside')
os.mkfifo(root+'/pipe')
`, directory, image]);
  for (const path of ['/etc/hosts', '../../etc/hosts', directory + '/outside', directory + '/empty', directory + '/large', directory + '/pipe', directory + '/missing']) {
    await assert.rejects(readWorkspaceFiles([path]), /Could not read files/);
  }
  const model = express(); model.use(express.json());
  let rounds = 0;
  model.post('/v1/chat/completions', (req, res) => {
    rounds++;
    assert.ok(req.body.tools.some((tool) => tool.function.name === 'send_channel_files'));
    if (rounds === 1) return res.json({ choices: [{ message: { role: 'assistant', tool_calls: [{
      id: 'send-files', type: 'function', function: { name: 'send_channel_files', arguments: JSON.stringify({
        paths: [directory + '/chart.png', directory + '/note.txt'], content: '图表和说明'
      }) }
    }] } }] });
    const toolResult = JSON.parse(req.body.messages.at(-1).content);
    assert.notEqual(toolResult.isError, true, JSON.stringify(toolResult));
    const result = JSON.parse(toolResult.content[0].text);
    assert.equal(result.attachments.length, 2);
    assert.match(result.attachments[0].url, /^\/api\/channels\/.+\/attachments\//);
    res.json({ choices: [{ message: { role: 'assistant', content: '文件已发送。' } }] });
  });
  modelServer = model.listen(0, '127.0.0.1'); await once(modelServer, 'listening');
  process.env.MAGPIE_GATEWAY_URL = `http://127.0.0.1:${modelServer.address().port}`;
  process.env.MAGPIE_GATEWAY_KEY = 'test-key';
  await runMigrations();
  db = new DatabaseClient();
  const bot = await new BotRepository(db.getPool()).create('File sender', undefined, 'codex');
  const binding = await new ModelBindingRepository(db.getPool()).create('Files test', 'test-model', process.env.MAGPIE_GATEWAY_URL);
  await db.query('UPDATE bots SET model_binding_id = $2 WHERE id = $1', [bot.id, binding.id]);
  const channelId = bot.defaultChannel.id;
  const messages = new MessageRepository(db.getPool());
  const source = await messages.createFromPrimaryUser(channelId, '发我图片和文件', []);
  const logger = { info() {}, warn() {}, error() {} };
  // A notification outage must not undo the send or make the tool report failure.
  const orchestrator = new BotOrchestrator(db, { xAdd: async () => { throw Error('offline'); } }, logger);
  assert.equal(await orchestrator.generateModelResponse(bot, { source: 'chat', message: source }, true, 0), '文件已发送。');
  const posted = (await messages.findByChannel(channelId)).find((message) => message.authorBotId === bot.id && message.attachments.length);
  assert.equal(posted.content, '图表和说明');
  assert.deepEqual(posted.attachments.map((file) => file.mediaType), ['image/png', 'application/octet-stream']);
  assert.deepEqual(posted.mentions, []);
  assert.equal((await messages.readChannelHistory(channelId, bot.id, 10)).at(-1).attachments.length, 2);
  const api = express(); api.use(express.json()); api.use(createRoutes(db, orchestrator, logger));
  apiServer = api.listen(0, '127.0.0.1'); await once(apiServer, 'listening');
  const response = await fetch(`http://127.0.0.1:${apiServer.address().port}/channels/${channelId}/attachments/${posted.attachments[0].id}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(Buffer.from(await response.arrayBuffer()).toString('base64'), image);
});
