"use client";

import { use, useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BackSide,
  BufferGeometry,
  Color,
  FrontSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  ShaderMaterial,
  Vector2,
  type Texture,
} from "three";
import { brand } from "@firstfifty/brand";
import { S } from "../../engine/beats";
import { rng } from "../../engine/math";
import type { SceneProps } from "../../engine/slots";
import { loadGeometry, loadTexture } from "../shared/assets";
import { displayRgb, FOG, HASH, QUAT } from "../shared/glsl";
import { rigGlsl } from "./rig";

/**
 * The crowd of Applicants: one instanced draw per LOD (near figures LOD0, the rest LOD1), plus an
 * optional mirrored LOD1 pass for the glass floor. All motion is in the vertex shader: idle sway,
 * the refresh cycle (phone up, nod), flinch at each stamp, the slump, and part 2's stadium wave.
 * Faces come from the expression atlas.
 */

const VERT = /* glsl */ `
${QUAT}
${HASH}
${rigGlsl()}
attribute vec2 uv1;
attribute vec4 aPlace;
attribute vec3 aTint;
attribute vec4 aSeed;
uniform float uTime;
uniform float uNod;
uniform float uFlinchAt;
uniform float uSlump;
uniform float uMirror;
uniform float uWave;
uniform float uWaveOn;
varying vec3 vN;
varying vec3 vW;
varying vec3 vTint;
varying vec2 vUv;
varying float vPart;
varying float vMask;
varying float vFace;
varying float vScreen;
varying float vLocalY;
varying float vWave;

void main() {
  float part = floor(uv1.x + 0.5);
  float tt = uTime * aSeed.y + aSeed.x;

  // The refresh cycle: raise the phone, nod at it (pull to refresh), lower it, worry.
  float cyc = fract(uTime * 0.085 * aSeed.y + aSeed.z);
  float up = smoothstep(0.02, 0.14, cyc) * (1.0 - smoothstep(0.52, 0.66, cyc)) * uNod;
  float nod = up * smoothstep(-0.1, 1.0, sin(tt * 5.2));

  float since = uTime - uFlinchAt - aSeed.w * 0.22;
  float flinch = since > 0.0 ? smoothstep(0.0, 0.07, since) * exp(-since * 2.4) : 0.0;
  float slump = clamp(uSlump * 1.5 - aSeed.z * 0.5, 0.0, 1.0);
  up *= 1.0 - slump * 0.85;

  // Part 2's wave (manifest chapter4Wave): a front sweeping along x + 0.35 z.
  float w = uWaveOn * smoothstep(uWave - 3.0, uWave + 1.0, aPlace.x + 0.35 * aPlace.y);
  float cheer = clamp(w * 1.3 - hash11(aSeed.x * 7.13) * 0.3, 0.0, 1.0);
  float lift = 0.18 * max(0.0, sin(tt * 3.1)) * cheer;
  up *= 1.0 - cheer;
  slump *= 1.0 - w;
  flinch *= 1.0 - w;

  vec4 qHead = qmul(qw(REF_HEAD, nod), qw(UP_HEAD, up));
  qHead = qmul(qHead, qw(FL_HEAD, flinch));
  qHead = qmul(qHead, qw(SL_HEAD, slump));
  qHead = qmul(qHead, qw(CH_HEAD, cheer));
  qHead = qmul(qaxis(vec3(0.0, 1.0, 0.0), sin(tt * 0.55) * 0.18 * (1.0 - up) * (1.0 - slump)), qHead);
  vec4 qArmL = qmul(qw(UP_ARML, up), qmul(qw(FL_ARML, flinch), qmul(qw(SL_ARML, slump), qw(CH_ARML, cheer))));
  vec4 qArmR = qmul(qw(REF_ARMR, nod), qmul(qw(UP_ARMR, up), qmul(qw(FL_ARMR, flinch), qmul(qw(SL_ARMR, slump), qw(CH_ARMR, cheer)))));
  vec4 qPhone = qmul(qw(UP_PHONE, up), qw(CH_PHONE, cheer));
  vec4 qRoot = qmul(qaxis(vec3(0.0, 0.0, 1.0), sin(tt * 1.1) * 0.03), qmul(qw(FL_ROOT, flinch), qw(SL_ROOT, slump)));
  float squash = mix(1.0, 0.97, flinch) * mix(1.0, 0.95, slump) * mix(1.0, 1.03, cheer) * (1.0 + sin(tt * 2.0) * 0.006);

  vec3 p = position;
  vec3 n = normal;
  if (part == 4.0) { p = qrot(qPhone, p - WRIST_R) + WRIST_R; n = qrot(qPhone, n); }
  if (part == 3.0 || part == 4.0) { p = qrot(qArmR, p - SHOULDER_R) + SHOULDER_R; n = qrot(qArmR, n); }
  else if (part == 2.0) { p = qrot(qArmL, p - SHOULDER_L) + SHOULDER_L; n = qrot(qArmL, n); }
  else if (part == 1.0 || part == 5.0) { p = qrot(qHead, p - NECK) + NECK; n = qrot(qHead, n); }
  vLocalY = position.y;
  p.xz /= sqrt(squash);
  p.y *= squash;
  p = qrot(qRoot, p);
  n = qrot(qRoot, n);
  p.y += lift;
  p *= aPlace.w;
  mat3 ry = rotY(aPlace.z);
  p = ry * p + vec3(aPlace.x, 0.0, aPlace.y);
  n = ry * n;
  if (uMirror > 0.5) { p.y = -p.y; n.y = -n.y; }

  vec4 wp = modelMatrix * vec4(p, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vTint = aTint;
  vUv = uv;
  vPart = part;
  vMask = uv1.y;
  float face = 0.0;
  if (up > 0.45) face = 1.0;
  if (slump > 0.5) face = 2.0;
  if (flinch > 0.28) face = 3.0;
  if (w > 0.3) face = 4.0;
  if (w > 0.7) face = hash11(aSeed.x * 3.7) > 0.5 ? 6.0 : 7.0;
  vFace = face;
  vScreen = 0.3 + 0.7 * up + w;
  vWave = w;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = /* glsl */ `
${FOG}
uniform sampler2D uAtlas;
uniform vec3 uGlow;
uniform vec3 uSky;
uniform vec3 uBrand;
uniform float uRed;
uniform float uMirror;
varying vec3 vN;
varying vec3 vW;
varying vec3 vTint;
varying vec2 vUv;
varying float vPart;
varying float vMask;
varying float vFace;
varying float vScreen;
varying float vLocalY;
varying float vWave;

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.4);
  vec3 L = normalize(vec3(-0.5, 0.9, 0.6));
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0);
  vec3 tint = mix(vTint, uBrand, vWave * 0.85);
  vec3 rimCol = mix(uGlow, vec3(1.0, 0.36, 0.44), uRed * 0.6);
  vec3 col;
  bool display = vMask > 0.5;
  if (vPart > 4.5) {
    if (display) {
      vec2 uv = clamp(vUv, 0.01, 0.99);
      float ci = mod(vFace, 4.0);
      float ri = floor(vFace / 4.0 + 0.01);
      vec4 g = texture2D(uAtlas, vec2((ci + uv.x) / 4.0, (1.0 - ri + uv.y) / 2.0));
      float d = uv.y + uv.x * 0.25;
      float streak = smoothstep(0.66, 0.86, d) * (1.0 - smoothstep(0.9, 1.04, d)) * 0.2;
      vec3 glass = vec3(0.012, 0.016, 0.04) + rimCol * fres * 0.3 + streak;
      col = mix(glass, g.rgb * (1.75 + vWave * 0.3), g.a);
    } else {
      col = tint * 0.22 + rimCol * fres * 0.6 + vec3(pow(nh, 60.0));
    }
  } else if (vPart > 3.5) {
    if (display) {
      vec3 scr = mix(vec3(0.62, 0.8, 1.0), vec3(1.0, 0.36, 0.42), uRed);
      scr = mix(scr, uBrand * 1.3, clamp(vWave, 0.0, 1.0));
      float rows = step(0.45, fract(vUv.y * 7.0)) * step(0.14, vUv.x) * step(vUv.x, 0.86) * 0.35;
      col = scr * (0.5 + rows) * vScreen * 1.35;
    } else {
      col = vec3(0.05, 0.055, 0.075) + rimCol * fres * 0.4 + vec3(pow(nh, 50.0) * 0.6);
    }
  } else {
    float wrap = dot(N, L) * 0.5 + 0.5;
    vec3 base = tint * (0.14 + 0.52 * wrap * wrap);
    vec3 inner = tint * (1.0 - fres) * 0.24;
    vec3 R = reflect(-V, N);
    vec3 env = mix(uFog * 1.6, uSky, smoothstep(-0.3, 0.9, R.y));
    float spec = pow(nh, 90.0) * 1.5 + pow(nh, 12.0) * 0.1;
    float glowUp = vScreen * 0.16 * smoothstep(1.4, 0.7, vLocalY) * max(N.z, 0.0);
    col = base + inner + env * fres * 0.8 + rimCol * fres * 0.5 + vec3(spec) + tint * glowUp;
    col *= mix(0.55, 1.0, smoothstep(0.0, 0.45, vLocalY));
  }
  col = mix(col, uFog, fogAmount(length(vW - cameraPosition)));
  if (uMirror > 0.5) col *= 0.42;
  gl_FragColor = vec4(col, 1.0);
}
`;

type Person = {
  x: number;
  z: number;
  ry: number;
  s: number;
  tint: [number, number, number];
  seed: [number, number, number, number];
  rank: number;
  d: number;
};

/** Frosted lavender and blue glass, as in the look-dev crowd. Display RGB. */
const TINTS: [number, number, number][] = [
  [0.62, 0.66, 1.0],
  [0.55, 0.6, 0.98],
  [0.72, 0.68, 1.0],
  [0.5, 0.66, 0.96],
  [0.78, 0.74, 0.99],
  [0.64, 0.58, 0.96],
  [0.58, 0.72, 0.98],
];

/** A loose crowd facing the street-level camera (x 0, z 11); rank decides who stays when thinned. */
function layout(max: number, mobile: boolean): Person[] {
  const r = rng(mobile ? 11 : 7);
  const halfW = mobile ? 5.4 : 14;
  const z0 = 3.4;
  const z1 = mobile ? -12 : -17;
  const sp = Math.sqrt((2 * halfW * (z0 - z1)) / max);
  const out: Person[] = [];
  let row = 0;
  for (let z = z0; z > z1; z -= sp * 0.86, row++) {
    for (let x = -halfW + (row % 2) * sp * 0.5; x <= halfW; x += sp) {
      const px = x + (r() - 0.5) * sp * 0.55;
      const pz = z + (r() - 0.5) * sp * 0.45;
      const face = Math.atan2(-px, 11 - pz);
      out.push({
        x: px,
        z: pz,
        ry: face * 0.7 + (r() - 0.5) * 0.7,
        s: 0.9 + r() * 0.18,
        tint: TINTS[Math.floor(r() * TINTS.length)],
        seed: [r() * 6.2832, 0.8 + r() * 0.45, r(), r()],
        rank: r(),
        d: Math.hypot(px, 11 - pz),
      });
    }
  }
  out.sort((a, b) => a.rank - b.rank);
  return out.slice(0, max);
}

function instanced(base: BufferGeometry, max: number) {
  const g = new InstancedBufferGeometry();
  g.index = base.index;
  for (const name of ["position", "normal", "uv", "uv1"]) {
    const a = base.getAttribute(name);
    if (a) g.setAttribute(name, a);
  }
  g.setAttribute("aPlace", new InstancedBufferAttribute(new Float32Array(max * 4), 4));
  g.setAttribute("aTint", new InstancedBufferAttribute(new Float32Array(max * 3), 3));
  g.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(max * 4), 4));
  g.instanceCount = 0;
  return g;
}

function fill(g: InstancedBufferGeometry, list: Person[]) {
  const place = g.getAttribute("aPlace") as InstancedBufferAttribute;
  const tint = g.getAttribute("aTint") as InstancedBufferAttribute;
  const seed = g.getAttribute("aSeed") as InstancedBufferAttribute;
  list.forEach((p, i) => {
    place.setXYZW(i, p.x, p.z, p.ry, p.s);
    tint.setXYZ(i, p.tint[0], p.tint[1], p.tint[2]);
    seed.setXYZW(i, p.seed[0], p.seed[1], p.seed[2], p.seed[3]);
  });
  place.needsUpdate = tint.needsUpdate = seed.needsUpdate = true;
  g.instanceCount = list.length;
}

function material(atlas: Texture, mirror: boolean) {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: mirror ? BackSide : FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uNod: { value: 1 },
      uFlinchAt: { value: -100 },
      uSlump: { value: 0 },
      uMirror: { value: mirror ? 1 : 0 },
      uWave: { value: -40 },
      uWaveOn: { value: 0 },
      uAtlas: { value: atlas },
      uGlow: { value: new Color() },
      uSky: { value: new Color() },
      uBrand: { value: new Color().setRGB(...displayRgb(brand.hue.bright)) },
      uRed: { value: 0 },
      uFog: { value: new Color() },
      uFogRange: { value: new Vector2(18, 70) },
    },
  });
}

/** Per-frame uniforms (outside the component: three.js objects are mutated every frame). */
function sync(mats: readonly ShaderMaterial[]) {
  for (const m of mats) {
    const u = m.uniforms;
    u.uTime.value = S.time;
    u.uNod.value = S.nod;
    u.uFlinchAt.value = S.flinchAt;
    u.uSlump.value = S.slump;
    u.uWave.value = S.wave;
    u.uWaveOn.value = S.waveOn;
    u.uRed.value = S.red;
    (u.uFog.value as Color).setRGB(S.fog[0], S.fog[1], S.fog[2]);
    (u.uGlow.value as Color).setRGB(S.glow[0], S.glow[1], S.glow[2]);
    (u.uSky.value as Color).setRGB(S.c1[0], S.c1[1], S.c1[2]);
  }
}

export default function Crowd({ quality, mobile }: SceneProps) {
  const lod0 = use(loadGeometry("/hero/applicant.glb"));
  const lod1 = use(loadGeometry("/hero/applicant-lod1.glb"));
  const atlas = use(loadTexture(["/hero/expressions.avif", "/hero/expressions.webp"]));
  const max = mobile ? 80 : 300;
  const people = useMemo(() => layout(max, mobile), [max, mobile]);
  const mats = useMemo(() => [material(atlas, false), material(atlas, true)] as const, [atlas]);
  const geos = useMemo(
    () => ({ near: instanced(lod0, max), far: instanced(lod1, max), mirror: instanced(lod1, max) }),
    [lod0, lod1, max],
  );

  useEffect(() => {
    const kept = people.slice(0, Math.min(quality.crowd, people.length)).sort((a, b) => a.d - b.d);
    const nearCount = Math.min(quality.crowdNear, kept.length);
    fill(geos.near, kept.slice(0, nearCount));
    fill(geos.far, kept.slice(nearCount));
    fill(geos.mirror, kept);
  }, [geos, people, quality.crowd, quality.crowdNear]);

  useEffect(
    () => () => {
      mats.forEach((m) => m.dispose());
      Object.values(geos).forEach((g) => g.dispose());
    },
    [mats, geos],
  );

  useFrame(() => sync(mats));

  return (
    <>
      <mesh geometry={geos.near} material={mats[0]} frustumCulled={false} />
      <mesh geometry={geos.far} material={mats[0]} frustumCulled={false} />
      {quality.reflections ? (
        <mesh geometry={geos.mirror} material={mats[1]} frustumCulled={false} renderOrder={-2} />
      ) : null}
    </>
  );
}
