// Shared helpers for the hero measurement scripts (Playwright with the system Chrome, headful so
// WebGL runs on the real GPU). Playwright comes from the v1 prototype's node_modules, so the web
// app needs no new dependency.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const repo = resolve(root, "..", "..");
export const evidence = join(root, "scripts", "hero", "evidence");
mkdirSync(evidence, { recursive: true });
export const BASE = process.env.HERO_URL ?? "http://localhost:3000";

const require = createRequire(join(repo, "prototypes", "hero-demo", "package.json"));
export const { chromium } = require("playwright");

/** Keep a headful window rendering at full rate even when other windows cover it. */
export const CHROME_ARGS = [
  "--ignore-gpu-blocklist",
  "--disable-features=CalculateNativeWinOcclusion",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
  "--disable-background-timer-throttling",
  "--no-first-run",
  "--no-default-browser-check",
];

export const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
};

export async function launch() {
  return chromium.launch({ channel: "chrome", headless: false, args: CHROME_ARGS });
}

/** Opens the page and waits for the engine (window.__hero.ready). */
export async function open(browser, vp, query = "") {
  const ctx = await browser.newContext(VIEWPORTS[vp]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error(`[pageerror ${vp}]`, e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      console.log(`[${m.type()} ${vp}]`, m.text());
  });
  await page.goto(`${BASE}/${query}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__hero?.ready === true, null, { timeout: 30000 });
  return { ctx, page };
}

/** Jumps to a story time and waits for scenes to mount and the scrub to settle. */
export async function go(page, t, settle = 1600) {
  await page.evaluate((x) => window.__hero.go(x), t);
  await page.waitForTimeout(settle);
}

export const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
