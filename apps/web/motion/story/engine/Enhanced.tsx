"use client";

import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import {
  GlassButton,
  type LiquidWorldHandle,
  type RendererPreference,
} from "@firstfifty/glass-web";
import { CHAPTERS, type Tier } from "../contract";
import { productChapters, type ProductId } from "../product";
import { computeBeats } from "./beats";
import { createClock, type Clock } from "./clock";
import type { TierDecision } from "./tier";
import { hero, isMobileLayout, motion, now, query } from "./state";
import { driveWorld } from "./world";

const Stage = lazy(() => import("./Stage"));
const Stills = lazy(() => import("../stills/Stills"));

type Props = {
  decision: TierDecision;
  world: RefObject<LiquidWorldHandle | null>;
  setRenderer: (r: RendererPreference) => void;
};

const PRODUCT_IDS = Object.keys(productChapters) as ProductId[];
const startOf = (id: string) => CHAPTERS.find((c) => c.id === id)!.start;

/**
 * The engine, after first paint: the clock (GSAP ScrollTrigger + Lenis on desktop), the world
 * driver, the tier's stage (high: the R3F canvas; mid and low: stills), the product chapters'
 * enhancements, the pause control and the debug overlay.
 */
export default function Enhanced({ decision, world, setRenderer }: Props) {
  const [clock, setClock] = useState<Clock | null>(null);
  const [tier, setTier] = useState<Tier>(decision.tier);
  const [highMounted, setHighMounted] = useState(decision.tier === "high");
  const [fading, setFading] = useState(false);
  const [mobile] = useState(isMobileLayout);
  const [productLive, setProductLive] = useState<ProductId[]>([]);

  useEffect(() => {
    const smooth =
      !isMobileLayout() && !motion.reduced && window.matchMedia("(pointer: fine)").matches;
    const c = createClock({ smooth, reduced: motion.reduced });
    const drive = () => {
      computeBeats(c);
      const w = world.current;
      if (w) driveWorld(w);
      // Product chapters mount a little before they are reached, then stay.
      const t = c.time();
      const live = PRODUCT_IDS.filter((id) => t >= startOf(id) - 1.6);
      setProductLive((prev) => (prev.length === live.length ? prev : live));
    };
    const off = c.subscribe(drive);
    drive();
    let dead = false;
    queueMicrotask(() => {
      if (dead) return;
      setClock(c);
      hero.ready = true;
      document.documentElement.classList.add("ffs-booted");
    });
    return () => {
      dead = true;
      off();
      c.destroy();
    };
  }, [world]);

  // WebGL liquid only on the high tier; mid and low keep the CSS poster.
  useEffect(() => {
    setRenderer(tier === "high" ? "auto" : "css");
  }, [tier, setRenderer]);

  // The pause control and page visibility reach the liquid too.
  useEffect(() => {
    const apply = () => {
      const w = world.current;
      if (!w) return;
      if (motion.paused || !motion.visible) w.pause();
      else w.resume();
      hero.liquid = w.stats().renderer;
    };
    apply();
    const id = window.setTimeout(apply, 1500);
    const off = motion.subscribe(apply);
    return () => {
      off();
      window.clearTimeout(id);
    };
  }, [world]);

  const fallbackToMid = (reason: string) => {
    if (tier !== "high") return;
    hero.switches.push({ t: now(), kind: "tier", from: "high", to: "mid", reason });
    hero.tier = "mid";
    document.documentElement.dataset.tier = "mid";
    setTier("mid");
    setFading(true);
    window.setTimeout(() => setHighMounted(false), 1000);
  };

  if (!clock) return null;
  const props = { tier, reducedMotion: motion.reduced, clock };
  return (
    <>
      {highMounted ? (
        <Suspense fallback={null}>
          <Stage clock={clock} mobile={mobile} fading={fading} onFallback={fallbackToMid} />
        </Suspense>
      ) : null}
      {tier !== "high" ? (
        <Suspense fallback={null}>
          <Stills clock={clock} tier={tier} mobile={mobile} />
        </Suspense>
      ) : null}
      {productLive.map((id) => {
        const Chapter = productChapters[id]!.Enhanced;
        return <Chapter key={id} {...props} />;
      })}
      {!motion.reduced && !motion.saveData ? <PauseControl /> : null}
      {query.get("debug") === "1" ? <DebugOverlay /> : null}
    </>
  );
}

const usePaused = () =>
  useSyncExternalStore(
    motion.subscribe,
    () => motion.paused,
    () => false,
  );

/** WCAG 2.2.2: every ambient loop (liquid, floating cards, rain, crowd) stops here. */
function PauseControl() {
  const paused = usePaused();
  return (
    <div className="ffs-pause">
      <GlassButton
        variant="secondary"
        size="sm"
        aria-pressed={paused}
        aria-label={paused ? "Play background motion" : "Pause background motion"}
        title={paused ? "Play background motion" : "Pause background motion"}
        onClick={() => motion.set({ paused: !paused })}
        icon={
          paused ? (
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path d="M7 4.5v15l13-7.5z" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18">
              <rect x="6" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" />
              <rect x="14" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" />
            </svg>
          )
        }
      />
    </div>
  );
}

function DebugOverlay() {
  const [text, setText] = useState("");
  useEffect(() => {
    const id = window.setInterval(() => {
      setText(
        [
          `fps     ${hero.fps.toFixed(0)}   step ${hero.step}   dpr ${hero.dpr.toFixed(2)}`,
          `tier    ${hero.tier} (${hero.reason})`,
          `story   t ${hero.t.toFixed(2)}  ${hero.chapter}`,
          `slots   ${hero.slots.join(" ") || "none"}`,
          `gl      calls ${hero.calls}  tris ${hero.triangles}  liquid ${hero.liquid}`,
          `gpu     ${hero.renderer.slice(0, 60)}`,
          `paused  ${motion.paused}  loops ${motion.loopsOn}`,
          `switch  ${hero.switches.map((s) => `${s.from}->${s.to}`).join(" ")}`,
        ].join("\n"),
      );
    }, 250);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="ffs-debug" aria-hidden="true">
      {text}
    </div>
  );
}
