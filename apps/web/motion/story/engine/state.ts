/**
 * Shared engine state. Client-only (imported from lazy chunks). Nothing here touches React state
 * per frame: the clock and the frame loop write plain objects, probes read `window.__hero`.
 */
import type { ChapterId, Tier } from "../contract";

export type Switch = {
  t: number;
  kind: "tier" | "step";
  from: string | number;
  to: string | number;
  reason: string;
};

export const query = new URLSearchParams(window.location.search);
export const now = () => Math.round(performance.now());
export const isMobileLayout = () => window.matchMedia("(max-width: 767px)").matches;

/** The probe surface: `window.__hero` (Playwright scripts, ?debug=1). */
export const hero = {
  tier: "low" as Tier,
  reason: "",
  gpuTier: -1,
  renderer: "",
  isMobile: false,
  step: 0,
  dpr: 1,
  fps: 0,
  fpsLog: [] as { t: number; fps: number; step: number; story: number }[],
  switches: [] as Switch[],
  /** Story time in contract units, and the chapter it falls in. */
  t: 0,
  chapter: "c0" as ChapterId,
  /** Mounted 3D scenes. */
  slots: [] as string[],
  calls: 0,
  triangles: 0,
  liquid: "css",
  ready: false,
  /** Jump to a story time without smoothing (probes and screenshots). */
  go: (t: number) => {
    window.scrollTo(0, t * window.innerHeight);
  },
  /** Render the 3D layer once and return it as a WebP data URL (posters). Set by the stage. */
  capture: null as null | ((quality?: number) => string),
};

declare global {
  interface Window {
    __hero?: typeof hero;
  }
}
window.__hero = hero;

type Listener = () => void;
const listeners = new Set<Listener>();
const saveData = Boolean(
  (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
);
const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

/** Motion preferences and the pause control (WCAG 2.2.2). */
export const motion = {
  reduced: reducedQuery.matches,
  saveData,
  paused: false,
  visible: document.visibilityState === "visible",
  /** True while ambient loops may run. */
  get loopsOn() {
    return !this.paused && !this.reduced && !this.saveData && this.visible;
  },
  set(p: Partial<{ paused: boolean; visible: boolean; reduced: boolean }>) {
    Object.assign(this, p);
    listeners.forEach((l) => l());
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};

document.addEventListener("visibilitychange", () =>
  motion.set({ visible: document.visibilityState === "visible" }),
);
reducedQuery.addEventListener("change", () => motion.set({ reduced: reducedQuery.matches }));
