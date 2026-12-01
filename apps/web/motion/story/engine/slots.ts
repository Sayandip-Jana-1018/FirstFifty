/**
 * The 3D scenes and when they live. Each scene is its own lazy chunk; the stage prefetches it
 * PREFETCH units before its range, mounts it PRELOAD units before (so geometry and shaders are
 * ready before it is seen) and unmounts it LINGER units after. Part 2 adds c3-c5, the c6 phone
 * dive and the c9 envelope here, and extends `crowd` with c4 and c9 ranges.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from "react";

export type Quality = {
  step: number;
  dpr: number;
  /** Applicants drawn, and how many of them (the nearest) use LOD0. */
  crowd: number;
  crowdNear: number;
  rain: number;
  towers: number;
  /** Mirror pass for the crowd and towers on the floor. */
  reflections: boolean;
};

export type SceneProps = { quality: Quality; mobile: boolean };

export type Slot = {
  id: string;
  ranges: [number, number][];
  prefetch: () => Promise<unknown>;
  Component: LazyExoticComponent<ComponentType<SceneProps>>;
};

export const PREFETCH = 2;
export const PRELOAD = 0.9;
export const LINGER = 0.35;

function slot(
  id: string,
  ranges: [number, number][],
  load: () => Promise<{ default: ComponentType<SceneProps> }>,
): Slot {
  return { id, ranges, prefetch: load, Component: lazy(load) };
}

export const SLOTS: Slot[] = [
  slot("cards", [[0, 4.5]], () => import("../scenes/cards/Cards")),
  slot("city", [[0.3, 4.8]], () => import("../scenes/city/City")),
  slot("crowd", [[0.55, 4.8]], () => import("../scenes/crowd/Crowd")),
  slot("storm", [[2.2, 4.2]], () => import("../scenes/storm/Storm")),
];

export function registerSlot(s: Slot) {
  SLOTS.push(s);
}

export const slotWanted = (s: Slot, t: number, lead: number, linger: number) =>
  s.ranges.some(([a, b]) => t >= a - lead && t <= b + linger);
