# Asset licences

Every visual asset FirstFifty ships, how it was made and under what licence. Rule (CLAUDE.md, MOTION-3D.md): assets are ours or commercially licensed; never real brands, real people or copyrighted characters; no downloaded textures, HDRIs or models.

## Phase 0 hero demo (`prototypes/hero-demo/public/hero/`)

All of these were made from scratch for FirstFifty in Blender 5.3 by our own Python scripts in `assets-src/hero/scripts/` (bpy + bmesh + numpy), rendered with Cycles, and optimised with gltf-transform 4.5.1 / meshoptimizer 1.2.0 (MIT-licensed tools; no tool output carries a third-party licence) and encoded with sharp 0.35.5. Geometry, materials, textures and lighting are procedural: no third-party textures, HDRIs, models, fonts, add-ons, AI-generated imagery or brand marks. The "job card" and "offer letter" faces are abstract skeleton layouts (bars, pills, a tick glyph), with no words, logos or real company names.

| Asset | Files | Made with | Licence |
|---|---|---|---|
| Glass card | `card.glb` | `build_card.py` (procedural rounded slab), `optimize_glb.mjs` | FirstFifty, all rights reserved |
| Fractured card (24 shards) | `shards.glb` | `build_shards.py` (our own bmesh Voronoi fracture), `optimize_glb.mjs` | FirstFifty, all rights reserved |
| Envelope, flap, letter | `envelope.glb` | `build_envelope.py`, `optimize_glb.mjs` | FirstFifty, all rights reserved |
| Frame sequence, desktop (s1-s3) | `frames/desktop/0001-0120.avif/.webp` | `build_sequence.py`, `render_seq.py` (Cycles + OptiX), `encode.mjs` | FirstFifty, all rights reserved |
| Frame sequence, mobile (s1-s3) | `frames/mobile/0001-0060.avif/.webp` | same as above, portrait camera | FirstFifty, all rights reserved |
| Posters (s1, s2, s3 midpoints) | `posters/poster-{1,2,3}-{desktop,mobile}.avif/.webp` | `render_seq.py --mode posters`, `encode.mjs` | FirstFifty, all rights reserved |
| Stills (hero card, envelope) | `stills/card-front.*`, `stills/envelope.*` | `build_stills.py`, `render_stills.py`, `encode.mjs` | FirstFifty, all rights reserved |
| Procedural textures (card face atlas, crack mask, letter face) | packed in `assets-src/hero/hero.blend` | `face_atlas.py`, `build_shards.py`, `build_stills.py` (numpy) | FirstFifty, all rights reserved |

Source: `assets-src/hero/hero.blend` (Git LFS) and the scripts beside it; renders are reproducible (`assets-src/hero/PROGRESS.md`, "Commands").
