/**
 * The tier ladder's first rung: which experience this device gets. Synchronous hints first, then
 * the GPU's name from a worker (creating a WebGL context on the main thread costs long tasks;
 * see the hero-perf memory), then detect-gpu with self-hosted benchmarks. `?tier=` forces one.
 */
import type { Tier } from "../contract";
import { hero, motion, now, query } from "./state";

export type TierDecision = {
  tier: Tier;
  reason: string;
  gpuTier: number;
  isMobile: boolean;
  renderer: string;
};

type GlInfo = { ok: boolean; renderer: string };

// The worker's source, inlined: no bundler worker support needed, nothing extra to download.
const WORKER_SOURCE = `
const out = { ok: false, renderer: "" };
try {
  const c = new OffscreenCanvas(1, 1);
  const gl = c.getContext("webgl2") || c.getContext("webgl");
  if (gl) {
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    out.ok = true;
    out.renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
  }
} catch (e) {}
postMessage(out);
`;

function glInfoMainThread(): GlInfo {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { ok: false, renderer: "" };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { ok: true, renderer };
  } catch {
    return { ok: false, renderer: "" };
  }
}

function glInfo(): Promise<GlInfo> {
  if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") {
    return Promise.resolve(glInfoMainThread());
  }
  return new Promise((resolve) => {
    let done = false;
    let url = "";
    let worker: Worker | null = null;
    const finish = (v: GlInfo | null) => {
      if (done) return;
      done = true;
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      resolve(v ?? glInfoMainThread());
    };
    try {
      url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onmessage = (e: MessageEvent<GlInfo>) => finish(e.data.ok ? e.data : null);
      worker.onerror = () => finish(null);
    } catch {
      finish(null);
    }
    setTimeout(() => finish(null), 2500);
  });
}

export async function decideTier(): Promise<TierDecision> {
  const decision = await decide();
  hero.tier = decision.tier;
  hero.reason = decision.reason;
  hero.gpuTier = decision.gpuTier;
  hero.renderer = decision.renderer;
  hero.isMobile = decision.isMobile;
  hero.switches.push({
    t: now(),
    kind: "tier",
    from: "static",
    to: decision.tier,
    reason: decision.reason,
  });
  document.documentElement.dataset.tier = decision.tier;
  return decision;
}

async function decide(): Promise<TierDecision> {
  const forced = query.get("tier");
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const gl = await glInfo();
  const base = { renderer: gl.renderer, isMobile: coarse, gpuTier: -1 };

  if (forced === "high" || forced === "mid" || forced === "low") {
    return { ...base, tier: forced, reason: "forced by ?tier" };
  }
  if (motion.reduced) return { ...base, tier: "low", reason: "prefers-reduced-motion" };
  if (motion.saveData) return { ...base, tier: "low", reason: "Save-Data" };
  if (!gl.ok) return { ...base, tier: "low", reason: "no WebGL" };
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) {
    return { ...base, tier: "low", reason: `deviceMemory ${nav.deviceMemory}` };
  }
  if (/swiftshader|llvmpipe|software/i.test(gl.renderer)) {
    return { ...base, tier: "low", reason: "software renderer", gpuTier: 0 };
  }

  let gpuTier = 2;
  let isMobile = coarse;
  try {
    const { getGPUTier } = await import("detect-gpu");
    const result = await Promise.race([
      // The renderer name is passed in, so detect-gpu creates no GL context of its own.
      getGPUTier({
        benchmarksURL: "/hero/detect-gpu",
        override: { renderer: gl.renderer, isMobile: coarse },
      }),
      new Promise<null>((r) => setTimeout(() => r(null), 3000)),
    ]);
    if (result) {
      gpuTier = result.tier;
      isMobile = Boolean(result.isMobile) || coarse;
    }
  } catch {
    /* keep the heuristic default */
  }
  const out = { renderer: gl.renderer, isMobile, gpuTier };
  if (gpuTier === 0) return { ...out, tier: "low", reason: "detect-gpu tier 0" };
  if (gpuTier === 1) return { ...out, tier: "mid", reason: "detect-gpu tier 1" };
  if (isMobile && gpuTier < 3) return { ...out, tier: "mid", reason: `mobile GPU tier ${gpuTier}` };
  if ((navigator.hardwareConcurrency || 8) <= 4) {
    return { ...out, tier: "mid", reason: `hardwareConcurrency ${navigator.hardwareConcurrency}` };
  }
  return { ...out, tier: "high", reason: `detect-gpu tier ${gpuTier}` };
}
