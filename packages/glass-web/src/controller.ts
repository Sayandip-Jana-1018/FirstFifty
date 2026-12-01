import {
  moods,
  primitives,
  worlds,
  type MoodName,
  type MoodParams,
  type ThemeMode,
  type WorldName,
} from "@firstfifty/design-tokens";

/**
 * What the liquid world should look like right now: its palette, mood, intensity and clock.
 * Both renderers read it (the WebGL engine every frame, the CSS poster when it changes), so a
 * scroll timeline talks to this and never to React. Small and dependency-free on purpose: it
 * ships in the first download, while the WebGL engine loads later.
 */

export type Rgb = [number, number, number];
export interface Palette {
  a0: Rgb;
  a1: Rgb;
  c1: Rgb;
  c2: Rgb;
  glow: Rgb;
}
export const PALETTE_KEYS = ["a0", "a1", "c1", "c2", "glow"] as const;
const MOOD_KEYS = ["speed", "warp", "gloss", "flicker", "arcs", "shade"] as const;

export type WorldInput = WorldName | Palette;
export type MoodInput = MoodName | MoodParams;

export interface WorldChange {
  /** How long the change takes; 0 is at once. Defaults to the duration.world token (1,100 ms). */
  ms?: number;
  /** fade: the colours cross-fade. ripple: the new world spreads in a ring (SplitIT's theme ripple). */
  via?: "fade" | "ripple";
  /** Where a ripple starts, in the world's CSS pixels. Defaults to the centre. */
  from?: [number, number];
}

export const WORLD_MS: number = primitives.duration.world;

export function worldPalette(world: WorldName, mode: ThemeMode): Palette {
  const source = worlds[world][mode];
  return {
    a0: [...source.a0] as Rgb,
    a1: [...source.a1] as Rgb,
    c1: [...source.c1] as Rgb,
    c2: [...source.c2] as Rgb,
    glow: [...source.glow] as Rgb,
  };
}

/** The mood a world is designed for (indigo: calm, crimson: storm, electric: electric). */
export function moodOf(world: WorldName): MoodName {
  return worlds[world].mood as MoodName;
}

function copyPalette(from: Palette, into: Palette): Palette {
  for (const k of PALETTE_KEYS) for (let i = 0; i < 3; i++) into[k][i] = from[k][i];
  return into;
}

function lerpPalette(a: Palette, b: Palette, t: number, into: Palette): Palette {
  for (const k of PALETTE_KEYS)
    for (let i = 0; i < 3; i++) into[k][i] = a[k][i] + (b[k][i] - a[k][i]) * t;
  return into;
}

function lerpMood(a: MoodParams, b: MoodParams, t: number, into: MoodParams): MoodParams {
  for (const k of MOOD_KEYS) into[k] = a[k] + (b[k] - a[k]) * t;
  return into;
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** The standard ease's feel (cubic-bezier(0.2, 0, 0, 1)), close enough for colour. */
const ease = (p: number) => 1 - (1 - p) ** 3;

interface Tween<T> {
  from: T;
  to: T;
  t0: number;
  ms: number;
}

export class LiquidController {
  mode: ThemeMode;
  /** The palette drawn now, and the one outside a spreading ripple. */
  readonly palette: Palette;
  readonly prev: Palette;
  ripple: { x: number; y: number; t0: number; ms: number } | null = null;
  readonly mood: MoodParams;
  intensity = 1;
  timeScale = 1;
  /** Liquid time in seconds; it advances at the mood's speed, so it can slow or freeze. */
  time: number;
  /** 0..1 brightness of the lightning flash and of the mood's flicker, this frame. */
  flash = 0;
  flicker = 0;
  /** Bumped whenever something visible changed, so still renderers know to redraw. */
  version = 0;

  private paletteTween: Tween<Palette> | null = null;
  private moodTween: Tween<MoodParams> | null = null;
  private numberTweens = new Map<"intensity" | "timeScale", Tween<number>>();
  private flashState: { t0: number; strength: number; decayMs: number } | null = null;
  private bolts: { t0: number; strength: number }[] = [];
  private lastStep = 0;
  private listeners = new Set<() => void>();
  private world: WorldInput;
  private seeded: boolean;

  constructor(world: WorldInput, mode: ThemeMode, mood?: MoodInput, startTime?: number) {
    this.mode = mode;
    this.world = world;
    this.palette = this.resolve(world);
    this.prev = copyPalette(this.palette, this.resolve(world));
    this.mood = {
      ...this.resolveMood(mood ?? (typeof world === "string" ? moodOf(world) : "calm")),
    };
    this.time = startTime ?? 0;
    this.seeded = startTime !== undefined;
  }

  /**
   * Each visit starts somewhere new in the slow drift, as SplitIT does (engine.ts:185). Called
   * after mount, never during render, so a prerendered page stays deterministic.
   */
  seed() {
    if (this.seeded) return;
    this.seeded = true;
    this.time = (Date.now() % 600_000) / 1000;
  }

  /** Called when anything visible changes; returns an unsubscribe. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed() {
    this.version++;
    for (const l of this.listeners) l();
  }

  private resolve(world: WorldInput): Palette {
    return typeof world === "string"
      ? worldPalette(world, this.mode)
      : copyPalette(world, worldPalette("indigo", this.mode));
  }

  private resolveMood(mood: MoodInput): MoodParams {
    return typeof mood === "string" ? { ...moods[mood] } : { ...mood };
  }

  /** Whether something is mid-change (a tween, ripple, flash or flicker), so the frame must be drawn. */
  get busy(): boolean {
    return (
      this.paletteTween !== null ||
      this.moodTween !== null ||
      this.numberTweens.size > 0 ||
      this.ripple !== null ||
      this.flash > 0 ||
      this.flicker > 0
    );
  }

  setMode(mode: ThemeMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    if (typeof this.world === "string") this.setWorld(this.world, { ms: 0 });
  }

  setWorld(world: WorldInput, change: WorldChange = {}) {
    // Asking again for the world already shown (or on its way) changes nothing, so a prop and a
    // handle call for the same world don't fight.
    if (typeof world === "string" && world === this.world && (change.ms ?? WORLD_MS) > 0) return;
    this.world = world;
    const target = this.resolve(world);
    const ms = change.ms ?? WORLD_MS;
    const now = performance.now();
    this.paletteTween = null;
    if (ms <= 0) {
      copyPalette(target, this.palette);
      copyPalette(target, this.prev);
      this.ripple = null;
    } else if (change.via === "ripple") {
      copyPalette(this.palette, this.prev);
      copyPalette(target, this.palette);
      const [x, y] = change.from ?? [-1, -1];
      this.ripple = { x, y, t0: now, ms };
    } else {
      this.ripple = null;
      this.paletteTween = {
        from: copyPalette(this.palette, this.resolve(world)),
        to: target,
        t0: now,
        ms,
      };
    }
    this.changed();
  }

  /** Scrub between two worlds (t 0..1): no tween, no allocation, safe to call every frame. */
  mixWorlds(from: WorldName, to: WorldName, t: number) {
    this.paletteTween = null;
    this.ripple = null;
    const a = worlds[from][this.mode];
    const b = worlds[to][this.mode];
    const k = clamp01(t);
    for (const key of PALETTE_KEYS) {
      for (let i = 0; i < 3; i++) {
        const v = a[key][i] + (b[key][i] - a[key][i]) * k;
        this.palette[key][i] = v;
        this.prev[key][i] = v;
      }
    }
    this.world = k === 0 ? from : k === 1 ? to : this.palette;
    this.changed();
  }

  setMood(mood: MoodInput, ms = WORLD_MS) {
    const target = this.resolveMood(mood);
    if (ms <= 0) {
      this.moodTween = null;
      lerpMood(target, target, 0, this.mood);
    } else {
      this.moodTween = { from: { ...this.mood }, to: target, t0: performance.now(), ms };
    }
    this.changed();
  }

  /** Scrub between two moods (t 0..1), every frame if need be. */
  mixMoods(from: MoodName, to: MoodName, t: number) {
    this.moodTween = null;
    lerpMood(moods[from], moods[to], clamp01(t), this.mood);
    this.changed();
  }

  setNumber(key: "intensity" | "timeScale", value: number, ms = 0) {
    if (ms <= 0) {
      this.numberTweens.delete(key);
      this[key] = value;
    } else {
      this.numberTweens.set(key, { from: this[key], to: value, t0: performance.now(), ms });
    }
    this.changed();
  }

  /** The lightning strike: a white-out that decays. */
  strike(strength = 1, decayMs = 650) {
    this.flashState = { t0: performance.now(), strength, decayMs };
    this.changed();
  }

  /**
   * Advances tweens, the clock and the flicker. `animate` is false for a still picture
   * (reduced motion or paused): tweens jump to their end and the clock stays put.
   */
  step(now: number, animate = true) {
    const dt = this.lastStep ? Math.min(0.1, (now - this.lastStep) / 1000) : 0;
    this.lastStep = now;

    const progress = (t: { t0: number; ms: number }) =>
      animate ? clamp01((now - t.t0) / t.ms) : 1;
    if (this.paletteTween) {
      const p = progress(this.paletteTween);
      lerpPalette(this.paletteTween.from, this.paletteTween.to, ease(p), this.palette);
      copyPalette(this.palette, this.prev);
      if (p >= 1) this.paletteTween = null;
    }
    if (this.ripple && progress(this.ripple) >= 1) {
      this.ripple = null;
      copyPalette(this.palette, this.prev);
    }
    if (this.moodTween) {
      const p = progress(this.moodTween);
      lerpMood(this.moodTween.from, this.moodTween.to, ease(p), this.mood);
      if (p >= 1) this.moodTween = null;
    }
    for (const [key, tween] of this.numberTweens) {
      const p = progress(tween);
      this[key] = tween.from + (tween.to - tween.from) * ease(p);
      if (p >= 1) this.numberTweens.delete(key);
    }

    if (animate) {
      const energy = Math.max(0, this.intensity);
      this.time += dt * this.mood.speed * this.timeScale * (0.4 + 0.6 * energy);
      // Flicker: random far-off bolts, each a quick double pulse. Rate grows with the mood's flicker.
      const rate = this.mood.flicker * energy * (0.5 + 1.8 * this.mood.arcs);
      if (dt > 0 && Math.random() < rate * dt)
        this.bolts.push({ t0: now, strength: 0.4 + Math.random() * 0.6 });
      let f = 0;
      this.bolts = this.bolts.filter((b) => now - b.t0 < 420);
      for (const b of this.bolts) {
        const age = (now - b.t0) / 1000;
        f += b.strength * (Math.exp(-age * 18) + 0.6 * Math.exp(-((age - 0.16) ** 2) * 900));
      }
      this.flicker = Math.min(1, f * Math.min(1, this.mood.flicker * 1.5));
    } else {
      this.bolts = [];
      this.flicker = 0;
    }

    if (this.flashState) {
      const age = now - this.flashState.t0;
      this.flash = animate
        ? this.flashState.strength * Math.exp(-age / (this.flashState.decayMs / 3))
        : 0;
      if (!animate || age > this.flashState.decayMs) {
        this.flashState = null;
        this.flash = 0;
      }
    }
  }

  /** The palette as CSS colours, for the poster (the CSS fallback). */
  writeCss(el: HTMLElement) {
    const rgb = (c: Rgb) =>
      `rgb(${Math.round(c[0] * 255)} ${Math.round(c[1] * 255)} ${Math.round(c[2] * 255)})`;
    for (const k of PALETTE_KEYS) el.style.setProperty(`--ff-world-${k}`, rgb(this.palette[k]));
    el.style.setProperty("--ff-world-shade", String(this.mood.shade));
  }
}
