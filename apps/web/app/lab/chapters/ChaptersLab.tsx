"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { GlassButton, LiquidWorld, cx } from "@firstfifty/glass-web";
import {
  CHAPTERS,
  STORY_LENGTH_VH,
  type ChapterId,
  type StoryClock,
  type Tier,
} from "@/motion/story/contract";
import { productChapters, type ProductChapterId } from "@/motion/chapters-product";
import "./lab.css";

const IDS: ProductChapterId[] = ["c6", "c7", "c8", "c9", "c10"];
const TIERS: Tier[] = ["high", "mid", "low"];
const ORDER = CHAPTERS.map((c) => c.id);
const PLAY_MS = 7000;

/** A stand-in for the cinematic build's StoryClock: one chapter at a time, scrubbed by hand. */
function createFakeClock(id: ChapterId, p: number) {
  let current = id;
  let progress = p;
  const listeners = new Set<() => void>();
  const clock: StoryClock = {
    global() {
      const c = CHAPTERS.find((x) => x.id === current)!;
      return (c.start + progress * (c.end - c.start)) / STORY_LENGTH_VH;
    },
    chapter(other) {
      if (other === current) return progress;
      return ORDER.indexOf(other) < ORDER.indexOf(current) ? 1 : 0;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
  return {
    clock,
    get: () => progress,
    set(nextId: ChapterId, value: number) {
      current = nextId;
      progress = Math.min(1, Math.max(0, value));
      listeners.forEach((l) => l());
    },
  };
}

function pick<T extends string>(value: string | null, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

/**
 * /lab/chapters: chapters 6-10 alone on the brand LiquidWorld, driven by a fake clock with a
 * scrubber and a play button, plus tier, reduced-motion, theme and ambient-pause toggles.
 * URL: ?chapter=c7&p=0.6&tier=mid&rm=1&theme=light&ui=0 (ui=0 hides the controls for screenshots).
 */
export function ChaptersLab() {
  const params = useSearchParams();
  const [chapter, setChapter] = useState<ProductChapterId>(() =>
    pick(params.get("chapter"), IDS, "c6"),
  );
  const [tier, setTier] = useState<Tier>(() => pick(params.get("tier"), TIERS, "high"));
  const [reduced, setReduced] = useState(() => params.get("rm") === "1");
  const [theme, setTheme] = useState<"dark" | "light">(() =>
    params.get("theme") === "light" ? "light" : "dark",
  );
  const [ambientPaused, setAmbientPaused] = useState(false);
  const [playing, setPlaying] = useState(false);
  const showUi = params.get("ui") !== "0";
  const [fake] = useState(() =>
    createFakeClock(pick(params.get("chapter"), IDS, "c6"), Number(params.get("p") ?? 0.6)),
  );
  const rangeRef = useRef<HTMLInputElement>(null);
  const outRef = useRef<HTMLOutputElement>(null);

  const show = (v: number) => {
    if (rangeRef.current) rangeRef.current.value = String(Math.round(v * 1000));
    if (outRef.current) outRef.current.textContent = v.toFixed(2);
  };

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = theme;
    html.dataset.accent = "brand";
  }, [theme]);

  useEffect(() => {
    const html = document.documentElement;
    if (ambientPaused) html.dataset.motion = "paused";
    else delete html.dataset.motion;
  }, [ambientPaused]);

  useEffect(() => {
    fake.set(chapter, fake.get());
  }, [fake, chapter]);

  // Play: drive the fake clock frame by frame, the way scrolling drives the real one.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const startP = fake.get() >= 0.999 ? 0 : fake.get();
    const t0 = performance.now();
    const step = (now: number) => {
      const v = Math.min(1, startP + (now - t0) / PLAY_MS);
      fake.set(chapter, v);
      show(v);
      if (v < 1) raf = requestAnimationFrame(step);
      else setPlaying(false);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, fake, chapter]);

  const { Static, Enhanced } = productChapters[chapter];
  const key = `${chapter}-${tier}-${reduced}`;

  return (
    <div data-ffp-lab="" className="ffp-lab">
      <LiquidWorld world="brand" mode={theme} paused={ambientPaused} />
      <Static key={`s-${key}`} />
      <Enhanced key={`e-${key}`} tier={tier} reducedMotion={reduced} clock={fake.clock} />

      {showUi && (
        <div
          className="ff-glass ffp-lab__bar"
          data-material="frost"
          data-radius="sheet"
          data-elevation="overlay"
          role="region"
          aria-label="Chapter lab controls"
        >
          <div className="ffp-lab__group" role="group" aria-label="Chapter">
            {IDS.map((id) => (
              <GlassButton
                key={id}
                size="sm"
                variant={id === chapter ? "primary" : "secondary"}
                aria-pressed={id === chapter}
                onClick={() => setChapter(id)}
              >
                {id}
              </GlassButton>
            ))}
          </div>
          <div className="ffp-lab__scrub">
            <GlassButton
              size="sm"
              variant="secondary"
              onClick={() => setPlaying((v) => !v)}
              aria-pressed={playing}
            >
              {playing ? "Pause" : "Play"}
            </GlassButton>
            <label htmlFor="ffp-lab-range" className="sr-only">
              Chapter progress
            </label>
            <input
              id="ffp-lab-range"
              ref={rangeRef}
              type="range"
              min={0}
              max={1000}
              defaultValue={Math.round(fake.get() * 1000)}
              onInput={(e) => {
                setPlaying(false);
                const v = Number(e.currentTarget.value) / 1000;
                fake.set(chapter, v);
                show(v);
              }}
            />
            <output ref={outRef} htmlFor="ffp-lab-range" className="ffp-lab__out">
              {fake.get().toFixed(2)}
            </output>
          </div>
          <div className="ffp-lab__group" role="group" aria-label="Tier">
            {TIERS.map((t) => (
              <GlassButton
                key={t}
                size="sm"
                variant={t === tier ? "primary" : "secondary"}
                aria-pressed={t === tier}
                onClick={() => setTier(t)}
              >
                {t}
              </GlassButton>
            ))}
          </div>
          <div className="ffp-lab__group">
            <label className={cx("ffp-lab__check")}>
              <input
                type="checkbox"
                checked={reduced}
                onChange={(e) => setReduced(e.currentTarget.checked)}
              />
              Reduced motion
            </label>
            <label className="ffp-lab__check">
              <input
                type="checkbox"
                checked={ambientPaused}
                onChange={(e) => setAmbientPaused(e.currentTarget.checked)}
              />
              Pause ambient
            </label>
            <label className="ffp-lab__check">
              <input
                type="checkbox"
                checked={theme === "light"}
                onChange={(e) => setTheme(e.currentTarget.checked ? "light" : "dark")}
              />
              Light
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
