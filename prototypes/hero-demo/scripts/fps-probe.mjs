// FPS, CLS, renderer, trace, video, per-tier asset bytes and axe, with Playwright driving the system Chrome
// (headful, so it uses the hardware GPU). Usage: node scripts/fps-probe.mjs [--only=fps,trace,video,net,axe]
import { writeFileSync, statSync, mkdirSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { BASE, CHROME_ARGS, MOBILE_CTX, evidence, startPreview, blenderStatus, scrollThrough, waitReady, gpuVendor } from './lib.mjs';

const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(k);

async function fpsRun(browser, { name, url, ctx, throttle }) {
  const context = await browser.newContext(ctx);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  if (throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.goto(url, { waitUntil: 'load' });
  await waitReady(page, url.includes('tier=high') ? 'high' : 'auto');
  const r = await scrollThrough(page, 15000);
  await context.close();
  const out = { name, url, cpuThrottle: throttle || 1, viewport: ctx.viewport, gpu: gpuVendor(r.renderer), ...r };
  if (out.gpu === 'software') out.error = 'SwiftShader/software renderer: run is invalid';
  const tierSwitch = (r.switches || []).find((s) => s.kind === 'tier' && s.from === 'high');
  const target = ctx.isMobile ? 50 : 55;
  out.pass = out.gpu !== 'software' && (r.avgFps >= target || Boolean(tierSwitch));
  out.verdict = tierSwitch ? `auto-fallback to mid at ${tierSwitch.t} ms (${tierSwitch.reason})` : `${r.avgFps} fps average on ${r.tierAtEnd} step ${r.stepAtEnd}`;
  console.log(`[fps] ${name}: ${out.verdict}; 1% low ${r.onePercentLowFps}; >33 ms frames ${r.framesOver33ms}; CLS ${r.cls}; GPU ${out.gpu} (${r.renderer})`);
  return out;
}

async function main() {
  const server = await startPreview();
  const browser = await chromium.launch({ channel: 'chrome', headless: false, args: CHROME_ARGS });
  const summary = { generatedAt: new Date().toISOString(), blenderAtStart: blenderStatus(), chrome: browser.version() };
  try {
    if (want('fps')) {
      const desk = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
      summary.fps = [
        await fpsRun(browser, { name: 'desktop-1440x900-unthrottled', url: `${BASE}/?tier=high`, ctx: desk }),
        await fpsRun(browser, { name: 'desktop-1440x900-cpu4x', url: `${BASE}/?tier=high`, ctx: desk, throttle: 4 }),
        await fpsRun(browser, { name: 'mobile-390x844-touch-cpu4x', url: `${BASE}/?tier=high`, ctx: MOBILE_CTX, throttle: 4 }),
        await fpsRun(browser, { name: 'desktop-1440x900-auto-tier', url: `${BASE}/`, ctx: desk }),
        await fpsRun(browser, { name: 'mobile-390x844-auto-tier-cpu4x', url: `${BASE}/`, ctx: MOBILE_CTX, throttle: 4 }),
      ];
      summary.maxCls = Math.max(...summary.fps.map((f) => f.cls));
    }

    if (want('trace')) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      await page.goto(`${BASE}/?tier=high`, { waitUntil: 'load' });
      await waitReady(page, 'high');
      await browser.startTracing(page, { screenshots: false });
      const r = await scrollThrough(page, 12000);
      const buf = await browser.stopTracing();
      writeFileSync(join(evidence, 'trace-high-scroll.json.gz'), gzipSync(buf));
      summary.trace = { file: 'evidence/trace-high-scroll.json.gz', rawBytes: buf.length, avgFpsWhileTracing: r.avgFps };
      await context.close();
      console.log(`[trace] saved (${(buf.length / 1048576).toFixed(1)} MB raw)`);
    }

    if (want('video')) {
      // Tab capture + MediaRecorder inside Chrome (Playwright's recordVideo needs an ffmpeg download; this does not).
      const vb = await chromium.launch({ channel: 'chrome', headless: false, args: [...CHROME_ARGS, '--auto-accept-this-tab-capture', '--window-size=1296,860'] });
      const context = await vb.newContext({ viewport: { width: 1280, height: 720 } });
      const page = await context.newPage();
      await page.goto(`${BASE}/?tier=high`, { waitUntil: 'load' });
      await waitReady(page, 'high');
      await page.evaluate(() => {
        window.__rec = new Promise((resolve, reject) => {
          document.addEventListener('click', async () => {
            try {
              const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60, width: 1280, height: 720 }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' });
              const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 1_500_000 });
              const chunks = [];
              rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
              rec.onstop = async () => {
                stream.getTracks().forEach((t) => t.stop());
                const buf = new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer());
                let bin = '';
                for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
                window.__recData = btoa(bin);
              };
              rec.start(500);
              window.__recStop = () => rec.stop();
              resolve(true);
            } catch (e) { reject(String(e)); }
          }, { once: true });
        });
      });
      await page.click('#s1-h');
      const ok = await page.evaluate(() => window.__rec.then(() => true, (e) => e));
      if (ok !== true) throw new Error('tab capture failed: ' + ok);
      await page.waitForTimeout(1000);
      const r = await scrollThrough(page, 16000);
      await page.waitForTimeout(1200);
      await page.evaluate(() => window.__recStop());
      await page.waitForFunction(() => window.__recData, null, { timeout: 30000 });
      const b64 = await page.evaluate(() => window.__recData);
      const dest = join(evidence, 'hero-scroll-high-1280x720.webm');
      writeFileSync(dest, Buffer.from(b64, 'base64'));
      await vb.close();
      summary.video = { file: 'evidence/hero-scroll-high-1280x720.webm', method: 'getDisplayMedia tab capture + MediaRecorder (VP9, 1.5 Mbps target) in system Chrome', bytes: statSync(dest).size, under10MB: statSync(dest).size < 10 * 1048576, avgFpsWhileRecording: r.avgFps, tierAtEnd: r.tierAtEnd };
      console.log(`[video] ${(summary.video.bytes / 1048576).toFixed(1)} MB, ${r.avgFps} fps while recording`);
    }

    if (want('net')) {
      summary.assetBytes = [];
      for (const tier of ['high', 'mid', 'low']) {
        for (const [vp, ctx] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['mobile', MOBILE_CTX]]) {
          const context = await browser.newContext(ctx);
          const page = await context.newPage();
          await page.goto(`${BASE}/?tier=${tier}`, { waitUntil: 'load' });
          await waitReady(page, tier);
          await page.waitForTimeout(tier === 'mid' ? 5000 : 2500);
          const r = await page.evaluate(() => {
            const nav = performance.getEntriesByType('navigation')[0];
            const res = performance.getEntriesByType('resource');
            const sum = (f) => res.filter(f).reduce((a, e) => a + (e.transferSize || e.encodedBodySize || 0), 0);
            return {
              totalBytes: (nav?.transferSize || 0) + sum(() => true),
              heroAssetBytes: sum((e) => e.name.includes('/hero/')),
              jsBytes: sum((e) => e.name.endsWith('.js')),
              fontBytes: sum((e) => e.name.includes('/fonts/')),
              benchmarkBytes: sum((e) => e.name.includes('/detect-gpu/')),
              heroFiles: res.filter((e) => e.name.includes('/hero/')).map((e) => e.name.split('/hero/')[1]),
              tier: window.__hero?.tier,
              placeholders: window.__hero?.assets?.placeholders,
            };
          });
          summary.assetBytes.push({ tier, viewport: vp, ...r });
          console.log(`[net] ${tier}/${vp}: total ${(r.totalBytes / 1024).toFixed(0)} KB, hero assets ${(r.heroAssetBytes / 1024).toFixed(0)} KB, JS ${(r.jsBytes / 1024).toFixed(0)} KB`);
          await context.close();
        }
      }
    }

    if (want('axe')) {
      summary.axe = [];
      for (const [label, url, ctx] of [
        ['desktop-auto', `${BASE}/`, { viewport: { width: 1440, height: 900 } }],
        ['mobile-low', `${BASE}/?tier=low`, MOBILE_CTX],
        ['desktop-high-end', `${BASE}/?tier=high`, { viewport: { width: 1440, height: 900 } }],
      ]) {
        const context = await browser.newContext(ctx);
        const page = await context.newPage();
        await page.goto(url, { waitUntil: 'load' });
        await waitReady(page, url.includes('high') ? 'high' : 'auto');
        if (label.endsWith('-end')) await page.evaluate(() => window.__heroGo && window.__heroGo(5.9));
        await page.waitForTimeout(800);
        const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        const v = res.violations.map((x) => ({ id: x.id, impact: x.impact, nodes: x.nodes.length, help: x.help }));
        summary.axe.push({ label, violations: v, seriousOrCritical: v.filter((x) => x.impact === 'serious' || x.impact === 'critical').length });
        console.log(`[axe] ${label}: ${v.length} violations (${v.map((x) => `${x.id}:${x.impact}`).join(', ') || 'none'})`);
        await context.close();
      }
    }
  } finally {
    summary.blenderAtEnd = blenderStatus();
    writeFileSync(join(evidence, only.length ? `probe-${only.join('-')}.json` : 'probe.json'), JSON.stringify(summary, null, 2));
    await browser.close();
    await server.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
