"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Vector3, type PerspectiveCamera } from "three";
import { S } from "./beats";
import { evalCamera } from "./camera";
import type { Clock } from "./clock";
import { clamp01 } from "./math";
import { LINGER, PREFETCH, PRELOAD, SLOTS, slotWanted, type Quality } from "./slots";
import { hero, motion, now, query } from "./state";

type Loop = "always" | "demand" | "never";
type Steps = Omit<Quality, "dpr" | "step">[];

// Quality steps: the governor only ever steps down. Index = step.
const DESKTOP: Steps = [
  { crowd: 300, crowdNear: 110, rain: 110, towers: 96, reflections: true },
  { crowd: 300, crowdNear: 80, rain: 90, towers: 96, reflections: true },
  { crowd: 240, crowdNear: 50, rain: 70, towers: 72, reflections: false },
  { crowd: 180, crowdNear: 0, rain: 48, towers: 56, reflections: false },
];
const MOBILE: Steps = [
  { crowd: 80, crowdNear: 30, rain: 44, towers: 56, reflections: false },
  { crowd: 80, crowdNear: 16, rain: 36, towers: 44, reflections: false },
  { crowd: 64, crowdNear: 0, rain: 28, towers: 36, reflections: false },
  { crowd: 48, crowdNear: 0, rain: 20, towers: 28, reflections: false },
];
const DPR_MAX = { desktop: [1.5, 1.25, 1, 0.85], mobile: [1.5, 1.25, 1, 0.85] };

const wanted = (t: number) =>
  SLOTS.filter((s) => slotWanted(s, t, PRELOAD, LINGER)).map((s) => s.id);
const sameList = (a: string[], b: string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

export default function Stage({
  clock,
  mobile,
  fading,
  onFallback,
}: {
  clock: Clock;
  mobile: boolean;
  fading: boolean;
  onFallback: (reason: string) => void;
}) {
  // ?step=N pins a quality step and turns the governor off (screenshots, A/B checks).
  const forcedStep = query.has("step")
    ? Math.max(0, Math.min(3, Number(query.get("step")) | 0))
    : null;
  const [step, setStep] = useState(forcedStep ?? 0);
  const [active, setActive] = useState<string[]>(() => wanted(clock.time()));
  const [ready, setReady] = useState(false);
  const [loopFlags, setLoopFlags] = useState(() => ({
    on: motion.loopsOn,
    visible: motion.visible,
  }));
  const activeRef = useRef(active);

  useEffect(() => {
    hero.step = step;
  }, [step]);

  // Mount scenes just before they are needed; prefetch their chunks earlier still.
  useEffect(() => {
    const fetched = new Set<string>();
    const update = () => {
      const t = clock.time();
      for (const s of SLOTS) {
        if (!fetched.has(s.id) && slotWanted(s, t, PREFETCH, LINGER)) {
          fetched.add(s.id);
          s.prefetch().catch(() => fetched.delete(s.id));
        }
      }
      const next = wanted(t);
      if (!sameList(next, activeRef.current)) {
        activeRef.current = next;
        hero.slots = next;
        setActive(next);
      }
    };
    update();
    return clock.subscribe(update);
  }, [clock]);

  useEffect(
    () => motion.subscribe(() => setLoopFlags({ on: motion.loopsOn, visible: motion.visible })),
    [],
  );

  const quality: Quality = useMemo(() => {
    const q = (mobile ? MOBILE : DESKTOP)[step];
    const max = (mobile ? DPR_MAX.mobile : DPR_MAX.desktop)[step];
    const dpr = Math.min(window.devicePixelRatio || 1, max);
    return { ...q, step, dpr };
  }, [mobile, step]);
  useEffect(() => {
    hero.dpr = quality.dpr;
  }, [quality]);

  const any = active.length > 0;
  const loop: Loop = !loopFlags.visible || !any ? "never" : loopFlags.on ? "always" : "demand";
  const antialias = !mobile && (window.devicePixelRatio || 1) < 1.5;

  return (
    <>
      <div className="ffs-stage" data-on={ready && any && !fading ? "" : undefined}>
        <Canvas
          flat
          linear
          dpr={quality.dpr}
          frameloop={fading ? "always" : loop}
          gl={{
            antialias,
            alpha: true,
            premultipliedAlpha: true,
            powerPreference: "high-performance",
            stencil: false,
            depth: true,
          }}
          camera={{ fov: 35, near: 0.1, far: 320, position: [0, 24, 11] }}
          onCreated={() => setReady(true)}
          aria-hidden="true"
        >
          <Rig clock={clock} />
          {SLOTS.filter((s) => active.includes(s.id)).map((s) => (
            <Suspense key={s.id} fallback={null}>
              <s.Component quality={quality} mobile={mobile} />
            </Suspense>
          ))}
          {forcedStep === null && ready && !fading ? (
            <Governor
              step={step}
              setStep={setStep}
              mobile={mobile}
              running={loop === "always"}
              onFallback={onFallback}
            />
          ) : null}
          <Probe />
        </Canvas>
      </div>
      <div className="ffs-flash" aria-hidden="true" />
    </>
  );
}

type RigState = {
  pos: Vector3;
  look: Vector3;
  flash: HTMLElement | null;
  glitch: HTMLElement | null;
  g: number;
};

/** The camera on its path, ambient time with bullet time, and the decaying events. */
function Rig({ clock }: { clock: Clock }) {
  const { camera, size, invalidate } = useThree();
  const rig = useRef<RigState>({
    pos: new Vector3(),
    look: new Vector3(),
    flash: null,
    glitch: null,
    g: -1,
  });

  useEffect(() => clock.subscribe(() => invalidate()), [clock, invalidate]);
  useEffect(() => {
    rig.current.flash = document.querySelector<HTMLElement>(".ffs-flash");
    rig.current.glitch = document.querySelector<HTMLElement>('.ffs-beat[data-ch="c2"] .ffs-h2');
  }, []);

  useFrame((_, delta) => {
    if (
      rigFrame(
        rig.current,
        camera as PerspectiveCamera,
        size.width / Math.max(1, size.height),
        delta,
      )
    ) {
      invalidate();
    }
  });
  return null;
}

/** One frame of the rig; returns true while a decaying event still needs frames. */
function rigFrame(r: RigState, cam: PerspectiveCamera, aspect: number, delta: number): boolean {
  const { pos, look } = r;
  {
    const dt = Math.min(delta, 0.05);
    S.dt = motion.loopsOn ? dt * S.timeScale : 0;
    S.time += S.dt;

    const portrait = clamp01((1.15 - aspect) / 0.6);
    evalCamera(S.t, portrait, pos, look);

    const ms = performance.now();
    const shake = S.shakeAmp * Math.exp(-(ms - S.shakeAt) / 220);
    if (shake > 0.0005) {
      pos.x += Math.sin(ms * 0.071) * shake;
      pos.y += Math.sin(ms * 0.053 + 1.3) * shake * 0.7;
    }
    cam.position.copy(pos);
    cam.lookAt(look);
    const fov = Math.round((35 + 17 * portrait) * 100) / 100;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    // The stamps' red glitch: a flash layer and the c2 headline's channel split.
    const g = Math.round(Math.exp(-(ms - S.glitchAt) / 150) * 100) / 100;
    if (g !== r.g) {
      r.g = g;
      if (r.flash) r.flash.style.opacity = String(g * 0.85);
      if (r.glitch) r.glitch.style.setProperty("--ffs-glitch", String(g));
    }
    return g > 0.01 || shake > 0.0005;
  }
}

/** Renderer facts for probes and posters. */
function Probe() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    const ctx = gl.getContext();
    const ext = ctx.getExtension("WEBGL_debug_renderer_info");
    hero.renderer = String(
      ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER),
    );
    hero.capture = (quality = 0.84) => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL("image/webp", quality);
    };
    return () => {
      hero.capture = null;
    };
  }, [gl, scene, camera]);
  const acc = useRef(0);
  useFrame((_, delta) => {
    acc.current += delta;
    if (acc.current < 0.5) return;
    acc.current = 0;
    hero.calls = gl.info.render.calls;
    hero.triangles = gl.info.render.triangles;
  });
  return null;
}

/**
 * FPS governor: after about a second under target it steps quality down (two steps when far
 * below); at the last step, two more seconds under target crossfade to the mid tier.
 */
function Governor({
  step,
  setStep,
  mobile,
  running,
  onFallback,
}: {
  step: number;
  setStep: (n: number) => void;
  mobile: boolean;
  running: boolean;
  onFallback: (reason: string) => void;
}) {
  const st = useRef({
    dts: [] as number[],
    acc: 0,
    low: 0,
    start: 0,
    lastChange: 0,
    done: false,
  });
  useEffect(() => {
    const s = st.current;
    if (!s.start) s.start = performance.now();
    s.lastChange = performance.now();
    s.low = 0;
    s.dts.length = 0;
    s.acc = 0;
  }, [step, running]);
  useFrame((_, delta) => {
    if (!running || delta <= 0) return;
    const s = st.current;
    s.dts.push(delta);
    s.acc += delta;
    if (s.acc < 0.5) return;
    // The median ignores one-off hitches (shader compiles, decoding); a slow GPU moves it.
    const sorted = s.dts.slice().sort((a, b) => a - b);
    const fps = 1 / sorted[Math.floor(sorted.length / 2)];
    const avg = s.dts.length / s.acc;
    s.dts.length = 0;
    s.acc = 0;
    hero.fps = avg;
    const t = now();
    hero.fpsLog.push({ t, fps: Math.round(avg * 10) / 10, step, story: hero.t });
    if (hero.fpsLog.length > 4000) hero.fpsLog.shift();
    if (s.done || t - s.start < 2000 || t - s.lastChange < 1200) return;
    const target = mobile ? 50 : 55;
    s.low = fps < target ? s.low + 1 : 0;
    if (step < 3 && s.low >= 2) {
      const next = Math.min(3, step + (fps < target * 0.65 ? 2 : 1));
      hero.switches.push({
        t,
        kind: "step",
        from: step,
        to: next,
        reason: `median ${fps.toFixed(1)} fps < ${target}`,
      });
      s.low = 0;
      setStep(next);
    } else if (step >= 3 && s.low >= 4) {
      s.done = true;
      onFallback(`median ${fps.toFixed(1)} fps < ${target} for 2 s at the lowest step`);
    }
  });
  return null;
}
