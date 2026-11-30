// Hero geometry: loads hero-assets' GLBs when the manifest lists them, otherwise builds procedural placeholders
// that follow the same contract (sizes, origins, UV mapping, node names).
import {
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { hero } from '../state';
import type { Manifest } from '../manifest';

export const CARD_W = 1.6;
export const CARD_H = 1.0;
const CARD_T = 0.035;
const CARD_R = 0.09;

export type Envelope = { root: Object3D; flap: Object3D; letter: Object3D; fromGlb?: boolean };
export type HeroGeometry = { card: BufferGeometry; shards: BufferGeometry; shardCount: number; envelope: Envelope; sources: Record<string, 'glb' | 'placeholder'> };

function roundedRectShape(w: number, h: number, r: number) {
  const s = new Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Contract UVs: front u = (x + 0.8) / 1.6, v = (y + 0.5) / 1.0; back mirrored in u. */
function contractUVs(g: BufferGeometry) {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) + CARD_W / 2) / CARD_W;
    uv[i * 2] = n && n.getZ(i) < -0.5 ? 1 - u : u;
    uv[i * 2 + 1] = (p.getY(i) + CARD_H / 2) / CARD_H;
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
}

export function placeholderCard(): BufferGeometry {
  const bevel = 0.006;
  const g = new ExtrudeGeometry(roundedRectShape(CARD_W - bevel * 2, CARD_H - bevel * 2, CARD_R - bevel), {
    depth: CARD_T - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 10,
  });
  g.translate(0, 0, -(CARD_T - bevel * 2) / 2);
  g.computeVertexNormals();
  contractUVs(g);
  return g;
}

// ---------- Shards: 2D Voronoi of the card outline, seeds dense around the impact point, extruded ----------
type V2 = [number, number];
function clip(poly: V2[], a: number, b: number, c: number): V2[] {
  // keep points where a*x + b*y <= c
  const out: V2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) out.push(p);
    if (dp * dq < 0) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}
function outline(): V2[] {
  const pts = roundedRectShape(CARD_W, CARD_H, CARD_R).getPoints(6);
  const o = pts.map((p) => [p.x, p.y] as V2);
  if (o.length > 1 && o[0][0] === o[o.length - 1][0] && o[0][1] === o[o.length - 1][1]) o.pop();
  return o;
}

function mergeShards(pieces: { geo: BufferGeometry; centroid: Vector3 }[], ids?: number[]): BufferGeometry {
  let count = 0;
  const flat = pieces.map(({ geo, centroid }) => { const g = geo.index ? geo.toNonIndexed() : geo; count += g.getAttribute('position').count; return { g, centroid }; });
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), cen = new Float32Array(count * 3), sid = new Float32Array(count), uv = new Float32Array(count * 2);
  let o = 0;
  flat.forEach(({ g, centroid }, id) => {
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++, o++) {
      pos[o * 3] = p.getX(i) + centroid.x; pos[o * 3 + 1] = p.getY(i) + centroid.y; pos[o * 3 + 2] = p.getZ(i) + centroid.z;
      nor[o * 3] = n.getX(i); nor[o * 3 + 1] = n.getY(i); nor[o * 3 + 2] = n.getZ(i);
      cen[o * 3] = centroid.x; cen[o * 3 + 1] = centroid.y; cen[o * 3 + 2] = centroid.z;
      sid[o] = ids ? ids[id] : id;
      uv[o * 2] = (pos[o * 3] + CARD_W / 2) / CARD_W; uv[o * 2 + 1] = (pos[o * 3 + 1] + CARD_H / 2) / CARD_H;
    }
  });
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(pos, 3));
  out.setAttribute('normal', new BufferAttribute(nor, 3));
  out.setAttribute('aCentroid', new BufferAttribute(cen, 3));
  out.setAttribute('aShardId', new BufferAttribute(sid, 1));
  out.setAttribute('uv', new BufferAttribute(uv, 2));
  return out;
}

export function placeholderShards(n = 24): { geo: BufferGeometry; count: number } {
  let s = 20261129;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const seeds: V2[] = [];
  while (seeds.length < n) {
    let x: number, y: number;
    if (seeds.length < n * 0.55) { const r = Math.pow(rnd(), 1.6) * 0.75, a = rnd() * Math.PI * 2; x = 0.38 + Math.cos(a) * r; y = 0.12 + Math.sin(a) * r * 0.8; }
    else { x = (rnd() - 0.5) * CARD_W; y = (rnd() - 0.5) * CARD_H; }
    if (Math.abs(x) < CARD_W / 2 - 0.02 && Math.abs(y) < CARD_H / 2 - 0.02) seeds.push([x, y]);
  }
  const base = outline();
  const pieces: { geo: BufferGeometry; centroid: Vector3 }[] = [];
  seeds.forEach((si, i) => {
    let poly = base;
    seeds.forEach((sj, j) => {
      if (i === j) return;
      const a = sj[0] - si[0], b = sj[1] - si[1];
      const c = (sj[0] * sj[0] + sj[1] * sj[1] - si[0] * si[0] - si[1] * si[1]) / 2;
      poly = clip(poly, a, b, c);
    });
    if (poly.length < 3) return;
    let cx = 0, cy = 0;
    poly.forEach((p) => { cx += p[0]; cy += p[1]; });
    cx /= poly.length; cy /= poly.length;
    const shape = new Shape(poly.map(([x, y]) => new Vector2(x - cx, y - cy)));
    const g = new ExtrudeGeometry(shape, { depth: CARD_T, bevelEnabled: false });
    g.translate(0, 0, -CARD_T / 2);
    g.computeVertexNormals();
    pieces.push({ geo: g, centroid: new Vector3(cx, cy, 0) });
  });
  return { geo: mergeShards(pieces), count: pieces.length };
}

export function placeholderEnvelope(): Envelope {
  const root = new Group();
  root.name = 'Envelope';
  const bodyGeo = new ExtrudeGeometry(roundedRectShape(1.4, 0.9, 0.05), { depth: 0.02, bevelEnabled: false, curveSegments: 6 });
  bodyGeo.translate(0, 0, -0.01);
  const body = new Mesh(bodyGeo, new MeshBasicMaterial());
  body.name = 'EnvelopeBody';
  root.add(body);
  const flapShape = new Shape();
  flapShape.moveTo(-0.7, 0);
  flapShape.lineTo(0.7, 0);
  flapShape.lineTo(0, -0.56);
  flapShape.closePath();
  const flapGeo = new ExtrudeGeometry(flapShape, { depth: 0.008, bevelEnabled: false });
  const flap = new Mesh(flapGeo, new MeshBasicMaterial());
  flap.name = 'Flap';
  flap.position.set(0, 0.45, 0.012);
  root.add(flap);
  const letter = new Mesh(new PlaneGeometry(1.3, 0.82), new MeshBasicMaterial());
  letter.name = 'Letter';
  letter.position.set(0, 0, 0.004);
  root.add(letter);
  return { root, flap, letter };
}

function firstMesh(o: Object3D | undefined): Mesh | null {
  let found: Mesh | null = null;
  o?.traverse((c) => { if (!found && (c as Mesh).isMesh) found = c as Mesh; });
  return found;
}

export async function loadHeroGeometry(manifest: Manifest | null): Promise<HeroGeometry> {
  const sources: HeroGeometry['sources'] = { card: 'placeholder', shards: 'placeholder', envelope: 'placeholder' };
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const load = async (url?: string) => {
    if (!url) return null;
    try { return await loader.loadAsync(url); } catch (e) { console.warn('[hero] GLB failed, using placeholder', url, e); return null; }
  };
  const [cardG, shardG, envG] = await Promise.all([load(manifest?.glb?.card), load(manifest?.glb?.shards), load(manifest?.glb?.envelope)]);

  let card: BufferGeometry = placeholderCard();
  const cm = cardG ? (cardG.scene.getObjectByName('Card') as Mesh | undefined) ?? firstMesh(cardG.scene) : null;
  if (cm?.geometry) { card = cm.geometry.clone(); cm.updateWorldMatrix(true, false); card.applyMatrix4(cm.matrixWorld); if (!card.getAttribute('normal')) card.computeVertexNormals(); sources.card = 'glb'; }

  let shards = placeholderShards(24);
  if (shardG) {
    // Each Shard_NN node may hold several primitives (child meshes); group them by the shard node.
    shardG.scene.updateMatrixWorld(true);
    const byNode = new Map<Object3D, BufferGeometry[]>();
    shardG.scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      let node: Object3D | null = m;
      let shardNode: Object3D | null = null;
      while (node && node !== shardG.scene) { if (/^Shard_\d+/i.test(node.name)) shardNode = node; node = node.parent; }
      if (!shardNode) return;
      const g = m.geometry.clone();
      const rel = new Matrix4().copy(shardNode.matrixWorld).invert().multiply(m.matrixWorld);
      g.applyMatrix4(rel);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      byNode.set(shardNode, [...(byNode.get(shardNode) ?? []), g]);
    });
    const pieces: { geo: BufferGeometry; centroid: Vector3 }[] = [];
    [...byNode.entries()].sort((a, b) => a[0].name.localeCompare(b[0].name)).forEach(([node, geos]) => {
      geos.forEach((geo) => pieces.push({ geo, centroid: node.getWorldPosition(new Vector3()), id: pieces.length } as never));
    });
    // primitives of one shard share an id
    const ids: number[] = [];
    let id = -1;
    [...byNode.entries()].sort((a, b) => a[0].name.localeCompare(b[0].name)).forEach(([, geos]) => { id++; geos.forEach(() => ids.push(id)); });
    if (byNode.size >= 8) { shards = { geo: mergeShards(pieces, ids), count: byNode.size }; sources.shards = 'glb'; }
  }

  let envelope = placeholderEnvelope();
  if (envG) {
    const root = envG.scene.getObjectByName('Envelope');
    const flap = envG.scene.getObjectByName('Flap');
    const letter = envG.scene.getObjectByName('Letter');
    if (root && flap && letter) { envelope = { root, flap, letter, fromGlb: true }; sources.envelope = 'glb'; }
  }
  hero.assets.glb = Object.entries(sources).filter(([, v]) => v === 'glb').map(([k]) => k);
  hero.assets.placeholders = Object.entries(sources).filter(([, v]) => v === 'placeholder').map(([k]) => k);
  return { card, shards: shards.geo, shardCount: shards.count, envelope, sources };
}
