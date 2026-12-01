/**
 * The quality governor, ported from SplitIT (src/lib/glass/governor.ts, whole file). It watches how
 * long real frames take and steps quality down before a stutter shows, and back up after a long
 * calm. Pure: no DOM, no GPU, so every rule can be tested on its own.
 *
 * What changed for FirstFifty: the levels describe only the liquid wall (SplitIT's also drew glass
 * surfaces), each level clamps the device pixel ratio as MOTION-3D.md's budgets ask (desktop up to
 * 2, phones up to 1.5), and the wall's resolution is a share of the clamped device pixels.
 */
export interface QualityLevel {
  name: string;
  /** The highest device pixel ratio worth paying for at this level. */
  dpr: number;
  /** The wall's resolution as a share of the clamped device pixels; the liquid is smooth, so it upscales well. */
  scale: number;
  /** How long one frame may take at this level; 33.4 halves the rate on purpose. */
  frameMs: number;
  /** Draw the liquid on every nth frame; the page itself still runs at the screen's rate. */
  liquidEvery: number;
}

export const QUALITY: readonly QualityLevel[] = [
  { name: "full", dpr: 2, scale: 0.6, frameMs: 16.7, liquidEvery: 1 },
  { name: "high", dpr: 1.5, scale: 0.6, frameMs: 16.7, liquidEvery: 1 },
  { name: "balanced", dpr: 1.25, scale: 0.5, frameMs: 16.7, liquidEvery: 1 },
  { name: "light", dpr: 1, scale: 0.45, frameMs: 16.7, liquidEvery: 2 },
  { name: "low", dpr: 1, scale: 0.35, frameMs: 33.4, liquidEvery: 1 },
];

export const LOWEST_LEVEL = QUALITY.length - 1;

/** All the governor needs to know about a level: how long one frame may take at it. */
export interface PacedLevel {
  frameMs: number;
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** Whether a GPU's reported name is really the CPU. Browsers don't reliably say so themselves. */
export function isSoftwareRenderer(name: string | null | undefined): boolean {
  return Boolean(name) && SOFTWARE_RENDERER.test(name as string);
}

const WINDOW_FRAMES = 40;
/** More than this share of slow frames in a window means the level is too high. */
const TOO_SLOW = 0.2;
/** Below this share a window counts as calm enough to try going up later. */
const QUITE_SMOOTH = 0.05;
const SLOW_FACTOR = 1.5;
/** A gap this long is a hidden tab or a long task, and says nothing about drawing. */
const IGNORE_OVER_MS = 250;
const FIRST_HOLD_WINDOWS = 8;
const LOCK_AFTER_FAILED_RAISES = 2;
/** How many windows a drop still counts as the result of the raise before it. */
const RAISE_GRACE_WINDOWS = 2;
const STRUGGLING_WINDOWS_FOR_CALM = 3;
/** Frame times jitter, so a frame this early still counts as on time. */
const FRAME_SLACK_MS = 2;

export function frameIsDue(now: number, due: number): boolean {
  return now >= due - FRAME_SLACK_MS;
}

/**
 * When the next frame is due. How late this one was comes off the next wait, so any screen
 * averages the level's rate; the carry is capped, so a stall is not followed by a burst.
 */
export function nextFrameDue(now: number, due: number, frameMs: number): number {
  return now + frameMs - Math.max(0, Math.min(now - due, frameMs / 2));
}

/** drop/raise: the level changed. undo-drop: drawing was never the limit. calm: give up animating. */
export type GovernorEvent = "drop" | "raise" | "undo-drop" | "calm" | null;

function median(sorted: number[]): number {
  return sorted[Math.floor(sorted.length / 2)];
}

export class Governor {
  level: number;
  /** Set when something else holds the frame rate down, such as battery saver. */
  capMs = 0;
  private frames: number[] = [];
  private smoothWindows = 0;
  private holdWindows = FIRST_HOLD_WINDOWS;
  private failedRaises = 0;
  private windowsSinceRaise = Infinity;
  private strugglingAtBottom = 0;
  private droppedFrom: { level: number; median: number } | null = null;
  private readonly levels: readonly PacedLevel[];

  /** `levels` run from the best to the lightest. */
  constructor(startLevel = 0, levels: readonly PacedLevel[] = QUALITY) {
    this.levels = levels;
    this.level = Math.max(0, Math.min(this.lowest, startLevel));
  }

  get lowest(): number {
    return this.levels.length - 1;
  }

  get targetMs(): number {
    return Math.max(this.levels[this.level].frameMs, this.capMs);
  }

  /** One frame's length. Returns what changed, if anything; `level` holds the result. */
  sample(ms: number): GovernorEvent {
    if (ms > IGNORE_OVER_MS) {
      this.frames = [];
      return null;
    }
    this.frames.push(ms);
    if (this.frames.length < WINDOW_FRAMES) return null;
    const sorted = this.frames.sort((a, b) => a - b);
    this.frames = [];
    return this.judge(sorted);
  }

  private judge(sorted: number[]): GovernorEvent {
    const limit = this.targetMs * SLOW_FACTOR;
    const slowShare = sorted.filter((ms) => ms > limit).length / sorted.length;
    const typical = median(sorted);
    this.windowsSinceRaise++;

    if (this.droppedFrom) {
      const before = this.droppedFrom;
      this.droppedFrom = null;
      // Lowering quality changed nothing and the typical frame is itself slow, so drawing was
      // never the limit (battery saver, a slow screen): put the picture back and accept that rate.
      if (slowShare > TOO_SLOW && typical > before.median * 0.9 && typical > limit) {
        this.level = before.level;
        this.capMs = typical;
        this.smoothWindows = 0;
        return "undo-drop";
      }
    }

    if (slowShare > TOO_SLOW) {
      this.smoothWindows = 0;
      if (this.level === this.lowest) {
        this.strugglingAtBottom++;
        return this.strugglingAtBottom >= STRUGGLING_WINDOWS_FOR_CALM ? "calm" : null;
      }
      if (this.windowsSinceRaise <= RAISE_GRACE_WINDOWS) {
        this.failedRaises++;
        this.holdWindows *= 2;
      }
      this.droppedFrom = { level: this.level, median: typical };
      this.level++;
      return "drop";
    }

    this.strugglingAtBottom = 0;
    if (slowShare > QUITE_SMOOTH) {
      this.smoothWindows = 0;
      return null;
    }
    this.smoothWindows++;
    if (
      this.level > 0 &&
      this.failedRaises < LOCK_AFTER_FAILED_RAISES &&
      this.smoothWindows >= this.holdWindows
    ) {
      this.level--;
      this.smoothWindows = 0;
      this.windowsSinceRaise = 0;
      return "raise";
    }
    return null;
  }
}
