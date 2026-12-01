// Gzip sizes of the built JS, grouped by when it loads. Writes evidence/bundle.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const manifest = JSON.parse(readFileSync(join(dist, '.vite', 'manifest.json'), 'utf8'));
const gz = (file) => gzipSync(readFileSync(join(dist, file)), { level: 9 }).length;
const raw = (file) => readFileSync(join(dist, file)).length;

// Static closure of a chunk (the files that load together with it).
function closure(key, seen = new Set()) {
  if (seen.has(key)) return seen;
  seen.add(key);
  for (const imp of manifest[key].imports ?? []) closure(imp, seen);
  return seen;
}
const files = (keys) => [...keys].map((k) => manifest[k].file).filter((f) => f.endsWith('.js'));
const sum = (list) => list.reduce((a, f) => a + gz(f), 0);

const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry);
const entry = closure(entryKey);
const find = (needle) => Object.keys(manifest).find((k) => k.includes(needle));
const bootKey = find('enhance/boot');
const highKey = find('high/HighStage');
const midKey = find('mid/stage2d');
const lowKey = find('low/low');
const timelineKey = find('enhance/timeline');

const boot = closure(bootKey);
const minus = (a, b) => new Set([...a].filter((k) => !b.has(k)));
const afterLoad = minus(boot, entry);
const timeline = timelineKey ? minus(closure(timelineKey), new Set([...entry, ...boot])) : new Set();
const high = highKey ? minus(closure(highKey), new Set([...entry, ...boot])) : new Set();
const mid = midKey ? minus(closure(midKey), new Set([...entry, ...boot, ...timeline])) : new Set();
const low = lowKey ? minus(closure(lowKey), new Set([...entry, ...boot])) : new Set();
const css = (manifest[entryKey].css ?? []).map((f) => ({ file: f, gzip: gz(f) }));

const report = {
  generatedAt: new Date().toISOString(),
  method: 'gzip -9 of each built JS file (dist/), grouped by Vite manifest import closure',
  budgets: { initialJsGzipKB: 250, threeDChunkGzipKB: 350 },
  renderPath: { files: files(entry), gzipBytes: sum(files(entry)), note: 'module script in index.html; does nothing until load + idle' },
  enhanceAfterLoad: { files: files(afterLoad), gzipBytes: sum(files(afterLoad)), note: 'React, tier controller, pause control, debug overlay (dynamic import after load + idle)' },
  timeline: { files: files(timeline), gzipBytes: sum(files(timeline)), note: 'GSAP + ScrollTrigger + SplitText + Lenis (high and mid tiers)' },
  threeD: { files: files(high), gzipBytes: sum(files(high)), rawBytes: files(high).reduce((a, f) => a + raw(f), 0), note: 'three + R3F + drei MeshTransmissionMaterial + scene (high tier only)' },
  mid: { files: files(mid), gzipBytes: sum(files(mid)) },
  low: { files: files(low), gzipBytes: sum(files(low)) },
  css,
};
report.initialJsGzipBytes = report.renderPath.gzipBytes + report.enhanceAfterLoad.gzipBytes + report.timeline.gzipBytes;
report.pass = { initialJs: report.initialJsGzipBytes < 250 * 1024, threeD: report.threeD.gzipBytes < 350 * 1024 };
mkdirSync(join(root, 'evidence'), { recursive: true });
writeFileSync(join(root, 'evidence', 'bundle.json'), JSON.stringify(report, null, 2));
const kb = (b) => (b / 1024).toFixed(1) + ' KB';
console.log(`[bundle] render path ${kb(report.renderPath.gzipBytes)} | enhance ${kb(report.enhanceAfterLoad.gzipBytes)} | timeline ${kb(report.timeline.gzipBytes)} | initial total ${kb(report.initialJsGzipBytes)} | 3D ${kb(report.threeD.gzipBytes)} | mid ${kb(report.mid.gzipBytes)} | low ${kb(report.low.gzipBytes)}`);
