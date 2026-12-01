/**
 * The single scroll clock (contract.ts, StoryClock): one GSAP timeline, 15.5 units long with a
 * label per chapter, scrubbed by one ScrollTrigger. Time t (contract units) = scrollY / unit, where
 * the unit is the same `--ffs-u` the layout uses (a viewport height on desktop, 13/15.5 of one on
 * mobile). Lenis smooths the wheel on desktop only. Reads are allocation-free.
 */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { CHAPTERS, STORY_LENGTH_VH, type ChapterId, type StoryClock } from "../contract";
import { unitPx } from "../copyDriver";
import { clamp01 } from "./math";
import { hero } from "./state";

export interface Clock extends StoryClock {
  /** Story time in contract units (0..15.5; the page may end a little before 15.5). */
  time(): number;
  /** The largest time the page can reach (the last chapter's progress ends here). */
  maxTime(): number;
  unit(): number;
  /** Smoothly scroll to a story time. */
  scrollTo(t: number, done?: () => void): void;
  /** Jump to a story time at once (probes, screenshots). */
  jump(t: number): void;
  readonly timeline: gsap.core.Timeline;
  readonly lenis: Lenis | null;
  destroy(): void;
}

const N = CHAPTERS.length;
const STARTS = CHAPTERS.map((c) => c.start);
const ENDS = CHAPTERS.map((c) => c.end);
const INDEX = Object.fromEntries(CHAPTERS.map((c, i) => [c.id, i])) as Record<ChapterId, number>;

export function chapterAt(t: number): number {
  for (let i = N - 1; i >= 0; i--) if (t >= STARTS[i]) return i;
  return 0;
}

export function createClock({ smooth, reduced }: { smooth: boolean; reduced: boolean }): Clock {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  let u = unitPx();
  const measureMax = () =>
    Math.max(1, (document.documentElement.scrollHeight - window.innerHeight) / u);
  let maxT = measureMax();

  let lenis: Lenis | null = null;
  let tick: ((time: number) => void) | null = null;
  if (smooth) {
    lenis = new Lenis({ autoRaf: false, lerp: 0.11, smoothWheel: true, wheelMultiplier: 0.9 });
    lenis.on("scroll", ScrollTrigger.update);
    tick = (time: number) => lenis!.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
  }

  const timeline = gsap.timeline({ paused: true, defaults: { ease: "none" } });
  for (const c of CHAPTERS) timeline.addLabel(c.id, c.start);
  timeline.set({}, {}, STORY_LENGTH_VH);

  const listeners = new Set<() => void>();
  const notify = () => {
    const t = timeline.time();
    hero.t = Math.round(t * 1000) / 1000;
    hero.chapter = CHAPTERS[chapterAt(t)].id;
    listeners.forEach((fn) => fn());
  };
  timeline.eventCallback("onUpdate", notify);

  const trigger = ScrollTrigger.create({
    start: 0,
    end: () => STORY_LENGTH_VH * unitPx(),
    scrub: smooth || reduced ? true : 0.3,
    animation: timeline,
    invalidateOnRefresh: true,
    onRefresh: () => {
      u = unitPx();
      maxT = measureMax();
    },
  });

  const scrollTo = (t: number, done?: () => void) => {
    const y = t * u;
    if (lenis) lenis.scrollTo(y, { duration: 1.6, onComplete: () => done?.() });
    else {
      window.scrollTo({ top: y, behavior: reduced ? "auto" : "smooth" });
      done?.();
    }
  };
  const jump = (t: number) => {
    const y = t * u;
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
    ScrollTrigger.update();
    timeline.time(Math.min(t, STORY_LENGTH_VH));
  };
  window.__ffsScrollTo = scrollTo;
  hero.go = jump;

  return {
    timeline,
    lenis,
    time: () => timeline.time(),
    maxTime: () => maxT,
    unit: () => u,
    global: () => clamp01(timeline.time() / maxT),
    chapter: (id: ChapterId) => {
      const i = INDEX[id];
      const end = i === N - 1 ? Math.min(ENDS[i], maxT) : ENDS[i];
      return clamp01((timeline.time() - STARTS[i]) / Math.max(0.001, end - STARTS[i]));
    },
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    scrollTo,
    jump,
    destroy: () => {
      trigger.kill();
      timeline.kill();
      if (tick) gsap.ticker.remove(tick);
      lenis?.destroy();
      listeners.clear();
      if (window.__ffsScrollTo === scrollTo) delete window.__ffsScrollTo;
    },
  };
}
