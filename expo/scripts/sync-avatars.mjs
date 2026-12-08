import { readFile, writeFile } from 'node:fs/promises';

const presets = Array.from({ length: 12 }, (_, index) => index + 1);
const artwork = await Promise.all(presets.map(async (id) => {
  const url = new URL(`../../apps/web/src/assets/bot-avatars/${id}.svg`, import.meta.url);
  const svg = await readFile(url, 'utf8');
  const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1];
  const body = svg.match(/<path d="([^"]+)" fill="#fff"/)?.[1];
  const color = svg.match(/<rect [^>]*fill="([^"]+)"/)?.[1];
  const transform = svg.match(/class="bot-motion"><g transform="([^"]+)"/)?.[1];
  const eyes = [...svg.matchAll(/<g transform="([^"]+)"><path class="bot-eye" d="([^"]+)"/g)]
    .map(([, transform, path]) => ({ transform, path }));
  if (!viewBox || !body || !color || !transform || !eyes.length) {
    throw new Error(`Could not read avatar preset ${id}`);
  }
  return { viewBox, body, color, transform, eyes };
}));

await writeFile(new URL('../src/avatar-artwork.json', import.meta.url), JSON.stringify(artwork, null, 2) + '\n');
