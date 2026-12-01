"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BackSide,
  BoxGeometry,
  Color,
  DoubleSide,
  FrontSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
} from "three";
import { S } from "../../engine/beats";
import { SURFACE_Y } from "../../engine/camera";
import { rng } from "../../engine/math";
import type { SceneProps } from "../../engine/slots";
import { FOG, HASH } from "../shared/glsl";

/**
 * The night city of glass under the liquid: instanced towers with lit windows (one draw, plus an
 * optional mirrored draw), the glass floor, and the liquid surface the camera dives through.
 * Distance fades everything into the LiquidWorld behind, which serves as the sky.
 */

const TOWER_VERT = /* glsl */ `
attribute vec4 aBox;
attribute vec2 aMore;
uniform float uMirror;
varying vec3 vW;
varying vec3 vN;
varying vec3 vLocal;
varying vec3 vScale;
varying float vSeed;
void main() {
  vec3 scale = vec3(aBox.z, aBox.w, aMore.x);
  vec3 p = position * scale + vec3(aBox.x, 0.0, aBox.y);
  vec3 n = normal;
  if (uMirror > 0.5) { p.y = -p.y; n.y = -n.y; }
  vW = p;
  vN = n;
  vLocal = position;
  vScale = scale;
  vSeed = aMore.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const TOWER_FRAG = /* glsl */ `
${HASH}
${FOG}
uniform vec3 uGlow;
uniform vec3 uC1;
uniform float uRed;
uniform float uTime;
uniform float uMirror;
uniform float uOn;
varying vec3 vW;
varying vec3 vN;
varying vec3 vLocal;
varying vec3 vScale;
varying float vSeed;
void main() {
  vec3 N = normalize(vN);
  float side = abs(N.y) < 0.5 ? 1.0 : 0.0;
  float wy = abs(vW.y);
  vec2 fc = abs(N.x) > 0.5 ? vec2(vW.z, wy) : vec2(vW.x, wy);
  vec2 cellSize = vec2(1.15, 1.55);
  vec2 id = floor(fc / cellSize);
  vec2 f = fract(fc / cellSize);
  float win = step(0.14, f.x) * step(f.x, 0.86) * step(0.22, f.y) * step(f.y, 0.8) * side;
  float h1 = hash12(id + vSeed * 31.7);
  // Lit windows cluster by floor, like offices working late.
  float floorLit = step(0.35, hash12(vec2(id.y, vSeed * 13.1)));
  float lit = step(0.56, h1) * floorLit * step(1.2, wy) * step(wy, vScale.y - 0.8);
  vec3 cool = vec3(0.6, 0.72, 1.0);
  vec3 warm = vec3(1.0, 0.8, 0.52);
  vec3 wc = mix(cool, warm, step(0.72, hash12(id * 1.7 + vSeed)));
  wc = mix(wc, vec3(1.0, 0.26, 0.34), uRed * 0.85);
  float flick = 0.82 + 0.18 * sin(uTime * (0.8 + h1 * 2.5) + h1 * 40.0);
  flick *= mix(1.0, step(0.22, hash11(floor(uTime * 9.0) + h1 * 77.0)), uRed * step(0.85, h1));

  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - abs(dot(N, V)), 3.0);
  vec3 body = uFog * 0.3 + uC1 * 0.08 + vec3(0.015, 0.02, 0.045);
  body += uC1 * 0.1 * smoothstep(0.0, 18.0, wy) * side;
  body += uGlow * fres * 0.22;
  float ex = (0.5 - abs(vLocal.x)) * vScale.x;
  float ez = (0.5 - abs(vLocal.z)) * vScale.z;
  float ey = (1.0 - vLocal.y) * vScale.y;
  float edge = side > 0.5
    ? 1.0 - smoothstep(0.0, 0.14, min(abs(N.x) > 0.5 ? ez : ex, ey))
    : 1.0 - smoothstep(0.0, 0.18, min(ex, ez));
  vec3 col = body + wc * win * lit * flick * 0.95 + win * (1.0 - lit) * (uC1 * 0.06 + vec3(0.02, 0.025, 0.05));
  // Mullions catch the sky: a faint vertical sheen across the glass.
  col += uC1 * side * 0.05 * smoothstep(0.7, 1.0, sin(fc.x * 0.9 + vSeed * 20.0));
  col += mix(uGlow, vec3(1.0, 0.4, 0.46), uRed * 0.6) * edge * 0.4;
  float dist = length(vW - cameraPosition);
  col = mix(col, uFog, fogAmount(dist));
  float a = (1.0 - smoothstep(uFogRange.y * 0.85, uFogRange.y * 1.3, dist)) * uOn;
  if (uMirror > 0.5) { col *= 0.4; a *= 0.9; }
  gl_FragColor = vec4(col * a, a);
}
`;

const FLOOR_VERT = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const FLOOR_FRAG = /* glsl */ `
${FOG}
uniform vec3 uGlow;
uniform vec3 uC1;
uniform float uRed;
uniform float uOn;
uniform float uReflect;
varying vec3 vW;
void main() {
  float dist = length(vW - cameraPosition);
  vec3 V = normalize(cameraPosition - vW);
  vec2 q = vW.xz / 3.0;
  vec2 gr = abs(fract(q - 0.5) - 0.5) / fwidth(q);
  float line = 1.0 - min(min(gr.x, gr.y), 1.0);
  float fog = fogAmount(dist);
  vec2 c = vW.xz - vec2(0.0, -5.0);
  float pool = exp(-dot(c, c) / 220.0);
  vec3 phone = mix(vec3(0.5, 0.65, 1.0), vec3(1.0, 0.3, 0.38), uRed);
  vec3 col = uFog * 0.26 + vec3(0.008, 0.01, 0.025) + phone * pool * 0.06 + uGlow * line * 0.06 * (1.0 - fog);
  float graze = pow(1.0 - abs(V.y), 5.0);
  col += uC1 * graze * 0.3;
  col = mix(col, uFog, fog);
  float a = mix(0.82 - 0.2 * uReflect, 0.0, smoothstep(70.0, 190.0, dist)) * uOn;
  gl_FragColor = vec4(col * a, a);
}
`;

const SURFACE_FRAG = /* glsl */ `
uniform vec3 uGlow;
uniform vec3 uC1;
uniform float uTime;
uniform float uOn;
varying vec3 vW;
void main() {
  float dist = length(vW - cameraPosition);
  float t = uTime * 0.35;
  vec2 p = vW.xz * 0.16;
  p += vec2(sin(p.y * 1.3 + t), cos(p.x * 1.1 - t * 1.2)) * 0.9;
  float c1 = pow(1.0 - abs(sin((p.x + p.y) * 1.6)), 10.0);
  vec2 p2 = vW.xz * 0.23 + vec2(cos(p.y + t * 0.7), sin(p.x - t)) * 0.7;
  float c2 = pow(1.0 - abs(sin((p2.x - p2.y) * 1.9)), 12.0);
  float caustic = c1 + c2 * 0.8;
  vec3 col = mix(uC1, uGlow, 0.4) * (0.22 + caustic * 1.3);
  float a = uOn * (0.26 + caustic * 0.5) * (1.0 - smoothstep(30.0, 140.0, dist));
  gl_FragColor = vec4(col * a, a);
}
`;

function towers(max: number, mobile: boolean) {
  const r = rng(19);
  const cells: number[][] = [];
  const size = 12;
  for (let gx = -9; gx < 9; gx++) {
    for (let gz = -11; gz < 2; gz++) {
      const cx = gx * size + size / 2;
      const cz = gz * size + size / 2;
      // Keep the street clear: the crowd, the camera's path and the near sides.
      const street = mobile ? 16 : 34;
      if (Math.abs(cx) < street && cz > (mobile ? -32 : -40)) continue;
      cells.push([cx, cz, r()]);
    }
  }
  cells.sort((a, b) => a[2] - b[2]);
  const list = cells.slice(0, max).map(([cx, cz]) => {
    const w = 4 + r() * 6;
    const d = 4 + r() * 6;
    const far = Math.min(1, Math.hypot(cx, cz) / 90);
    const h = Math.min(18.5, 5 + r() * 9 + far * 6);
    return [cx + (r() - 0.5) * (12 - w), cz + (r() - 0.5) * (12 - d), w, h, d, r()];
  });
  // Near first: depth does the sorting, and thinning (instanceCount) drops the farthest.
  list.sort((a, b) => Math.hypot(a[0], a[1] - 10) - Math.hypot(b[0], b[1] - 10));
  return list;
}

type Geos = { towers: InstancedBufferGeometry; mirror: InstancedBufferGeometry; count: number };
type Mats = Record<"tower" | "mirror" | "floor" | "surface", ShaderMaterial>;

function setCount(geos: Geos, towersWanted: number) {
  const n = Math.min(towersWanted, geos.count);
  geos.towers.instanceCount = n;
  geos.mirror.instanceCount = n;
}

/** Per-frame uniforms (outside the component: three.js objects are mutated every frame). */
function sync(mats: Mats, reflections: boolean) {
  for (const m of Object.values(mats)) {
    const u = m.uniforms;
    (u.uFog.value as Color).setRGB(S.fog[0], S.fog[1], S.fog[2]);
    (u.uGlow.value as Color).setRGB(S.glow[0], S.glow[1], S.glow[2]);
    (u.uC1.value as Color).setRGB(S.c1[0], S.c1[1], S.c1[2]);
    u.uRed.value = S.red;
    u.uTime.value = S.time;
    u.uOn.value = S.city;
  }
  mats.surface.uniforms.uOn.value = S.surface;
  mats.floor.uniforms.uReflect.value = reflections ? 1 : 0;
}

export default function City({ quality, mobile }: SceneProps) {
  const maxTowers = mobile ? 56 : 96;
  const geos = useMemo(() => {
    const list = towers(maxTowers, mobile);
    const box = new BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const make = () => {
      const g = new InstancedBufferGeometry();
      g.index = box.index;
      g.setAttribute("position", box.getAttribute("position"));
      g.setAttribute("normal", box.getAttribute("normal"));
      g.setAttribute(
        "aBox",
        new InstancedBufferAttribute(
          new Float32Array(list.flatMap((t) => [t[0], t[1], t[2], t[3]])),
          4,
        ),
      );
      g.setAttribute(
        "aMore",
        new InstancedBufferAttribute(new Float32Array(list.flatMap((t) => [t[4], t[5]])), 2),
      );
      g.instanceCount = list.length;
      return g;
    };
    const floor = new PlaneGeometry(420, 420);
    floor.rotateX(-Math.PI / 2);
    const surface = new PlaneGeometry(320, 320);
    surface.rotateX(-Math.PI / 2);
    surface.translate(0, SURFACE_Y, 0);
    return { towers: make(), mirror: make(), floor, surface, box, count: list.length };
  }, [maxTowers, mobile]);

  const mats = useMemo(() => {
    const shared = () => ({
      uGlow: { value: new Color() },
      uC1: { value: new Color() },
      uFog: { value: new Color() },
      uRed: { value: 0 },
      uTime: { value: 0 },
      uOn: { value: 0 },
    });
    const tower = (mirror: boolean) =>
      new ShaderMaterial({
        vertexShader: TOWER_VERT,
        fragmentShader: TOWER_FRAG,
        transparent: true,
        depthWrite: true,
        premultipliedAlpha: true,
        blending: NormalBlending,
        side: mirror ? BackSide : FrontSide,
        uniforms: {
          ...shared(),
          uMirror: { value: mirror ? 1 : 0 },
          uFogRange: { value: new Vector2(26, 135) },
        },
      });
    return {
      tower: tower(false),
      mirror: tower(true),
      floor: new ShaderMaterial({
        vertexShader: FLOOR_VERT,
        fragmentShader: FLOOR_FRAG,
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: NormalBlending,
        uniforms: {
          ...shared(),
          uReflect: { value: 0 },
          uFogRange: { value: new Vector2(18, 120) },
        },
      }),
      surface: new ShaderMaterial({
        vertexShader: FLOOR_VERT,
        fragmentShader: SURFACE_FRAG,
        transparent: true,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: NormalBlending,
        side: DoubleSide,
        uniforms: shared(),
      }),
    };
  }, []);

  useEffect(() => setCount(geos, quality.towers), [geos, quality.towers]);

  useEffect(
    () => () => {
      Object.values(mats).forEach((m) => m.dispose());
      [geos.towers, geos.mirror, geos.floor, geos.surface, geos.box].forEach((g) => g.dispose());
    },
    [mats, geos],
  );

  useFrame(() => sync(mats, quality.reflections));

  return (
    <>
      {quality.reflections ? (
        <mesh
          geometry={geos.mirror}
          material={mats.mirror}
          frustumCulled={false}
          renderOrder={-3}
        />
      ) : null}
      <mesh geometry={geos.floor} material={mats.floor} renderOrder={-1} />
      <mesh geometry={geos.towers} material={mats.tower} frustumCulled={false} renderOrder={0} />
      <mesh geometry={geos.surface} material={mats.surface} renderOrder={1} />
    </>
  );
}
