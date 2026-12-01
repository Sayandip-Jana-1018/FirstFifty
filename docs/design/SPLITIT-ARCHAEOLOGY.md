# SplitIT design archaeology: what Liquid Glass 2.0 inherits

Read on 1 Dec 2026 from Sayandip's local clone, `C:\Users\Sayan\Desktop\Projects\SplitX` (read-only; never edited). All paths below are relative to that clone; line numbers are as read that day. SplitIT is Sayandip's own code, so porting it is fine; every ported file in this repo names its SplitIT source.

Where the port lives: `packages/design-tokens` (tokens v1), `packages/glass-web` (LiquidWorld and the glass components), `apps/web/app/lab/glass` (the lab page). Progress notes: `packages/glass-web/PROGRESS.md`.

## 1. The system in one paragraph

SplitIT draws one **liquid wall** behind every page: seven soft masses drifting on slow sine paths, merged as a metaball field, glossy where a drifting light catches their rims. Above it, ordinary DOM elements marked `data-glass` become **glass**: a WebGL pass under each element bends the liquid at the rim (refraction plus colour fringing), frosts it, tints it and adds a specular rim and a soft shadow. A **quality governor** times real frames and steps resolution and frame rate down before stutter shows. Everything has a CSS stand-in, so losing the GPU costs beauty and nothing else. The phone app (Expo + Skia) runs the same liquid maths and the same governor rules on the UI thread.

## 2. Themes (colour)

**One hue per palette.** Every colour derives from three numbers: hue `--h`, chroma scale `--c` and filled-button lightness `--fill-l` (`src/styles/themes/accents.css:1-12`, registered with `@property` so they animate). The engine reads the same numbers from `src/lib/glass/palette.ts:100-133` (`GLASS_THEMES`, 30 palettes; Settings shows 16), and a unit test keeps CSS and TS in step.

| Palette (UI name) | h | c | fill-l | on-accent | Source |
|---|---|---|---|---|---|
| amethyst-haze (Amethyst, the default) | 293 | 1 | 0.54 | #ffffff | palette.ts:101, accents.css:14-24 |
| cosmic-night (Indigo) | 277 | 1 | 0.54 | #ffffff | palette.ts:102, accents.css:26-34 |
| perpetuity (Teal) | 182 | 0.8 | 0.79 | #03241f | palette.ts:106, accents.css:64-70 |
| emerald-glow (Emerald) | 160 | 0.85 | 0.79 | #03241a | palette.ts:107, accents.css:73-79 |

**Blends** (palette.ts:56-67, 123-132): a page hue plus two floating colours, either a luxe pair (gold on black) or near neighbours on the wheel, never far-apart hues.

**The liquid's palette** (`glassPalette`, palette.ts:163-203) in OKLCH, mixed by the shaders in gamma sRGB "on purpose: it is what the design was judged in" (palette.ts:140):

| Slot | Dark | Light |
|---|---|---|
| a0, wall top | (0.15, 0.05c, h); 0.07 when `deep` | (0.95, 0.03c, h) |
| a1, wall bottom | (0.29, 0.11c, h) | (0.85, 0.085c, h) |
| c1, mass body | (0.56, 0.2c, h) | (0.8, 0.13c, h) |
| c2, mass depth and halo | (0.38, 0.17c, h) | (0.68, 0.18c, h) |
| glow, rim light | (0.96, 0.035c, h) | white |
| tint, glass tint | (0.2, 0.055c, h) | white, tintK 1.1 |
| shadow | 0.42 | 0.2 |

**Semantic CSS** (`src/styles/themes/dark.css`, `light.css`): surfaces are hue-tinted and translucent (`--surface-card: oklch(0.24 0.05c h / 0.46)`, dark.css:23); text is white at 1 / 0.8 / 0.66 / 0.58 alpha (dark.css:42-45), and in light mode hue-tinted ink at 0.2-0.38 lightness (light.css:40-45). Status uses the palette's own hue at different brightness, with red kept only for errors and the irreversible (dark.css:65-85). Glass: `--glass-bg` 0.46 alpha, `--glass-rim` white 0.34, `--glass-inset: inset 0 1px 1px rgba(255,255,255,.28)`, `--glass-shadow: 0 14px 40px rgba(0,0,0,.36)` (dark.css:108-122); light: white 0.54 fill, white 0.95 rim (light.css). Words straight on the liquid get `--ink-on-wall-shadow: 0 1px 14px` of the page colour (dark.css:125). The pre-shader wall is three radial gradients `--wall-1..3` (dark.css:128-130, glass.css:8-15).

**Static** (`src/styles/themes/static.css:1-10`): an engine-free mode with solid cards over the liquid's colours, frozen; the glass engine never starts.

## 3. Glass kinds and styles

Two axes (`src/lib/glass/styles.ts`):

- **Kind** (per surface, `data-glass`, styles.ts:38-44): `clear` frost 0.02 / tint 0.03; `thin` 0.52 / 0.2; `reg` 0.7 / 0.34; `thick` 0.92 / 0.54; `accent` frost 0.6 with the accent colour itself (tint -0.94).
- **Style** (the person's choice in Settings, styles.ts:29-35), as refraction / dispersion / rim / wobble / frost multiplier: `liquid` 1 / 1 / 1 / 1; `frosted` 0.28 / 0.2 / 0.6 / 0 (+0.4 frost); `crystal` 1.4 / 1.7 / 1.25 / 0.6 (almost no frost); `tinted` 0.85 / 0.6 / 0.9 / 0.5 (tints with the colour); `pearl` 0.16 / 0 / 0.5 / 0 (+0.5 frost, nearly solid). `surfaceLook` combines them (styles.ts:66-82).

The **glass shader** (`GLASS_FS`, src/lib/glass/shaders.ts:72-124) per surface: a rounded-rect SDF; a bevel `clamp(min(r, w, h), 8, 34)`; displacement `(k³·0.92 + k·0.08)·bevel·2.25·refract` toward the inside normal; colour fringing reads R, G, B at offsets 0.87x / 1x / 1.13x (three texture reads, dropped below level "high"); a 1 px rim line, a second inner line 3.4 px in, a broad inner rim glow, an accent-coloured underside, a pinpoint specular at power 120, a slow diagonal sheen, a 7 px-offset soft shadow, and hash dithering against banding. The middle of a surface skips refraction entirely (shaders.ts:95-98), which keeps big cards cheap.

**CSS glass** (`src/styles/glass.css`): until the first WebGL frame, after a lost context, or for anything fixed or inside its own scroller, CSS draws the surface. Cards get a deeper tint with no blur (re-blurring a moving wall per card is the cost the engine exists to avoid, glass.css:74-83); only floating elements blur, at 24 px saturate 190% (3 px clear, 12 px thin, 38 px thick; glass.css:89-110). Glass inside floating glass takes a tint only (glass.css:135-140). The handover is seamless: the canvas fades in over 240 ms, then `data-gl="on"` clears the CSS (glass.css:63-72, 197-204; engine.ts:579). Calm mode freezes everything to an 84% tint (glass.css:206-224).

**Buttons** (`src/components/ui/button.module.css`): pills, semibold, tracking -0.01em, heights 44 / 48 / 54 / 60 px (lines 43-46); primary and secondary are glass the engine paints; focus is a 2 px outline in `--accent-strong` with a 3 px offset (lines 101-104).

## 4. The liquid engine

- **Motion** (`src/lib/glass/liquid.ts`): seven masses with radii 0.36, 0.27, 0.21, 0.31, 0.17, 0.24, 0.19 of the short side (line 7); each moves on `0.5 + 0.52·sin(t·sx + a)` with per-mass speeds 0.075-0.187 and phase `i·2.399` (golden angle), and breathes 9% (lines 10-21). The light drifts on `(-0.52 + 0.42·sin(0.3t), -0.85 + 0.16·cos(0.23t))` (lines 24-27) and leans toward the pointer (engine.ts:418-423, 784-790). Each visit starts at a different point of a 10-minute loop (engine.ts:185).
- **Liquid shader** (`LIQUID_FS`, shaders.ts:21-60): wall gradient a0 to a1 with two slow sine warps; metaball field `Σ r²/(d²+30)` with its analytic gradient; coverage `smoothstep(0.975, 1.025, f)`, a halo of c2 outside; inside, a normal from the field gradient, body c1 to c2 by depth, Fresnel `(1-n.z)^1.9 · 0.6`, specular power 70 scaled by gloss, a back light power 12, and a slow 20% brightness ripple. Gloss is clamped to 0.35-0.7 by `300 / min(w, h)` so a glint on a laptop is not a white band (engine.ts:830-831).
- **Ripples**: a new palette spreads from the pointer as a ring over 1,100 ms, new colours inside and old outside, bending the liquid at the ring (engine.ts:119, 399-416; shaders.ts:26-30, 57); a touch sends a smaller 850 ms ring (engine.ts:120, 425).
- **Two canvases** (engine.ts:8-27, 230-283): the wall, fixed to the screen at `min(1, liquid · 1.5)` of CSS pixels (engine.ts:614); and a page-scrolled glass canvas, taller than the screen by 120-260 px overscan so a flick can't outrun it (engine.ts:110-112, 630). The glass reads a second copy of the liquid drawn at low resolution, halved twice with a four-tap box filter for frost (DOWN_FS, shaders.ts:63-64; engine.ts:862-870).
- **Robustness**: WebGL 1 with `antialias: false, depth: false, powerPreference: low-power, failIfMajorPerformanceCaveat` (engine.ts:287); a software renderer (SwiftShader, llvmpipe) counts as no WebGL (engine.ts:294-297; governor.ts:36-41); lost contexts are restored and after three losses it gives up (engine.ts:121, 375-397); the engine is a lazy chunk started on idle (src/components/glass/GlassRoot.tsx:24-42) and published through a tiny runtime module so asking about it never downloads it (src/lib/glass/runtime.ts:1-15).
- **Hero moments**: coins, notes and bills turning in the liquid (COIN_FS, shaders.ts:126-307, motion in src/lib/glass/coins.ts), clear droplets that pool (DROPS_FS, shaders.ts:309-333) and a 1.7 s "liquid moment" between screens (src/components/glass/LiquidMoment.tsx).

## 5. The quality governor

`src/lib/glass/governor.ts` is pure and unit-tested. Levels (lines 21-27): `full` DPR 2, liquid 0.5; `high` 1.75, 0.5; `balanced` 1.5, 0.33, no fringing; `light` 1.25, 0.33, liquid every 2nd frame; `low` 1, 0.25, 30 fps. Rules (lines 43-171): judge windows of 40 frames; drop a level when over 20% of frames exceed 1.5x the budget; raise after 8 smooth windows (under 5% slow), doubling the wait after a raise that failed and locking after two; ignore gaps over 250 ms (hidden tab, long task); if a drop didn't help and the typical frame is itself slow, the limit is the display or battery saver, so undo the drop and cap the rate (`undo-drop`); three struggling windows at the lowest level give up animating (`calm`). Frame pacing carries lateness into the next wait so a 90 Hz screen averages the level's rate (lines 60-73). Touch devices start at level 2, desktops at 1 (engine.ts:231); the level is remembered in localStorage.

## 6. Skia glass on the phone (for reference)

`apps/mobile/src/glass/`: one clock for the wall and every surface (GlassProvider.tsx:1-17), paced by the website's own governor over its levels 60 / 40 / 30 / 20 fps (lines 29-35). The liquid rests while you read: it slows to 12% while a page scrolls, a sheet is open or the keyboard is up, and flows again 1.1 s later (lines 65-68). Rather than reading the liquid back from a texture, each Skia surface evaluates the liquid function at its own screen point, bent by its own edge, so wall and glass agree to the pixel with no GPU read-back (sksl.ts:1-14, 95-107). Coins are COIN_FS converted to SkSL and fail loudly if its shape changes (sksl.ts:181-183). Static draws soft gradient pools once (LiquidWall.tsx:1-16).

## 7. Keep, change, drop for FirstFifty

Our product is denser (lists of jobs rather than a few balances), our contrast rule is stricter (body text 4.5:1 against the worst plausible backdrop), and our budgets are MOTION-3D.md's (55+ fps desktop, DPR clamped 1-2 desktop and 1-1.5 phones, lazy 3D chunks).

| Piece | Decision | Why / what we did |
|---|---|---|
| Liquid motion (liquid.ts) | **Keep** as is | Ported verbatim to `packages/glass-web/src/liquid.ts`; it is the look Sayandip wants. |
| LIQUID_FS, ripples, light lean, gloss clamp | **Keep** | Ported in `packages/glass-web/src/shaders.ts` and `engine.ts`. |
| One hue per palette (h, c, fill-l) | **Keep** | Accents in `packages/design-tokens/src/accents.json` are the same three numbers; CSS derives every accent colour from `--ff-accent-h/c/l`. |
| Palettes | **Change**: 4 accents, not 30 | `brand` = signal green (ADR-0013, from the logo: fill #25D97C, on-accent #01140A), plus teal, indigo and amethyst from SplitIT. Emerald dropped as a near-duplicate of the brand. |
| Liquid worlds | **Change**: add story worlds and moods | `indigo` (calm), `crimson` (storm), `electric` (white-violet) and `brand` (signal green, like SplitIT's emerald) plus teal and amethyst. New moods add churn (warp), lightning flicker, electric arcs, shade and a strike flash, all scrub-able per frame for the hero timeline. |
| Translucent surfaces at 0.46 alpha, white text at 0.58-0.8 alpha | **Change** | Frost is 0.68 alpha (dark) and 0.74 (light), text tokens are solid colours, and `scripts/contrast.mjs` proves 4.5:1 for every text token on frost over every content world (`packages/design-tokens/CONTRAST.md`). |
| Status in the palette's own hue | **Change** | Fixed status hues (verified, fresh, warning, danger, info), each with an icon or label. A job app needs "verified" and "scam risk" to read the same in every theme. |
| Two-canvas engine with per-surface refracted glass | **Drop for now** | Not needed for dense lists and doubles the GPU work. Glass components are CSS glass (tiers B and C). SplitIT's GLASS_FS is the recipe for tier A refraction later, limited to two elements per screen (DESIGN-SYSTEM.md rule). |
| CSS glass recipe (tint, hairline, inset, shadow, blur only when floating) | **Keep and extend** | `packages/glass-web/src/styles.css`: gradient hairline, inner glow, specular rim, hover sheen; five materials from tokens. |
| Five glass kinds x five styles in Settings | **Change** | Five materials (clear, frost, tint, prism, solid) with a fixed recipe each; SplitIT's style numbers live on as their refraction, dispersion and rim tokens (`materials.json`). No user-chosen glass style in v1. |
| Calm and Static modes | **Keep** as accessibility | Reduced motion, Save-Data, low tier, no WebGL or a struggling GPU show the CSS poster; reduced transparency and more contrast turn glass to `glass.solid`. |
| Governor | **Keep the rules, change the levels** | Ported verbatim; levels now clamp DPR (2 / 1.5 / 1.25 / 1 / 1) and draw the wall at 0.6-0.35 of clamped device pixels. A `calm` verdict switches to the CSS poster. |
| Lazy engine, software-GPU check, context-loss handling | **Keep** | LiquidWorld imports the engine on demand; the controller (state, tweens) ships first and the poster shows until the first frame. |
| Coins, notes, droplets, liquid moment | **Drop** | Money-specific. The hero's 3D accents (cards, shards, wordmark) come from the motion-artist instead. |
| Plus Jakarta Sans, pill sizes 44/48/54 | **Keep** | Same face (via next/font); every control is at least 44 px. |
| Mobile: one clock, liquid rests while reading, Skia evaluates the liquid per surface | **Keep for apps/mobile** | Recorded here for the mobile-engineer; the TS theme object (`generated/tokens.ts`) already carries world palettes and moods for Skia. |

## 8. Measured on this laptop (1 Dec 2026)

`/lab/glass` in the system Chrome (Playwright 1.65.1, `channel: chrome`), GPU reported as "ANGLE (Intel UHD Graphics, Direct3D11)", 1440x900 at DPR 1.5, governor at `full` (wall canvas 1296x810): 154-157 fps idle in each of indigo, crimson, electric and brand (p95 frame 10-11 ms, no frame over 20 ms in 6 s), 152.5 fps while wheel-scrolling over the electric world, 143-148 fps while the four-world story is scrubbed frame by frame (headless and headed). Budget: 55+ fps. Screenshots: `packages/glass-web/evidence/lab-glass/`.
