// Write prototypes/hero-demo/public/hero/manifest.json from what actually exists on disk.
// Entries whose files are missing are left out (hero-web falls back to placeholders).
// Usage: node scripts/write_manifest.mjs   (from assets-src/hero)
import { existsSync, readdirSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', '..', '..', 'prototypes', 'hero-demo', 'public', 'hero');
const size = (p) => (existsSync(p) ? statSync(p).size : 0);
const notesFile = join(here, '..', 'manifest-notes.json');
const notes = existsSync(notesFile) ? JSON.parse(readFileSync(notesFile, 'utf8')) : [];

const m = { version: 1, glb: {}, glbCompression: 'meshopt' };
let glbTotal = 0;
for (const k of ['card', 'shards', 'envelope']) {
  const p = join(pub, `${k}.glb`);
  if (existsSync(p)) { m.glb[k] = `/hero/${k}.glb`; glbTotal += size(p); }
}
if (m.glb.shards) m.shardCount = 24;

const seq = {};
for (const [tier, frames, width, height] of [['desktop', 120, 1280, 720], ['mobile', 60, 540, 960]]) {
  const dir = join(pub, 'frames', tier);
  if (!existsSync(dir)) continue;
  const files = readdirSync(dir);
  const bytes = {};
  const formats = [];
  for (const f of ['avif', 'webp']) {
    const list = files.filter((n) => n.endsWith(`.${f}`));
    if (list.length === frames) { formats.push(f); bytes[f] = list.reduce((s, n) => s + size(join(dir, n)), 0); }
  }
  // Where the fused hero card sits in the last frame (normalised to the frame, centred), so the
  // 2D s4-s6 can continue from it: derived from the camera lens and the card's distance (3.9825 m).
  const endCard = tier === 'desktop' ? { cx: 0.5, cy: 0.5, w: 0.482, h: 0.536 } : { cx: 0.5, cy: 0.5, w: 0.824, h: 0.290 };
  if (formats.length) seq[tier] = { frames, width, height, path: `/hero/frames/${tier}/`, pad: 4, formats, bytes, endCard };
}
if (Object.keys(seq).length) m.sequence = { covers: ['s1', 's2', 's3'], ...seq };

const posters = {};
let posterBytes = { avif: 0, webp: 0 };
for (const n of [1, 2, 3]) {
  const base = `poster-${n}`;
  const ok = ['desktop', 'mobile'].every((t) => ['avif', 'webp'].every((f) => existsSync(join(pub, 'posters', `${base}-${t}.${f}`))));
  if (!ok) continue;
  posters[base] = { desktop: `/hero/posters/${base}-desktop`, mobile: `/hero/posters/${base}-mobile`, formats: ['avif', 'webp'],
    width: { desktop: 1600, mobile: 720 }, height: { desktop: 900, mobile: 1280 } };
  for (const t of ['desktop', 'mobile']) for (const f of ['avif', 'webp']) posterBytes[f] += size(join(pub, 'posters', `${base}-${t}.${f}`));
}
if (Object.keys(posters).length) m.posters = posters;

const stills = {};
const dimsFile = join(here, '..', 'build', 'stills.json');
const dims = existsSync(dimsFile) ? JSON.parse(readFileSync(dimsFile, 'utf8')) : {};
for (const n of ['card-front', 'envelope']) {
  if (['avif', 'webp'].every((f) => existsSync(join(pub, 'stills', `${n}.${f}`)))) {
    stills[n] = { path: `/hero/stills/${n}`, width: 1200, height: dims[n]?.height ?? 0, formats: ['avif', 'webp'] };
  }
}
if (Object.keys(stills).length) m.stills = stills;

m.bytes = { glbTotal };
if (m.posters) m.bytes.posters = posterBytes;
if (m.stills) m.bytes.stills = Object.fromEntries(['avif', 'webp'].map((f) => [f, Object.keys(stills).reduce((s, n) => s + size(join(pub, 'stills', `${n}.${f}`)), 0)]));
if (notes.length) m.notes = notes;
writeFileSync(join(pub, 'manifest.json'), JSON.stringify(m, null, 2) + '\n');
console.log(JSON.stringify(m.bytes), Object.keys(m).join(','));
