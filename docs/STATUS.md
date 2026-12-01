# Status

_Last updated: 1 Dec 2026, late, by Claude (Phase 0, session 2; stopped for Sayandip's usage limit)._
Update this file at every `/checkpoint`. Keep it short: it is read at the start of every session.

## Current phase
**Phase 0: Foundation and proof** (target 25 Nov - 7 Dec 2026). Done: 0.1, 0.3 (brand), 0.4, 0.5, the web part of 0.6, and 0.8. Hero v2 is approved and mid-build (0.2).

## Done
- 24 Nov 2026: project folder created with the full plan (docs, decision records, agent team, project skills). The Python job scanner is copied to `reference/job-hunt-engine/`.
- 28 Nov 2026 (0.1): git initialised on `main`; private repo https://github.com/Sayandip-Jana-1018/FirstFifty created and pushed. `.gitattributes` added (line endings, binaries, Git LFS for `assets-src/` sources and phase evidence).
- 28 Nov 2026 (0.2): hero demo spec and asset contract: `prototypes/hero-demo/ASSET-CONTRACT.md` (who owns which files, palette, storyboard and copy, GLB/frame/poster contract, budgets). Copy fix: s1 now says "Not all of them are real"; the storyboard's "Half of them aren't real" was a claim we can't prove.
- 28 Nov 2026 (0.4): hosting research: `docs/research/HOSTING-2026-11.md`. Recommends OVH VPS-3 in Mumbai (6 vCPU / 12 GB, about ₹1,370 a month with GST), fallback Vultr 4 vCPU / 8 GB in Mumbai (about ₹3,700). Verified 29 Nov: OVH sells VPS-3 in Mumbai.
- 29 Nov 2026 (0.4): **hosting decided, free first** (Sayandip): ₹0 on hosting until the public launch. Oracle Always Free at Phase 1 start, Azure for Students as the bridge, and the paid OVH VPS only at launch or if free fails. ADR-0006 accepted.

- 30 Nov 2026 (0.2): **hero demo v1 built** on branch `feat/hero-demo` (commit bb17268): six beats on high, mid and low tiers, Blender GLBs, frame sequence, posters and stills, measurement scripts. Lighthouse mobile 99, LCP 1.09 s on the headline, CLS 0, initial JS 1.1 KB gzip, 3D chunk 273.5 KB gzip (`prototypes/hero-demo/evidence/`). FPS numbers are preliminary: Chrome used the Intel iGPU while Blender was rendering. A stills re-render was cut off by the usage limit; it doesn't matter now that v2 supersedes v1.
- 1 Dec 2026: Sayandip's verdict on v1: "looks good but not wow". He wants a crowd of applicants, a lightning strike that reveals the brand, the SplitIT liquid-glass world, centre-aligned sans type, a longer scroll, and production-grade code. Plan written: `docs/design/HERO-V2-PLAN.md`.

- 1 Dec 2026: **hero v2 approved** (storyline, apps/web, streamed budgets); **ADR-0012**: internal package names keep the codename for good.
- 1 Dec 2026 (0.3): naming workshop (`docs/design/naming/WORKSHOP.md`) and logo directions (`docs/design/naming/shortlist.html`). **Brand: FirstFifty (ADR-0013)**: two signal-green Fs with a lightning notch, hue `#25D97C`, domain firstfifty.in (Sayandip buys it). Copy rule: "Be among the first fifty **to apply**."
- 1 Dec 2026 (0.5, 0.6 web): monorepo scaffold merged (PR #1): pnpm + Turborepo, apps/web on Next.js 16.4.6, packages/brand, CI (format, lint, typecheck, build, gitleaks), lefthook hooks.
- 1 Dec 2026 (0.8): liquid-glass foundation merged (PR #2): `docs/design/SPLITIT-ARCHAEOLOGY.md`, `@firstfifty/design-tokens` v1 (contrast 204/204), `@firstfifty/glass-web` (LiquidWorld, glass components), `/lab/glass` (about 150 fps on the Intel iGPU). Also merged: the Applicant character (`assets-src/hero-v2/`, look-dev in `docs/design/hero-v2/lookdev/`).

## In progress: hero v2 chapters (stopped mid-way 1 Dec; WIP on branch `feat/hero-v2-chapters`)
Spec for both builds: `apps/web/motion/STORY-CONTRACT.md` and `apps/web/motion/story/contract.ts`.
| Build | State | Restart with |
|---|---|---|
| Cinematic part 1 (motion-artist): engine, static page, c0-c2 | Deps pinned (three 0.187.0, R3F 9.8.2, gsap 3.15.1, lenis 1.3.29, detect-gpu 5.0.70; no drei); assets copied to `apps/web/public/hero/`. Engine, page and scenes not written yet. Notes in `apps/web/motion/story/PROGRESS.md` | Re-brief a motion-artist with the same brief (the session transcript has it; summary: the contract plus "static page, engine (clock, LiquidWorld driving, one canvas, tiers), c0 arrival, c1 crowd in a glass city, c2 crimson noise ending in bullet time") |
| Product (web-engineer): c6-c10 and components | Components, chapters c6-c10, `index.ts` registration, `PHONE_FRAME` and the `/lab/chapters` harness written. Not yet checked (format, lint, typecheck, build, axe, screenshots). Notes in `apps/web/motion/chapters-product/PROGRESS.md` | Re-brief a web-engineer to finish: run the checks, fix, screenshot and polish |
After both: cinematic part 2 (c3 strike and wordmark forge, c4 signal wave, c5 constellation, the c6 phone dive, c9 envelope and fireworks), Blender mid-tier frame sequences, a measurement pass, then the side-by-side review with Sayandip.

Lesson: run at most two agents at a time, and keep a PROGRESS.md per build.

## Next, in order
1. Finish hero v2 (above), then show Sayandip at http://localhost:3000 (dev: `pnpm --dir apps/web dev`).
2. Local dev stack (0.7: `infra/docker/compose.yaml` with PostgreSQL 18 + pgvector, Redis 8, Mailpit).
3. Backend skeleton: Spring Boot 4.2 on Java 25, green in CI (0.9), plus its CI job.
4. Phase 0 close (`/phase-close`), with the report.
5. Hosting is done, free first (ADR-0006): at Phase 1 start, ask Sayandip to sign up for Oracle Always Free (Azure for Students as backup).

## Notes for the next session
- Blender 5.3 has been open with the MCP add-on (enabled copy: `bl_ext.user_default.mcp`). `execute_blender_code` works and OptiX on the RTX 4050 is confirmed. The `*_for_cli` tools fail without a BLENDER_PATH environment variable, which we don't set. Run `"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b file.blend --python script.py` from Bash instead. Start a new file in his session only if it is unsaved and unchanged.
- The SplitX folder is granted read-only through `request_directory`. It contains a `.env` that must never be read. Its look: one saturated hue per theme, a liquid background of seven drifting masses (`src/lib/glass/liquid.ts`, engine in `engine.ts`), 3D glass coins, Plus Jakarta Sans, centre-aligned.
- External checks on PRs: SonarCloud (fails; an app on Sayandip's account, not ours, ask him whether to configure or remove it) and GitGuardian (passes). Our required gates are the CI jobs.
- On this laptop Chrome renders on the Intel iGPU; for RTX numbers Sayandip would set Chrome to "High performance" in Windows graphics settings (his call).
- On 28 Nov Docker Desktop was running (29.4.2). No Android device is connected; none is needed before Phase 3.

## Waiting on Sayandip (from docs/SETUP.md, "Do now")
- [x] `gh auth login` (signed in as Sayandip-Jana-1018)
- [ ] Docker Desktop starts with Windows
- [ ] One Android emulator, or USB debugging on his phone (needed from Phase 3)
- [x] Blender ready with the MCP add-on (connected on 28 Nov)
- [x] GitHub Student Developer Pack: verified, benefits active until 10 Feb 2028 (GitHub Pro included)
- [ ] Buy firstfifty.in (about $8 a year; any registrar, e.g. Porkbun; WHOIS privacy and auto-renew on)
- [ ] Check Instagram and LinkedIn handles for FirstFifty while logged in; official IP India trademark search before launch (steps in WORKSHOP.md)
- [ ] Cloudflare account (needed when the domain is bought)
- [ ] Expo account
- [ ] What his Broadridge contract says about outside work and IP

## Blockers
None.

## Decisions pending
| Decision | Needed by | Owner |
|---|---|---|
| Email provider | Phase 1 | Claude |
| Android in-app billing approach | Phase 3 | Sayandip (Claude recommends) |

## Metrics
Fill from dashboards once things are live. Never type a number here that no test or dashboard produced.

| Metric | Value | Source | Date |
|---|---|---|---|
| Companies ingesting | - | - | - |
| Active jobs | - | - | - |
| Weekly active users | - | - | - |
