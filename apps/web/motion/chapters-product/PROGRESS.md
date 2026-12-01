# Product chapters c6-c10: progress

Build: "product" (web-engineer). Brief: c6-c10 of hero v2 plus the real product components. Contract: `../STORY-CONTRACT.md`, `../story/contract.ts`.

## Decisions
- **Enhance in place.** Each chapter's `Static` renders the full copy and layout, final states, inside `<section data-ffp-chapter="cN">`. `Enhanced` renders nothing visible: on mount it finds its `Static` root by `data-ffp-chapter`, sets `data-ffp-motion` (full, lite, fade), builds a paused GSAP timeline and calls `tl.progress(clock.chapter(id))` from `clock.subscribe`. No React state per frame. Unmount reverts every inline style.
- **The cinematic build** renders every `Static` in the page (server) and mounts each `Enhanced` (client, lazily loaded through `next/dynamic`) once, anywhere after it, with `ChapterProps`. Their `.ffs-ch` sections are `len` units tall with no pin, so a sticky Static would only hold for a third of its range. Instead, once enhanced, c6-c9 hold on a **fixed stage** (z-index 2 inside `.ffs`) while `clock.chapter(id)` is inside (0, 1), fading at both ends (`--ffp-vis`); c10 stays in flow with a 100svh spacer so it rises in after c9 leaves. Without JS every Static reads in normal flow.
- **Accessibility of off-stage chapters:** opacity only (never visibility or inert), so screen readers can read every chapter; focus inside a chapter forces it forward (`data-ffp-focus`).
- **Phone scale.** The phone screen is laid out at its logical 390x844 and scaled to the frame: exact scale from JS (ResizeObserver), stepped scale from CSS media queries without JS.
- **Ambient loops** (orb light drift, freshness pulse) stop under reduced motion and when `html[data-motion="paused"]` is set; the freshness pulse runs three times only.

## Milestones
- [x] Product components (`apps/web/components/product/`)
- [x] Chapters c6-c10 + `index.ts` registration and `PHONE_FRAME`
- [x] `/lab/chapters` harness (fake clock, scrubber, play, tier and reduced-motion toggles)
- [ ] format, lint, typecheck, build
- [ ] axe, keyboard, contrast
- [ ] Screenshots in `evidence/` (1440x900, 390x844)

## Notes for the cinematic build (to relay)
- Set `document.documentElement.dataset.motion = "paused"` when the PauseControl pauses, so the orb light and pulse stop too.
- `motion/story/product.ts` can now re-export `productChapters` from `../chapters-product`.
