"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  ShaderMaterial,
} from "three";
import { S } from "../../engine/beats";
import { rng } from "../../engine/math";
import type { SceneProps } from "../../engine/slots";
import { HASH } from "../shared/glsl";

/**
 * Distant lightning for the noise (c2): procedural bolt ribbons far behind the skyline that crack
 * down in quick stutters. One additive draw; the towers in front occlude them. (The big strike is
 * part 2's c3.)
 */

const VERT = /* glsl */ `
attribute vec3 aInfo;
varying vec3 vInfo;
void main() {
  vInfo = aInfo;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
${HASH}
uniform float uTime;
uniform float uStorm;
uniform vec3 uGlow;
varying vec3 vInfo;
void main() {
  float id = vInfo.x;
  float along = vInfo.y;
  float side = vInfo.z;
  float cyc = fract(uTime * 0.21 + id * 0.618);
  float on = step(cyc, 0.06) * (0.45 + 0.55 * step(0.45, hash11(floor(uTime * 22.0) + id * 13.0)));
  float grow = 1.0 - smoothstep(cyc / 0.012 - 0.06, cyc / 0.012, along);
  float k = on * grow * uStorm;
  if (k <= 0.001) discard;
  float core = exp(-side * side * 90.0);
  float glow = exp(-side * side * 5.0);
  vec3 col = mix(vec3(1.0, 0.38, 0.46), uGlow, 0.25) * glow * 0.55 + vec3(1.0, 0.93, 0.96) * core * 1.6;
  gl_FragColor = vec4(col * k, k * (glow * 0.25 + core * 0.5));
}
`;

function bolts(count: number) {
  const r = rng(77);
  const pos: number[] = [];
  const info: number[] = [];
  const ribbon = (pts: number[][], width: number, id: number, a0: number, a1: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0, z0] = pts[i];
      const [x1, y1, z1] = pts[i + 1];
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * width;
      const ny = (dx / len) * width;
      const u0 = a0 + ((a1 - a0) * i) / (pts.length - 1);
      const u1 = a0 + ((a1 - a0) * (i + 1)) / (pts.length - 1);
      const quad = [
        [x0 - nx, y0 - ny, z0, u0, -1],
        [x0 + nx, y0 + ny, z0, u0, 1],
        [x1 + nx, y1 + ny, z1, u1, 1],
        [x0 - nx, y0 - ny, z0, u0, -1],
        [x1 + nx, y1 + ny, z1, u1, 1],
        [x1 - nx, y1 - ny, z1, u1, -1],
      ];
      for (const q of quad) {
        pos.push(q[0], q[1], q[2]);
        info.push(id, q[3], q[4]);
      }
    }
  };
  const path = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    z: number,
    n: number,
    jag: number,
  ) => {
    const pts: number[][] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const off = i === 0 || i === n ? 0 : (r() - 0.5) * jag * (1 - Math.abs(t - 0.5));
      pts.push([x0 + (x1 - x0) * t + off, y0 + (y1 - y0) * t, z]);
    }
    return pts;
  };
  for (let b = 0; b < count; b++) {
    const z = -110 - r() * 50;
    const x0 = (b / Math.max(1, count - 1) - 0.5) * 170 + (r() - 0.5) * 30;
    const x1 = x0 + (r() - 0.5) * 34;
    const main = path(x0, 78, x1, 10, z, 30, 16);
    ribbon(main, 1.3, b, 0, 1);
    for (let k = 0; k < 2; k++) {
      const at = 6 + Math.floor(r() * 16);
      const [bx, by] = main[at];
      const dir = r() < 0.5 ? -1 : 1;
      ribbon(
        path(bx, by, bx + dir * (10 + r() * 16), by - 14 - r() * 16, z, 10, 6),
        0.8,
        b,
        at / 30,
        at / 30 + 0.35,
      );
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("aInfo", new BufferAttribute(new Float32Array(info), 3));
  return g;
}

/** Per-frame uniforms (outside the component: three.js objects are mutated every frame). */
function sync(mat: ShaderMaterial) {
  mat.uniforms.uTime.value = S.time;
  mat.uniforms.uStorm.value = S.storm;
  (mat.uniforms.uGlow.value as Color).setRGB(S.glow[0], S.glow[1], S.glow[2]);
}

export default function Storm({ mobile }: SceneProps) {
  const geo = useMemo(() => bolts(mobile ? 3 : 5), [mobile]);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        premultipliedAlpha: true,
        side: DoubleSide,
        uniforms: { uTime: { value: 0 }, uStorm: { value: 0 }, uGlow: { value: new Color() } },
      }),
    [],
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame(() => sync(mat));
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={0} />;
}
