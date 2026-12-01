import { useEffect } from "react";
import { gsap } from "gsap";
import type { ChapterId, ChapterProps } from "../story/contract";
import { PHONE_FRAME } from "./phone-frame";

/** full: everything. lite: the mid tier, lighter motion. fade: low tier and reduced motion, final states with fades. */
export type MotionMode = "full" | "lite" | "fade";

export interface BuildContext {
  root: HTMLElement;
  mode: MotionMode;
  /** querySelectorAll inside the chapter, as an array. */
  q: <T extends Element = HTMLElement>(selector: string) => T[];
  /** The first match inside the chapter (throws a clear error if the Static markup changed). */
  one: <T extends Element = HTMLElement>(selector: string) => T;
}

export interface Built {
  /** A paused timeline of duration 1, scrubbed by the chapter's progress. */
  tl?: gsap.core.Timeline;
  /** Called after the timeline on every progress change (counters, one-shot triggers). */
  update?: (p: number) => void;
  /** Re-measure (threads, phone scale) after a resize. */
  layout?: () => void;
  cleanup?: () => void;
}

export function modeOf({ tier, reducedMotion }: Pick<ChapterProps, "tier" | "reducedMotion">) {
  if (reducedMotion || tier === "low") return "fade" satisfies MotionMode;
  return tier === "mid" ? ("lite" satisfies MotionMode) : ("full" satisfies MotionMode);
}

/** 0..1 inside [a, b], clamped. */
export const seg = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));

/** Scale every phone screen in the chapter to its frame: exact, from the frame's rendered height. */
export function fitPhones(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("[data-ffp-phone]").forEach((phone) => {
    const h = phone.getBoundingClientRect().height;
    if (h > 0) phone.style.setProperty("--ffp-phone-k", String(h / PHONE_FRAME.logicalHeight));
  });
}

/**
 * The engine behind every product chapter's Enhanced component. Finds the chapter's Static root
 * (`[data-ffp-chapter="cN"]`), marks it enhanced with a motion mode, builds a paused GSAP timeline
 * and scrubs it from `clock.chapter(id)` inside `clock.subscribe`: no React state per frame.
 * Enhanced c6-c9 hold on a fixed stage while their progress is inside (0, 1) and fade at the ends.
 * Unmounting reverts every inline style GSAP wrote.
 */
export function useChapter(
  id: ChapterId,
  { tier, reducedMotion, clock }: ChapterProps,
  build: (ctx: BuildContext) => Built,
) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(`[data-ffp-chapter="${id}"]`);
    if (!root) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[chapters-product] ${id}: render its Static before mounting Enhanced.`);
      }
      return;
    }
    const mode = modeOf({ tier, reducedMotion });
    root.dataset.ffpMotion = mode;
    fitPhones(root);

    let built: Built = {};
    const ctx = gsap.context(() => {
      built = build({
        root,
        mode,
        q: (s) => Array.from(root.querySelectorAll(s)),
        one: (s) => {
          const el = root.querySelector(s);
          if (!el) throw new Error(`[chapters-product] ${id}: missing ${s}`);
          return el as never;
        },
      });
    }, root);

    let last = -1;
    const apply = () => {
      const p = clock.chapter(id);
      if (Math.abs(p - last) < 1e-5) return;
      last = p;
      // On stage only inside its own range, with a short fade at each end (c10 stays in flow).
      const a = id === "c6" ? 0.04 : 0;
      const vis = id === "c10" ? 1 : Math.min(seg(p, a, a + 0.06), 1 - seg(p, 0.94, 1));
      root.style.setProperty("--ffp-vis", vis.toFixed(3));
      root.toggleAttribute("data-ffp-on", vis > 0.001);
      built.tl?.progress(p);
      built.update?.(p);
    };
    // Render every tween once so scrubbing backwards from any point is exact, then go to now.
    built.tl?.progress(1).progress(0);
    apply();
    const unsubscribe = clock.subscribe(apply);

    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        fitPhones(root);
        built.layout?.();
      });
    });
    ro.observe(root.querySelector(".ffp-stage") ?? root);
    built.layout?.();

    // Keyboard and screen-reader focus brings a chapter's final state forward, wherever the scroll is.
    const onFocusIn = () => root.setAttribute("data-ffp-focus", "");
    const onFocusOut = (e: FocusEvent) => {
      if (!root.contains(e.relatedTarget as Node | null)) root.removeAttribute("data-ffp-focus");
    };
    root.addEventListener("focusin", onFocusIn);
    root.addEventListener("focusout", onFocusOut);

    return () => {
      unsubscribe();
      ro.disconnect();
      cancelAnimationFrame(raf);
      built.cleanup?.();
      ctx.revert();
      root.removeEventListener("focusin", onFocusIn);
      root.removeEventListener("focusout", onFocusOut);
      delete root.dataset.ffpMotion;
      root.removeAttribute("data-ffp-on");
      root.removeAttribute("data-ffp-focus");
      root.style.removeProperty("--ffp-vis");
      root.querySelectorAll<HTMLElement>("[data-ffp-phone]").forEach((el) => {
        el.style.removeProperty("--ffp-phone-k");
      });
    };
  }, [id, tier, reducedMotion, clock, build]);
}

/** Write a counter's text without React: used by the orb and the meter while they fill. */
export function counter(el: Element | null | undefined) {
  if (!el) return { set: () => {}, restore: () => {} };
  const original = el.textContent;
  let shown = original;
  return {
    set(v: number) {
      const t = String(Math.round(v));
      if (t !== shown) {
        el.textContent = t;
        shown = t;
      }
    },
    restore() {
      el.textContent = original;
    },
  };
}
