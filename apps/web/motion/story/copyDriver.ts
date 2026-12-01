/**
 * The copy driver: fades each cinematic chapter's copy in and out on its own scroll range and
 * reveals its words one by one. Tiny and dependency-free, so it runs at hydration, long before
 * the 3D engine loads; it only writes opacity and transform (no layout, CLS stays 0).
 * Also handles the in-page links (`data-scroll`), smoothly, through the engine once it is up.
 */

type Word = { el: HTMLElement; at: number; o: number };
type BeatState = {
  el: HTMLElement;
  id: string;
  start: number;
  end: number;
  words: Word[];
  ctas: HTMLElement | null;
  o: number;
  y: number;
};

declare global {
  interface Window {
    /** Set by the engine (Lenis) once it boots: scroll to a story time in contract units. */
    __ffsScrollTo?: (t: number, done?: () => void) => void;
  }
}

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Story time (contract units) for each in-page link target: where its copy sits centre stage. */
export const LINK_TIME: Record<string, number> = { top: 0, c1: 1.35, c9: 13.2 };

export function unitPx(): number {
  const probe = document.querySelector<HTMLElement>(".ffs-u");
  return probe?.getBoundingClientRect().height || window.innerHeight;
}

export function startCopyDriver(): () => void {
  const beats: BeatState[] = Array.from(document.querySelectorAll<HTMLElement>(".ffs-beat")).map(
    (el) => ({
      el,
      id: el.dataset.ch ?? "",
      start: Number(el.dataset.start),
      end: Number(el.dataset.end),
      words: Array.from(el.querySelectorAll<HTMLElement>(".ffs-w[data-at]")).map((w) => ({
        el: w,
        at: Number(w.dataset.at),
        o: -1,
      })),
      ctas: el.querySelector<HTMLElement>(".ffs-ctas"),
      o: -1,
      y: -1,
    }),
  );
  const last = beats[beats.length - 1];
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let u = unitPx();
  let frame = 0;

  const update = () => {
    frame = 0;
    const t = window.scrollY / u;
    const reduced = motionQuery.matches;
    for (const b of beats) {
      const fadeIn = b.start === 0 ? 1 : smooth((t - (b.start - 0.3)) / 0.34);
      // The last cinematic beat clears the stage before the product chapters rise over it.
      const outAt = b === last ? b.end - 0.75 : b.end - 0.34;
      const fadeOut = 1 - smooth((t - outAt) / 0.26);
      const o = Math.round(Math.min(fadeIn, fadeOut) * 1000) / 1000;
      const y = reduced ? 0 : Math.round(((1 - fadeIn) * 30 - (1 - fadeOut) * 24) * 10) / 10;
      if (o !== b.o || y !== b.y) {
        b.el.style.opacity = String(o);
        b.el.style.transform = y ? `translate3d(0, ${y}px, 0)` : "";
        b.el.style.pointerEvents = o > 0.6 ? "auto" : "none";
        if (b.ctas) b.ctas.style.visibility = o > 0.05 ? "" : "hidden";
        b.o = o;
        b.y = y;
      }
      if (b.words.length && o > 0) {
        const p = (t - b.start) / (b.end - b.start);
        for (const w of b.words) {
          const wo = Math.round((0.16 + 0.84 * smooth((p - w.at + 0.07) / 0.07)) * 100) / 100;
          if (wo !== w.o) {
            w.el.style.opacity = String(wo);
            w.o = wo;
          }
        }
      }
    }
  };
  const request = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  const resize = new ResizeObserver(() => {
    u = unitPx();
    request();
  });
  const probe = document.querySelector(".ffs-u");
  if (probe) resize.observe(probe);

  const onClick = (e: MouseEvent) => {
    const link = (e.target as Element | null)?.closest?.<HTMLElement>("[data-scroll]");
    const key = link?.dataset.scroll;
    if (!key || !(key in LINK_TIME) || e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const t = LINK_TIME[key];
    const land = () => {
      if (key !== "c9") return;
      const field = document.querySelector<HTMLElement>("#c9 input, #c9 button, #c9 a");
      field?.focus({ preventScroll: true });
    };
    if (window.__ffsScrollTo) window.__ffsScrollTo(t, land);
    else {
      window.scrollTo({ top: t * u, behavior: motionQuery.matches ? "auto" : "smooth" });
      land();
    }
  };

  window.addEventListener("scroll", request, { passive: true });
  document.addEventListener("click", onClick);
  update();
  return () => {
    window.removeEventListener("scroll", request);
    document.removeEventListener("click", onClick);
    resize.disconnect();
    if (frame) cancelAnimationFrame(frame);
  };
}
