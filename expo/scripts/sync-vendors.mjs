import { readFile, writeFile } from 'node:fs/promises';
const root = new URL('../../apps/web/src/assets/runtime-icons/', import.meta.url);
const icons = {};
for (const name of ['claude', 'gemini', 'openai', 'openrouter', 'volcengine', 'opencode', 'codex']) {
  icons[name] = await readFile(new URL(`${name}.svg`, root), 'utf8');
}
await writeFile(new URL('../src/vendor-artwork.json', import.meta.url), JSON.stringify(icons) + '\n');
