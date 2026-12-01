# ADR-0012: The codename for internal package names; the brand name lives in config

- Status: Accepted
- Date: 2026-12-01
- Deciders: Sayandip (approved with the hero v2 plan), Claude (engineering)

## Context
The roadmap made the monorepo scaffold (0.5) wait for the brand name, because renaming code packages later is costly. Hero v2 (docs/design/HERO-V2-PLAN.md) is built as the production landing page in `apps/web`, so it needs the scaffold now, while the naming workshop is still running. Many companies keep an internal codename in code for good, and users never see package names.

## Decision
Internal identifiers use the codename permanently: npm scope `@firstfifty/*`, Gradle group and Java base package `dev.firstfifty` (or similar, set in the backend skeleton), and database, container and Kubernetes names `firstfifty`. Everything users see (the public brand name, wordmark, domain, app name, store listings, emails) comes from one brand config per platform: `packages/brand` (TypeScript), used by web and mobile, plus backend properties. Choosing or changing the brand edits that config, not the code.

## Consequences
- The scaffold, CI and the hero v2 build start now; the name decision no longer blocks engineering.
- One rule to enforce: user-facing strings never hard-code the brand; a lint check or test searches built UI text for "FirstFifty" outside the brand config.
- The Android application ID and the iOS bundle ID are user-visible and permanent, so they take the real brand domain once it is bought (Phase 3).

## Alternatives considered
- **Wait for the name:** blocks the scaffold and hero v2 by days.
- **A neutral placeholder scope (`@app/*`):** unclear, and still a rename later.

## Revisit when
Never for internal names. Revisit the brand config's shape if a second product appears.
