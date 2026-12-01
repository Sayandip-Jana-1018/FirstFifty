# Hero v2, cinematic build: progress

Owner: motion-artist (cinematic build, part 1). Contract: `../STORY-CONTRACT.md`, `contract.ts`.

## Done
- [x] Read contract, plan, ADR-0013, MOTION-3D, v1 engine, glass-web, Applicant manifest.
- [x] Pinned deps in `apps/web`: three 0.187.0, @react-three/fiber 9.8.2, gsap 3.15.1, lenis 1.3.29 (1.3.30 was published today, too new), detect-gpu 5.0.70, @types/three 0.187.0. drei is not used (nothing needed it).
- [x] Assets copied into `apps/web/public/hero/`: applicant.glb, applicant-lod1.glb, expressions.avif/.webp, card.glb (v1), wordmark.svg (wordmark-dark), detect-gpu benchmarks. Licences already logged in `assets/LICENSES.md`.

## Next
- Static page, engine, scenes c0-c2, tiers, checks, screenshots, FPS.

## Commands
- Dev: `pnpm --dir apps/web dev` (port 3000). Hooks: `?tier=high|mid|low`, `?debug=1`, `window.__hero`.
- Checks (repo root): `pnpm format:check && pnpm lint && pnpm typecheck && pnpm build`.
