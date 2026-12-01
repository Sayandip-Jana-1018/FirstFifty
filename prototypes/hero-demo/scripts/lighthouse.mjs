// Lighthouse, mobile default config (simulated 4x CPU, slow 4G), 3 runs against `vite preview`, median reported.
// Usage: node scripts/lighthouse.mjs   (starts and stops the preview server itself)
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import { BASE, CHROME, evidence, startPreview, median } from './lib.mjs';

function lcpElement(lhr) {
  const a = lhr.audits['largest-contentful-paint-element'] || lhr.audits['lcp-breakdown-insight'];
  const find = (o) => {
    if (!o || typeof o !== 'object') return null;
    if (o.type === 'node' && (o.selector || o.snippet)) return o;
    for (const v of Object.values(o)) { const r = find(v); if (r) return r; }
    return null;
  };
  const n = find(a?.details);
  return n ? { selector: n.selector, snippet: n.snippet, nodeLabel: n.nodeLabel } : null;
}

export async function runLighthouse(runs = 3) {
  const dir = join(evidence, 'lighthouse');
  mkdirSync(dir, { recursive: true });
  const results = [];
  for (let i = 1; i <= runs; i++) {
    const chrome = await chromeLauncher.launch({ chromePath: CHROME, chromeFlags: ['--headless=new', '--no-first-run', '--no-default-browser-check'] });
    try {
      const r = await lighthouse(`${BASE}/`, { port: chrome.port, output: ['json', 'html'], logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices'] });
      const [json, html] = r.report;
      writeFileSync(join(dir, `run-${i}.json`), json);
      writeFileSync(join(dir, `run-${i}.html`), html);
      const lhr = r.lhr;
      const row = {
        run: i,
        performance: Math.round(lhr.categories.performance.score * 100),
        accessibility: Math.round(lhr.categories.accessibility.score * 100),
        bestPractices: Math.round(lhr.categories['best-practices'].score * 100),
        lcpMs: Math.round(lhr.audits['largest-contentful-paint'].numericValue),
        fcpMs: Math.round(lhr.audits['first-contentful-paint'].numericValue),
        cls: +lhr.audits['cumulative-layout-shift'].numericValue.toFixed(4),
        tbtMs: Math.round(lhr.audits['total-blocking-time'].numericValue),
        speedIndexMs: Math.round(lhr.audits['speed-index'].numericValue),
        transferBytes: Math.round(lhr.audits['total-byte-weight'].numericValue),
        lcpElement: lcpElement(lhr),
        throttling: lhr.configSettings.throttlingMethod + ' ' + JSON.stringify(lhr.configSettings.throttling),
        formFactor: lhr.configSettings.formFactor,
      };
      results.push(row);
      console.log(`[lighthouse] run ${i}: perf ${row.performance}, LCP ${row.lcpMs} ms (${row.lcpElement?.selector}), CLS ${row.cls}, TBT ${row.tbtMs} ms, ${Math.round(row.transferBytes / 1024)} KB`);
    } finally {
      await chrome.kill();
    }
  }
  const pick = (k) => median(results.map((r) => r[k]));
  const summary = {
    method: 'Lighthouse 13.6.0 node API, default (mobile) config: simulated throttling, 4x CPU slowdown, slow 4G; system Chrome --headless=new; 3 runs; median per metric',
    url: `${BASE}/`,
    median: { performance: pick('performance'), lcpMs: pick('lcpMs'), cls: pick('cls'), tbtMs: pick('tbtMs'), transferBytes: pick('transferBytes'), fcpMs: pick('fcpMs'), accessibility: pick('accessibility') },
    lcpElements: results.map((r) => r.lcpElement?.selector),
    runs: results,
  };
  writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 2));
  return summary;
}

if (process.argv[1] && process.argv[1].endsWith('lighthouse.mjs')) {
  const server = await startPreview();
  try { await runLighthouse(3); } finally { await server.close(); }
}
