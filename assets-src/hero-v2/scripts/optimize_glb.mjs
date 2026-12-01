// Optimise the raw Applicant GLBs from build/ into export/ (adapted from v1 assets-src/hero/scripts/optimize_glb.mjs).
//
// POSITION stays float32: gltf-transform's position quantisation folds a dequantisation transform into the
// node, and the web takes `mesh.geometry` straight into an InstancedMesh, which would drop that transform.
// NORMAL and TEXCOORD_0 are quantised (KHR_mesh_quantization); TEXCOORD_1 (part id 0-5, display mask) stays
// float so the ids are exact integers. Everything is then compressed with EXT_meshopt_compression.
// Usage: node scripts/optimize_glb.mjs   (from assets-src/hero-v2)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const build = join(here, '..', 'build');
const out = join(here, '..', 'export');
mkdirSync(out, { recursive: true });

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const sizes = {};
for (const name of ['applicant', 'applicant-lod1']) {
  const doc = await io.read(join(build, `${name}.glb`));
  doc.getRoot().getAsset().generator = 'FirstFifty hero-v2 Applicant (Blender 5.3 + gltf-transform 4.5.1)';
  // Blender's exporter writes v_gltf = 1 - v_blender on every UV map. Flip back once per accessor so
  // UV0 grows upwards on the display panels and TEXCOORD_1.y is the literal 0/1 display mask.
  const flipped = new Set();
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const sem of ['TEXCOORD_0', 'TEXCOORD_1']) {
        const uv = prim.getAttribute(sem);
        if (!uv || flipped.has(uv)) continue;
        flipped.add(uv);
        const e = [0, 0];
        for (let i = 0; i < uv.getCount(); i++) { uv.getElement(i, e); e[1] = 1 - e[1]; uv.setElement(i, e); }
      }
    }
  }
  await doc.transform(
    dedup(),
    weld(),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ pattern: /^(NORMAL|TEXCOORD_0)$/, quantizeNormal: 10, quantizeTexcoord: 14 }),
    prune({ keepAttributes: true }),
  );
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = join(out, `${name}.glb`);
  await io.write(file, doc);
  sizes[name] = statSync(file).size;
}
console.log(JSON.stringify(sizes));
