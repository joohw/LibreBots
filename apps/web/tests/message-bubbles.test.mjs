import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const directory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), '.bubbles-'));
after(() => rm(directory, { recursive: true, force: true }));
const output = join(directory, 'component.mjs');
await build({ entryPoints: [fileURLToPath(new URL('../src/components/MessageBubbles.tsx', import.meta.url))],
  outfile: output, bundle: true, packages: 'external', platform: 'node', format: 'esm', jsx: 'automatic' });
const { splitMessageBubbles, MessageBubbles } = await import(pathToFileURL(output).href);
const image = { id: 'image', name: 'private-filename.png', mediaType: 'image/png', size: 100 };
const secondImage = { ...image, id: 'second' };
const file = { id: 'file', name: 'notes.txt', mediaType: 'text/plain', size: 10 };

test('ordered text, images and files become separate bubbles without losing their sequence', () => {
  const result = splitMessageBubbles({ content: 'fallback', attachments: [image, secondImage, file], parts: [
    { type: 'text', text: 'Before' }, { type: 'attachment', index: 0 },
    { type: 'attachment', index: 1 }, { type: 'text', text: 'After' }, { type: 'attachment', index: 2 }
  ] }, {}, 'Unknown');
  assert.deepEqual(result.map((part) => part.type === 'text' ? part.text : part.file.id), ['Before', 'image', 'second', 'After', 'file']);
});

test('legacy attachments, empty captions and incomplete parts do not lose files or create empty bubbles', () => {
  assert.deepEqual(splitMessageBubbles({ content: '  ', attachments: [image, secondImage] }, {}, 'Unknown'),
    [{ type: 'file', file: image }, { type: 'file', file: secondImage }]);
  assert.deepEqual(splitMessageBubbles({ content: '', attachments: [image, file], parts: [
    { type: 'attachment', index: 9 }, { type: 'attachment', index: 0 }, { type: 'attachment', index: 0 }
  ] }, {}, 'Unknown'), [{ type: 'file', file: image }, { type: 'file', file }]);
});

test('image previews have their own bubble and hide filenames while retaining file download names', () => {
  const html = renderToStaticMarkup(createElement(MessageBubbles, {
    message: { content: 'Caption', attachments: [image] }, channelId: 'channel', mentions: {}, unknownBot: 'Unknown',
    labels: { preview: 'View image', close: 'Close', download: 'Download', unavailable: 'Unavailable' }
  }));
  assert.match(html, /Caption/);
  assert.match(html, /class="message-content message-content-image"/);
  assert.match(html, /aria-label="View image"/);
  assert.ok(!html.includes(image.name));
  assert.equal((html.match(/class="message-content(?: message-content-image)?"/g) ?? []).length, 2);
});
