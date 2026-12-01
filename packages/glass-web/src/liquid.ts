/**
 * How the liquid moves: seven masses, each on its own slow path, and a light that drifts.
 * Ported unchanged from SplitIT (src/lib/glass/liquid.ts:7-27), so the web, a future Skia port
 * and SplitIT itself show the same liquid. `t` is liquid time in seconds, which LiquidWorld
 * advances at the mood's speed (so a scroll timeline can slow it, speed it or freeze it).
 */
const BLOB_SIZES = [0.36, 0.27, 0.21, 0.31, 0.17, 0.24, 0.19];

export const BLOB_COUNT = BLOB_SIZES.length;

/** Writes each mass's x, y and radius, in the screen's own units, into `out`. */
export function floatBlobs(t: number, w: number, h: number, out: Float32Array | number[]): void {
  const m = Math.min(w, h);
  for (let i = 0; i < BLOB_COUNT; i++) {
    const a = i * 2.399;
    const sx = 0.075 + 0.028 * ((i * 3) % 5);
    const sy = 0.062 + 0.024 * ((i * 2) % 5);
    out[i * 3] = w * (0.5 + 0.52 * Math.sin(t * sx + a));
    out[i * 3 + 1] = h * (0.5 + 0.54 * Math.sin(t * sy + a * 1.37 + 1.1));
    out[i * 3 + 2] = m * BLOB_SIZES[i] * (1 + 0.09 * Math.sin(t * 0.42 + i * 1.3));
  }
}

/** Where the light comes from at time t, before the pointer leans it: x and y, not yet unit length. */
export function lightBase(t: number): [number, number] {
  return [-0.52 + Math.sin(t * 0.3) * 0.42, -0.85 + Math.cos(t * 0.23) * 0.16];
}
