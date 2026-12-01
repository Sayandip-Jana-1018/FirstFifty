// Write export/manifest.json from build/applicant-meta.json (Blender), build/verify.json and build/encode.json.
// Usage: node scripts/write_manifest.mjs   (from assets-src/hero-v2, after build_applicant, optimize, verify, encode)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const v2 = join(here, '..');
const read = (f) => JSON.parse(readFileSync(join(v2, 'build', f), 'utf8'));
const meta = read('applicant-meta.json');
const { failures, report } = read('verify.json');
const enc = read('encode.json');
if (failures) throw new Error('verify.json has failures: run verify_glb.mjs first');

const ORDER = ['anxious', 'refreshing', 'slumped', 'shocked', 'wonder', 'joy', 'star-eyes', 'cheering'];
const manifest = {
  asset: 'the Applicant (hero v2 cast)',
  generated: new Date().toISOString().slice(0, 10),
  source: 'assets-src/hero-v2/applicants.blend + scripts/ (procedural, all ours; see assets/LICENSES.md)',
  space: 'glTF metres: +Y up, faces +Z, origin at the feet, transforms applied. The character\'s left is +X; the phone is in the right hand (-X).',
  files: {
    lod0: { file: 'applicant.glb', bytes: report.applicant.bytes, triangles: report.applicant.triangles, vertices: report.applicant.vertices, budget: 1500 },
    lod1: { file: 'applicant-lod1.glb', bytes: report['applicant-lod1'].bytes, triangles: report['applicant-lod1'].triangles, vertices: report['applicant-lod1'].vertices, budget: 500 },
    atlas: { png: 'expressions.png', webp: 'expressions.webp', avif: 'expressions.avif', bytes: enc.atlas },
  },
  bounds: report.applicant.bounds,
  crowd: { desktop: 300, mobile: 80, drawCalls: 'one per LOD (single primitive, single material)' },
  attributes: {
    POSITION: 'float32 (not quantised, so mesh.geometry needs no node transform)',
    NORMAL: 'int16 normalised (KHR_mesh_quantization)',
    TEXCOORD_0: 'uint16 normalised. Display surfaces span exactly 0-1 over their own panel, v growing upwards: visor face (part 5, mask 1) and phone screen (part 4, mask 1). Shells: front planar projection u = 0.5 + x/0.8, v = y/1.7 (handy for gradients).',
    TEXCOORD_1: 'float32. x = part id (0 body, 1 head, 2 left arm, 3 right arm, 4 phone, 5 visor); y = display mask (1 on the visor face and the phone screen, else 0).',
  },
  parts: [
    { id: 0, name: 'body', pivot: 'root', note: 'torso and both legs (flat soles at y = 0)' },
    { id: 1, name: 'head', pivot: 'neck' },
    { id: 2, name: 'armL', pivot: 'shoulderL' },
    { id: 3, name: 'armR', pivot: 'shoulderR' },
    { id: 4, name: 'phone', pivot: 'wristR', parent: 'armR' },
    { id: 5, name: 'visor', pivot: 'neck', parent: 'head', note: 'rim (mask 0) + display face (mask 1)' },
  ],
  pivots: meta.pivots,
  visor: meta.visor,
  phoneScreen: meta.phoneScreen,
  triangles: meta.triangles,
  atlas: {
    size: [1024, 512], columns: 4, rows: 2, cell: 256, order: ORDER,
    index: Object.fromEntries(ORDER.map((n, i) => [n, i])),
    alpha: 'straight (unpremultiplied), transparent background; white emissive glyphs with a baked soft halo, coloured accents (sweat drop, blush, gold stars, confetti)',
    sampling: 'col = i % 4, row = floor(i / 4); uvAtlas = ((col + uv0.x) / 4, (1 - row + uv0.y) / 2) with the texture uploaded flipY = true (three.js TextureLoader default).',
    faceAspect: +(meta.visor.faceSizeM[0] / meta.visor.faceSizeM[1]).toFixed(3),
    note: 'Cells are square but drawn in visor metres, so glyphs look right on the 1.55:1 face. Readable at a 40 px tall face.',
  },
  poses: meta.poses,
  vertexShader: [
    'Rotations are unit quaternions [x, y, z, w] in model space; slerp from identity by a weight (0-1) per instance to animate.',
    'phone (4): p = q.phone * (p - wristR) + wristR, then the armR rotation below (the phone rides on the right arm).',
    'armR (3) and phone (4): p = q.armR * (p - shoulderR) + shoulderR.   armL (2): p = q.armL * (p - shoulderL) + shoulderL.',
    'head (1) and visor (5): p = q.head * (p - neck) + neck.',
    'all parts, last: squash s about the feet (x, z) /= sqrt(s), y *= s; then p = q.root * p; then y += lift.',
    'Rotate normals by the same quaternions. Idle sway = small q.root about Z; refresh nod = head about +X (positive = nod down); flinch, slump, cheer and phoneUp are in poses; a jump = lift with squash 0.9 at take-off and 1.05 in the air; the stadium wave = cheer weight driven by sin(phase - x * k).',
    'Suggested per-instance attributes: tint (vec3), expression index (float, can cross-fade two cells), pose weights, phase, lift.',
  ],
  chapter4Wave: {
    approved: 'Sayandip, 1 Dec 2026: figures shift to the brand teal as the chapter-4 wave passes them.',
    brandHue: '#3BE8C4 (provisional; read it from the design-token CSS variable, never hard-code)',
    recipe: [
      'w = smoothstep(front - 0.6, front + 0.2, instanceX + 0.35 * instanceZ)   // front sweeps across the crowd with scroll; the 0.35 slant matches the look-dev crowd',
      'tint = mix(instanceTint, brandTeal, w * 0.85)   // in linear colour; keep 15 % of the instance tint so the crowd stays varied',
      'rimGlow *= 1.0 + 0.4 * w;   expression: cross-fade anxious/refreshing -> wonder (w > 0.3) -> star-eyes / cheering (w > 0.7), per-instance random pick',
      'pose: cheer weight = w with a per-instance delay (hash(id) * 0.15) so the wave ripples; lift = 0.18 * max(0, sin(phase)) * w for the stadium jump',
      'phone screen: mix its emissive colour towards brandTeal by w (the verified job arriving)',
    ],
  },
  notes: [
    'Both GLBs require EXT_meshopt_compression and KHR_mesh_quantization. drei useGLTF decodes meshopt by default; with a bare GLTFLoader call setMeshoptDecoder(MeshoptDecoder) from three/examples/jsm/libs/meshopt_decoder.module.js.',
    'UV convention follows v1: UV0 v grows upwards (the exporter\'s V flip is undone in optimize_glb.mjs, on TEXCOORD_1 too). Load the atlas with TextureLoader (flipY = true); a texture created by GLTFLoader (flipY = false) would read upside down.',
    'One mesh, one primitive, one material ("Applicant", plain glass with KHR_materials_transmission + ior, a placeholder): the web replaces it with the instanced Applicant shader that branches on TEXCOORD_1 (frosted tinted glass shell with a rim glow, black-glass visor sampling the atlas where mask = 1, emissive phone screen where part = 4 and mask = 1).',
    'Switch LOD0 -> LOD1 by screen height (about 90 px tall on screen) or for mobile; both share pivots, poses, part ids and UV conventions.',
    'The phone is 1.5x life size on purpose (0.158 x 0.292 x 0.027 m) so it reads in the crowd; it clears the head and torso in every pose (checked in Blender).',
    'Look-dev reference for the shader: applicants.blend material AP_LookDev (Object.color = tint, alpha = inner-glow multiplier; pass_index = expression).',
  ],
};
writeFileSync(join(v2, 'export', 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log('manifest written', JSON.stringify(manifest.files));
