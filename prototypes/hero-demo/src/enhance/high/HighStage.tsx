import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { hero, motion, isMobileLayout, now, query } from '../state';
import type { Story } from '../timeline';
import { fontsReady } from '../words';
import { World, type Quality } from './World';

type Loop = 'always' | 'demand' | 'never';
const loopNow = (): Loop => (!motion.visible || !motion.storyInView ? 'never' : motion.paused ? 'demand' : 'always');

// Quality steps: the monitor only ever steps down. Mobile starts one step lower.
const DESKTOP: Omit<Quality, 'dpr'>[] = [
  { storm: 440, shards: 40, particles: 700, transmission: true, mtmRes: 1024, mtmSamples: 8 },
  { storm: 380, shards: 30, particles: 600, transmission: false, mtmRes: 768, mtmSamples: 6 },
  { storm: 300, shards: 20, particles: 450, transmission: false, mtmRes: 0, mtmSamples: 0 },
  { storm: 220, shards: 12, particles: 300, transmission: false, mtmRes: 0, mtmSamples: 0 },
];
const MOBILE: Omit<Quality, 'dpr'>[] = [
  { storm: 240, shards: 16, particles: 280, transmission: false, mtmRes: 640, mtmSamples: 6 },
  { storm: 200, shards: 12, particles: 240, transmission: false, mtmRes: 512, mtmSamples: 4 },
  { storm: 160, shards: 8, particles: 200, transmission: false, mtmRes: 0, mtmSamples: 0 },
  { storm: 120, shards: 6, particles: 160, transmission: false, mtmRes: 0, mtmSamples: 0 },
];
const DPR_MAX = { desktop: [2, 1.5, 1.25, 1], mobile: [1.5, 1.5, 1.25, 1] };

export default function HighStage({ story, fading, onFallback }: { story: Story; fading: boolean; onFallback: (reason: string) => void }) {
  const host = document.getElementById('stage')!;
  const mobile = useMemo(() => isMobileLayout(), []);
  const [fonts, setFonts] = useState(false);
  const [ready, setReady] = useState(false);
  // ?step=N pins a quality step and turns the monitor off (screenshots and A/B checks).
  const forcedStep = query.has('step') ? Math.max(0, Math.min(3, Number(query.get('step')) | 0)) : null;
  const [step, setStep] = useState(forcedStep ?? (mobile ? 1 : 0));
  const [loop, setLoop] = useState<Loop>(loopNow());
  useEffect(() => { fontsReady().then(() => setFonts(true)); }, []);
  useEffect(() => motion.subscribe(() => setLoop(loopNow())), []);
  useEffect(() => { hero.step = step; }, [step]);

  const quality: Quality = useMemo(() => {
    const q = (mobile ? MOBILE : DESKTOP)[step];
    const max = (mobile ? DPR_MAX.mobile : DPR_MAX.desktop)[step];
    return { ...q, dpr: Math.max(1, Math.min(window.devicePixelRatio || 1, max)) };
  }, [mobile, step]);

  const onReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    if (!ready || fading) { document.documentElement.classList.remove('gl-on'); return; }
    const id = setTimeout(() => document.documentElement.classList.add('gl-on'), 950); // after the canvas has faded in
    return () => clearTimeout(id);
  }, [ready, fading]);
  const antialias = !mobile && (window.devicePixelRatio || 1) < 1.5;

  if (!fonts) return null;
  return createPortal(
    <div className="hero-canvas" style={{ position: 'absolute', inset: 0, opacity: ready && !fading ? 1 : 0, transition: 'opacity 900ms cubic-bezier(0.2, 0, 0, 1)' }}>
      <Canvas
        dpr={quality.dpr}
        frameloop={fading ? 'always' : loop}
        gl={{ antialias, alpha: false, powerPreference: 'high-performance', stencil: false, depth: true }}
        camera={{ fov: mobile ? 50 : 35, near: 0.1, far: 80, position: [0, 0, 9.5] }}
        style={{ position: 'absolute', inset: 0 }}
        aria-hidden="true"
      >
        <World quality={quality} mobile={mobile} maxStorm={(mobile ? MOBILE : DESKTOP)[0].storm} maxShards={(mobile ? MOBILE : DESKTOP)[0].shards} onReady={onReady} />
        <Rig story={story} />
        {ready && !fading && forcedStep === null && <Monitor step={step} setStep={setStep} mobile={mobile} loop={loop} onFallback={onFallback} />}
      </Canvas>
    </div>,
    host,
  );
}

/** Keeps the camera FOV right for portrait vs landscape, renders on scroll when ambient motion is paused, and records renderer facts. */
function Rig({ story }: { story: Story }) {
  const { gl, camera, size, invalidate } = useThree();
  useEffect(() => story.onUpdate(() => invalidate()), [story, invalidate]);
  useEffect(() => {
    const ctx = gl.getContext();
    const ext = ctx.getExtension('WEBGL_debug_renderer_info');
    hero.renderer = String(ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER));
  }, [gl]);
  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    cam.fov = size.width / size.height < 1 ? 50 : 35;
    cam.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

/** FPS monitor: steps quality down after ~1 s under target; at the lowest step, 2 s under target crossfades to the mid tier. */
function Monitor({ step, setStep, mobile, loop, onFallback }: { step: number; setStep: (n: number) => void; mobile: boolean; loop: Loop; onFallback: (r: string) => void }) {
  const st = useRef({ dts: [] as number[], acc: 0, low: 0, start: performance.now(), lastChange: performance.now(), done: false });
  useEffect(() => { st.current.lastChange = performance.now(); st.current.low = 0; st.current.dts.length = 0; st.current.acc = 0; }, [step, loop]);
  useFrame((_, delta) => {
    if (loop !== 'always' || delta <= 0) return;
    const s = st.current;
    s.dts.push(delta);
    s.acc += delta;
    if (s.acc < 0.5) return;
    // The median frame time ignores one-off hitches (shader compiles, decoding); a slow GPU moves the median.
    const sorted = s.dts.slice().sort((a, b) => a - b);
    const fps = 1 / sorted[Math.floor(sorted.length / 2)];
    const avg = s.dts.length / s.acc;
    s.dts.length = 0;
    s.acc = 0;
    hero.fps = avg;
    const t = now();
    hero.fpsLog.push({ t, fps: Math.round(avg * 10) / 10, step });
    if (hero.fpsLog.length > 4000) hero.fpsLog.shift();
    if (s.done || t - s.start < 2000 || t - s.lastChange < 1200) return;
    const target = mobile ? 50 : 55;
    s.low = fps < target ? s.low + 1 : 0;
    if (step < 3 && s.low >= 2) {
      // Far below target: skip a step rather than crawl down one at a time.
      const next = Math.min(3, step + (fps < target * 0.65 ? 2 : 1));
      hero.switches.push({ t, kind: 'step', from: step, to: next, reason: `median ${fps.toFixed(1)} fps < ${target}` });
      s.low = 0;
      setStep(next);
    } else if (step >= 3 && s.low >= 4) {
      s.done = true;
      onFallback(`median ${fps.toFixed(1)} fps < ${target} for 2 s at the lowest step`);
    }
  });
  return null;
}
