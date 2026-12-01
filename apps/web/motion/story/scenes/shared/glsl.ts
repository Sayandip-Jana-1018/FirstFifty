/**
 * Shared GLSL. Every custom shader works in display space (the canvas is created `flat linear`,
 * and LiquidWorld palettes are display RGB), so colours match the CSS around them.
 */

export const HASH = /* glsl */ `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

export const QUAT = /* glsl */ `
vec4 qmul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec3 qrot(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
// From identity towards q by weight w (nlerp: fine for the poses' small angles).
vec4 qw(vec4 q, float w) { return normalize(mix(vec4(0.0, 0.0, 0.0, 1.0), q, w)); }
vec4 qaxis(vec3 axis, float a) { return vec4(axis * sin(a * 0.5), cos(a * 0.5)); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
`;

/** Distance fog towards the liquid's colour: 0 near, 1 far. */
export const FOG = /* glsl */ `
uniform vec3 uFog;
uniform vec2 uFogRange;
float fogAmount(float dist) { return smoothstep(uFogRange.x, uFogRange.y, dist); }
`;

export const vec3Of = (c: readonly number[]) => [c[0], c[1], c[2]] as [number, number, number];

/** A hex colour as display RGB 0..1 (no colour-space conversion: shaders work in display space). */
export function displayRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
