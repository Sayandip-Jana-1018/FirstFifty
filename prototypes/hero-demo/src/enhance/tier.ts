import type { Tier } from './state';
import { motion, query } from './state';

export type TierDecision = { tier: Tier; reason: string; gpuTier: number; isMobile: boolean; renderer: string };

function webglInfoMainThread(): { ok: boolean; renderer: string } {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return { ok: false, renderer: '' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { ok: true, renderer };
  } catch {
    return { ok: false, renderer: '' };
  }
}

/** Renderer string from a worker (OffscreenCanvas) so the main thread never blocks on GL context creation. */
function webglInfo(): Promise<{ ok: boolean; renderer: string }> {
  if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') return Promise.resolve(webglInfoMainThread());
  return new Promise((resolve) => {
    let done = false;
    const w = new Worker(new URL('./gpu.worker.ts', import.meta.url), { type: 'module' });
    const finish = (v: { ok: boolean; renderer: string } | null) => {
      if (done) return;
      done = true;
      w.terminate();
      resolve(v ?? webglInfoMainThread());
    };
    w.onmessage = (e) => finish(e.data.ok ? e.data : null);
    w.onerror = () => finish(null);
    setTimeout(() => finish(null), 2500);
  });
}

/** Synchronous checks first, then detect-gpu with self-hosted benchmark files. */
export async function decideTier(): Promise<TierDecision> {
  const forced = query.get('tier') as Tier | null;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = matchMedia('(pointer: coarse)').matches;
  const gl = await webglInfo();
  const base = { renderer: gl.renderer, isMobile: coarse };

  if (forced === 'high' || forced === 'mid' || forced === 'low') return { ...base, tier: forced, reason: 'forced by ?tier', gpuTier: -1 };
  if (motion.reduced) return { ...base, tier: 'low', reason: 'prefers-reduced-motion', gpuTier: -1 };
  if (motion.saveData) return { ...base, tier: 'low', reason: 'Save-Data', gpuTier: -1 };
  if (!gl.ok) return { ...base, tier: 'low', reason: 'no WebGL', gpuTier: -1 };
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) return { ...base, tier: 'low', reason: `deviceMemory ${nav.deviceMemory}`, gpuTier: -1 };
  if (/swiftshader|llvmpipe|software/i.test(gl.renderer)) return { ...base, tier: 'low', reason: 'software renderer', gpuTier: 0 };

  let gpuTier = 2;
  let isMobile = coarse;
  try {
    const { getGPUTier } = await import('detect-gpu');
    const res = await Promise.race([
      // The renderer string is passed in, so detect-gpu creates no GL context of its own.
      getGPUTier({ benchmarksURL: '/detect-gpu', override: { renderer: gl.renderer, isMobile: coarse } }),
      new Promise<null>((r) => setTimeout(() => r(null), 3000)),
    ]);
    if (res) {
      gpuTier = res.tier;
      isMobile = Boolean(res.isMobile) || coarse;
    }
  } catch {
    /* keep the heuristic default */
  }
  const out = { renderer: gl.renderer, isMobile, gpuTier };
  if (gpuTier === 0) return { ...out, tier: 'low', reason: 'detect-gpu tier 0' };
  if (gpuTier === 1) return { ...out, tier: 'mid', reason: 'detect-gpu tier 1' };
  if (isMobile && gpuTier < 3) return { ...out, tier: 'mid', reason: `mobile GPU tier ${gpuTier}` };
  if ((navigator.hardwareConcurrency || 8) <= 4) return { ...out, tier: 'mid', reason: `hardwareConcurrency ${navigator.hardwareConcurrency}` };
  return { ...out, tier: 'high', reason: `detect-gpu tier ${gpuTier}` };
}
