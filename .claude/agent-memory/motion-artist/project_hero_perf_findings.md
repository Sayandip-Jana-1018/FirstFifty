---
name: hero-perf-findings
description: Hard-won performance facts for the FirstFifty hero demo on Sayandip's laptop (Chrome uses the Intel iGPU, drei MTM cost, TBT from GL context creation)
metadata:
  type: project
---

Chrome on Sayandip's laptop renders WebGL on the Intel UHD iGPU (not the RTX 4050), and the built-in browser pane is usually hidden so its rAF is throttled; measured on 2026-11-30.

**Why:** Windows hybrid-GPU default; changing it is a machine setting Sayandip must approve. Pane FPS numbers are meaningless.

**How to apply:**
- Measure with Playwright + system Chrome headful (`prototypes/hero-demo/scripts/*.mjs`); use the pane only for screenshots with `?step=N` (pins a quality step, monitor off).
- drei `MeshTransmissionMaterial` without `transmissionSampler` re-renders the whole scene into its own FBO every frame, even while the mesh is invisible: use `transmissionSampler` and keep refracted content (background + display words) in an opaque pass.
- Creating a WebGL context on the main thread after load cost ~1.4 s of Lighthouse TBT (simulated 4x): probe the renderer in a worker with OffscreenCanvas and pass it to detect-gpu via `override.renderer`.
- CSS `filter: blur()` on big animated glow layers is expensive under a canvas; use soft radial gradients instead.
- Staggered GSAP `fromTo` in a paused timeline only pre-renders its first target: `gsap.set` the from-state first.
- Playwright `recordVideo` needs an ffmpeg download (an install: ask first); tab capture + MediaRecorder with `--auto-accept-this-tab-capture` works without it.

Related: [[hero-demo-layout]]
