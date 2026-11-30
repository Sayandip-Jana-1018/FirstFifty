// Shared, mutable state. The master timeline writes `S`; the 3D scene and the 2D stage read it every frame.
// No React state is touched per frame.

export type Tier = 'high' | 'mid' | 'low';

/** Timeline-driven values (timeline time is in "beat units": 6 for the whole story). */
export const S = {
  t: 0, // timeline time 0..6
  push: 0, // scroll-driven stream push (s1)
  flow: 1, // ambient stream speed factor (1 in s1, 0 in s2-s3: bullet time)
  beam: -0.2, // scanner blade position in NDC 0..1 (-0.2..1.25 over s2)
  beamOn: 0,
  fall: 0, // finishes every shard and dissolve after the sweep
  gather: 0, // s3 real cards fly together
  card: 0, // hero card presence
  flash: 0, // fusion flash
  flip: 0, // s4 flip to the back
  orb: 0, // s4 orb spin-up
  recede: 0, // s5 card recedes behind the glass sheet
  platform: 0, // s6 card tilts to a glass platform
  env: 0, // s6 envelope descent
  flap: 0,
  letter: 0,
  burst: 0,
  camZ: 9.5,
  camX: 0,
  camY: 0,
  word: 0, // display word index as a float (crossfade)
};

export type Switch = { t: number; kind: 'tier' | 'step'; from: string | number; to: string | number; reason: string };

export const hero = {
  tier: 'low' as Tier,
  reason: '',
  step: 0,
  dpr: 1,
  fps: 0,
  calls: 0,
  triangles: 0,
  renderer: '',
  gpuTier: -1 as number,
  fpsLog: [] as { t: number; fps: number; step: number }[],
  switches: [] as Switch[],
  assets: { manifest: false, glb: [] as string[], placeholders: [] as string[] },
  memory: { textures: 0, geometries: 0, textureBytes: 0, parts: {} as Record<string, number> },
  ready: false,
};
(window as unknown as { __hero: typeof hero }).__hero = hero;

/** Motion preferences and the pause control. */
type Listener = () => void;
const listeners = new Set<Listener>();
export const motion = {
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  saveData: Boolean((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData),
  paused: false,
  visible: document.visibilityState === 'visible',
  storyInView: true,
  /** True when ambient loops may run right now. */
  get loopsOn() {
    return !this.paused && !this.reduced && !this.saveData && this.visible && this.storyInView && hero.tier !== 'low';
  },
  set(p: Partial<{ paused: boolean; visible: boolean; storyInView: boolean }>) {
    Object.assign(this, p);
    document.documentElement.classList.toggle('loops-on', this.loopsOn);
    listeners.forEach((l) => l());
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => { listeners.delete(l); };
  },
};

document.addEventListener('visibilitychange', () => motion.set({ visible: document.visibilityState === 'visible' }));

export const isMobileLayout = () => window.matchMedia('(max-width: 899px)').matches;
export const query = new URLSearchParams(location.search);
export const now = () => Math.round(performance.now());
