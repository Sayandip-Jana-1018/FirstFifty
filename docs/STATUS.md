# Status

_Last updated: 1 Dec 2026 by Claude (Phase 0, session 2)._
Update this file at every `/checkpoint`. Keep it short: it is read at the start of every session.

## Current phase
**Phase 0: Foundation and proof** (target 25 Nov - 7 Dec 2026). 0.1 and 0.4 done; hero v1 built; hero v2 plan waiting for Sayandip's approval.

## Done
- 24 Nov 2026: project folder created with the full plan (docs, decision records, agent team, project skills). The Python job scanner is copied to `reference/job-hunt-engine/`.
- 28 Nov 2026 (0.1): git initialised on `main`; private repo https://github.com/Sayandip-Jana-1018/FirstFifty created and pushed. `.gitattributes` added (line endings, binaries, Git LFS for `assets-src/` sources and phase evidence).
- 28 Nov 2026 (0.2): hero demo spec and asset contract: `prototypes/hero-demo/ASSET-CONTRACT.md` (who owns which files, palette, storyboard and copy, GLB/frame/poster contract, budgets). Copy fix: s1 now says "Not all of them are real"; the storyboard's "Half of them aren't real" was a claim we can't prove.
- 28 Nov 2026 (0.4): hosting research: `docs/research/HOSTING-2026-11.md`. Recommends OVH VPS-3 in Mumbai (6 vCPU / 12 GB, about ₹1,370 a month with GST), fallback Vultr 4 vCPU / 8 GB in Mumbai (about ₹3,700). Verified 29 Nov: OVH sells VPS-3 in Mumbai.
- 29 Nov 2026 (0.4): **hosting decided, free first** (Sayandip): ₹0 on hosting until the public launch. Oracle Always Free at Phase 1 start, Azure for Students as the bridge, and the paid OVH VPS only at launch or if free fails. ADR-0006 accepted.

- 30 Nov 2026 (0.2): **hero demo v1 built** on branch `feat/hero-demo` (commit bb17268): six beats on high, mid and low tiers, Blender GLBs, frame sequence, posters and stills, measurement scripts. Lighthouse mobile 99, LCP 1.09 s on the headline, CLS 0, initial JS 1.1 KB gzip, 3D chunk 273.5 KB gzip (`prototypes/hero-demo/evidence/`). FPS numbers are preliminary: Chrome used the Intel iGPU while Blender was rendering. A stills re-render was cut off by the usage limit; it doesn't matter now that v2 supersedes v1.
- 1 Dec 2026: Sayandip's verdict on v1: "looks good but not wow". He wants a crowd of applicants, a lightning strike that reveals the brand, the SplitIT liquid-glass world, centre-aligned sans type, a longer scroll, and production-grade code. Plan written: `docs/design/HERO-V2-PLAN.md`.

## Waiting for approval
`docs/design/HERO-V2-PLAN.md`: the storyline (10 chapters), building it in `apps/web` with `@firstfifty/*` as the permanent internal package names, and the streamed-asset budgets.

Lesson: four agents at once used the plan's limit fast. Run at most two at a time.

## Next, in order (once v2 is approved)
1. Naming shortlist (growth-marketer) alongside the Applicant character and expression sheet in Blender (motion-artist).
2. Monorepo scaffold (pnpm + Turborepo, apps/web on Next.js 16, packages/design-tokens, packages/glass-web), the SplitIT liquid-engine port and tokens v1 (0.5, 0.8). Then CI and the local dev stack (0.6, 0.7).
3. Hero v2 chapters 0-4 (motion-artist) alongside chapters 5-10 (web-engineer) in apps/web; then mid-tier renders, measurement, and the side-by-side review.
4. Backend skeleton: Spring Boot 4.2 on Java 25, green in CI (0.9).
5. Hosting is done, free first (ADR-0006): at Phase 1 start, ask Sayandip to sign up for Oracle Always Free (Azure for Students as backup).

## Notes for the next session
- Blender 5.3 has been open with the MCP add-on (enabled copy: `bl_ext.user_default.mcp`). `execute_blender_code` works and OptiX on the RTX 4050 is confirmed. The `*_for_cli` tools fail without a BLENDER_PATH environment variable, which we don't set. Run `"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b file.blend --python script.py` from Bash instead. Start a new file in his session only if it is unsaved and unchanged.
- The SplitX folder is granted read-only through `request_directory`. It contains a `.env` that must never be read. Its look: one saturated hue per theme, a liquid background of seven drifting masses (`src/lib/glass/liquid.ts`, engine in `engine.ts`), 3D glass coins, Plus Jakarta Sans, centre-aligned.
- On this laptop Chrome renders on the Intel iGPU; for RTX numbers Sayandip would set Chrome to "High performance" in Windows graphics settings (his call).
- On 28 Nov Docker Desktop was running (29.4.2). No Android device is connected; none is needed before Phase 3.

## Waiting on Sayandip (from docs/SETUP.md, "Do now")
- [x] `gh auth login` (signed in as Sayandip-Jana-1018)
- [ ] Docker Desktop starts with Windows
- [ ] One Android emulator, or USB debugging on his phone (needed from Phase 3)
- [x] Blender ready with the MCP add-on (connected on 28 Nov)
- [x] GitHub Student Developer Pack: verified, benefits active until 10 Feb 2028 (GitHub Pro included)
- [ ] Cloudflare account (needed when the domain is bought)
- [ ] Expo account
- [ ] What his Broadridge contract says about outside work and IP

## Blockers
None.

## Decisions pending
| Decision | Needed by | Owner |
|---|---|---|
| Brand name (and logo) | end of Phase 0 | Sayandip (Claude shortlists) |
| Email provider | Phase 1 | Claude |
| Android in-app billing approach | Phase 3 | Sayandip (Claude recommends) |

## Metrics
Fill from dashboards once things are live. Never type a number here that no test or dashboard produced.

| Metric | Value | Source | Date |
|---|---|---|---|
| Companies ingesting | - | - | - |
| Active jobs | - | - | - |
| Weekly active users | - | - | - |
