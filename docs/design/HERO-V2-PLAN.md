# Hero v2: "The First Fifty", plan and storyline (for Sayandip's approval)

_Written 1 Dec 2026 by Claude after Sayandip's feedback on v1. Status: **approved by Sayandip on 1 Dec 2026** (storyline, building in apps/web with the codename package scope (ADR-0012), streamed budgets)._

## What we heard
v1 ("Signal from noise") is clean and fast, but not a "wow". Sayandip wants:
- more life, detail, objects and animation, and a longer scroll with more transitions;
- people in the story: a worried crowd of applicants who erupt with joy;
- a thunderstrike that reveals the brand name with power;
- the SplitIT liquid-glass world instead of a black background, with 3D objects in front and centre-aligned sans type;
- built like the real product, not a prototype, so it moves straight into the main app.

## The idea in one line
A short film you scroll: a crowd drowning in fake and dead job posts, a lightning strike that forges the brand out of glass, and the same crowd lit up by real jobs. Then the product shows itself, screen by screen, and ends on the offer letter.

## Look and feel
- **Liquid-glass world from SplitIT.** We port SplitIT's liquid engine (`src/lib/glass/liquid.ts`: seven slow-moving masses and a drifting light, drawn by its WebGL engine) into `packages/glass-web`, so the landing page and the app share one background. Each chapter sets the world's hue and mood: calm indigo at the start, a stormy crimson for the noise, white-violet electricity for the strike, the brand hue for everything after.
- **3D in front:** glass characters, cards, shards, a wordmark, an orb and an envelope, lit like SplitIT's coins (specular rims, refraction, coloured edges).
- **Type:** centre-aligned, big, geometric sans. Plus Jakarta Sans (SplitIT's face, OFL) for display and UI, so the brand family matches; no serif accents.
- **Glass UI:** SplitIT-style pills, tiles and bars (frosted glass, inner glow, gradient hairlines) for every button, chip and card.

## The cast: "the Applicants"
Stylised glass figures, not real people: a rounded body, a head with a glowing visor "face", simple arms, and a phone in hand. They are modelled in Blender, all ours. Their faces are drawn from an expression sheet:

anxious → refreshing → slumped → shocked → wonder → joy → star-eyes → cheering

- **Crowd:** about 300 figures on desktop and 80 on mobile, drawn in one pass, with motion computed on the GPU: idle sway, refresh-nod, slump, flinch, jump, arms-up and a stadium wave.
- **Hero close-up:** one applicant rendered in Blender. The lightning reflects in their visor, then their eyes turn into stars. This plays as a scroll-scrubbed frame sequence (the AirPods-page technique).

## Storyline: 10 chapters, about 15 screens of scroll on desktop, 13 on mobile
| # | Chapter | Scroll (desktop) | What you see | Copy (draft) |
|---|---|---|---|---|
| 0 | **Arrival** | 0-1 | The liquid-glass world in calm indigo. Glass job cards float and turn slowly; the headline sits centre stage; two glass pill buttons. | "Every real tech job in India." / "Straight from the company, minutes after it's posted." |
| 1 | **The crowd** | 1-2.5 | The camera sinks through the liquid into a night city of glass. A crowd of Applicants stands under a rain of job cards, faces lit by their phones: anxious, refreshing, nodding as they pull to refresh. | "Apply. Refresh. Wait. Repeat." |
| 2 | **The noise** | 2.5-4 | The world turns stormy crimson. Stamps slam onto the falling cards: EXPIRED, REPOSTED, PAY TO APPLY, NO REPLY. The cards glitch red, the crowd flinches and slumps, and thunder rolls far away. | "Expired. Reposted. Fake. And no way to tell." |
| 3 | **The strike** | 4-5.5 | Everything freezes mid-air (bullet time). A lightning bolt splits the sky and hits the centre: white flash, camera shake, a shockwave ring through the crowd. Every red card and frozen raindrop shatters outward into glass. From the crater the **wordmark forges**: molten electric letters rise, arcs crawl over them, and they cool into clear, refracting glass. | The brand name, then "Only real jobs. Only from the source." |
| 4 | **The signal** | 5.5-7 | Beams fan out from the wordmark to every phone. Verified job cards fly into hands. Faces flip to wonder, then star-eyes; a stadium wave of jumping, cheering Applicants rolls across the crowd. Close-up: the hero applicant's eyes turn to stars. | "Real jobs. Minutes old. Straight to your phone." |
| 5 | **Where it comes from** | 7-8.5 | The camera rises and the city becomes a constellation of Indian tech cities (Bengaluru, Hyderabad, Pune, Chennai, Mumbai, Gurugram, Noida, Kolkata). Light streams run from abstract company towers into one core. Counters appear only once they are live from our API. | "We read companies' own hiring systems, every few minutes." |
| 6 | **Made for you** | 8.5-10 | We dive into one applicant's phone, which becomes the real app: the glass feed, cards sliding in, the freshness pulse ("posted 4 min ago"), the match orb spinning up to 96%, and "3 skills to add" chips. | "Ranked for you. Gaps named, kindly." |
| 7 | **Your facts** | 10-11.5 | The resume studio. Fact chips float beside a glass resume; each tailored line draws a light thread from the fact it came from, and the ATS meter fills. A made-up claim tries to sneak in and bounces off: "Not in your facts". | "Your facts. Never invented." |
| 8 | **First to know** | 11.5-13 | Alert bubbles (Telegram, push, email) cascade around the phone, and tracker cards glide from Applied to Interview to Offer. | "Know first. Apply first. Track it all." |
| 9 | **The offer** | 13-14.5 | An offer letter descends and lands on the glass. The crowd returns around the edges and erupts in light fireworks (brand hue and gold). | "Be among the first fifty to apply." with the waitlist button (not "Be among the first fifty": next to a waitlist it reads as "only 50 places", which is fake scarcity) |
| 10 | **Footer** | 14.5-15.5 | Liquid-glass footer: honest FAQ, links, privacy. | |

Story rules we keep: every number is live or not shown; no "guaranteed job" anywhere; the celebration is about real chances, not promises. The Applicants are stylised characters, never real people, and there are no real brands. The strike is a lightning motif of our own (no Thor or any other character).

## Built as the real landing page, not a prototype
- It lives where the production landing page lives: `apps/web` (Next.js 16, the `(marketing)` route). The scenes go in `apps/web/motion`, the glass UI and liquid engine in `packages/glass-web`, and the colours in `packages/design-tokens`. The components used in chapters 6-8 (JobCard, MatchOrb, FactChip, AtsMeter, AlertBubble, Kanban) are the same ones the app uses later, so polishing the landing page polishes the app.
- This needs the monorepo scaffold now. **Recommendation:** keep the codename for internal package names forever (`@firstfifty/*`) and keep the public brand name in one config value. Then we don't have to wait for the name to start, and renaming the brand later is a one-line change.
- v1 is not wasted. Its tier detection, scroll timeline, frame player, measurement scripts, and the card, shard and envelope models all carry over.

## Techniques
| Piece | High tier (real time) | Mid tier | Low tier / reduced motion |
|---|---|---|---|
| Liquid world | SplitIT's WebGL engine, ported | the same engine at lower resolution | a CSS gradient poster |
| Crowd | instanced glass figures, GPU animation, expression sheet | the Blender frame sequence for chapters 1-4 | posters with fades |
| Lightning + forge | procedural bolt ribbons, bloom, shockwave shader, extruded glass letters with a molten dissolve | frames | a poster with the wordmark |
| Chapters 5-9 | 3D accents plus real UI components | real UI components with CSS motion | real UI, still |

Pages without JavaScript show the static copy. Bloom and colour fringing are on the high tier only. The FPS monitor steps quality down before anyone notices.

## Budgets (unchanged unless you approve the changes marked "new")
- Unchanged: LCP under 2.5 s with the headline as the LCP element; CLS 0; 55+ fps on desktop and 50+ fps on mobile high tier, or the auto-fallback switches down.
- **New:** first view under 400 KB. Each chapter's code and assets load just before you reach it. Core 3D code stays under 350 KB gzip; each chapter chunk is under 150 KB.
- **New:** whole-story assets under 8 MB on desktop and 4 MB on mobile, streamed as you scroll. These replace the single 5 MB / 2.5 MB hero limits, which were set for a 6-screen story.

## Order of work (at most two specialists at a time)
1. Naming shortlist (growth-marketer), alongside the Applicant character and expression sheet in Blender (motion-artist). You pick the name while the build goes on; the wordmark takes it from config.
2. Monorepo scaffold plus the SplitIT liquid engine port and tokens v1 (me and the product-designer). This is Phase 0 work anyway.
3. Chapters 0-4, the cinematic half (motion-artist), alongside chapters 5-10, the product-UI half (web-engineer).
4. Blender renders for the mid tier, a measurement pass, then a side-by-side review in the browser for your "wow" verdict.

**Effort:** about 3-5 working sessions, given the usage limits. This is the production landing page (a Phase 2 item) pulled forward. Phase 0's infrastructure items finish alongside it, so the Phase 0 report may land a few days after 7 Dec. The 10 Jan beta date stays protected.

## What I need from you
1. Approve the storyline, or change any chapter.
2. Approve building it directly in `apps/web` with `@firstfifty/*` as the permanent internal package names.
3. Approve the new streamed-asset budgets.
