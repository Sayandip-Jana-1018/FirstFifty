// Diagnostic: median FPS parked at each beat, per quality step (monitor off via ?step=). Uses the preview build.
// Usage: node scripts/beat-fps.mjs [steps=0,3] [--mobile]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { BASE, CHROME_ARGS, MOBILE_CTX, evidence, startPreview, blenderStatus, gpuVendor } from './lib.mjs';

const steps = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '0,3').split(',').map(Number);
const mobile = process.argv.includes('--mobile');
const times = [0.01, 0.5, 1.2, 1.6, 2.4, 3.2, 4.1, 5.0, 5.8];

const server = await startPreview();
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: CHROME_ARGS });
const out = { blender: blenderStatus(), mobile, rows: [] };
try {
  for (const step of steps) {
    const ctx = await browser.newContext(mobile ? MOBILE_CTX : { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?tier=high&step=${step}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__hero?.ready, null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    const row = await page.evaluate(async (ts) => {
      const res = {};
      for (const t of ts) {
        window.__heroGo(t);
        await new Promise((r) => setTimeout(r, 400));
        const s = [];
        await new Promise((done) => { const f = (x) => { s.push(x); if (s.length < 75) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
        const d = []; for (let i = 1; i < s.length; i++) d.push(s[i] - s[i - 1]);
        d.sort((a, b) => a - b);
        res[t] = { fps: +(1000 / d[d.length >> 1]).toFixed(1), calls: window.__hero.calls };
      }
      return { res, renderer: window.__hero.renderer, dpr: window.__hero.dpr };
    }, times);
    out.rows.push({ step, gpu: gpuVendor(row.renderer), dpr: row.dpr, beats: row.res });
    console.log(`step ${step} (${gpuVendor(row.renderer)}, dpr ${row.dpr}): ` + times.map((t) => `${t}:${row.res[t].fps}`).join('  '));
    await ctx.close();
  }
} finally {
  writeFileSync(join(evidence, `beat-fps${mobile ? '-mobile' : ''}.json`), JSON.stringify(out, null, 2));
  await browser.close();
  await server.close();
}
