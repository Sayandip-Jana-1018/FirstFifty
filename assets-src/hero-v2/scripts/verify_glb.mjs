// Check export/applicant*.glb against the Applicant contract. Exits non-zero on a failure and writes
// build/verify.json for the manifest. Usage: node scripts/verify_glb.mjs   (from assets-src/hero-v2)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const exp = join(here, '..', 'export');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failures++; };
const near = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps;
const report = {};

for (const [name, maxTris] of [['applicant', 1500], ['applicant-lod1', 500]]) {
  const file = join(exp, `${name}.glb`);
  const doc = await io.read(file);
  const root = doc.getRoot();
  const used = root.listExtensionsUsed().map((e) => e.extensionName);
  const req = root.listExtensionsRequired().map((e) => e.extensionName);
  check(req.includes('EXT_meshopt_compression') && req.includes('KHR_mesh_quantization'), `${name}: meshopt + quantization required (${used.join(', ')})`);
  const meshes = root.listMeshes();
  const prims = meshes.flatMap((m) => m.listPrimitives());
  check(meshes.length === 1 && prims.length === 1, `${name}: one mesh, one primitive (one draw call per crowd)`);
  const node = root.listNodes().find((n) => n.getMesh());
  const [t, r, s] = [node.getTranslation(), node.getRotation(), node.getScale()];
  check(t.every((v) => near(v, 0)) && near(r[3], 1) && s.every((v) => near(v, 1)), `${name}: node transform is identity`);
  const p = prims[0];
  const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv0 = p.getAttribute('TEXCOORD_0'), uv1 = p.getAttribute('TEXCOORD_1');
  check(!!(pos && nor && uv0 && uv1), `${name}: POSITION, NORMAL, TEXCOORD_0, TEXCOORD_1 present`);
  const tris = p.getIndices().getCount() / 3;
  check(tris <= maxTris, `${name}: ${tris} triangles <= ${maxTris}`);
  const lo = pos.getMin([]), hi = pos.getMax([]);
  check(near(lo[1], 0, 2e-3), `${name}: feet at y = 0 (min y ${lo[1].toFixed(4)})`);
  check(hi[1] > 1.66 && hi[1] < 1.74, `${name}: height ${hi[1].toFixed(3)} m (about 1.7)`);
  check(Math.abs(lo[0] + hi[0]) < 0.08, `${name}: centred in x (${lo[0].toFixed(3)} .. ${hi[0].toFixed(3)})`);
  // per part stats
  const n = pos.getCount();
  const parts = {}; const a = [0, 0, 0], b = [0, 0], c = [0, 0], nn = [0, 0, 0];
  let badId = 0, badMask = 0, badNormal = 0;
  for (let i = 0; i < n; i++) {
    pos.getElement(i, a); uv0.getElement(i, b); uv1.getElement(i, c); nor.getElement(i, nn);
    const id = c[0];
    if (Math.abs(id - Math.round(id)) > 1e-4 || id < 0 || id > 5) badId++;
    if (!(near(c[1], 0, 1e-4) || near(c[1], 1, 1e-4))) badMask++;
    if (Math.abs(Math.hypot(...nn) - 1) > 0.02) badNormal++;
    const k = `${Math.round(id)}:${Math.round(c[1])}`;
    const q = (parts[k] ??= { n: 0, sum: [0, 0, 0], uvMin: [1, 1], uvMax: [0, 0] });
    q.n++; for (let j = 0; j < 3; j++) q.sum[j] += a[j];
    for (let j = 0; j < 2; j++) { q.uvMin[j] = Math.min(q.uvMin[j], b[j]); q.uvMax[j] = Math.max(q.uvMax[j], b[j]); }
  }
  check(badId === 0, `${name}: TEXCOORD_1.x part ids are integers 0-5`);
  check(badMask === 0, `${name}: TEXCOORD_1.y display mask is 0 or 1`);
  check(badNormal === 0, `${name}: normals are unit length`);
  const ids = new Set(Object.keys(parts).map((k) => +k.split(':')[0]));
  check([0, 1, 2, 3, 4, 5].every((i) => ids.has(i)), `${name}: all six parts present`);
  const cen = (k) => parts[k].sum.map((v) => v / parts[k].n);
  const cover = (k) => parts[k] && parts[k].uvMin.every((v) => near(v, 0, 2e-3)) && parts[k].uvMax.every((v) => near(v, 1, 2e-3));
  check(cover('5:1'), `${name}: visor face UV0 spans 0-1 (${JSON.stringify(parts['5:1']?.uvMin)} .. ${JSON.stringify(parts['5:1']?.uvMax)})`);
  check(cover('4:1'), `${name}: phone screen UV0 spans 0-1`);
  check(cen('5:1')[2] > 0.25, `${name}: visor faces +Z (centroid z ${cen('5:1')[2].toFixed(3)})`);
  check(cen('4:0')[0] < -0.08, `${name}: phone in the right hand (-X, centroid x ${cen('4:0')[0].toFixed(3)})`);
  check(cen('2:0')[0] > 0.2 && cen('3:0')[0] < -0.15, `${name}: left arm at +X, right arm at -X`);
  report[name] = { bytes: statSync(file).size, triangles: tris, vertices: n, bounds: { min: lo.map((v) => +v.toFixed(4)), max: hi.map((v) => +v.toFixed(4)) }, extensions: used };
}
writeFileSync(join(here, '..', 'build', 'verify.json'), JSON.stringify({ failures, report }, null, 1));
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);
