// Optimise the raw GLBs from build/ into prototypes/hero-demo/public/hero/ with meshopt.
//
// POSITION stays float32 on purpose: gltf-transform's position quantisation folds
// a dequantisation transform into node transforms, which would break the contract
// "each shard node's translation is its centroid". Normals and UVs are quantised
// (KHR_mesh_quantization), then everything is compressed with EXT_meshopt_compression.
// Usage: node scripts/optimize_glb.mjs   (from assets-src/hero)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const build = join(here, '..', 'build');
const out = join(here, '..', '..', '..', 'prototypes', 'hero-demo', 'public', 'hero');
mkdirSync(out, { recursive: true });

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const sizes = {};
for (const name of ['card', 'shards', 'envelope']) {
  const doc = await io.read(join(build, `${name}.glb`));
  doc.getRoot().getAsset().generator = 'FirstFifty hero-assets (Blender 5.3 + gltf-transform 4.5.1)';
  // Blender's exporter writes v_gltf = 1 - v_blender. The contract defines UV0 literally
  // as v = (y + 0.5) / 1.0 (v grows upwards), so flip V back once per accessor.
  const flipped = new Set();
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const uv = prim.getAttribute('TEXCOORD_0');
      if (!uv || flipped.has(uv)) continue;
      flipped.add(uv);
      const e = [0, 0];
      for (let i = 0; i < uv.getCount(); i++) { uv.getElement(i, e); e[1] = 1 - e[1]; uv.setElement(i, e); }
    }
  }
  await doc.transform(
    dedup(),
    weld(),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ pattern: /^(NORMAL|TEXCOORD_\d+)$/, quantizeNormal: 10, quantizeTexcoord: 14 }),
    prune({ keepAttributes: true }),
  );
  // Quantised NORMAL/TEXCOORD need KHR_mesh_quantization declared.
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = join(out, `${name}.glb`);
  await io.write(file, doc);
  sizes[name] = statSync(file).size;
}
sizes.total = sizes.card + sizes.shards + sizes.envelope;
console.log(JSON.stringify(sizes));
