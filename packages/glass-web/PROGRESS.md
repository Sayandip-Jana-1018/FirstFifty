# glass-web + design-tokens: progress (survives a usage-limit stop)

Brief: port SplitIT's liquid-glass system (archaeology doc, tokens v1, glass-web, /lab/glass). Started and finished 1 Dec 2026. Status: **done, waiting for commit and design review.**

## Done
- [x] Read SplitIT sources; `docs/design/SPLITIT-ARCHAEOLOGY.md` (file:line refs, keep/change/drop) and the DESIGN-SYSTEM.md "What we inherit from SplitIT" section.
- [x] `packages/design-tokens`: DTCG sources in `src/`, `scripts/build.mjs` -> `generated/tokens.css`, `generated/theme.css`, `generated/tokens.ts`; `scripts/contrast.mjs` -> `CONTRAST.md` (204 gating pairs, 0 failing). `build` runs both, so a contrast regression fails the build.
- [x] Brand (ADR-0013): accent `signal` (h154, c0.95, fill 0.78 = #25D97C, on-accent #01140A) and world `signal` from the logo colours; `brand` aliases both. Emerald `green` dropped as a duplicate.
- [x] `packages/glass-web`: governor.ts and liquid.ts (ports), shaders.ts (SplitIT LIQUID_FS + moods), controller.ts (state and tweens, read by both renderers), engine.ts (lazy WebGL), tier.ts, LiquidWorld.tsx (handle API), GlassSurface / GlassButton / GlassTile, styles.css (in `@layer components`).
- [x] `apps/web`: transpilePackages, globals.css imports, `/lab/glass`.
- [x] Root checks: lint, typecheck, build pass; prettier passes (see the CRLF note).
- [x] Screenshots in `evidence/lab-glass/`; fps: 154-157 idle, 152 scrolling, 143-148 story (Intel UHD, 1440x900 @ DPR 1.5); axe 0 violations; reduced motion -> CSS poster; pause draws 0 frames.

## Calibrate later
- Gloss and rim strength on large desktop screens (SplitIT's 0.35-0.7 clamp kept); compare on Sayandip's phone.
- Electric world: masses (c1 L0.84) are too bright for any text without a scrim; it is a moment world by design.
- Frost grain (token exists, not drawn); tier A refraction (port GLASS_FS for at most two elements).
- Springs and the CSS poster's drift speeds by feel.

## Decisions
- Small build script instead of Style Dictionary (no dependency; custom accent-driven colour output). DESIGN-SYSTEM.md "Token architecture" still says Style Dictionary: needs a one-line update by its owner.
- Generated files are committed in `generated/` (not dist/, which is gitignored) so `next dev` works without a build step; `pnpm --filter @firstfifty/design-tokens check` fails if they are stale.
- CSS variables are prefixed `--ff-`; Tailwind utilities: `bg-base`, `text-fg-secondary`, `border-hairline`, `bg-accent`, `text-on-accent`, `text-verified`; breakpoints xs 360, sm 600, md 900, lg 1200, xl 1440.
- Local `prettier --check .` flags CRLF files because this machine has core.autocrlf=true (pre-existing files too); the content check with `--end-of-line auto` passes and CI (Linux, LF) is unaffected. Python edits on Windows must write with newline="\n".
