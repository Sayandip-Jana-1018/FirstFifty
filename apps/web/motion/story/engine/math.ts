/** Small, allocation-free helpers for scroll-driven beats. */

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** 0..1 as x goes from a to b. */
export const seg = (x: number, a: number, b: number) => clamp01((x - a) / (b - a));
export const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Motion tokens (MOTION-3D.md): standard and emphasized, as cheap polynomial stand-ins. */
export const easeStandard = (x: number) => 1 - (1 - clamp01(x)) ** 3;
export const easeEmphasized = (x: number) => 1 - (1 - clamp01(x)) ** 5;
export const easeInOut = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};
/** A one-off bump: 0 outside [a, b], 1 in the middle. */
export const bump = (x: number, a: number, b: number) => {
  const t = seg(x, a, b);
  return Math.sin(t * Math.PI);
};
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
