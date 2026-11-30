// Encode renders/ PNGs into prototypes/hero-demo/public/hero/ as AVIF + WebP, tuned to the budgets.
//
//   node scripts/encode.mjs [desktop|mobile|posters|stills|all]   (from assets-src/hero)
//
// Frames and posters get a black-level lift so pure black maps exactly to ink-950 #05060A
// (AgX crushes the world colour to 0; the page background is #05060A, so the canvas must match).
// Quality is calibrated per set on a sample of frames with a bisection on the AVIF/WebP quality,
// then every file is encoded at that quality. Budgets (ASSET-CONTRACT.md / brief):
//   desktop frames ~3 MB AVIF total, mobile frames ~1.2 MB AVIF total, each poster < 150 KB AVIF.
import sharp from 'sharp';
import { mkdirSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const renders = join(here, '..', 'renders');
const pub = join(here, '..', '..', '..', 'prototypes', 'hero-demo', 'public', 'hero');
const INK = [5, 6, 10];
const lift = (img) => img.linear(INK.map((c) => 1 - c / 255), INK);

const SETS = {
  desktop: { src: join(renders, 'desktop'), out: join(pub, 'frames', 'desktop'), avifBudget: 3.0e6, webpBudget: 4.2e6, count: 120, lift: true },
  mobile: { src: join(renders, 'mobile'), out: join(pub, 'frames', 'mobile'), avifBudget: 1.2e6, webpBudget: 1.7e6, count: 60, lift: true },
  posters: { src: join(renders, 'posters'), out: join(pub, 'posters'), avifPerFile: 140e3, webpPerFile: 200e3, lift: true },
  stills: { src: join(renders, 'stills'), out: join(pub, 'stills'), avifPerFile: 140e3, webpPerFile: 220e3, lift: false },
};

async function encodeOne(file, fmt, q, doLift) {
  let img = sharp(file);
  if (doLift) img = lift(img.removeAlpha());
  if (fmt === 'avif') return img.avif({ quality: q, effort: 6, chromaSubsampling: '4:2:0' }).toBuffer();
  return img.webp({ quality: q, effort: 6, smartSubsample: true, alphaQuality: 90 }).toBuffer();
}

// Largest quality whose sample mean size fits the per-file target.
async function calibrate(files, fmt, perFile, doLift) {
  let lo = 20, hi = fmt === 'avif' ? 80 : 90, best = lo;
  while (lo <= hi) {
    const q = Math.floor((lo + hi) / 2);
    const sizes = await Promise.all(files.map((f) => encodeOne(f, fmt, q, doLift).then((b) => b.length)));
    const mean = sizes.reduce((a, b) => a + b, 0) / sizes.length;
    if (mean <= perFile) { best = q; lo = q + 1; } else { hi = q - 1; }
  }
  return best;
}

async function runSet(name) {
  const s = SETS[name];
  if (!existsSync(s.src)) { console.log(`${name}: no renders, skipped`); return null; }
  const files = readdirSync(s.src).filter((f) => f.endsWith('.png')).sort();
  if (s.count && files.length !== s.count) throw new Error(`${name}: expected ${s.count} PNGs, found ${files.length}`);
  mkdirSync(s.out, { recursive: true });
  const report = { files: files.length, quality: {}, bytes: { avif: 0, webp: 0 }, largest: { avif: 0, webp: 0 } };
  for (const fmt of ['avif', 'webp']) {
    let q;
    if (s.count) {
      const sample = files.filter((_, i) => i % 8 === 3).map((f) => join(s.src, f));
      const budget = fmt === 'avif' ? s.avifBudget : s.webpBudget;
      q = await calibrate(sample, fmt, (budget / s.count) * 0.97, s.lift);
    }
    for (const f of files) {
      const per = fmt === 'avif' ? s.avifPerFile : s.webpPerFile;
      const fq = q ?? (await calibrate([join(s.src, f)], fmt, per, s.lift));
      const buf = await encodeOne(join(s.src, f), fmt, fq, s.lift);
      writeFileSync(join(s.out, f.replace(/\.png$/, `.${fmt}`)), buf);
      report.bytes[fmt] += buf.length;
      report.largest[fmt] = Math.max(report.largest[fmt], buf.length);
      report.quality[fmt] = q ?? Object.assign(report.quality[fmt] || {}, { [f]: fq });
    }
  }
  console.log(name, JSON.stringify(report));
  return report;
}

const which = process.argv[2] || 'all';
const out = {};
for (const name of which === 'all' ? Object.keys(SETS) : [which]) out[name] = await runSet(name);
const logFile = join(here, '..', 'build', `encode-${which}.json`);
mkdirSync(dirname(logFile), { recursive: true });
writeFileSync(logFile, JSON.stringify(out, null, 1));
