"use client";

import { use, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferGeometry,
  Color,
  FrontSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  NormalBlending,
  ShaderMaterial,
  Vector2,
} from "three";
import { S } from "../../engine/beats";
import { SKY_Y } from "../../engine/camera";
import { rng, seg } from "../../engine/math";
import type { SceneProps } from "../../engine/slots";
import { loadGeometry } from "../shared/assets";
import { FOG, HASH, QUAT } from "../shared/glsl";
import { skeletonAtlas, stampAtlas } from "./textures";

/**
 * Every glass job card in c0-c2, one instanced draw: the floaters around the c0 headline, the rain
 * over the crowd (c1-c2), and four featured cards that drift into view in c2 and take a stamp
 * each (EXPIRED, REPOSTED, PAY TO APPLY, NO REPLY) as the headline's words land.
 */

/** c2 progress at which each featured card is stamped; matches copy.ts (c2 word reveals). */
export const STAMP_AT = [0.2, 0.34, 0.48, 0.62] as const;

const VERT = /* glsl */ `
${HASH}
${QUAT}
attribute vec4 aA;
attribute vec4 aB;
attribute vec4 aC;
uniform float uTime;
uniform float uFloat;
uniform float uRain;
uniform float uStamp;
uniform float uSink;
uniform float uFeat;
varying vec3 vN;
varying vec3 vObjN;
varying vec3 vW;
varying vec3 vLocal;
varying float vAlpha;
varying float vCell;
varying float vType;
varying float vSlam;
varying float vSeed;

void main() {
  float mode = aC.x;
  float ph = aB.w;
  vec3 pos;
  vec3 ang;
  float sc = 1.0;
  float alpha = 0.0;
  float slam = aC.z >= 0.0 ? clamp((uStamp - aC.w) / 0.045, 0.0, 1.0) : 0.0;
  if (mode < 0.5) {
    // c0 floaters: bob, sway and turn slowly; drift up and away as the camera dives.
    pos = aA.xyz + vec3(sin(uTime * 0.31 + ph) * 0.12, sin(uTime * 0.52 + ph * 1.7) * 0.2 + uSink * (2.5 + fract(ph) * 3.0), 0.0);
    ang = aB.xyz + vec3(sin(uTime * 0.27 + ph) * 0.1, sin(uTime * 0.19 + ph) * 0.7, sin(uTime * 0.33 + ph) * 0.06);
    sc = aA.w;
    alpha = uFloat;
  } else if (mode < 1.5) {
    // The rain: falling and tumbling through the night city, looping.
    float y = 19.0 - mod(uTime * aA.z + ph * 3.17, 20.0);
    pos = vec3(aA.x + sin(uTime * 0.4 + ph) * 0.5, y, aA.y);
    ang = aB.xyz + vec3(uTime * (0.3 + aA.z * 0.15), uTime * 0.37 + ph, sin(uTime * 0.5 + ph) * 0.4);
    sc = aA.w;
    alpha = uRain * smoothstep(-1.0, 0.6, y) * (1.0 - smoothstep(17.5, 19.0, y));
  } else {
    // Featured (c2): drift down into place just before their stamp, then hang there.
    float enter = smoothstep(aC.w - 0.2, aC.w - 0.03, uStamp);
    pos = aA.xyz + vec3(0.0, (1.0 - enter) * 3.2 + sin(uTime * 0.6 + ph) * 0.05, 0.0);
    ang = aB.xyz + vec3(sin(uTime * 0.5 + ph) * 0.05, sin(uTime * 0.37 + ph) * 0.08, 0.0);
    sc = aA.w;
    alpha = uFeat * enter;
  }
  // The slam: the stamp lands and the card jolts back.
  float hit = slam > 0.0 ? exp(-(uStamp - aC.w) * 45.0) : 0.0;
  pos.z -= hit * 0.3;
  ang.x -= hit * 0.3;
  mat3 R = rotZ(ang.z) * rotY(ang.y) * rotX(ang.x);
  vec3 p = R * (position * sc) + pos;
  vN = normalize(R * normal);
  vObjN = normal;
  vLocal = position;
  vW = p;
  vAlpha = alpha;
  vCell = aC.y;
  vType = aC.z;
  vSlam = slam;
  vSeed = ph;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  if (alpha < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const FRAG = /* glsl */ `
${HASH}
${FOG}
uniform sampler2D uSkel;
uniform sampler2D uStamps;
uniform vec3 uGlow;
uniform vec3 uC1;
uniform float uRed;
uniform float uTime;
varying vec3 vN;
varying vec3 vObjN;
varying vec3 vW;
varying vec3 vLocal;
varying float vAlpha;
varying float vCell;
varying float vType;
varying float vSlam;
varying float vSeed;

float easeOutBack(float x) { float c1 = 1.70158; float c3 = c1 + 1.0; return 1.0 + c3 * pow(x - 1.0, 3.0) + c1 * pow(x - 1.0, 2.0); }

void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndv = abs(dot(N, V));
  float fres = pow(1.0 - ndv, 2.0);
  vec3 L = normalize(vec3(-0.4, 0.8, 0.6));
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 36.0);
  vec2 fuv = vLocal.xy / vec2(1.6, 1.0) + 0.5;
  vec3 body = mix(uC1 * 0.7, vec3(0.86, 0.9, 1.0), 0.3);
  // Thick glass: brighter towards the top edge, with a slow glint sweeping across the face.
  float grad = 0.75 + 0.5 * fuv.y;
  float sweep = smoothstep(0.08, 0.0, abs(fuv.x + fuv.y * 0.55 - fract(uTime * 0.07 + vSeed * 0.31) * 2.4 + 0.4));
  vec3 col = body * (0.42 + 0.35 * max(dot(N, L), 0.0)) * grad + uGlow * fres * 0.95 + spec * 1.1 + sweep * 0.45;
  float a = 0.34 + fres * 0.55 + spec * 0.5 + sweep * 0.25;
  float stamped = vType >= 0.0 ? vSlam : 0.0;
  float glitch = 0.0;
  if (stamped > 0.0) {
    float tq = floor(uTime * 14.0 + vSeed * 40.0);
    glitch = step(0.72, hash11(tq * 1.37 + vSeed * 17.0)) * stamped;
    float band = step(0.55, hash11(floor(fuv.y * 12.0) + tq * 3.1));
    fuv.x += (hash11(floor(fuv.y * 30.0) + tq) - 0.5) * 0.12 * glitch * band;
  }
  if (abs(vObjN.z) > 0.6) {
    vec2 uv = clamp(fuv, 0.0, 1.0);
    if (vObjN.z < 0.0) uv.x = 1.0 - uv.x;
    float ci = mod(vCell, 4.0);
    float ri = floor(vCell / 4.0 + 0.01);
    float sk = texture2D(uSkel, vec2((ci + uv.x) / 4.0, (3.0 - ri + uv.y) / 4.0)).a;
    sk *= vObjN.z > 0.0 ? 1.0 : 0.35;
    vec3 ink = mix(vec3(0.96, 0.97, 1.0), vec3(1.0, 0.6, 0.64), clamp(uRed * 0.45 + glitch * 0.5, 0.0, 1.0));
    col = mix(col, ink, sk * 0.85);
    a = max(a, sk * 0.9);
    if (stamped > 0.0 && vObjN.z > 0.0) {
      float s = mix(2.7, 1.0, easeOutBack(clamp(vSlam, 0.0, 1.0)));
      vec2 q = (fuv - vec2(0.52, 0.45)) * vec2(1.6, 1.0);
      float an = -0.2 + (hash11(vSeed * 9.0) - 0.5) * 0.24;
      q = mat2(cos(an), sin(an), -sin(an), cos(an)) * q;
      vec2 suv = q / (vec2(1.2, 0.6) * s) + 0.5;
      if (suv.x > 0.0 && suv.y > 0.0 && suv.x < 1.0 && suv.y < 1.0) {
        vec2 cell = vec2(mod(vType, 2.0), floor(vType / 2.0 + 0.01));
        float st = texture2D(uStamps, vec2((cell.x + suv.x) / 2.0, (1.0 - cell.y + suv.y) / 2.0)).a;
        st *= smoothstep(0.0, 0.3, vSlam);
        col = mix(col, vec3(1.0, 0.22, 0.3) * 1.3, st);
        a = max(a, st);
      }
    }
  }
  col = mix(col, col * vec3(1.0, 0.42, 0.48) + vec3(0.22, 0.0, 0.03), glitch * 0.6 + stamped * 0.18);
  float fog = fogAmount(length(vW - cameraPosition));
  col = mix(col, uFog, fog);
  a *= (1.0 - fog * 0.8) * vAlpha;
  gl_FragColor = vec4(col * a, a);
}
`;

type Spec = { a: number[]; b: number[]; c: number[] };

/** [x, y, z, scale, rotX, rotY, rotZ]; y is relative to the sky (SKY_Y). */
const FLOAT_DESKTOP = [
  [-4.6, 1.9, -1.0, 1.0, 0.15, 0.5, 0.1],
  [4.4, 2.1, -2.0, 1.0, -0.1, -0.45, -0.12],
  [-5.6, -1.2, 0.5, 0.95, 0.2, 0.62, -0.08],
  [5.3, -1.1, 0.2, 0.95, -0.18, -0.6, 0.1],
  [-2.6, 3.3, -4.5, 0.8, 0.1, 0.3, 0.05],
  [2.6, -3.5, 1.0, 0.9, -0.25, -0.2, 0.12],
  [-3.4, -3.0, 2.4, 1.0, 0.3, 0.35, -0.1],
  [3.7, 3.1, -0.6, 0.9, 0.12, -0.3, 0.08],
  [0.6, 4.8, -9.0, 0.85, 0.2, 0.1, -0.04],
  [-8.0, 0.6, -7.0, 1.0, 0.0, 0.7, 0.05],
  [8.4, 1.4, -8.0, 1.0, 0.05, -0.7, -0.06],
  [6.4, -3.3, 3.0, 1.0, -0.2, -0.5, 0.15],
];
const FLOAT_MOBILE = [
  [-1.6, 4.6, 1.5, 1.1, 0.15, 0.45, 0.1],
  [1.7, 5.6, -0.5, 1.1, -0.1, -0.4, -0.1],
  [-1.9, -4.4, 2.0, 1.1, 0.2, 0.5, -0.08],
  [1.8, -5.4, 1.0, 1.1, -0.2, -0.5, 0.1],
  [0.3, 7.4, -3.0, 1.0, 0.1, 0.2, 0.05],
  [-2.6, 1.0, -7.0, 0.9, 0.0, 0.6, 0.05],
  [2.7, -1.6, -7.0, 0.9, 0.05, -0.6, -0.06],
  [-0.2, -7.4, 3.0, 1.1, -0.25, 0.1, 0.12],
];
/** Featured c2 cards: [x, y, z, scale, rotX, rotY, rotZ], in front of the crowd. */
const FEATURED_DESKTOP = [
  [-1.72, 1.82, 4.7, 0.56, 0.05, 0.38, 0.08],
  [1.78, 2.0, 4.5, 0.56, -0.04, -0.42, -0.07],
  [-1.0, 1.05, 5.5, 0.5, -0.28, 0.22, -0.05],
  [1.1, 0.95, 5.4, 0.5, -0.25, -0.26, 0.06],
];
const FEATURED_MOBILE = [
  [-0.55, 2.8, 5.1, 0.5, 0.05, 0.3, 0.08],
  [0.6, 2.15, 5.3, 0.5, -0.04, -0.34, -0.07],
  [-0.5, 1.4, 5.5, 0.48, -0.2, 0.22, -0.05],
  [0.55, 0.8, 5.4, 0.48, -0.22, -0.26, 0.06],
];

function build(mobile: boolean, rainMax: number): Spec[] {
  const r = rng(mobile ? 5 : 3);
  const out: Spec[] = [];
  (mobile ? FEATURED_MOBILE : FEATURED_DESKTOP).forEach((f, i) =>
    out.push({
      a: [f[0], f[1], f[2], f[3]],
      b: [f[4], f[5], f[6], i * 1.7],
      c: [2, (i * 5) % 16, i, STAMP_AT[i]],
    }),
  );
  (mobile ? FLOAT_MOBILE : FLOAT_DESKTOP).forEach((f, i) =>
    out.push({
      a: [f[0], SKY_Y + f[1], f[2], f[3]],
      b: [f[4], f[5], f[6], i * 2.39],
      c: [0, i % 16, -1, 0],
    }),
  );
  const halfW = mobile ? 6.5 : 16;
  for (let i = 0; i < rainMax; i++) {
    const z = (mobile ? -14 : -22) + r() * (mobile ? 20 : 28);
    out.push({
      a: [(r() * 2 - 1) * halfW, z, 0.9 + r() * 0.8, 0.42 + r() * 0.2],
      b: [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28],
      // About two in three rain cards get a stamp somewhere in c2.
      c: [1, Math.floor(r() * 16), r() < 0.66 ? Math.floor(r() * 4) : -1, 0.08 + r() * 0.7],
    });
  }
  return out;
}

function setCount(geo: InstancedBufferGeometry, n: number) {
  geo.instanceCount = n;
}

/** Per-frame uniforms and the stamp events (outside the component: mutated every frame). */
function sync(mat: ShaderMaterial, prev: { stamp: number }) {
  const u = mat.uniforms;
  u.uTime.value = S.time;
  u.uFloat.value = S.float;
  u.uRain.value = S.rain;
  u.uStamp.value = S.stamp;
  u.uSink.value = S.sink;
  u.uFeat.value = seg(S.t, 2.35, 2.6) * (1 - seg(S.t, 4.05, 4.4));
  u.uRed.value = S.red;
  (u.uFog.value as Color).setRGB(S.fog[0], S.fog[1], S.fog[2]);
  (u.uGlow.value as Color).setRGB(S.glow[0], S.glow[1], S.glow[2]);
  (u.uC1.value as Color).setRGB(S.c1[0], S.c1[1], S.c1[2]);
  // Each featured stamp is an event: the crowd flinches, the frame shakes, red glitch.
  if (prev.stamp >= 0) {
    for (const at of STAMP_AT) {
      if (prev.stamp < at && S.stamp >= at) {
        S.flinchAt = S.time;
        const ms = performance.now();
        S.glitchAt = ms;
        S.shakeAt = ms;
        S.shakeAmp = 0.05;
      }
    }
  }
  prev.stamp = S.stamp;
}

export default function Cards({ quality, mobile }: SceneProps) {
  const card = use(loadGeometry("/hero/card.glb"));
  const stamps = use(stampAtlas());
  const rainMax = mobile ? 44 : 110;
  const specs = useMemo(() => build(mobile, rainMax), [mobile, rainMax]);
  const fixed =
    (mobile ? FEATURED_MOBILE : FEATURED_DESKTOP).length +
    (mobile ? FLOAT_MOBILE : FLOAT_DESKTOP).length;

  const geo = useMemo(() => {
    const g = new InstancedBufferGeometry();
    const base = card as BufferGeometry;
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("normal", base.getAttribute("normal"));
    const n = specs.length;
    const A = new Float32Array(n * 4);
    const B = new Float32Array(n * 4);
    const C = new Float32Array(n * 4);
    specs.forEach((s, i) => {
      A.set(s.a, i * 4);
      B.set(s.b, i * 4);
      C.set(s.c, i * 4);
    });
    g.setAttribute("aA", new InstancedBufferAttribute(A, 4));
    g.setAttribute("aB", new InstancedBufferAttribute(B, 4));
    g.setAttribute("aC", new InstancedBufferAttribute(C, 4));
    return g;
  }, [card, specs]);

  const mat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: NormalBlending,
        side: FrontSide,
        uniforms: {
          uTime: { value: 0 },
          uFloat: { value: 1 },
          uRain: { value: 0 },
          uStamp: { value: 0 },
          uSink: { value: 0 },
          uFeat: { value: 0 },
          uRed: { value: 0 },
          uSkel: { value: skeletonAtlas() },
          uStamps: { value: stamps },
          uGlow: { value: new Color() },
          uC1: { value: new Color() },
          uFog: { value: new Color() },
          uFogRange: { value: new Vector2(14, 60) },
        },
      }),
    [stamps],
  );

  useEffect(
    () => setCount(geo, fixed + Math.min(quality.rain, rainMax)),
    [geo, fixed, quality.rain, rainMax],
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );

  const prev = useRef({ stamp: -1 });
  useFrame(() => sync(mat, prev.current));

  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={2} />;
}
