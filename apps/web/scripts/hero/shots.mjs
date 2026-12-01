// Screenshots of the hero chapters at desktop 1440x900 and phone 390x844.
// Usage: node apps/web/scripts/hero/shots.mjs [tier=high] [names...]   (dev server on :3000)
import { join } from "node:path";
import { evidence, go, launch, open } from "./lib.mjs";

const SHOTS = [
  { name: "c0-arrival", t: 0.02 },
  { name: "c0-dive", t: 0.9 },
  { name: "c1-crowd", t: 1.75 },
  { name: "c1-late", t: 2.3 },
  { name: "c2-stamps", t: 3.25 },
  { name: "c2-freeze", t: 3.9 },
];

const tier = process.argv[2] ?? "high";
const only = process.argv.slice(3);
const browser = await launch();
for (const vp of ["desktop", "phone"]) {
  const { ctx, page } = await open(browser, vp, `?tier=${tier}`);
  // First visit compiles shaders and loads the scenes: walk through once.
  for (const s of SHOTS) await go(page, s.t, 700);
  for (const s of SHOTS) {
    if (only.length && !only.includes(s.name)) continue;
    await go(page, s.t, 1800);
    const file = join(evidence, `${s.name}-${vp}${tier === "high" ? "" : `-${tier}`}.png`);
    await page.screenshot({ path: file });
    const info = await page.evaluate(() => ({
      t: window.__hero.t,
      slots: window.__hero.slots,
      calls: window.__hero.calls,
      tris: window.__hero.triangles,
      tier: window.__hero.tier,
      step: window.__hero.step,
    }));
    console.log(file, JSON.stringify(info));
  }
  await ctx.close();
}
await browser.close();
