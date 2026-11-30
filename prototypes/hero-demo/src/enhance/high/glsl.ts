// GLSL for the storm, shards, beam, background, words, orb, flash and particles.
// Colours in these custom shaders are display-space (sRGB) values; the PBR materials use three's linear pipeline.

export const COMMON = /* glsl */ `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

/** Shared storm pose: the storm and the shards evaluate exactly the same function, so shards start where their card was. */
export const POSE = /* glsl */ `
uniform float uTime;
uniform float uFlow;
uniform mat4 uSweepVP;
uniform float uBeam;
uniform float uFall;
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
mat3 eulerMat(vec3 a) { return rotZ(a.z) * rotY(a.y) * rotX(a.x); }
vec3 stormPos(vec3 o, vec4 s) {
  float z = mod(o.z + uFlow * (0.55 + s.x * 0.9), 38.0) - 32.0;
  vec3 p = vec3(o.x, o.y, z);
  p.x += sin(uTime * (0.21 + s.y * 0.2) + s.z * 6.2831) * 0.22;
  p.y += cos(uTime * (0.17 + s.z * 0.2) + s.w * 6.2831) * 0.16;
  return p;
}
vec3 stormAngles(vec4 s) {
  return vec3((s.z - 0.5) * 0.7 + sin(uTime * 0.23 + s.x * 6.2831) * 0.08,
              (s.y - 0.5) * 1.1 + cos(uTime * 0.19 + s.w * 6.2831) * 0.1,
              (s.w - 0.5) * 0.35);
}
float stormScale(vec4 s) { return 0.46 + s.x * 0.16; }
float beamPhase(vec3 wp) { vec4 c = uSweepVP * vec4(wp, 1.0); return c.x / max(c.w, 0.001) * 0.5 + 0.5; }
`;

export const STORM_VERT = /* glsl */ `
${COMMON}
${POSE}
attribute vec3 aOffset;
attribute vec4 aSeed;
attribute float aFake;
attribute float aCell;
attribute vec4 aGather;
attribute float aSlot;
uniform float uGather;
uniform vec3 uCardPos;
uniform vec3 uCardRot;
uniform float uCardScale;
varying vec2 vUv;
varying float vFake, vCell, vFog, vScan, vGlow, vCrack, vDissolve, vSeed;
vec3 bez(vec3 a, vec3 b, vec3 c, float t) { float u = 1.0 - t; return u * u * a + 2.0 * u * t * b + t * t * c; }
void main() {
  vUv = uv; vFake = aFake; vCell = aCell; vSeed = aSeed.x;
  vec3 sp = stormPos(aOffset, aSeed);
  vec3 ang = stormAngles(aSeed);
  float sc = stormScale(aSeed);
  float d = uBeam - beamPhase(sp);
  vScan = exp(-pow(d * 15.0, 2.0)) * step(-0.3, uBeam);
  vGlow = smoothstep(0.0, 0.08, d) * (1.0 - aFake);
  vCrack = aFake * smoothstep(0.0, 0.1, d);
  float post = clamp((d - 0.1) / 0.22 + uFall * 3.0, 0.0, 1.0) * aFake;
  vDissolve = (1.0 - aSlot) * post;
  float hidden = aSlot * step(0.0001, post);
  // About a fifth of the real cards fly in and fuse; the rest of the storm fades back into the fog.
  float gatherer = step(aSeed.w, 0.24) * (1.0 - aFake);
  float g = clamp((uGather - aGather.w) / 0.55, 0.0, 1.0) * gatherer;
  g = g < 0.5 ? 4.0 * g * g * g : 1.0 - pow(-2.0 * g + 2.0, 3.0) * 0.5;
  vec3 target = uCardPos + vec3(aGather.x * 0.03, aGather.y * 0.03, aGather.z * 0.02);
  vec3 dir = target - sp;
  vec3 ctrl = mix(sp, target, 0.5) + vec3(-dir.y, dir.x, 0.0) * 0.22 * sign(aGather.z + 0.0001) + vec3(0.0, 0.0, 0.35);
  vec3 pos = bez(sp, ctrl, target, g);
  vec3 a2 = mix(ang, uCardRot, g);
  float s2 = mix(sc, uCardScale, g * g * g);
  vec3 wp = pos + eulerMat(a2) * vec3(position.xy * s2, 0.0);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float dist = -mv.z;
  float fog = 1.0 - exp(-pow(dist * 0.05, 2.0));
  float nearFade = 1.0 - smoothstep(1.6, 3.6, dist);
  vFog = max(max(mix(fog, 0.0, g), nearFade), (1.0 - gatherer) * smoothstep(0.0, 0.4, uGather));
  gl_Position = projectionMatrix * mv;
  if (hidden > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const STORM_FRAG = /* glsl */ `
${COMMON}
uniform sampler2D uAtlas;
uniform vec3 uSignal;
uniform vec3 uDanger;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
varying float vFake, vCell, vFog, vScan, vGlow, vCrack, vDissolve, vSeed;
float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = (vUv - 0.5) * vec2(1.6, 1.0);
  float d = sdRR(p, vec2(0.8, 0.5), 0.09);
  float edge = 1.0 - smoothstep(-fwidth(d), 0.0, d); // analytic anti-aliasing, no MSAA needed
  if (edge <= 0.0) discard;
  if (vDissolve > 0.0) { float n = hash12(floor(vUv * vec2(40.0, 25.0)) + vSeed * 91.0); if (n < vDissolve) discard; }
  vec2 uv = vUv;
  float g = 0.0;
  if (vFake > 0.5) {
    float t = floor(uTime * 12.0 + vSeed * 40.0);
    g = step(0.66, hash11(t * 1.37 + vSeed * 17.0));
    float band = step(0.5, hash11(floor(uv.y * 10.0) + t * 3.1));
    uv.x += (hash11(floor(uv.y * 26.0) + t * 1.7) - 0.5) * 0.14 * g * band;
  }
  vec2 cell = vec2(mod(vCell, 4.0), floor(vCell / 4.0));
  vec2 auv = (cell + clamp(vec2(uv.x, 1.0 - uv.y), 0.004, 0.996)) / 4.0;
  vec3 col;
  if (vFake > 0.5) {
    float sh = (0.006 + 0.022 * g) / 4.0;
    col = vec3(texture2D(uAtlas, auv + vec2(sh, 0.0)).r, texture2D(uAtlas, auv).g, texture2D(uAtlas, auv - vec2(sh, 0.0)).b);
    col = mix(col, col * vec3(1.0, 0.5, 0.55) + uDanger * 0.16, 0.38 + 0.4 * g);
    col *= 0.85 + 0.7 * g;
  } else {
    col = texture2D(uAtlas, auv).rgb;
  }
  float rim = smoothstep(-0.02, 0.0, d);
  col += rim * mix(vec3(0.42, 0.47, 0.6), uDanger, vFake * 0.85) * 0.55;
  col += uSignal * vScan * (0.35 + rim * 1.5) * (1.0 - vFake);
  col += vec3(1.0, 0.88, 0.9) * vScan * 0.4 * vFake;
  col += uSignal * vGlow * rim * 0.9;
  if (vCrack > 0.0) {
    vec2 q = p - vec2(0.38, 0.12);
    float r = length(q);
    float a = atan(q.y, q.x);
    float k = a * 1.4324;
    float jitter = hash11(floor(k) + vSeed * 7.0) * 0.4;
    float ad = (fract(k + jitter) - 0.5) * 0.698;
    float ray = (1.0 - smoothstep(0.003, 0.011, abs(r * ad))) * step(r, vCrack * 1.3);
    float rings = (1.0 - smoothstep(0.002, 0.008, abs(fract(r * 7.0) - 0.5) / 7.0)) * step(r, vCrack * 0.6) * step(0.45, hash11(floor(k * 2.0) + floor(r * 7.0)));
    float crack = max(ray, rings);
    col = mix(col, vec3(1.0, 0.9, 0.93), crack * vCrack);
    col += vec3(1.0, 0.6, 0.65) * exp(-r * 9.0) * vCrack * 0.6;
  }
  float alpha = (1.0 - vFog) * uOpacity * edge;
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

/** Shard animation, shared by the fresnel ShaderMaterial and the transmissive MeshPhysicalMaterial. */
export const SHARD_DECL = /* glsl */ `
${COMMON}
${POSE}
attribute vec3 aCentroid;
attribute float aShardId;
attribute vec3 aCardOff;
attribute vec4 aCardSeed;
varying float vLife;
vec3 rotAxis(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
vec3 shardWorld;
vec3 shardNormal;
void computeShard(vec3 position, vec3 normal) {
  vec3 sp = stormPos(aCardOff, aCardSeed);
  mat3 R = eulerMat(stormAngles(aCardSeed));
  float sc = stormScale(aCardSeed);
  float st = clamp((uBeam - beamPhase(sp) - 0.1) / 0.6 + uFall, 0.0, 1.0);
  vLife = st;
  float h1 = hash11(aShardId * 7.13 + aCardSeed.x * 91.7);
  float h2 = hash11(aShardId * 3.71 + aCardSeed.y * 53.1);
  float h3 = hash11(aShardId * 5.29 + aCardSeed.z * 27.3);
  vec2 fromImpact = aCentroid.xy - vec2(0.38, 0.12);
  float near = 1.0 / (0.3 + length(fromImpact));
  float T = st * 1.7;
  vec3 axis = normalize(vec3(h1 - 0.5, h2 - 0.5, h3 - 0.5) + 0.001);
  float ang = (2.0 + h3 * 6.0) * T * (0.5 + near * 0.35);
  float alive = step(0.0001, st) * step(st, 0.9999);
  float shrink = (1.0 - smoothstep(0.55, 1.0, st)) * alive;
  vec3 local = rotAxis(position - aCentroid, axis, ang) * shrink;
  vec3 vel = vec3(normalize(fromImpact + 0.0001) * (0.35 + 0.6 * h1) * near * 0.5, 0.6 + 1.2 * h2);
  vec3 cs = aCentroid + local + vel * T;
  shardWorld = sp + R * (cs * sc);
  shardWorld.y += 0.6 * T - 2.4 * T * T;
  shardNormal = R * rotAxis(normal, axis, ang);
}
`;

export const SHARD_VERT = /* glsl */ `
${SHARD_DECL}
varying vec3 vN;
varying vec3 vV;
varying float vFog;
void main() {
  computeShard(position, normal);
  vec4 mv = viewMatrix * vec4(shardWorld, 1.0);
  vN = normalize(mat3(viewMatrix) * shardNormal);
  vV = normalize(-mv.xyz);
  vFog = 1.0 - exp(-pow(-mv.z * 0.043, 2.0));
  gl_Position = projectionMatrix * mv;
}
`;

export const SHARD_FRAG = /* glsl */ `
uniform vec3 uDanger;
varying vec3 vN;
varying vec3 vV;
varying float vFog;
varying float vLife;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = abs(dot(N, V));
  float fr = pow(1.0 - ndv, 3.0);
  vec3 L = normalize(vec3(0.3, 0.85, 0.45));
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 48.0);
  vec3 col = vec3(0.05, 0.06, 0.1) + fr * vec3(0.85, 0.92, 1.0) * 1.35 + spec * 1.3;
  col += uDanger * 0.35 * (1.0 - smoothstep(0.0, 0.35, vLife));
  float a = clamp(0.2 + fr * 0.8 + spec, 0.0, 1.0) * (1.0 - vFog);
  gl_FragColor = vec4(col * a, a);
}
`;

export const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Opaque background: light field, grain and the huge display words (so every glass surface refracts them). */
export const BACKGROUND_FRAG = /* glsl */ `
${COMMON}
uniform float uTime;
uniform float uAspect;
uniform float uLift;
uniform vec3 uInk;
uniform vec3 uIndigo;
uniform vec3 uSignal;
uniform sampler2D uWords;
uniform float uWord;
uniform float uWordsOpacity;
uniform vec4 uWordsRect; // centre (uv) and size (uv) of the word box, projected from its 3D position
varying vec2 vUv;
float wordRow(float k, vec2 w) {
  if (k < -0.5 || k > 5.5) return 0.0;
  return texture2D(uWords, vec2(w.x, (k + 1.0 - w.y) / 6.0)).a;
}
void main() {
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  vec2 c1 = vec2((0.74 + sin(uTime * 0.05) * 0.07) * uAspect, 0.95 + cos(uTime * 0.04) * 0.06);
  vec2 c2 = vec2((0.08 + cos(uTime * 0.035) * 0.05) * uAspect, 0.12 + sin(uTime * 0.045) * 0.05);
  float g1 = exp(-pow(length(p - c1) / 0.85, 2.0));
  float g2 = exp(-pow(length(p - c2) / 0.6, 2.0));
  float g3 = exp(-pow(length(p - vec2(0.62 * uAspect, 0.42)) / 0.55, 2.0));
  vec3 col = uInk + uIndigo * g1 * 0.5 + uSignal * g2 * 0.05 + uSignal * g3 * uLift * 0.07;
  vec2 w = (vUv - uWordsRect.xy) / uWordsRect.zw + 0.5;
  if (w.x > 0.0 && w.x < 1.0 && w.y > 0.0 && w.y < 1.0) {
    float k0 = floor(uWord);
    float f = uWord - k0;
    float a = wordRow(k0, w) * (1.0 - f) + wordRow(k0 + 1.0, w) * f;
    col = mix(col, vec3(0.95, 0.96, 0.99), a * uWordsOpacity);
  }
  col += (hash12(gl_FragCoord.xy) - 0.5) * 0.014;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const BEAM_FRAG = /* glsl */ `
uniform float uBeam;
uniform float uOn;
uniform float uAspect;
uniform vec3 uSignal;
varying vec2 vUv;
void main() {
  float dx = (vUv.x - uBeam) * uAspect;
  float core = exp(-pow(dx * 150.0, 2.0));
  float glow = exp(-pow(dx * 11.0, 2.0)) * 0.32;
  float halo = exp(-pow(dx * 3.2, 2.0)) * 0.07;
  float wake = smoothstep(0.02, -0.4, dx) * smoothstep(-1.4, -0.2, dx) * 0.035;
  float lines = 0.88 + 0.12 * sin(vUv.y * 700.0);
  float vf = 0.45 + 0.55 * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
  vec3 col = (vec3(1.0) * core * 1.1 + mix(uSignal, vec3(1.0), 0.35) * glow + uSignal * (halo + wake)) * lines * vf;
  gl_FragColor = vec4(col * uOn, 1.0);
}
`;

export const ORB_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
void main() {
  vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

export const ORB_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSpin;
uniform float uIntensity;
uniform vec3 uSignal;
varying vec3 vN;
varying vec3 vV;
varying vec3 vP;
float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), f.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), f.x), mix(h(i + vec3(0, 1, 1)), h(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = max(dot(N, V), 0.0);
  float fr = pow(1.0 - ndv, 2.4);
  vec3 p = vP * 3.2;
  float c = cos(uSpin), s = sin(uSpin);
  p.xz = mat2(c, -s, s, c) * p.xz;
  float n = noise(p * 1.1 + vec3(0.0, uTime * 0.15, 0.0)) * 0.6 + noise(p * 2.3) * 0.4;
  float bands = smoothstep(0.15, 0.95, sin(p.y * 3.4 + n * 5.0) * 0.5 + 0.5);
  float core = pow(ndv, 2.2);
  vec3 col = uSignal * (0.18 + bands * 0.62) * (0.35 + core);
  col += vec3(0.85, 1.0, 0.97) * pow(core, 3.0) * 0.45;
  col += mix(uSignal, vec3(1.0), 0.45) * fr * 1.5;
  gl_FragColor = vec4(col * uIntensity, 1.0);
}
`;

export const GLOW_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const GLOW_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float g = exp(-d * d * 5.0) * 0.8 + exp(-d * 14.0) * 0.6;
  gl_FragColor = vec4(uColor * g * uIntensity, 1.0);
}
`;

export const PARTICLE_VERT = /* glsl */ `
attribute vec3 aDir;
attribute vec4 aRnd;
uniform float uBurst;
uniform float uPx;
uniform vec3 uOrigin;
varying float vA;
varying float vHue;
void main() {
  float t = clamp((uBurst - aRnd.y * 0.25) / 0.75, 0.0, 1.0);
  float e = 1.0 - pow(1.0 - t, 3.0);
  vec3 p = uOrigin + aDir * aRnd.x * e * 1.15 + vec3(0.0, 0.3 * t, 0.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vA = (t > 0.0 && t < 1.0) ? (1.0 - t) * smoothstep(0.0, 0.05, t) : 0.0;
  gl_PointSize = aRnd.z * uPx * (1.0 - 0.45 * t) / max(-mv.z, 0.1);
  vHue = aRnd.w;
}
`;

export const PARTICLE_FRAG = /* glsl */ `
uniform vec3 uSignal;
varying float vA;
varying float vHue;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float s = exp(-dot(c, c) * 22.0);
  gl_FragColor = vec4(mix(uSignal, vec3(1.0), vHue) * s * vA, 1.0);
}
`;
