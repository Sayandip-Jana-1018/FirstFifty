// Contact sheet of rendered frames: node scripts/contact_sheet.mjs <dir> <out.png> [cols=4] [tileWidth=320] [step=1]
import sharp from 'sharp';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const [dir, out, colsArg = '4', tileArg = '320', stepArg = '1'] = process.argv.slice(2);
const cols = Number(colsArg), tw = Number(tileArg), step = Number(stepArg);
const files = readdirSync(dir).filter((f) => /\.(png|webp|avif)$/.test(f)).sort().filter((_, i) => i % step === 0);
const meta = await sharp(join(dir, files[0])).metadata();
const th = Math.round((tw * meta.height) / meta.width);
const rows = Math.ceil(files.length / cols);
const tiles = await Promise.all(files.map(async (f, i) => {
  const label = Buffer.from(`<svg width="${tw}" height="${th}"><rect x="0" y="0" width="${12 + f.length * 7}" height="18" fill="#000" opacity="0.6"/><text x="5" y="13" font-family="monospace" font-size="12" fill="#fff">${f}</text></svg>`);
  const input = await sharp(join(dir, f)).resize(tw, th).composite([{ input: label }]).png().toBuffer();
  return { input, left: (i % cols) * (tw + 4), top: Math.floor(i / cols) * (th + 4) };
}));
await sharp({ create: { width: cols * (tw + 4) - 4, height: rows * (th + 4) - 4, channels: 3, background: '#202020' } })
  .composite(tiles).png().toFile(out);
console.log(out, files.length, 'tiles');
