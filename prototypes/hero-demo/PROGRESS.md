# hero-web progress (resume file)

Owner: motion-artist "hero-web". Spec: `ASSET-CONTRACT.md`. Assets arrive from hero-assets in `public/hero/` (read-only for us).

## Status (30 Nov 2026)
- [x] M1 scaffold (Vite 8 + React 19 + TS 7 strict, exact pins, fonts subset and self-hosted, detect-gpu benchmarks self-hosted)
- [x] M2 static HTML copy + CSS layers (no-JS rung, LCP = s1 h1)
- [x] M3 enhancement core: worker GPU probe + detect-gpu tier, master timeline (labels s1-s6), Lenis (desktop), pause control, debug overlay
- [x] M4 high tier: all six beats (storm, beam + shards, gather + fusion flash, flip + orb + counter, glass sheet morph + ATS, envelope + burst). Uses hero-assets' card.glb, shards.glb, envelope.glb.
- [x] M5 mid tier (procedural 2D storm until frames arrive, CSS flip card, CSS orb, CSS envelope, 2D particles, DOM words) and low tier (procedural posters in canvases, current-beat copy fades)
- [x] M6 review page `/review.html` (dev only), `.claude/launch.json` config `hero-demo`
- [x] M7 evidence in `evidence/` (see numbers below)

## Commands
```
cd prototypes/hero-demo
pnpm install
pnpm dev                      # http://localhost:5173/   review: http://localhost:5173/review.html
pnpm build && pnpm preview    # http://localhost:4173/   (build also writes evidence/bundle.json)
node scripts/lighthouse.mjs   # 3 mobile runs -> evidence/lighthouse/
node scripts/fps-probe.mjs    # fps, trace, video, net, axe -> evidence/probe*.json (use --only=fps,trace,video,net,axe)
node scripts/beat-fps.mjs 0,1,2,3 [--mobile]   # per-beat FPS per quality step (diagnostic)
```
Measurement scripts start and stop `vite preview` themselves; run `pnpm build` first.

## Testing hooks
- `?tier=high|mid|low`; `?step=0..3` pins a high-tier quality step and disables the FPS monitor; `?debug=1` overlay.
- `window.__hero` (tier, step, fps, fpsLog, switches, renderer, memory, assets); `window.__heroGo(t)` jumps to timeline time t (0..6).
- The built-in browser pane is usually hidden, so its rAF is throttled: use it for screenshots only, measure with the scripts.

## Numbers (30 Nov, Intel UHD iGPU because Chrome picks it on this laptop; two blender.exe running = background render likely)
- Lighthouse mobile (default config, 3 runs, median): perf 99, LCP 1086 ms on `h1#s1-h` (all runs), CLS 0, TBT 128 ms, 209 KB, a11y 100.
- FPS while scrolling the whole story in 15 s (system Chrome headful, 165 Hz panel): desktop 1440x900 133.7 avg / 1% low 54.9; desktop 4x CPU 116.7 / 32.9; mobile 390x844 touch 4x CPU 137.8 / 33.7 (high step 1); auto tier: desktop -> high 140.4, mobile -> mid 91.4. No tier fallbacks triggered. CLS 0 in every run.
- Bundle (gzip): render path 1.1 KB; after-load enhance 68.9 KB + timeline 56.3 KB (initial total 126 KB); 3D chunk 273.5 KB.
- Transfer per tier (desktop = mobile today): high 599 KB (GLBs 126 KB), mid 206 KB, low 147 KB.
- GPU memory estimate (textures + render targets + drawing buffer): desktop 113.5 MB, mobile 31.4 MB.
- axe (wcag2a/aa, 21, 22aa): 0 violations (desktop auto, mobile low, desktop high at the end).
- Video `evidence/hero-scroll-high-1280x720.webm` 5.9 MB (tab capture + MediaRecorder; Playwright's recordVideo needs `npx playwright install ffmpeg`, not run: install needs Sayandip's OK).

## Decisions
- Display words live in the opaque WebGL background pass on high (so the glass refracts them) and in 2D canvases on mid; canvases are never LCP candidates.
- Glass uses three's shared transmission buffer (`transmissionSampler`) instead of drei MTM's own FBO, which re-rendered the whole scene every frame (18-55 fps on the iGPU -> 55-165).
- Layout is pure CSS and identical with or without JS; with `@media (scripting: enabled)` each beat's sticky track runs past its section (copy holds through the beat) and the timeline cross-fades neighbours; `html:not(.booted)` hides later copy with a 3.5 s fail-safe.
- GPU probe runs in a worker (OffscreenCanvas) and detect-gpu gets the renderer string via `override`, so no GL context blocks the main thread (TBT 1.4-1.9 s -> ~0.1 s).

## Open
- hero-assets has not delivered frames, posters or stills yet: mid uses the procedural 2D storm, low uses procedural posters, the 2D envelope and card front are CSS. The loader switches automatically when `manifest.json` lists them.
- Re-measure with no Blender render running; test on a real mid-range Android phone.
- Polish candidates: s6 envelope framing, s1 density on ultrawide, mobile composition pass.
