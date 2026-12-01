/**
 * Which renderer the liquid world gets. WebGL when the device can afford it; otherwise the CSS
 * poster (a still or gently drifting gradient), which costs almost nothing. The live governor can
 * still fall back to CSS later if real frames say so.
 */
export type Renderer = "webgl" | "css";
export type RendererPreference = "auto" | Renderer;
export type FallbackReason =
  | "forced"
  | "reduced-motion"
  | "save-data"
  | "low-tier"
  | "no-webgl"
  | "software-gpu"
  | "struggling"
  | "context-lost";

interface NavigatorHints {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** The renderer to try first, before the GPU itself has been asked. */
export function chooseRenderer(preference: RendererPreference): {
  renderer: Renderer;
  reason?: FallbackReason;
} {
  if (preference === "css") return { renderer: "css", reason: "forced" };
  if (prefersReducedMotion()) return { renderer: "css", reason: "reduced-motion" };
  if (preference === "webgl") return { renderer: "webgl" };
  const nav = navigator as Navigator & NavigatorHints;
  if (nav.connection?.saveData) return { renderer: "css", reason: "save-data" };
  if ((nav.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 2) {
    return { renderer: "css", reason: "low-tier" };
  }
  return { renderer: "webgl" };
}

/** Touch-first devices start two levels down, as SplitIT does (engine.ts:231). */
export function startLevel(): number {
  return typeof navigator !== "undefined" && navigator.maxTouchPoints > 0 ? 2 : 1;
}
