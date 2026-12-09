const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const express = require('express');
const { ChatReplies, describeReplyError } = require('../dist/services/chat-replies');
const { BotOrchestrator } = require('../dist/services/orchestrator');
const { createRoutes } = require('../dist/routes');
const { DatabaseClient, BotRepository, MessageRepository } = require('@multi-agent/database');
const { runMigrations } = require('@multi-agent/database/dist/migrate');

test('reply failures expose useful reasons without leaking arbitrary exception contents', () => {
  assert.deepEqual(describeReplyError(new Error('Magpie returned HTTP 429')), { code: 'http_429', detail: 'HTTP 429' });
  assert.equal(describeReplyError(Object.assign(new Error('deadline'), { name: 'TimeoutError' })).code, 'timeout');
  assert.equal(describeReplyError(new Error('fetch failed')).code, 'connection');
  assert.equal(describeReplyError(new Error('Bot requires a model binding and Magpie gateway key')).code, 'configuration');
  assert.equal(describeReplyError(new Error('Magpie returned an empty Codex reply')).code, 'empty');
  assert.equal(describeReplyError(new Error('Claude Code exited before returning a reply (ENOENT)')).code, 'runtime');
  assert.deepEqual(describeReplyError(new Error('Bearer secret-token /private/path')), { code: 'unknown' });
});

test('persisted reply failure and retry lifecycle with PostgreSQL', { skip: process.env.CHAT_REPLIES_TEST_DB !== '1' }, async (t) => {
  // Use a disposable database; never modify the developer's conversations.
  const admin = new DatabaseClient();
  const originalDb = process.env.POSTGRES_DB;
  const databaseName = 'reply_test_' + randomUUID().replaceAll('-', '');
  await admin.query(`CREATE DATABASE "${databaseName}"`);
  process.env.POSTGRES_DB = databaseName;
  let db;
  let server;
  t.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (db) await db.close();
    if (originalDb === undefined) delete process.env.POSTGRES_DB; else process.env.POSTGRES_DB = originalDb;
    await admin.query(`DROP DATABASE "${databaseName}" WITH (FORCE)`);
    await admin.close();
  });
  await runMigrations();
  db = new DatabaseClient();
  const logger = { info() {}, warn() {}, error() {} };
  const orchestrator = new BotOrchestrator(db, { xAdd: async () => { throw Error('notification offline'); } }, logger);
  await orchestrator.initialize();
  const bot = await new BotRepository(db.getPool()).create('Test bot', undefined, 'codex');
  const channelId = bot.defaultChannel.id;
  const messages = new MessageRepository(db.getPool());
  const source = await messages.createFromPrimaryUser(channelId, 'Original question', []);
  source.attachments = await messages.addAttachments(source.id, [{ name: 'note.txt', mediaType: 'text/plain', data: Buffer.from('Context') }]);
  source.parts = [{ type: 'text', text: 'Original question' }, { type: 'attachment', index: 0 }];
  await db.query('UPDATE messages SET parts = $2 WHERE id = $1', [source.id, JSON.stringify(source.parts)]);
  let calls = 0;
  let finish;
  orchestrator.generateModelResponse = async (_bot, input, lead, depth) => {
    calls++;
    assert.equal(input.message.id, source.id);
    assert.equal(input.message.attachments[0].id, source.attachments[0].id);
    assert.deepEqual(input.message.parts, source.parts);
    assert.equal(lead, true);
    assert.equal(depth, 0);
    if (calls === 1) throw Error('Magpie returned HTTP 429');
    return new Promise((resolve) => { finish = resolve; });
  };
  const waitFor = async (check) => {
    for (let i = 0; i < 150; i++) {
      if (await check()) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw Error('Reply state did not settle');
  };
  const state = async () => (await db.query('SELECT * FROM chat_replies WHERE message_id = $1 AND bot_id = $2', [source.id, bot.id])).rows[0];
  const app = express();
  app.use(express.json());
  app.use(createRoutes(db, orchestrator, logger));
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const retry = (channel = channelId, message = source.id, botId = bot.id) => fetch(`${base}/channels/${channel}/messages/${message}/retry`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ botId, attempts: 1 })
  });
  const conversation = async () => (await fetch(`${base}/channels/${channelId}/messages?includePending=true`)).json();

  await t.test('failure is persisted and included alongside its original message', async () => {
    await orchestrator.dispatchChannelMessage(source, []);
    await waitFor(async () => (await state())?.state === 'failed');
    const data = await conversation();
    assert.equal(data.replies.length, 1);
    assert.equal(data.replies[0].messageId, source.id);
    assert.equal(data.replies[0].errorCode, 'http_429');
    assert.equal(data.replies[0].errorDetail, 'HTTP 429');
    assert.equal(data.replies[0].canRetry, true);
    assert.equal(data.messages.length, 2);
    assert.equal((await new ChatReplies(db.getPool()).list(channelId, [source.id]))[0].errorCode, 'http_429');
  });
  await t.test('invalid/cross-channel retries cannot claim another message', async () => {
    assert.equal((await retry('invalid')).status, 400);
    assert.equal((await retry(randomUUID())).status, 404);
    assert.equal((await retry(channelId, randomUUID())).status, 404);
    assert.equal((await retry(channelId, source.id, randomUUID())).status, 404);
    assert.equal((await state()).attempts, 1);
  });
  await t.test('concurrent clicks enqueue one retry with the original message and attachments', async () => {
    const responses = await Promise.all([retry(), retry()]);
    assert.deepEqual(responses.map((response) => response.status).sort(), [202, 409]);
    await waitFor(() => Boolean(finish));
    assert.equal(calls, 2);
    assert.equal((await state()).attempts, 2);
    assert.equal((await state()).error_code, null);
    finish('Successful retry');
    await waitFor(async () => (await state()).state === 'succeeded');
    const data = await conversation();
    assert.equal(data.replies.length, 0);
    assert.equal(data.messages.length, 3);
    assert.equal(data.messages.at(-1).content, 'Successful retry');
    assert.equal((await retry()).status, 409);
    assert.equal(calls, 2);
  });
  await t.test('a second failure updates the same record; read-only channels cannot retry', async () => {
    const next = await messages.createFromPrimaryUser(channelId, 'Another question', []);
    orchestrator.generateModelResponse = async () => { throw Error('fetch failed'); };
    await orchestrator.dispatchChannelMessage(next, []);
    const row = async () => (await db.query('SELECT * FROM chat_replies WHERE message_id = $1', [next.id])).rows[0];
    await waitFor(async () => (await row())?.state === 'failed');
    assert.equal((await retry(channelId, next.id)).status, 202);
    await waitFor(async () => (await row()).state === 'failed');
    assert.equal((await row()).attempts, 2);
    assert.equal((await row()).error_code, 'connection');
    // Even a fast second failure cannot let a duplicate request from the old UI run again.
    assert.equal((await retry(channelId, next.id)).status, 409);
    await db.query('UPDATE channels SET include_user = FALSE, default_bot_id = NULL WHERE id = $1', [channelId]);
    assert.equal((await retry(channelId, next.id)).status, 403);
    await db.query('UPDATE channels SET include_user = TRUE, default_bot_id = $2 WHERE id = $1', [channelId, bot.id]);
  });
  await t.test('interrupted work becomes a visible retryable failure after restart', async () => {
    const next = await messages.createFromPrimaryUser(channelId, 'Interrupted question', []);
    const replies = new ChatReplies(db.getPool());
    await replies.create(next.id, bot.id, true, 0);
    await replies.interruptPending();
    const record = (await replies.list(channelId, [next.id]))[0];
    assert.equal(record.state, 'failed');
    assert.equal(record.errorCode, 'interrupted');
    assert.ok(await replies.claimRetry(next.id, bot.id, record.attempts));
  });
  await t.test('only the newest request can retry, even when an older request fails later', async () => {
    const replies = new ChatReplies(db.getPool());
    const older = await messages.createFromPrimaryUser(channelId, 'Older request', []);
    const newer = await messages.createFromPrimaryUser(channelId, 'Newest request', []);
    await replies.create(older.id, bot.id, true, 0);
    await replies.create(newer.id, bot.id, true, 0);
    await replies.fail(newer.id, bot.id, { code: 'timeout' });
    await replies.fail(older.id, bot.id, { code: 'connection' });
    const data = await replies.list(channelId, [older.id, newer.id]);
    assert.equal(data.find((reply) => reply.messageId === older.id).canRetry, false);
    assert.equal(data.find((reply) => reply.messageId === newer.id).canRetry, true);
    assert.equal((await retry(channelId, older.id)).status, 409);
    // Restricting the visible page to the older message cannot make it retryable.
    assert.equal((await replies.list(channelId, [older.id]))[0].canRetry, false);
    await db.query(`UPDATE chat_replies SET state = 'succeeded' WHERE message_id = $1`, [newer.id]);
    assert.equal((await replies.list(channelId, [older.id]))[0].canRetry, false);
    assert.equal(await replies.claimRetry(older.id, bot.id, 1), undefined);
  });
  await t.test('a newer queued request or bot response supersedes the old failure', async () => {
    const replies = new ChatReplies(db.getPool());
    const older = await messages.createFromPrimaryUser(channelId, 'Failure', []);
    await replies.create(older.id, bot.id, true, 0);
    await replies.fail(older.id, bot.id, { code: 'timeout' });
    assert.equal((await replies.list(channelId, [older.id]))[0].canRetry, true);
    const newer = await messages.createFromPrimaryUser(channelId, 'New pending request', []);
    await replies.create(newer.id, bot.id, true, 0);
    assert.equal((await replies.list(channelId, [older.id]))[0].canRetry, false);
    assert.equal(await replies.claimRetry(older.id, bot.id, 1), undefined);
    const latest = await messages.createFromPrimaryUser(channelId, 'Another failure', []);
    await replies.create(latest.id, bot.id, true, 0);
    await replies.fail(latest.id, bot.id, { code: 'timeout' });
    await messages.create(channelId, bot.id, 'A later successful response', []);
    assert.equal((await replies.list(channelId, [latest.id]))[0].canRetry, false);
    assert.equal(await replies.claimRetry(latest.id, bot.id, 1), undefined);
  });
  await t.test('another bot or channel does not supersede this bot’s latest failure', async () => {
    const replies = new ChatReplies(db.getPool());
    const source = await messages.createFromPrimaryUser(channelId, 'This bot request', []);
    await replies.create(source.id, bot.id, true, 0);
    await replies.fail(source.id, bot.id, { code: 'timeout' });
    const secondBot = await new BotRepository(db.getPool()).create('Other bot', undefined, 'codex');
    await db.query('INSERT INTO channel_members (channel_id, bot_id) VALUES ($1, $2)', [channelId, secondBot.id]);
    const otherSource = await messages.createFromPrimaryUser(channelId, 'Other bot request', []);
    await replies.create(otherSource.id, secondBot.id, true, 0);
    await replies.fail(otherSource.id, secondBot.id, { code: 'timeout' });
    await messages.create(channelId, secondBot.id, 'Other bot response', []);
    const otherChannel = secondBot.defaultChannel.id;
    await db.query('INSERT INTO channel_members (channel_id, bot_id) VALUES ($1, $2)', [otherChannel, bot.id]);
    const outside = await messages.createFromPrimaryUser(otherChannel, 'Different channel request', []);
    await replies.create(outside.id, bot.id, true, 0);
    assert.equal((await replies.list(channelId, [source.id]))[0].canRetry, true);
    assert.ok(await replies.claimRetry(source.id, bot.id, 1));
  });
});
