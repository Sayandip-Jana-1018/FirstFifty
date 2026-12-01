/**
 * S: everything the scenes and the world read, derived from story time on every clock update.
 * One plain object, written in place (no allocation). Each chapter contributes a beat function;
 * part 2 adds c3-c5 (and c6, c9) with `registerBeat` and leaves these alone.
 */
import { CHAPTERS, type ChapterId } from "../contract";
import type { Clock } from "./clock";
import { bump, easeInOut, seg, smooth } from "./math";

export const S = {
  /** Story time, contract units. */
  t: 0,
  /** Chapter progress, 0..1 each. */
  p: Object.fromEntries(CHAPTERS.map((c) => [c.id, 0])) as Record<ChapterId, number>,
  /** Ambient seconds: advances with dt * timeScale while loops run (the frame loop owns it). */
  time: 0,
  dt: 0,
  /** 1 normal, 0 frozen (bullet time at the end of c2). Drives the liquid and the 3D alike. */
  timeScale: 1,
  /** Liquid energy (LiquidWorld setIntensity). */
  intensity: 0.85,
  /** c0 -> c1: the camera's dive through the liquid, 0..1. */
  sink: 0,
  /** How much the c0 floaters are on stage. */
  float: 1,
  /** Card rain amount, 0..1. */
  rain: 0,
  /** Crimson mix for the 3D (windows, card glitch, crowd rim), 0..1. */
  red: 0,
  /** c2 progress, for the stamp slams. */
  stamp: 0,
  /** Crowd slump (end of c2), 0..1. */
  slump: 0,
  /** How busy the crowd is with its phones (refresh cycles), 0..1. */
  nod: 1,
  /**
   * The chapter-4 stadium wave (Applicant manifest, chapter4Wave): the front's position in metres
   * along x + 0.35 z, and whether it is on. Part 2 drives both; the crowd shader already follows.
   */
  wave: -40,
  waveOn: 0,
  /** Crowd presence (0 hides it, e.g. before the dive). */
  crowd: 0,
  /** City presence. */
  city: 0,
  /** Distant lightning activity, 0..1. */
  storm: 0,
  /** Liquid surface plane visibility (the dive), 0..1. */
  surface: 0,
  /**
   * Events written by scenes. glitchAt and shakeAt are performance.now() ms (the stage decays
   * them); flinchAt is ambient time (the crowd's flinch follows bullet time).
   */
  glitchAt: -1e9,
  shakeAt: -1e9,
  shakeAmp: 0,
  flinchAt: -100,
  /** Liquid palette this frame (display RGB 0..1), copied from the LiquidWorld controller. */
  fog: [0.07, 0.07, 0.2] as [number, number, number],
  glow: [0.9, 0.92, 1] as [number, number, number],
  c1: [0.36, 0.37, 0.9] as [number, number, number],
};
export type Beats = typeof S;

type Beat = (s: Beats) => void;
const BEAT_FNS: Beat[] = [];

/** Add a chapter's beat (runs after the earlier ones, so it may override them). */
export function registerBeat(fn: Beat): () => void {
  BEAT_FNS.push(fn);
  return () => {
    const i = BEAT_FNS.indexOf(fn);
    if (i >= 0) BEAT_FNS.splice(i, 1);
  };
}

/** c0-c2 (part 1). */
registerBeat((s) => {
  const t = s.t;
  s.sink = easeInOut(seg(t, 0.42, 1.6));
  s.float = 1 - seg(t, 1.1, 1.5);
  s.surface = bump(t, 0.3, 1.25);
  s.city = seg(t, 0.35, 0.8);
  s.crowd = seg(t, 0.6, 1.0);
  // The rain starts as we dive in; part 2's strike ends it (default: it fades out after c2).
  s.rain = seg(t, 0.62, 1.3) * (1 - seg(t, 4.15, 4.6));
  s.red = smooth(seg(t, 2.25, 2.8)) * (1 - seg(t, 4.05, 4.4));
  s.stamp = s.p.c2;
  s.slump = smooth(seg(s.p.c2, 0.64, 0.92));
  s.storm = seg(t, 2.45, 2.85) * (1 - seg(t, 3.95, 4.15));
  // Bullet time: the noise ends frozen mid-air, so part 2's strike lands on a still world.
  // Default after c2 (until part 2 owns c3): time resumes gently.
  s.timeScale = t < 4 ? 1 - easeInOut(seg(s.p.c2, 0.74, 0.98)) : seg(t, 4.2, 4.6);
  s.intensity = 0.85 - 0.2 * s.sink + 0.55 * s.red * (1 - seg(s.p.c2, 0.8, 1) * 0.5);
});

export function computeBeats(clock: Clock) {
  S.t = clock.time();
  for (const c of CHAPTERS) S.p[c.id] = clock.chapter(c.id);
  for (const fn of BEAT_FNS) fn(S);
}
