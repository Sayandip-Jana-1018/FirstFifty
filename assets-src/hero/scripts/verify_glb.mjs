// Check the published GLBs against prototypes/hero-demo/ASSET-CONTRACT.md.
// Usage: node scripts/verify_glb.mjs   (from assets-src/hero). Exits non-zero on a failure.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/core';
import { MeshoptDecoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, '..', '..', '..', 'prototypes', 'hero-demo', 'public', 'hero');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failures++; };
const r3 = (v) => v.map((x) => Math.round(x * 1000) / 1000);
const tris = (mesh) => mesh.listPrimitives().reduce((n, p) => n + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);
const meshBounds = (mesh) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of mesh.listPrimitives()) {
    const a = p.getAttribute('POSITION'); const lo = a.getMin([]), hi = a.getMax([]);
    for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], lo[k]); max[k] = Math.max(max[k], hi[k]); }
  }
  return { min, max };
};
const hasUV = (mesh) => mesh.listPrimitives().every((p) => !!p.getAttribute('TEXCOORD_0'));

// Signed volume of a node's mesh in node-local space.
function volume(mesh) {
  let v = 0;
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION'); const idx = p.getIndices();
    const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
    for (let i = 0; i < idx.getCount(); i += 3) {
      pos.getElement(idx.getScalar(i), a); pos.getElement(idx.getScalar(i + 1), b); pos.getElement(idx.getScalar(i + 2), c);
      v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
  }
  return v;
}

const report = {};
{ // card
  const doc = await io.read(join(pub, 'card.glb'));
  const nodes = doc.getRoot().listNodes();
  const card = nodes.find((n) => n.getName() === 'Card');
  check(nodes.length === 1 && !!card, `card.glb: one node "Card" (${nodes.map((n) => n.getName())})`);
  const b = getBounds(doc.getRoot().listScenes()[0]);
  check(Math.abs(b.max[0] - 0.8) < 1e-3 && Math.abs(b.max[1] - 0.5) < 1e-3 && Math.abs(b.max[2] - 0.0175) < 1e-3, `card bounds ${r3(b.min)} .. ${r3(b.max)}`);
  check(r3(card.getTranslation()).every((x) => x === 0), 'card transforms applied');
  const t = tris(card.getMesh());
  check(t < 2000, `card triangles ${t} < 2000`);
  check(hasUV(card.getMesh()), 'card has TEXCOORD_0');
  { // contract UVs: front u=(x+0.8)/1.6, v=y+0.5; back mirrored in u
    const prim = card.getMesh().listPrimitives()[0];
    const P = prim.getAttribute('POSITION'), U = prim.getAttribute('TEXCOORD_0');
    let worst = 0; const a = [0, 0, 0], uv = [0, 0];
    for (let i = 0; i < P.getCount(); i++) {
      P.getElement(i, a); U.getElement(i, uv);
      if (Math.abs(Math.abs(a[2]) - 0.0175) > 1e-4) continue;
      const u = (a[0] + 0.8) / 1.6;
      worst = Math.max(worst, Math.abs(uv[0] - (a[2] > 0 ? u : 1 - u)), Math.abs(uv[1] - (a[1] + 0.5)));
    }
    check(worst < 2e-3, `card front/back UVs follow the contract mapping (max error ${worst.toFixed(4)})`);
  }
  report.card = { tris: t, volume: volume(card.getMesh()) };
}
{ // shards
  const doc = await io.read(join(pub, 'shards.glb'));
  const nodes = doc.getRoot().listNodes();
  const names = nodes.map((n) => n.getName());
  const ok = nodes.length >= 20 && nodes.length <= 28 && names.every((n, i) => n === `Shard_${String(i).padStart(2, '0')}`);
  check(ok, `shards.glb: ${nodes.length} nodes Shard_00..Shard_${String(nodes.length - 1).padStart(2, '0')}`);
  check(nodes.every((n) => !n.getParentNode()), 'shards have no parent transforms');
  const b = getBounds(doc.getRoot().listScenes()[0]);
  check(Math.abs(b.max[0] - 0.8) < 1e-3 && Math.abs(b.min[1] + 0.5) < 1e-3, `assembled shard bounds ${r3(b.min)} .. ${r3(b.max)}`);
  let t = 0, vol = 0, maxLocalOffset = 0;
  for (const n of nodes) {
    t += tris(n.getMesh()); vol += volume(n.getMesh());
    // the centroid is the origin of the local vertices: their mean should sit near 0
    const lb = meshBounds(n.getMesh());
    maxLocalOffset = Math.max(maxLocalOffset, ...[0, 1, 2].map((k) => Math.abs((lb.min[k] + lb.max[k]) / 2)));
  }
  check(t < 8000, `shard triangles ${t} < 8000`);
  check(Math.abs(vol - report.card.volume) / report.card.volume < 1e-3, `shard volumes sum to the card volume (${vol.toFixed(6)} vs ${report.card.volume.toFixed(6)})`);
  check(maxLocalOffset < 0.2, `vertices are local to each centroid (max bbox-centre offset ${maxLocalOffset.toFixed(3)})`);
  check(nodes.every((n) => hasUV(n.getMesh())), 'every shard has TEXCOORD_0');
  report.shards = { count: nodes.length, tris: t };
}
{ // envelope
  const doc = await io.read(join(pub, 'envelope.glb'));
  const env = doc.getRoot().listNodes().find((n) => n.getName() === 'Envelope');
  const kids = env ? env.listChildren().map((n) => n.getName()).sort() : [];
  check(!!env && kids.join() === 'Flap,Letter', `envelope.glb: Envelope with children ${kids}`);
  const flap = env.listChildren().find((n) => n.getName() === 'Flap');
  check(r3(flap.getTranslation()).join() === '0,0.45,0', `Flap origin on the hinge line ${r3(flap.getTranslation())}`);
  const b = meshBounds(env.getMesh());
  check(Math.abs(b.max[0] - 0.7) < 2e-3 && Math.abs(b.max[1] - 0.45) < 2e-3, `envelope body bounds ${r3(b.min)} .. ${r3(b.max)}`);
  const t = tris(env.getMesh()) + env.listChildren().reduce((s, n) => s + tris(n.getMesh()), 0);
  check(t < 5000, `envelope triangles ${t} < 5000`);
  report.envelope = { tris: t };
}
const sizes = Object.fromEntries(['card', 'shards', 'envelope'].map((n) => [n, statSync(join(pub, `${n}.glb`)).size]));
sizes.total = sizes.card + sizes.shards + sizes.envelope;
check(sizes.total < 300 * 1024, `GLBs combined ${sizes.total} bytes < 300 KB`);
console.log(JSON.stringify({ ...report, sizes }));
process.exit(failures ? 1 : 0);
