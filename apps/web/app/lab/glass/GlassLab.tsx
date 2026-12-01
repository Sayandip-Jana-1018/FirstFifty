"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { brand } from "@firstfifty/brand";
import type { AccentName, MoodName, ThemeMode, WorldName } from "@firstfifty/design-tokens";
import {
  GlassButton,
  GlassSurface,
  GlassTile,
  LiquidWorld,
  moodOf,
  type GlassMaterial,
  type LiquidWorldHandle,
  type RendererPreference,
} from "@firstfifty/glass-web";

declare global {
  interface Window {
    /** The lab's LiquidWorld, for Playwright screenshots and frame-rate runs. */
    __liquid?: LiquidWorldHandle;
  }
}

const WORLDS: { id: WorldName; label: string }[] = [
  { id: "indigo", label: "Indigo · calm" },
  { id: "crimson", label: "Crimson · storm" },
  { id: "electric", label: "Electric" },
  { id: "brand", label: "Signal green · brand" },
  { id: "teal", label: "Teal" },
  { id: "amethyst", label: "Amethyst" },
];
const MOODS: MoodName[] = ["calm", "storm", "electric"];
const ACCENTS: AccentName[] = ["brand", "teal", "indigo", "amethyst"];
const MATERIALS: GlassMaterial[] = ["clear", "frost", "tint", "prism", "solid"];
/** The hero's chapter worlds, in order (HERO-V2-PLAN.md, Look and feel). */
const STORY: [WorldName, MoodName][] = [
  ["indigo", "calm"],
  ["crimson", "storm"],
  ["electric", "electric"],
  ["brand", "calm"],
];

function Icon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}
const ICONS = {
  feed: "M4 6h16M4 12h16M4 18h10",
  saved: "M6 3h12v18l-6-4-6 4z",
  alerts: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4",
  tracker: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v6h-4z",
  arrow: "M5 12h14M13 6l6 6-6 6",
  check: "M4 12l5 5L20 6",
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-13 font-semibold tracking-wide text-fg-secondary uppercase">
        {label}
      </span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function GlassLab() {
  const world = useRef<LiquidWorldHandle>(null);
  const statsRef = useRef<HTMLOutputElement>(null);
  const story = useRef(0);
  const [current, setCurrent] = useState<WorldName>("indigo");
  const [mood, setMood] = useState<MoodName>("calm");
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [accent, setAccent] = useState<AccentName>("brand");
  const [renderer, setRenderer] = useState<RendererPreference>("auto");
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = theme;
    html.dataset.accent = accent;
  }, [theme, accent]);

  // Stats into the DOM directly, twice a second: no React render while the world animates.
  useEffect(() => {
    window.__liquid = world.current ?? undefined;
    const timer = window.setInterval(() => {
      const s = world.current?.stats();
      if (!s || !statsRef.current) return;
      statsRef.current.textContent = s.engine
        ? `WebGL · ${s.engine.levelName} · ${s.engine.fps} fps (p95 ${s.engine.p95Ms} ms) · ${s.engine.width}×${s.engine.height} px`
        : `CSS poster${s.reason ? ` (${s.reason})` : ""}`;
    }, 500);
    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(story.current);
    };
  }, [renderer]);

  const pickWorld = (id: WorldName, x?: number, y?: number) => {
    cancelAnimationFrame(story.current);
    world.current?.setWorld(id, { via: "ripple", from: x === undefined ? undefined : [x, y ?? 0] });
    world.current?.setMood(moodOf(id));
    setCurrent(id);
    setMood(moodOf(id));
  };

  const pickMood = (m: MoodName) => {
    world.current?.setMood(m);
    setMood(m);
  };

  /** The hero's world sequence, driven frame by frame the way a scroll timeline will drive it. */
  const playStory = () => {
    const handle = world.current;
    if (!handle) return;
    cancelAnimationFrame(story.current);
    const seg = 2600;
    const t0 = performance.now();
    let struck = false;
    const step = (now: number) => {
      // A frame's timestamp can be a little earlier than the click that started the story.
      const p = Math.max(0, (now - t0) / seg);
      const i = Math.min(STORY.length - 2, Math.floor(p));
      const f = Math.min(1, p - i);
      const k = Math.min(1, Math.max(0, (f - 0.45) / 0.55));
      const blend = k * k * (3 - 2 * k);
      handle.mixWorlds(STORY[i][0], STORY[i + 1][0], blend);
      handle.mixMoods(STORY[i][1], STORY[i + 1][1], blend);
      if (!struck && i === 1 && blend > 0.92) {
        struck = true;
        handle.strike(1, 900);
      }
      if (p < STORY.length - 1) story.current = requestAnimationFrame(step);
      else {
        setCurrent("brand");
        setMood("calm");
      }
    };
    story.current = requestAnimationFrame(step);
  };

  return (
    <>
      <LiquidWorld
        key={renderer}
        ref={world}
        world={current}
        mood={mood}
        mode={theme}
        renderer={renderer}
        paused={paused}
      />
      <a
        href="#lab-controls"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-pill focus:bg-raised focus:px-4 focus:py-3"
      >
        Skip to the controls
      </a>

      <header className="sticky top-0 z-20 px-4 pt-4">
        <GlassSurface
          as="nav"
          aria-label="Lab"
          radius="pill"
          elevation="floating"
          className="mx-auto flex max-w-5xl items-center justify-between gap-3 py-2 pr-2 pl-5"
        >
          <span className="text-18 font-bold tracking-tight">{brand.name}</span>
          <div className="flex items-center gap-2">
            <GlassButton
              variant="secondary"
              size="sm"
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
            >
              {paused ? "Play motion" : "Pause motion"}
            </GlassButton>
            <GlassButton
              size="sm"
              href="#lab-controls"
              className="hidden sm:inline-flex"
              iconEnd={<Icon d={ICONS.arrow} />}
            >
              Get started
            </GlassButton>
          </div>
        </GlassSurface>
      </header>

      <main className="flex flex-col items-center px-4">
        <section className="flex min-h-[78vh] w-full max-w-3xl flex-col items-center justify-center gap-6 py-16 text-center">
          <GlassSurface
            material="clear"
            radius="pill"
            elevation="flat"
            className="ff-on-liquid px-4 py-2 text-14 font-semibold"
          >
            Liquid Glass lab · {WORLDS.find((w) => w.id === current)?.label}
          </GlassSurface>
          <h1 className="ff-on-liquid text-48 leading-[1.05] font-bold tracking-tight sm:text-72">
            {brand.tagline}
          </h1>
          <p className="ff-scrim max-w-xl px-4 py-2 text-18 text-fg-secondary sm:text-20">
            {brand.promise}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <GlassButton size="lg" iconEnd={<Icon d={ICONS.arrow} />} onClick={playStory}>
              Play the hero worlds
            </GlassButton>
            <GlassButton size="lg" variant="secondary" href="#lab-controls">
              See the controls
            </GlassButton>
          </div>
        </section>

        <div className="grid w-full max-w-5xl gap-4 pb-24 md:grid-cols-[1.1fr_1fr]">
          <GlassSurface
            as="section"
            id="lab-controls"
            radius="sheet"
            aria-labelledby="controls-title"
            className="flex flex-col gap-5 p-5"
          >
            <h2 id="controls-title" className="text-20 font-bold">
              World controls
            </h2>
            <Row label="World">
              {WORLDS.map((w) => (
                <GlassButton
                  key={w.id}
                  size="sm"
                  variant={current === w.id ? "primary" : "secondary"}
                  aria-pressed={current === w.id}
                  onClick={(e) => pickWorld(w.id, e.clientX, e.clientY)}
                >
                  {w.label}
                </GlassButton>
              ))}
            </Row>
            <Row label="Mood">
              {MOODS.map((m) => (
                <GlassButton
                  key={m}
                  size="sm"
                  variant={mood === m ? "primary" : "secondary"}
                  aria-pressed={mood === m}
                  onClick={() => pickMood(m)}
                >
                  {m}
                </GlassButton>
              ))}
              <GlassButton
                size="sm"
                variant="secondary"
                icon={<Icon d={ICONS.bolt} />}
                onClick={() => world.current?.strike(1, 900)}
              >
                Strike
              </GlassButton>
            </Row>
            <label className="flex flex-col gap-1 text-14 font-semibold text-fg-secondary">
              Intensity
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                defaultValue={1}
                className="h-11 accent-accent"
                onInput={(e) => world.current?.setIntensity(Number(e.currentTarget.value))}
              />
            </label>
            <label className="flex flex-col gap-1 text-14 font-semibold text-fg-secondary">
              Time (0 freezes the liquid)
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                defaultValue={1}
                className="h-11 accent-accent"
                onInput={(e) => world.current?.setTimeScale(Number(e.currentTarget.value))}
              />
            </label>
            <label className="flex flex-col gap-1 text-14 font-semibold text-fg-secondary">
              Scrub indigo to crimson (mixWorlds every input)
              <input
                type="range"
                min={0}
                max={1}
                step={0.001}
                defaultValue={0}
                className="h-11 accent-accent"
                onInput={(e) => {
                  const t = Number(e.currentTarget.value);
                  world.current?.mixWorlds("indigo", "crimson", t);
                  world.current?.mixMoods("calm", "storm", t);
                }}
              />
            </label>
            <Row label="Renderer and theme">
              {(["auto", "css"] as const).map((r) => (
                <GlassButton
                  key={r}
                  size="sm"
                  variant={renderer === r ? "primary" : "secondary"}
                  aria-pressed={renderer === r}
                  onClick={() => setRenderer(r)}
                >
                  {r === "auto" ? "Auto (WebGL)" : "CSS poster"}
                </GlassButton>
              ))}
              {(["dark", "light"] as const).map((t) => (
                <GlassButton
                  key={t}
                  size="sm"
                  variant={theme === t ? "primary" : "secondary"}
                  aria-pressed={theme === t}
                  onClick={() => setTheme(t)}
                >
                  {t}
                </GlassButton>
              ))}
            </Row>
            <Row label="Accent">
              {ACCENTS.map((a) => (
                <GlassButton
                  key={a}
                  size="sm"
                  variant={accent === a ? "primary" : "secondary"}
                  aria-pressed={accent === a}
                  onClick={() => setAccent(a)}
                >
                  {a}
                </GlassButton>
              ))}
            </Row>
            <output
              ref={statsRef}
              aria-live="off"
              className="text-13 text-fg-secondary tabular-nums"
            >
              Starting…
            </output>
          </GlassSurface>

          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <GlassTile icon={<Icon d={ICONS.feed} />} label="Feed" detail="Sample" selected />
              <GlassTile icon={<Icon d={ICONS.saved} />} label="Saved" />
              <GlassTile icon={<Icon d={ICONS.alerts} />} label="Alerts" />
              <GlassTile icon={<Icon d={ICONS.tracker} />} label="Tracker" />
            </div>

            <GlassSurface as="article" radius="sheet" className="flex flex-col gap-3 p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-13 font-semibold text-fg-tertiary uppercase">
                  Sample card
                </span>
                <span className="flex items-center gap-1 text-13 font-semibold text-verified">
                  <span className="inline-flex h-4 w-4" aria-hidden="true">
                    <Icon d={ICONS.check} />
                  </span>
                  Official source
                </span>
              </div>
              <h3 className="text-20 font-bold">Backend Engineer, Java</h3>
              <p className="text-14 text-fg-secondary">
                Example Labs · Bengaluru · posted 4 min ago (placeholder data)
              </p>
              <p className="text-14 text-fg-tertiary">
                Tertiary text: a short summary line, checked at 4.5:1 on frost over every content
                world.
              </p>
              <div className="flex gap-2 pt-1">
                <GlassButton size="sm">Open the posting</GlassButton>
                <GlassButton size="sm" variant="secondary">
                  Save
                </GlassButton>
              </div>
            </GlassSurface>

            <div className="grid grid-cols-5 gap-2">
              {MATERIALS.map((m) => (
                <GlassSurface
                  key={m}
                  material={m}
                  radius="tile"
                  className="flex aspect-square items-end p-2 text-13 font-semibold"
                >
                  <span className={m === "clear" ? "ff-on-liquid" : undefined}>{m}</span>
                </GlassSurface>
              ))}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
