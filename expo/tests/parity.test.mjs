import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

async function sourceModule(path) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
}
const { createApi } = await sourceModule('../src/api.ts');
const { fitImage } = await sourceModule('../src/image-size.ts');
const { splitMessageBubbles } = await sourceModule('../../packages/shared/src/message-bubbles.ts');

test('native model selection binds only unbound models and preserves retry attempt identity', async (t) => {
  const calls = [];
  const previous = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options, body: options.body ? JSON.parse(options.body) : undefined });
    return { ok: true, json: async () => ({ id: 'new-binding' }) };
  };
  t.after(() => { globalThis.fetch = previous; });
  const api = createApi(new URL('https://example.test/path'));
  assert.equal(await api.resolveModel({ id: 'old', bindingId: 'existing', magpieModelId: 'gpt', name: 'GPT' }), 'existing');
  assert.equal(calls.length, 0);
  assert.equal(await api.resolveModel({ id: 'new', magpieModelId: 'provider/gpt', name: 'GPT' }), 'new-binding');
  assert.equal(calls[0].url, 'https://example.test/api/setup/connections/model');
  assert.deepEqual(calls[0].body, { modelId: 'provider/gpt' });
  await api.updateBotModel('bot', 'new-binding');
  assert.equal(calls[1].options.method, 'PATCH');
  assert.deepEqual(calls[1].body, { modelBindingId: 'new-binding' });
  await api.retryReply('channel', { messageId: 'source', botId: 'bot', attempts: 3 });
  assert.equal(calls[2].url, 'https://example.test/api/channels/channel/messages/source/retry');
  assert.deepEqual(calls[2].body, { botId: 'bot', attempts: 3 });
  await api.signInCallback('id/with slash', 'callback');
  assert.ok(calls[3].url.includes('id%2Fwith%20slash'));
  assert.equal(api.desktopViewer('zh-CN'), 'https://example.test/api/desktop/viewer?lang=zh-CN');
});

test('native API errors retain server error codes for translated failures and retry conflicts', async (t) => {
  const previous = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 409, json: async () => ({ error: 'chat.retryConflict' }) });
  t.after(() => { globalThis.fetch = previous; });
  const api = createApi(new URL('http://localhost:3000'));
  await assert.rejects(api.retryReply('channel', { messageId: 'source', botId: 'bot', attempts: 1 }), { message: 'chat.retryConflict' });
});

test('landscape, portrait, long and small images keep their aspect ratio within the viewport', () => {
  for (const [width, height] of [[1440, 900], [900, 1440], [500, 9000], [9000, 200], [24, 24]]) {
    const size = fitImage(width, height, 300, 420);
    assert.ok(size.width <= 300 && size.height <= 420);
    assert.ok(size.width <= width && size.height <= height);
    assert.ok(Math.abs(size.width / size.height - width / height) < 0.00001);
  }
});

test('Web and Expo use the same ordered message split, including mentions and unreferenced attachments', () => {
  const image = { id: 'image', name: 'screen.png', mediaType: 'image/png' };
  const file = { id: 'file', name: 'note.txt', mediaType: 'text/plain' };
  const result = splitMessageBubbles({ content: 'fallback', attachments: [image, file], parts: [
    { type: 'text', text: 'Before ' }, { type: 'mention', id: 'everyone' }, { type: 'attachment', index: 0 }, { type: 'text', text: 'After' }
  ] }, { everyone: 'All Bots' }, 'Unknown');
  assert.deepEqual(result, [{ type: 'text', text: 'Before @everyone' }, { type: 'file', file: image }, { type: 'text', text: 'After' }, { type: 'file', file }]);
});
