---
name: hero-demo-layout
description: How the Phase 0 hero demo keeps the s1 headline as LCP with zero CLS while copy, canvas and display words layer in depth
metadata:
  type: project
---

The hero demo (prototypes/hero-demo) is static-first: all copy is in index.html; React/GSAP/three load after `load` + idle in idle-split phases; timeline time = scrollY / u (u = 100svh desktop, 5/6 of it mobile), labels s1-s6 at 0, 0.8, 1.8, 2.8, 3.6, 4.6 of 6.

**Why:** the brief requires the h1 to be the LCP element, CLS 0 across the whole scroll and a no-JS rung with the same copy; huge display words must sit behind the 3D object.

**How to apply:**
- Never put huge display text in the DOM as text: it beats the h1 for LCP. Draw it into canvases (2D layer on mid, inside the WebGL background on high).
- Never change layout when JS boots: use `@media (scripting: enabled)` for script-only layout (long sticky tracks) and opacity-only tier switches (`[data-tier]`).
- s1's h1 is never split or hidden before input.
- Tier switches (`high` -> `mid` fallback) must only toggle opacity; GSAP inline opacity overrides tier CSS, so tween a wrapper, not the element the CSS hides.

Related: [[hero-perf-findings]]
