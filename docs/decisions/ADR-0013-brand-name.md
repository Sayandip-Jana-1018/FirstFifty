# ADR-0013: The brand is FirstFifty

- Status: Accepted
- Date: 2026-12-01
- Deciders: Sayandip (brand), Claude (shortlist and checks)

## Context
The naming workshop (docs/design/naming/WORKSHOP.md, checks dated 1 Dec 2026) screened 34 candidates down to three: FirstFifty, Tarit and Turant. FirstFifty was the only one clear on the preliminary trademark screen and on both app stores, with a free exact domain (firstfifty.in). firstfifty.com is parked with a domain investor and firstfifty.app was registered by someone on 25 Oct 2026. Logo directions for all three are in docs/design/naming/shortlist.html.

## Decision
The public brand is **FirstFifty**.
- **Logo:** the wordmark in Plus Jakarta Sans ExtraBold with both capital Fs in green, each carrying the same stepped lightning notch through its top bar. The monogram and app icon are a glass F with the notch. Sources: `docs/design/naming/logos/firstfifty/` and the build script in `docs/design/naming/logos/build/`.
- **Brand hue:** signal green, taken from the logo: bright `#25D97C`, mid `#0B7A41`, base `#043A1F`, deep `#01140A`, glow `#93FFC8`, tint `#F1FFF7`, accent on light `#0A7A3F`.
- **Domain:** firstfifty.in, which Sayandip buys himself.
- **Copy rule:** "Be among the first fifty **to apply**." Never "Be among the first fifty" on its own, and never anything that suggests only 50 places: that would be fake scarcity.

## Consequences
- `packages/brand` drops its provisional flag. The hero v2 wordmark forge, the tokens' brand alias and the app icons use the name and hue above.
- Still to do: the official IP India public search (Sayandip runs it; it needs a CAPTCHA), Instagram and LinkedIn handle checks while logged in, and a decision on the .com (buy from the investor later, or use getfirstfifty.com).
- The Android application ID and iOS bundle ID take the bought domain (Phase 3).

## Alternatives considered
- **Tarit** ("lightning" in Hindi and Bengali): short, with .in and .app free and a clean screen. But it's also a common Bengali first name, and its "t" icon is weak at small sizes.
- **Turant** ("right away"): conflicting registered marks in classes 9 and 35, plus several store apps already use the name.

## Revisit when
The official trademark search or a legal notice shows a conflict, or the .com becomes affordable.
