const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const net = require('node:net');
const express = require('express');
const WebSocket = require('ws');
const { createDesktopStream } = require('../dist/services/desktop-stream');
const { WorkspaceAccess } = require('../dist/services/workspace-access');
const { computerInput } = require('../dist/services/workspace-computer');
const { codexToolResult } = require('../dist/services/runtimes/codex');
const { generateCodexReply } = require('../dist/services/runtimes/codex');
const { withChannelMcp } = require('../dist/services/channel-mcp');

test('a complete Codex MCP round supplies screenshots after all parallel tool results', async (t) => {
  const image = 'iVBORw0KGgo=';
  let rounds = 0;
  const app = express(); app.use(express.json());
  app.post('/v1/chat/completions', (req, res) => {
    rounds++;
    if (rounds === 1) return res.json({ choices: [{ message: { role: 'assistant', tool_calls: [
      { id: 'screen', type: 'function', function: { name: 'computer', arguments: '{"action":"screenshot"}' } },
      { id: 'bots', type: 'function', function: { name: 'list_bots', arguments: '{}' } }
    ] } }] });
    const messages = req.body.messages;
    assert.equal(messages[3].role, 'tool'); assert.equal(messages[3].tool_call_id, 'screen');
    assert.equal(messages[4].role, 'tool'); assert.equal(messages[4].tool_call_id, 'bots');
    assert.equal(messages[5].role, 'user');
    assert.equal(messages[5].content[1].image_url.url, `data:image/png;base64,${image}`);
    res.json({ choices: [{ message: { role: 'assistant', content: 'Desktop visible' } }] });
  });
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const gateway = `http://127.0.0.1:${server.address().port}`;
  const previous = process.env.MAGPIE_GATEWAY_URL;
  process.env.MAGPIE_GATEWAY_URL = gateway;
  t.after(() => { if (previous === undefined) delete process.env.MAGPIE_GATEWAY_URL; else process.env.MAGPIE_GATEWAY_URL = previous; server.closeAllConnections(); server.close(); });
  const result = await withChannelMcp({ useComputer: async () => image, listBots: async () => [] },
    (url) => generateCodexReply({ magpieGatewayUrl: gateway, magpieModelId: 'test' }, 'test-key', 'persona', 'view desktop', url),
    () => () => {});
  assert.equal(result, 'Desktop visible'); assert.equal(rounds, 2);
});

test('Codex receives desktop screenshots as image parts rather than base64 tool text', () => {
  const result = codexToolResult({ content: [{ type: 'image', mimeType: 'image/png', data: 'c2NyZWVu' }] });
  assert.deepEqual(result.images, ['data:image/png;base64,c2NyZWVu']);
  assert.equal(result.text.includes('c2NyZWVu'), false);
  assert.deepEqual(codexToolResult({ isError: true, content: [{ type: 'text', text: 'busy' }] }).images, []);
  assert.match(codexToolResult({ content: [{ type: 'text', text: 'done' }] }).text, /done/);
});

test('user control excludes in-flight and new Agent operations, and releases on errors', async () => {
  const access = new WorkspaceAccess();
  let finish;
  const operation = access.run(() => new Promise((resolve) => { finish = resolve; }));
  assert.throws(() => access.acquire('viewer'), /desktop.busy/);
  finish(); await operation;
  access.acquire('viewer');
  assert.throws(() => access.acquire('other'), /desktop.busy/);
  await assert.rejects(access.run(async () => 'should not run'), /user is controlling/);
  access.release('other');
  assert.equal(access.controlled, true);
  access.release('viewer');
  await assert.rejects(access.run(async () => { throw new Error('failed'); }), /failed/);
  access.acquire('next');
  access.release('next');
});

test('computer actions reject shell syntax, extra fields, and out-of-screen coordinates', () => {
  for (const action of [
    { action: 'click', x: 1440, y: 0 }, { action: 'click', x: 2 },
    { action: 'key', key: '--shell;rm' }, { action: 'type', text: 'ok', command: 'bad' },
    { action: 'scroll', direction: 'up', amount: 999 }, { action: 'shell' },
  ]) assert.equal(computerInput.safeParse(action).success, false);
  assert.equal(computerInput.safeParse({ action: 'key', key: 'ctrl+alt+Delete' }).success, true);
});

test('stream tickets, server-side read-only routing, exclusive control and disconnect cleanup', async (t) => {
  const sockets = new Set();
  const clients = new Set();
  async function target(label) {
    const server = net.createServer((socket) => {
      sockets.add(socket); socket.on('close', () => sockets.delete(socket));
      socket.write(label); socket.on('data', (data) => socket.write(data));
    });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    return server;
  }
  const view = await target('VIEW');
  const control = await target('CONTROL');
  const access = new WorkspaceAccess();
  const desktop = createDesktopStream({ host: '127.0.0.1', viewPort: view.address().port,
    controlPort: control.address().port, access });
  const app = express(); app.use(express.json()); app.use('/api/desktop', desktop.router);
  const server = app.listen(0, '127.0.0.1'); desktop.attach(server); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const viewer = await fetch(base + '/api/desktop/viewer?lang=zh-CN');
  assert.equal(viewer.status, 200);
  const html = await viewer.text();
  assert.match(html, /取得控制权/);
  assert.match(html, /\.\/client\/core\/rfb\.js/);
  assert.match(html, /visibilitychange/);
  assert.equal((await fetch(base + '/api/desktop/viewer', { headers: { Origin: 'https://external.example', 'Sec-Fetch-Site': 'cross-site' } })).status, 200);
  const clientModule = await fetch(base + '/api/desktop/client/core/rfb.js');
  assert.equal(clientModule.status, 200);
  assert.match(await clientModule.text(), /class RFB/);
  const headers = { 'Content-Type': 'application/json', Origin: base };
  const ticket = (control) => fetch(base + '/api/desktop/sessions', { method: 'POST', headers, body: JSON.stringify({ control }) });
  function ws(path, origin = base) {
    const client = new WebSocket(base.replace('http:', 'ws:') + path, { origin });
    clients.add(client); client.on('error', () => {}); return client;
  }
  async function refused(path, origin = base) {
    return new Promise((resolve, reject) => {
      const client = ws(path, origin);
      client.on('unexpected-response', (request, response) => { response.resume(); request.destroy(); resolve(response.statusCode); });
      client.on('open', () => { client.terminate(); reject(new Error('Expected refusal')); });
    });
  }
  t.after(async () => {
    for (const client of clients) client.terminate();
    desktop.close();
    for (const socket of sockets) socket.destroy();
    server.closeAllConnections();
    await Promise.all([server, view, control].map((item) => new Promise((resolve) => item.close(resolve))));
  });

  const foreign = await fetch(base + '/api/desktop/sessions', { method: 'POST',
    headers: { ...headers, Origin: 'https://foreign.example' }, body: JSON.stringify({ control: true }) });
  assert.equal(foreign.status, 403);
  const invalid = await fetch(base + '/api/desktop/sessions', { method: 'POST', headers, body: '{}' });
  assert.equal(invalid.status, 400);
  assert.equal(await refused('/api/desktop/stream?ticket=missing'), 403);
  const stolen = await (await ticket(false)).json();
  assert.equal(await refused(stolen.path, 'https://foreign.example'), 403);

  const viewerTicket = await (await ticket(false)).json();
  const viewerSocket = ws(viewerTicket.path);
  assert.equal((await once(viewerSocket, 'message'))[0].toString(), 'VIEW');
  assert.equal(access.controlled, false);
  assert.equal(await refused(viewerTicket.path), 403);

  const controlTicket = await (await ticket(true)).json();
  const controller = ws(controlTicket.path);
  assert.equal((await once(controller, 'message'))[0].toString(), 'CONTROL');
  assert.equal(access.controlled, true);
  assert.equal((await ticket(true)).status, 409);
  assert.equal((await ticket(false)).status, 201);
  await assert.rejects(access.run(async () => {}), /user is controlling/);
  const echoed = once(controller, 'message'); controller.send(Buffer.from('input'));
  assert.equal((await echoed)[0].toString(), 'input');
  controller.close(); await once(controller, 'close');
  // The peer close event can precede server-side cleanup by one event-loop turn.
  for (let i = 0; i < 50 && access.controlled; i++) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(access.controlled, false);
  assert.equal(await access.run(async () => 'resumed'), 'resumed');

  // A ticket minted while idle must still be checked when it is consumed.
  const raced = await (await ticket(true)).json();
  let finish;
  const work = access.run(() => new Promise((resolve) => { finish = resolve; }));
  assert.equal(await refused(raced.path), 409);
  finish(); await work;
});
