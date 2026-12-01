# Hero v2 story contract

Shared by the two builds of hero v2 ("The First Fifty", docs/design/HERO-V2-PLAN.md, approved 1 Dec 2026). The orchestrator owns this file and `story/contract.ts`; ask before changing either.

## Who owns what
| Build | Owns (writes only here) |
|---|---|
| **cinematic** (motion-artist) | the landing route (`apps/web/app/page.tsx`, or a `(marketing)` group if you move it there; replace the placeholder), `apps/web/motion/story/**` except `contract.ts`, `apps/web/public/hero/**`, chapters c0-c5 copy and UI, **all WebGL in every chapter** (one canvas), the LiquidWorld driving, the tier ladder, measurement scripts in `apps/web/scripts/hero/**` |
| **product** (web-engineer) | `apps/web/motion/chapters-product/**` (c6-c10 components), `apps/web/components/product/**` (the real product components: JobCard, MatchOrb, FreshnessBadge, SkillChip, FactChip, ResumeSheet, AtsMeter, AlertBubble, KanbanBoard and KanbanCard, WaitlistForm), `apps/web/app/lab/chapters/**` (a dev harness to scrub c6-c10 alone) |

Both may read anything. Neither edits the other's files, `packages/**` (ask the orchestrator), or runs state-changing git commands.

## How it fits together
- One page, about 15.5 viewport heights of scroll on desktop (13 on mobile), with chapters, ranges, worlds and owners in `story/contract.ts`.
- **Static first.** Every chapter's copy is server-rendered HTML in the page before JS runs, so without JS the page reads top to bottom. The headline of c0 is the LCP element. Motion is enhancement, loaded after first paint, chapter by chapter.
- **One clock.** The cinematic build creates the single GSAP ScrollTrigger timeline and implements `StoryClock`. Product chapters receive `ChapterProps` and read `clock.chapter(id)` inside `clock.subscribe` callbacks or GSAP tickers, writing to the DOM directly (refs, CSS variables): no React state per frame.
- **One canvas, one world.** The cinematic build owns the full-screen `LiquidWorld` (behind everything) and one WebGL canvas for 3D (the crowd, lightning, wordmark forge, signal beams, city constellation, the phone dive in c6, the envelope landing and fireworks in c9). Product chapters are DOM and CSS (plus SVG) laid out above the canvas; where c6 and c9 need 3D, the cinematic build draws it and the product chapter leaves a clear area (see below).
- **Registration.** The product build exports `productChapters: Record<"c6"|"c7"|"c8"|"c9"|"c10", { Static: React.FC; Enhanced: React.FC<ChapterProps> }>` from `apps/web/motion/chapters-product/index.ts`. `Static` is the server-rendered copy and layout; `Enhanced` adds motion (a client component, lazily loaded). The cinematic build mounts them in order.

## Chapter hand-offs (the seams)
- **c5 to c6:** the camera dives into one Applicant's phone; at c6 progress 0.15 the cinematic phone's screen rectangle matches a centred phone frame (390x844 logical, scaled to fit about 70% of the viewport height). From there the product build's phone UI (DOM) takes over in that frame. The phone frame's CSS position is exported by the product build as `PHONE_FRAME` (`left/top/width/height` in viewport units) from `chapters-product/index.ts`.
- **c9:** the cinematic build lands the envelope at the viewport centre (upper half) and fires the light fireworks plus the crowd around the edges. The product build puts the copy "Be among the first fifty to apply." and the WaitlistForm in the lower half, inside a glass sheet.
- **Worlds:** c6-c10 sit on the brand (signal green) world; the cinematic build drives LiquidWorld for every chapter.

## Rules
- Copy from HERO-V2-PLAN.md; the closing line is "Be among the first fifty to apply." (ADR-0013); the brand name and hue come from `@firstfifty/brand`; colours and glass from `@firstfifty/design-tokens` and `@firstfifty/glass-web`.
- Every number is live or labelled as example data; never a "guaranteed job". No real people or brands (employer names in UI are fictional and generic, e.g. "Example Labs").
- The waitlist form sends nothing yet: on submit it says "Thanks. The waitlist opens soon; nothing was sent." (no network request).
- Fallback ladder per chapter: high (full motion), mid (lighter motion, CSS instead of WebGL accents), low and reduced motion (fades only, final states shown), no JS (static copy).
- Accessibility: WCAG 2.2 AA, focus rings, labels, text equivalents for the orb and meter, a visible pause control for ambient loops, nothing blocks scrolling.
- Budgets (docs/design/MOTION-3D.md): LCP under 2.5 s (Lighthouse mobile) with the c0 headline as LCP; CLS 0; first view under 400 KB; each chapter chunk under 150 KB gzip; whole-story assets under 8 MB desktop and 4 MB mobile, streamed; 55+ fps desktop, 50+ mobile high tier or step down.
