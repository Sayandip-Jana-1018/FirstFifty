/**
 * Drives the LiquidWorld from story time: each chapter's world and mood from the contract,
 * mixed across chapter boundaries, plus energy and the clock (bullet time) from the beats.
 * Works for both renderers (WebGL and the CSS poster). Part 2 adds the strike with a hook.
 */
import type { LiquidWorldHandle } from "@firstfifty/glass-web";
import { CHAPTERS } from "../contract";
import { S, type Beats } from "./beats";
import { chapterAt } from "./clock";
import { smooth } from "./math";

/** The mix runs from `BEFORE` units before a boundary to `AFTER` units after it. */
const BEFORE = 0.42;
const AFTER = 0.18;

type Hook = (world: LiquidWorldHandle, s: Beats) => void;
const hooks: Hook[] = [];
/** Extra world driving after the defaults (part 2: `world.strike()` as c3 crosses its beat). */
export function registerWorldHook(fn: Hook): () => void {
  hooks.push(fn);
  return () => {
    const i = hooks.indexOf(fn);
    if (i >= 0) hooks.splice(i, 1);
  };
}

const last = { intensity: -1, timeScale: -1 };

export function driveWorld(world: LiquidWorldHandle) {
  const t = S.t;
  let i = chapterAt(t);
  // Inside the lead-in of the next boundary, mix from this chapter into the next.
  let k = 0;
  if (i < CHAPTERS.length - 1 && t > CHAPTERS[i].end - BEFORE) {
    k = smooth((t - (CHAPTERS[i].end - BEFORE)) / (BEFORE + AFTER));
  } else if (i > 0 && t < CHAPTERS[i].start + AFTER) {
    i -= 1;
    k = smooth((t - (CHAPTERS[i].end - BEFORE)) / (BEFORE + AFTER));
  }
  const a = CHAPTERS[i];
  const b = CHAPTERS[Math.min(i + 1, CHAPTERS.length - 1)];
  world.mixWorlds(a.world, b.world, k);
  world.mixMoods(a.mood, b.mood, k);

  const intensity = Math.round(S.intensity * 200) / 200;
  if (intensity !== last.intensity) {
    world.setIntensity(intensity, 0);
    last.intensity = intensity;
  }
  const timeScale = Math.round(S.timeScale * 200) / 200;
  if (timeScale !== last.timeScale) {
    world.setTimeScale(timeScale, 0);
    last.timeScale = timeScale;
  }
  for (const h of hooks) h(world, S);

  // The 3D reads the mixed palette (fog, sky tint) from here.
  const pal = world.controller.palette;
  for (let j = 0; j < 3; j++) {
    S.fog[j] = pal.a1[j];
    S.glow[j] = pal.glow[j];
    S.c1[j] = pal.c1[j];
  }
}
