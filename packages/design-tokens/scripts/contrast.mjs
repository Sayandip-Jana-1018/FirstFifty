/**
 * Contrast check, no dependencies. Every text token is measured against the worst plausible
 * backdrop: glass is composited (as a browser does, in gamma sRGB) over each LiquidWorld colour
 * of that mode, including a highlight where a mass's rim light passes, and the lowest ratio counts.
 * Blur only averages the backdrop, so a flat backdrop of the brightest (dark mode) or darkest
 * (light mode) liquid colour is the worst case.
 *
 *   node scripts/contrast.mjs           check; exits 1 if a gating pair fails
 *   node scripts/contrast.mjs --write   also writes CONTRAST.md
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { contrast, mix, oklchToSrgb, over, resolveOklch } from "./color.mjs";
import { ROOT, accentTable, loadSources, tokensFor, worldTable } from "./tokens.mjs";

const BODY = 4.5;
const NON_TEXT = 3;
const LARGE = 3;

const sources = loadSources();
const accents = accentTable(sources);
const worlds = worldTable(sources);
const accentIds = Object.keys(accents).filter((id) => id !== "brand");
const worldIds = Object.keys(worlds).filter((id) => !worlds[id].aliasOf);
/** Worlds that app content and body text sit on; the rest are hero moments (display text only). */
const contentIds = worldIds.filter((id) => worlds[id].content);
const momentIds = worldIds.filter((id) => !worlds[id].content);

function colour(token, accent) {
  const { l, c, h, alpha } = resolveOklch(token.value, token.ext, accent);
  return { rgb: oklchToSrgb(l, c, h), alpha };
}

/** Each world's backdrops in a mode: the wall, both masses and a rim highlight. */
function backdrops(mode, ids) {
  const out = [];
  for (const id of ids) {
    const pal = Object.fromEntries(
      Object.entries(worlds[id][mode]).map(([k, v]) => [
        k,
        colour({ value: v.value, ext: v.ext }).rgb,
      ]),
    );
    out.push({ label: `${id}.a0`, rgb: pal.a0 }, { label: `${id}.a1`, rgb: pal.a1 });
    out.push({ label: `${id}.c1`, rgb: pal.c1 }, { label: `${id}.c2`, rgb: pal.c2 });
    out.push({ label: `${id}.c1+rim`, rgb: mix(pal.c1, pal.glow, 0.3) });
  }
  return out;
}

const results = [];

function check(group, fgName, fg, surfaceName, surfaces, min, gating) {
  let worst = { ratio: Infinity, where: "" };
  for (const s of surfaces) {
    const text = fg.alpha < 1 ? over(fg.rgb, fg.alpha, s.rgb) : fg.rgb;
    const ratio = contrast(text, s.rgb);
    if (ratio < worst.ratio) worst = { ratio, where: s.label };
  }
  results.push({
    group,
    fg: fgName,
    on: surfaceName,
    ratio: worst.ratio,
    where: worst.where,
    min,
    gating,
    pass: worst.ratio >= min,
  });
}

for (const mode of ["dark", "light"]) {
  const all = tokensFor(sources, mode).filter((t) => t.semantic && t.path[0] === "color");
  const get = (name) => all.find((t) => t.name === `color.${name}`);
  const walls = backdrops(mode, contentIds);
  const momentWalls = backdrops(mode, momentIds);
  for (const accentId of accentIds) {
    const accent = accents[accentId];
    const c = (name) => colour(get(name), accent);
    const solid = (name) => [{ label: name, rgb: c(name).rgb }];
    const glassOver = (material, behind = walls) => {
      const fill = c(`glass.${material}.fill`);
      return behind.map((w) => ({ label: w.label, rgb: over(fill.rgb, fill.alpha, w.rgb) }));
    };
    const group = `${mode} / ${accentId}`;
    const texts = ["fg.primary", "fg.secondary", "fg.tertiary", "fg.muted"];
    for (const t of texts) {
      check(group, t, c(t), "bg.base", solid("bg.base"), BODY, true);
      check(group, t, c(t), "bg.raised", solid("bg.raised"), BODY, true);
      check(group, t, c(t), "glass.frost over worlds", glassOver("frost"), BODY, true);
      check(group, t, c(t), "glass.solid", glassOver("solid"), BODY, true);
    }
    const onAccent = colour(accent.onAccent, accent);
    check(group, "on-accent", onAccent, "glass.tint over worlds", glassOver("tint"), BODY, true);
    check(group, "on-accent", onAccent, "glass.prism over worlds", glassOver("prism"), BODY, true);
    check(group, "on-accent", onAccent, "accent.fill", solid("accent.fill"), BODY, true);
    check(group, "accent.strong", c("accent.strong"), "bg.base", solid("bg.base"), BODY, true);
    check(
      group,
      "accent.strong",
      c("accent.strong"),
      "glass.frost over worlds",
      glassOver("frost"),
      BODY,
      true,
    );
    check(group, "focus.ring", c("focus.ring"), "bg.base", solid("bg.base"), NON_TEXT, true);
    check(
      group,
      "focus.ring",
      c("focus.ring"),
      "glass.frost over worlds",
      glassOver("frost"),
      NON_TEXT,
      true,
    );
    check(
      group,
      "focus.ring",
      c("focus.ring"),
      "glass.tint over worlds",
      glassOver("tint"),
      NON_TEXT,
      false,
    );
    if (accentId === accentIds[0]) {
      for (const s of ["verified", "fresh", "warning", "danger", "info"]) {
        check(
          `${mode} / status`,
          `status.${s}`,
          c(`status.${s}`),
          "bg.base",
          solid("bg.base"),
          BODY,
          true,
        );
        check(
          `${mode} / status`,
          `status.${s}`,
          c(`status.${s}`),
          "glass.frost over worlds",
          glassOver("frost"),
          BODY,
          true,
        );
      }
      // Informational: words straight on the liquid need a scrim or ink-shadow; clear glass is not for text.
      check(
        `${mode} / info`,
        "fg.primary",
        c("fg.primary"),
        "liquid wall (no glass), large text",
        walls,
        LARGE,
        false,
      );
      check(
        `${mode} / info`,
        "fg.primary",
        c("fg.primary"),
        "glass.clear over worlds",
        glassOver("clear"),
        BODY,
        false,
      );
      const scrim = c("scrim");
      const scrimmed = [...walls, ...momentWalls].map((w) => ({
        label: w.label,
        rgb: over(scrim.rgb, scrim.alpha, w.rgb),
      }));
      check(
        `${mode} / info`,
        "fg.primary",
        c("fg.primary"),
        "scrim over all worlds",
        scrimmed,
        BODY,
        false,
      );
      check(
        `${mode} / info`,
        "fg.primary",
        c("fg.primary"),
        "glass.frost over moment worlds",
        glassOver("frost", momentWalls),
        BODY,
        false,
      );
      check(
        `${mode} / info`,
        "fg.primary",
        c("fg.primary"),
        "liquid wall of moment worlds, large text",
        momentWalls,
        LARGE,
        false,
      );
    }
  }
}

const failures = results.filter((r) => r.gating && !r.pass);
const fmt = (x) => x.toFixed(2);

const byGroup = new Map();
for (const r of results) byGroup.set(r.group, [...(byGroup.get(r.group) ?? []), r]);
for (const [group, rows] of byGroup) {
  const worst = rows
    .filter((r) => r.gating)
    .reduce((a, b) => (b.ratio / b.min < a.ratio / a.min ? b : a), rows[0]);
  const bad = rows.filter((r) => r.gating && !r.pass).length;
  console.log(
    `${bad ? "FAIL" : "ok  "} ${group.padEnd(18)} worst ${fmt(worst.ratio)}:1 (${worst.fg} on ${worst.on} @ ${worst.where}, needs ${worst.min})`,
  );
}
for (const f of failures)
  console.error(
    `  fail: ${f.group}: ${f.fg} on ${f.on} = ${fmt(f.ratio)} @ ${f.where} (needs ${f.min})`,
  );
console.log(
  `${results.length} pairs, ${results.filter((r) => r.gating).length} gating, ${failures.length} failing`,
);

if (process.argv.includes("--write")) {
  const lines = [
    "# Contrast results",
    "",
    "Generated by `pnpm --filter @firstfifty/design-tokens contrast` (scripts/contrast.mjs). Do not edit.",
    "",
    "Each row is the lowest ratio found over every backdrop that applies: glass is composited over each LiquidWorld colour of that mode (a0, a1, c1, c2 and c1 with rim light) for the worlds " +
      contentIds.join(", ") +
      " (content worlds). Moment worlds (" +
      momentIds.join(", ") +
      ") carry display text only, with a scrim; they appear in the info rows. WCAG 2.2: body text 4.5:1, large text and non-text 3:1. Rows marked info do not gate the build.",
    "",
    "| Mode / accent | Foreground | On | Worst ratio | Where | Needs | Result |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const r of results) {
    const result = r.pass ? "pass" : r.gating ? "**FAIL**" : "info: below";
    lines.push(
      `| ${r.group} | ${r.fg} | ${r.on} | ${fmt(r.ratio)} | ${r.where} | ${r.min} | ${result} |`,
    );
  }
  lines.push("");
  writeFileSync(join(ROOT, "CONTRAST.md"), lines.join("\n"));
  console.log("wrote CONTRAST.md");
}

if (failures.length) process.exit(1);
