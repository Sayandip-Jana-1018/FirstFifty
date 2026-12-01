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

## Hero v2: the Applicant (added 1 Dec 2026)

Made from scratch for FirstFifty in Blender 5.3 by our own Python scripts in `assets-src/hero-v2/scripts/` (bpy + bmesh + numpy), rendered with Cycles (OptiX), optimised with gltf-transform 4.5.1 / meshoptimizer 1.2.0 and encoded with sharp 0.35.5 (MIT-licensed tools; their output carries no third-party licence). The character is an original stylised design (pill body, rounded head with a visor face, mitten arms, a phone); it depicts no real person, brand or existing character. Geometry, the expression glyphs, materials and lighting are procedural: no third-party models, textures, HDRIs, fonts, add-ons, AI-generated imagery or brand marks. The phone screen shows abstract bars, no UI of any real product.

| Asset | Files | Made with | Licence |
|---|---|---|---|
| The Applicant, LOD0 / LOD1 (crowd meshes) | `assets-src/hero-v2/export/applicant.glb`, `applicant-lod1.glb` | `applicant_mesh.py`, `build_applicant.py`, `optimize_glb.mjs` | FirstFifty, all rights reserved |
| Expression atlas (8 faces) | `assets-src/hero-v2/export/expressions.png/.webp/.avif` | `expressions.py` (numpy signed-distance drawing), `encode.mjs` | FirstFifty, all rights reserved |
| Look-dev renders (close-up, star-eyes, crowd) | `docs/design/hero-v2/lookdev/*.webp` (full PNGs in `assets-src/hero-v2/renders/lookdev/`, gitignored) | `build_lookdev.py`, `render_lookdev.py`, `encode.mjs` | FirstFifty, all rights reserved |

Source: `assets-src/hero-v2/applicants.blend` (Git LFS) and the scripts beside it; everything is reproducible (`assets-src/hero-v2/PROGRESS.md`, "Commands").
