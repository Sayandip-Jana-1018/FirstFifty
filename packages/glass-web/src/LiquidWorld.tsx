"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import type { MoodName, ThemeMode, WorldName } from "@firstfifty/design-tokens";
import {
  LiquidController,
  PALETTE_KEYS,
  WORLD_MS,
  type MoodInput,
  type WorldChange,
  type WorldInput,
} from "./controller";
import type { EngineStats, LiquidEngine } from "./engine";
import {
  chooseRenderer,
  prefersReducedMotion,
  type FallbackReason,
  type Renderer,
  type RendererPreference,
} from "./tier";

export interface LiquidStats {
  renderer: Renderer;
  /** Why the CSS poster is showing, when it is. */
  reason?: FallbackReason;
  paused: boolean;
  /** Present while WebGL draws. */
  engine?: EngineStats;
}

/**
 * Everything a scroll timeline needs, every frame, without a React render. Grab it with `ref`.
 * World and mood names come from @firstfifty/design-tokens (worlds, moods).
 */
export interface LiquidWorldHandle {
  /** Change world: at once (ms 0), as a cross-fade, or as SplitIT's spreading ripple. */
  setWorld(world: WorldInput, change?: WorldChange): void;
  /** Scrub between two worlds, t from 0 to 1. Allocation-free; call it from onUpdate. */
  mixWorlds(from: WorldName, to: WorldName, t: number): void;
  setMood(mood: MoodInput, ms?: number): void;
  /** Scrub between two moods, t from 0 to 1. */
  mixMoods(from: MoodName, to: MoodName, t: number): void;
  /** Energy: 0 is quiet, 1 is the mood as designed, up to 2 for peaks. Scales churn, flicker and arcs. */
  setIntensity(value: number, ms?: number): void;
  /** The liquid's clock: 1 is normal, 0 freezes it mid-air (bullet time). */
  setTimeScale(value: number, ms?: number): void;
  /** The lightning strike: a white-out in the world's glow colour that decays over `decayMs`. */
  strike(strength?: number, decayMs?: number): void;
  /** WCAG 2.2.2 pause: stops the motion (world changes still show, as still pictures). */
  pause(): void;
  resume(): void;
  stats(): LiquidStats;
  /** The state both renderers read, for advanced timelines. */
  readonly controller: LiquidController;
}

export interface LiquidWorldProps {
  /** The world to show; changing it eases over `transitionMs`. Default "brand". */
  world?: WorldName;
  /** Defaults to the world's own mood (indigo calm, crimson storm, electric electric). */
  mood?: MoodName;
  intensity?: number;
  mode?: ThemeMode;
  /** For prop-driven changes. Defaults to the duration.world token. */
  transitionMs?: number;
  via?: WorldChange["via"];
  /** Full screen and fixed behind the page (default), or filling its positioned parent. */
  fixed?: boolean;
  /** "auto" picks WebGL when the device can afford it; "css" forces the poster. */
  renderer?: RendererPreference;
  paused?: boolean;
  /** The light leans toward the pointer and a press ripples the liquid. Default true. */
  interactive?: boolean;
  /** Liquid time to start from, in seconds, for repeatable screenshots. */
  startTime?: number;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<LiquidWorldHandle>;
  onRendererChange?: (renderer: Renderer, reason?: FallbackReason) => void;
}

function rgbCss(c: readonly number[]) {
  return `rgb(${Math.round(c[0] * 255)} ${Math.round(c[1] * 255)} ${Math.round(c[2] * 255)})`;
}

/**
 * SplitIT's liquid, as FirstFifty's world: seven slow masses and a drifting light, drawn by WebGL
 * when the device can afford it and by a CSS poster otherwise (and under reduced motion, Save-Data
 * or a struggling GPU). Decorative: hidden from assistive technology. Pauses when hidden or off screen.
 */
export function LiquidWorld({
  world = "brand",
  mood,
  intensity = 1,
  mode = "dark",
  transitionMs = WORLD_MS,
  via = "fade",
  fixed = true,
  renderer: preference = "auto",
  paused = false,
  interactive = true,
  startTime,
  className,
  style,
  ref,
  onRendererChange,
}: LiquidWorldProps) {
  const [controller] = useState(() => new LiquidController(world, mode, mood, startTime));
  const [initialVars] = useState(() => {
    const vars: Record<string, string> = {};
    for (const k of PALETTE_KEYS) vars[`--ff-world-${k}`] = rgbCss(controller.palette[k]);
    vars["--ff-world-shade"] = String(controller.mood.shade);
    return vars;
  });
  const [state, setState] = useState<{
    renderer: Renderer;
    reason?: FallbackReason;
    painted: boolean;
  }>({
    renderer: "css",
    painted: false,
  });
  const [attempt, setAttempt] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<LiquidEngine | null>(null);
  const pausedRef = useRef(paused);
  const reasonRef = useRef<FallbackReason | undefined>(undefined);
  const callbackRef = useRef(onRendererChange);

  useEffect(() => {
    callbackRef.current = onRendererChange;
  }, [onRendererChange]);

  // Pick and start a renderer; again whenever reduced motion is switched.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    controller.seed();
    let gone = false;
    const settle = (renderer: Renderer, reason?: FallbackReason) => {
      if (gone) return;
      reasonRef.current = reason;
      setState((s) => ({
        ...s,
        renderer,
        reason,
        painted: renderer === "webgl" ? s.painted : false,
      }));
      callbackRef.current?.(renderer, reason);
    };
    const choice = chooseRenderer(preference);
    if (choice.renderer === "css") {
      queueMicrotask(() => settle("css", choice.reason));
    } else {
      import("./engine")
        .then(({ LiquidEngine }) => {
          if (gone) return;
          const result = LiquidEngine.create(canvas, controller, {
            interactive,
            onFallback: (reason) => {
              engineRef.current?.destroy();
              engineRef.current = null;
              settle("css", reason);
            },
            onPainted: () => {
              if (!gone) setState((s) => ({ ...s, painted: true }));
            },
          });
          if ("fallback" in result) return settle("css", result.fallback);
          engineRef.current = result;
          if (pausedRef.current) result.setPaused(true);
          settle("webgl");
        })
        // A failed download costs some beauty and nothing else.
        .catch(() => settle("css", "no-webgl"));
    }
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => setAttempt((n) => n + 1);
    motion.addEventListener("change", onMotion);
    return () => {
      gone = true;
      motion.removeEventListener("change", onMotion);
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, [controller, preference, interactive, attempt]);

  // The CSS poster follows the controller; while the poster shows, it also runs the tweens.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let frame = 0;
    const css = state.renderer === "css";
    const paint = () => {
      frame = 0;
      if (css) controller.step(performance.now(), !pausedRef.current && !prefersReducedMotion());
      controller.writeCss(root);
      if (css && controller.busy) frame = requestAnimationFrame(paint);
    };
    const unsubscribe = controller.subscribe(() => {
      if (!frame) frame = requestAnimationFrame(paint);
    });
    paint();
    return () => {
      unsubscribe();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [controller, state.renderer]);

  // Declarative props: only a prop that really changed starts a transition.
  const last = useRef({ world, mood, intensity });
  useEffect(() => {
    const prev = last.current;
    if (prev.world !== world) controller.setWorld(world, { ms: transitionMs, via });
    if (prev.mood !== mood && mood) controller.setMood(mood, transitionMs);
    if (prev.intensity !== intensity) controller.setNumber("intensity", intensity, transitionMs);
    last.current = { world, mood, intensity };
  }, [controller, world, mood, intensity, transitionMs, via]);
  useEffect(() => {
    controller.setMode(mode);
  }, [controller, mode]);
  useEffect(() => {
    pausedRef.current = paused;
    engineRef.current?.setPaused(paused);
  }, [paused]);

  useImperativeHandle(
    ref,
    () => ({
      controller,
      setWorld: (w, change) => controller.setWorld(w, change),
      mixWorlds: (a, b, t) => controller.mixWorlds(a, b, t),
      setMood: (m, ms) => controller.setMood(m, ms),
      mixMoods: (a, b, t) => controller.mixMoods(a, b, t),
      setIntensity: (v, ms) => controller.setNumber("intensity", v, ms),
      setTimeScale: (v, ms) => controller.setNumber("timeScale", v, ms),
      strike: (strength, decayMs) => controller.strike(strength, decayMs),
      pause: () => {
        pausedRef.current = true;
        engineRef.current?.setPaused(true);
        rootRef.current?.setAttribute("data-paused", "");
      },
      resume: () => {
        pausedRef.current = false;
        engineRef.current?.setPaused(false);
        rootRef.current?.removeAttribute("data-paused");
      },
      stats: () => ({
        renderer: engineRef.current ? "webgl" : "css",
        reason: engineRef.current ? undefined : reasonRef.current,
        paused: pausedRef.current,
        engine: engineRef.current?.stats(),
      }),
    }),
    [controller],
  );

  return (
    <div
      ref={rootRef}
      className={["ff-liquid", fixed ? "ff-liquid--fixed" : "", className ?? ""].join(" ").trim()}
      data-renderer={state.renderer}
      data-painted={state.painted ? "" : undefined}
      data-paused={paused ? "" : undefined}
      aria-hidden="true"
      style={{ ...(initialVars as CSSProperties), ...style }}
    >
      <div className="ff-liquid__poster">
        <i />
        <i />
        <i />
        <i />
      </div>
      <canvas ref={canvasRef} className="ff-liquid__canvas" />
    </div>
  );
}
