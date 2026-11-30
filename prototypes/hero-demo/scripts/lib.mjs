// Shared helpers for the measurement scripts. Run against `vite preview` (dist/), never the dev server.
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const evidence = join(root, 'evidence');
mkdirSync(evidence, { recursive: true });
export const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
export const BASE = 'http://localhost:4173';

export async function startPreview() {
  const server = await preview({ root, logLevel: 'warn', preview: { port: 4173, strictPort: true } });
  return server;
}

/** More than one blender.exe means hero-assets is rendering on the GPU, so FPS numbers are not final. */
export function blenderStatus() {
  try {
    const out = execSync('tasklist /FI "IMAGENAME eq blender.exe" /FO CSV /NH', { encoding: 'utf8' });
    const n = out.split('\n').filter((l) => /blender\.exe/i.test(l)).length;
    return { blenderProcesses: n, backgroundRenderLikely: n > 1 };
  } catch {
    return { blenderProcesses: -1, backgroundRenderLikely: false };
  }
}

export const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/** Chrome flags so a headful window keeps rendering at full rate even when other windows cover it. */
export const CHROME_ARGS = [
  '--ignore-gpu-blocklist',
  '--disable-features=CalculateNativeWinOcclusion',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-background-timer-throttling',
  '--no-first-run',
  '--no-default-browser-check',
];

export const MOBILE_CTX = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
};

/** Steady programmatic scroll through the whole story in `ms`, sampling rAF timestamps and layout shifts. */
export async function scrollThrough(page, ms = 15000) {
  return page.evaluate(async (dur) => {
    let cls = 0;
    const shifts = [];
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) { cls += e.value; shifts.push({ t: Math.round(e.startTime), v: e.value, input: e.hadRecentInput }); }
    });
    po.observe({ type: 'layout-shift', buffered: true });
    const story = document.getElementById('story');
    const max = story.offsetHeight - innerHeight;
    const go = window.__heroGo;
    const frames = [];
    const t0 = performance.now();
    await new Promise((res) => {
      const f = (ts) => {
        frames.push(ts);
        const p = Math.min(1, (ts - t0) / dur);
        if (go) go(p * 6); else window.scrollTo(0, p * max);
        if (p < 1) requestAnimationFrame(f); else res();
      };
      requestAnimationFrame(f);
    });
    await new Promise((r) => setTimeout(r, 300));
    po.disconnect();
    const d = [];
    for (let i = 1; i < frames.length; i++) d.push(frames[i] - frames[i - 1]);
    const sorted = [...d].sort((a, b) => a - b);
    const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;
    const h = window.__hero;
    return {
      frames: frames.length,
      durationMs: Math.round(frames[frames.length - 1] - frames[0]),
      avgFps: +(((frames.length - 1) / (frames[frames.length - 1] - frames[0])) * 1000).toFixed(1),
      onePercentLowFps: +(1000 / p99).toFixed(1),
      framesOver33ms: d.filter((x) => x > 33.4).length,
      maxFrameMs: +Math.max(...d).toFixed(1),
      cls: +cls.toFixed(4),
      layoutShifts: shifts.slice(0, 10),
      tierAtEnd: h?.tier,
      stepAtEnd: h?.step,
      switches: h?.switches,
      renderer: h?.renderer,
      gpuMemoryEstimateMB: h?.memory?.textureBytes ? +(h.memory.textureBytes / 1048576).toFixed(1) : null,
      gpuMemoryParts: h?.memory?.parts,
      drawCalls: h?.calls,
      dpr: h?.dpr,
    };
  }, ms);
}

export async function waitReady(page, tier, timeout = 20000) {
  if (tier === 'high') {
    await page.waitForFunction(() => window.__hero && (window.__hero.ready || window.__hero.tier !== 'high'), null, { timeout }).catch(() => {});
  } else {
    await page.waitForFunction(() => document.documentElement.classList.contains('booted'), null, { timeout }).catch(() => {});
  }
  await page.waitForTimeout(1500);
}

export function gpuVendor(renderer = '') {
  if (/swiftshader|llvmpipe|software/i.test(renderer)) return 'software';
  if (/nvidia|geforce|rtx/i.test(renderer)) return 'NVIDIA';
  if (/intel/i.test(renderer)) return 'Intel';
  if (/amd|radeon/i.test(renderer)) return 'AMD';
  return 'unknown';
}
