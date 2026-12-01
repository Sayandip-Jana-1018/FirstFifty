"use client";

import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import {
  LiquidWorld,
  type LiquidWorldHandle,
  type RendererPreference,
} from "@firstfifty/glass-web";
import { startCopyDriver } from "./copyDriver";
import type { TierDecision } from "./engine/tier";

// The engine is one lazy chunk: it loads after first paint, once the page is idle.
const Enhanced = lazy(() => import("./engine/Enhanced"));

/**
 * The client shell around the static story: the LiquidWorld behind everything (its CSS poster
 * paints with the first HTML; WebGL joins only on the high tier), the copy driver, and the lazy
 * boot of the engine. Children are the server-rendered nav and story.
 */
export function StoryRoot({ children }: { children: ReactNode }) {
  const world = useRef<LiquidWorldHandle>(null);
  const [renderer, setRenderer] = useState<RendererPreference>("css");
  const [decision, setDecision] = useState<TierDecision | null>(null);

  useEffect(() => startCopyDriver(), []);

  useEffect(() => {
    let dead = false;
    let idleId = 0;
    const idle = (fn: () => void) => {
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(fn, { timeout: 900 });
      } else idleId = setTimeout(fn, 60) as unknown as number;
    };
    const start = () =>
      idle(() => {
        import("./engine/tier")
          .then(({ decideTier }) => decideTier())
          .then((d) => {
            if (!dead) setDecision(d);
          })
          .catch(() => {
            /* no engine: the static story still reads top to bottom */
          });
      });
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      dead = true;
      window.removeEventListener("load", start);
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
    };
  }, []);

  return (
    <>
      <LiquidWorld ref={world} world="indigo" mood="calm" renderer={renderer} />
      {children}
      {decision ? (
        <Suspense fallback={null}>
          <Enhanced decision={decision} world={world} setRenderer={setRenderer} />
        </Suspense>
      ) : null}
    </>
  );
}
