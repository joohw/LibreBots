import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname } from 'node:path';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const directory = await mkdtemp(join(dirname(fileURLToPath(import.meta.url)), '.markdown-'));
after(() => rm(directory, { recursive: true, force: true }));
const output = join(directory, 'component.mjs');
await build({ entryPoints: [fileURLToPath(new URL('../src/components/MessageMarkdown.tsx', import.meta.url))],
  outfile: output, bundle: true, packages: 'external', platform: 'node', format: 'esm', jsx: 'automatic' });
const { MessageMarkdown } = await import(pathToFileURL(output).href);
const botId = 'f383d8c0-25bd-4b2a-990d-a82ec538f539';
const render = (content) => renderToStaticMarkup(createElement(MessageMarkdown, {
  mentions: { [botId]: '小肥鱼', everyone: '所有人' }
}, content));

test('renders bold text, nested lists and ordered list start numbers', () => {
  const html = render('**重点**\n\n- 第一项\n  - 子项\n\n3. 第三项\n4. 第四项');
  assert.match(html, /<strong>重点<\/strong>/);
  assert.match(html, /<ul>[\s\S]*<li>第一项[\s\S]*<ul>[\s\S]*子项/);
  assert.match(html, /<ol start="3">/);
});

test('renders GFM table inside a keyboard accessible scrolling container', () => {
  const html = render('| 模型 | 状态 |\n| :--- | ---: |\n| **A** | 可用 |');
  assert.match(html, /class="message-table-scroll" tabindex="0"><table>/);
  assert.match(html, /<th style="text-align:left">模型/);
  assert.match(html, /<td style="text-align:right">可用/);
  assert.match(html, /<strong>A<\/strong>/);
});

test('mentions remain styled inside bold text and table cells while code stays literal', () => {
  const html = render(`**@${botId}**\n\n| 成员 |\n| --- |\n| @everyone |\n\n\`@${botId}\``);
  assert.match(html, /<strong><span class="chat-mention">@小肥鱼<\/span><\/strong>/);
  assert.match(html, /<td><span class="chat-mention">@所有人<\/span><\/td>/);
  assert.ok(html.includes(`<code>@${botId}</code>`));
});

test('renders multiline code without parsing its contents as markdown', () => {
  const html = render('```js\nconst bold = "**literal**";\nconsole.log(bold);\n```');
  assert.match(html, /<pre><code class="language-js">/);
  assert.ok(html.includes('**literal**'));
  assert.ok(!html.includes('<strong>'));
});

test('does not execute raw HTML or unsafe link URLs', () => {
  const html = render('<script>alert(1)</script>\n\n[bad](javascript:alert%281%29)\n\n[docs](https://example.com)');
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('href="javascript:'));
  assert.match(html, /href="https:\/\/example.com" target="_blank" rel="noopener noreferrer"/);
});
