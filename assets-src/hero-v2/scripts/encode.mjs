// Encode the expression atlas (WebP + AVIF beside the PNG in export/) and the look-dev renders
// (1600 px WebP previews in docs/design/hero-v2/lookdev/). Writes build/encode.json for the manifest.
// Usage: node scripts/encode.mjs   (from assets-src/hero-v2)
import sharp from 'sharp';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const v2 = join(here, '..');
const exp = join(v2, 'export');
const docs = join(v2, '..', '..', 'docs', 'design', 'hero-v2', 'lookdev');
mkdirSync(docs, { recursive: true });
const out = { atlas: {}, previews: {} };

// Atlas: glyph art with straight alpha. WebP lossless (exact edges); AVIF 4:4:4 near-lossless.
const png = join(exp, 'expressions.png');
await sharp(png).webp({ lossless: true, effort: 6 }).toFile(join(exp, 'expressions.webp'));
await sharp(png).avif({ quality: 82, effort: 7, chromaSubsampling: '4:4:4' }).toFile(join(exp, 'expressions.avif'));
for (const ext of ['png', 'webp', 'avif']) out.atlas[ext] = statSync(join(exp, `expressions.${ext}`)).size;

// Atlas preview for Sayandip: cells stretched to the visor's true aspect (1.548:1) over indigo.
const big = await sharp(png).resize(1587, 512, { fit: 'fill' }).toBuffer();
await sharp({ create: { width: 1600, height: 540, channels: 3, background: '#161240' } })
  .composite([{ input: big, left: 6, top: 14 }]).webp({ quality: 88 }).toFile(join(docs, 'expressions-preview.webp'));

const shots = { closeup: '1-anxious-closeup', stareyes: '2-star-eyes', crowd: '3-crowd' };
for (const [shot, name] of Object.entries(shots)) {
  const src = join(v2, 'renders', 'lookdev', `${shot}.png`);
  if (!existsSync(src)) { console.log(`${shot}: no render yet, skipped`); continue; }
  const file = join(docs, `${name}.webp`);
  await sharp(src).resize(1600).webp({ quality: 86, effort: 6 }).toFile(file);
  out.previews[shot] = { file: `docs/design/hero-v2/lookdev/${name}.webp`, bytes: statSync(file).size };
}
writeFileSync(join(v2, 'build', 'encode.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
