/**
 * The Applicant rig for the vertex shader, from assets-src/hero-v2/export/manifest.json:
 * pivots and the five poses as quaternions [x, y, z, w] in model space (+Y up, facing +Z).
 */
type Q = [number, number, number, number];

export const PIVOTS = {
  NECK: [0, 1, 0],
  SHOULDER_L: [0.232, 0.845, 0],
  SHOULDER_R: [-0.232, 0.845, 0],
  WRIST_R: [-0.162, 0.63, 0.285],
} as const;

const I: Q = [0, 0, 0, 1];
export const POSES: Record<string, Record<"head" | "armL" | "armR" | "phone" | "root", Q>> = {
  REF: {
    head: [0.13917, 0, 0, 0.99027],
    armL: I,
    armR: [-0.06976, 0, 0, 0.99756],
    phone: I,
    root: I,
  },
  SL: {
    head: [0.22474, -0.00981, -0.0425, 0.97344],
    armL: [-0.05226, 0.00274, -0.05226, 0.99726],
    armR: [0.08716, 0, 0, 0.99619],
    phone: I,
    root: [0.04362, 0, 0, 0.99905],
  },
  FL: {
    head: [-0.08716, 0, 0, 0.99619],
    armL: [-0.11825, -0.02948, 0.24012, 0.96306],
    armR: [-0.15584, 0.01363, -0.08608, 0.98393],
    phone: I,
    root: [-0.05234, 0, 0, 0.99863],
  },
  CH: {
    head: [-0.10453, 0, 0, 0.99452],
    armL: [-0.01923, -0.06705, 0.95892, 0.27497],
    armR: [-0.65832, -0.48813, -0.20655, 0.53449],
    phone: [0.15175, -0.20497, -0.77189, 0.58236],
    root: I,
  },
  UP: {
    head: [0.10453, 0, 0, 0.99452],
    armL: [-0.0871, 0.00304, -0.03477, 0.99559],
    armR: [-0.29237, 0, 0, 0.9563],
    phone: [0.53906, -0.232, -0.15434, 0.79484],
    root: I,
  },
};

/** Expression atlas cells (manifest atlas.index). */
export const FACES = {
  anxious: 0,
  refreshing: 1,
  slumped: 2,
  shocked: 3,
  wonder: 4,
  joy: 5,
  starEyes: 6,
  cheering: 7,
} as const;

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));
const v3 = (v: readonly number[]) => `vec3(${v.map(f).join(", ")})`;
const v4 = (v: readonly number[]) => `vec4(${v.map(f).join(", ")})`;

/** GLSL constants: NECK, SHOULDER_L, ..., and <POSE>_<PART> quaternions (e.g. UP_ARMR). */
export function rigGlsl(): string {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(PIVOTS)) lines.push(`const vec3 ${k} = ${v3(v)};`);
  for (const [pose, parts] of Object.entries(POSES)) {
    for (const [part, q] of Object.entries(parts)) {
      lines.push(`const vec4 ${pose}_${part.toUpperCase()} = ${v4(q)};`);
    }
  }
  return lines.join("\n");
}
