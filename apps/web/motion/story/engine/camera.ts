/**
 * One continuous camera path through the story, no cuts: keys at story times, Catmull-Rom between
 * them. World space is metres, +Y up; the city floor is y = 0, the liquid surface y = 20 and the
 * arrival's sky (c0) around y = 24. Part 2 appends keys for c3 onwards with `addCameraKeys`.
 */
import type { Vector3 } from "three";

export type CamKey = {
  t: number;
  pos: [number, number, number];
  look: [number, number, number];
  /**
   * Portrait screens: distance to step back along the view (negative steps in: the narrow view
   * frames a few figures up close), and how far to raise the look target.
   */
  back?: number;
  up?: number;
};

export const SURFACE_Y = 20;
export const SKY_Y = 24;

const KEYS: CamKey[] = [
  // c0 Arrival: the cards float around the headline in the sky world.
  { t: 0, pos: [0, 24.2, 11], look: [0, 23.95, 0], back: 4 },
  { t: 0.42, pos: [0, 23.9, 10.6], look: [0, 23.2, 0], back: 4 },
  // The dive: tilt down and sink through the liquid surface into the night city.
  { t: 0.85, pos: [0, 19.2, 12], look: [0, 10, -4], back: 3 },
  { t: 1.25, pos: [0, 6.6, 13], look: [0, 2.2, -5], back: 1 },
  // c1 The crowd: street level, a slow push in.
  { t: 1.62, pos: [0, 2.7, 11.2], look: [0, 1.45, -3], back: -1.6, up: 0.7 },
  { t: 2.5, pos: [0.55, 2.25, 9.8], look: [0, 1.4, -2], back: -1.2, up: 0.7 },
  // c2 The noise: closer, a little lower, the storm behind.
  { t: 3.3, pos: [-0.35, 2.05, 8.7], look: [0, 1.45, -2], back: -0.6, up: 0.7 },
  { t: 4.0, pos: [0, 2.15, 9.2], look: [0, 1.6, -2], back: -0.6, up: 0.7 },
  // Hold for part 2 (the strike).
  { t: 4.6, pos: [0, 2.4, 10], look: [0, 2.0, -2], back: 0, up: 0.5 },
];

export function addCameraKeys(keys: CamKey[]) {
  KEYS.push(...keys);
  KEYS.sort((a, b) => a.t - b.t);
}

function cr(p0: number, p1: number, p2: number, p3: number, u: number) {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

/** Writes the camera position and look target for story time t. `portrait` steps back by `back`. */
export function evalCamera(t: number, portrait: number, pos: Vector3, look: Vector3) {
  const n = KEYS.length;
  let i = 0;
  while (i < n - 2 && t >= KEYS[i + 1].t) i++;
  const k0 = KEYS[Math.max(0, i - 1)];
  const k1 = KEYS[i];
  const k2 = KEYS[Math.min(n - 1, i + 1)];
  const k3 = KEYS[Math.min(n - 1, i + 2)];
  const u = k2.t > k1.t ? Math.min(1, Math.max(0, (t - k1.t) / (k2.t - k1.t))) : 0;
  pos.set(
    cr(k0.pos[0], k1.pos[0], k2.pos[0], k3.pos[0], u),
    cr(k0.pos[1], k1.pos[1], k2.pos[1], k3.pos[1], u),
    cr(k0.pos[2], k1.pos[2], k2.pos[2], k3.pos[2], u),
  );
  look.set(
    cr(k0.look[0], k1.look[0], k2.look[0], k3.look[0], u),
    cr(k0.look[1], k1.look[1], k2.look[1], k3.look[1], u),
    cr(k0.look[2], k1.look[2], k2.look[2], k3.look[2], u),
  );
  if (portrait > 0) {
    const back = cr(k0.back ?? 4, k1.back ?? 4, k2.back ?? 4, k3.back ?? 4, u) * portrait;
    // Step back along the view direction.
    const dx = pos.x - look.x;
    const dy = pos.y - look.y;
    const dz = pos.z - look.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    pos.x += (dx / len) * back;
    pos.y += (dy / len) * back;
    pos.z += (dz / len) * back;
    look.y += cr(k0.up ?? 0, k1.up ?? 0, k2.up ?? 0, k3.up ?? 0, u) * portrait;
  }
}
