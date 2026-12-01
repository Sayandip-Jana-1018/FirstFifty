# Hero v2 "the Applicant": progress log

Resume file for the Blender build of the Applicant (HERO-V2-PLAN.md, "The cast"). Commands run from the repo root in Git Bash.
`BL="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"`. Node tools: `cd assets-src/hero-v2 && pnpm install --ignore-workspace --offline` (once).

## Done
- [x] `applicants.blend`: scenes `Applicant` (export meshes, pose showcase), `LD_Closeup`, `LD_StarEyes`, `LD_Crowd`.
- [x] Geometry (`scripts/applicant_mesh.py`): LOD0 1,220 tris, LOD1 476 tris, plus a Blender-only `hi` variant for close-ups.
  Part ids in UV1.x, display mask in UV1.y, pivots, six poses (rest, refresh, slump, flinch, cheer, phoneUp).
- [x] Expression atlas (`scripts/expressions.py`) -> `export/expressions.png` (packed in the .blend as `AP_Expressions`).
- [x] GLBs exported, meshopt-optimised and verified (34 checks): `export/applicant.glb` 17,152 B, `applicant-lod1.glb` 9,004 B.
- [x] Look-dev drafts reviewed three times; retuned (hi-res close-ups, `phoneUp` pose for the close-up with an aimed
  phone light, jagged bolts with halos, smoother masses). `assets/LICENSES.md` has the v2 section.
- [x] `scripts/encode.mjs` and `scripts/write_manifest.mjs` written.

- [x] Final look-dev renders (Cycles + OptiX, 1920 x 1200): close-up 38.1 s (256 spp), star-eyes 41.1 s (256 spp),
  crowd 113.7 s (320 spp, 60 linked duplicates); build/lookdev-timing.json. 1600 px WebP previews in docs/design/hero-v2/lookdev/.
- [x] Atlas encodes: PNG 306,107 B, WebP (lossless) 116,552 B, AVIF 28,931 B. `export/manifest.json` written.
- [x] applicants.blend reopened in Sayandip's Blender on LD_Crowd (camera view, material preview with scene lights).

- [x] Orchestrator answers (1 Dec 2026): keep toy proportions, white glyph faces, "slumped" as is; teal shift in the
  chapter-4 wave is web-side (recipe in manifest `chapter4Wave`); phone 1.5x (`PHONE_SCALE`), clearance checked in all
  six poses, both LODs re-exported and re-verified (34/34). The look-dev renders predate the bigger phone (no re-render asked).

## Next
Nothing open for this brief. Waiting on Sayandip's creative answers (proportions, glass tint, phone size, face set) and
on the web side (instanced Applicant shader in packages/glass-web, using export/manifest.json).
Re-render one shot: `"$BL" -b assets-src/hero-v2/applicants.blend --python assets-src/hero-v2/scripts/render_lookdev.py -- --mode final --shots stareyes`
then `cd assets-src/hero-v2 && node scripts/encode.mjs && node scripts/write_manifest.mjs`.

## Commands
Rebuild meshes (saves):   `"$BL" -b assets-src/hero-v2/applicants.blend --python assets-src/hero-v2/scripts/build_applicant.py -- --build-only --save`
Rebuild look-dev (saves): `"$BL" -b assets-src/hero-v2/applicants.blend --python assets-src/hero-v2/scripts/build_lookdev.py -- --save`
Atlas:                    run `scripts/expressions.py` inside applicants.blend (connector: `common.run_script(...)`, then save)
Export GLBs (clean):      `"$BL" -b --factory-startup --python assets-src/hero-v2/scripts/build_applicant.py`
Optimise + verify:        `cd assets-src/hero-v2 && node scripts/optimize_glb.mjs && node scripts/verify_glb.mjs`

## Gotchas found
- Blender 5.3 crashed (EXCEPTION_ACCESS_VIOLATION in deg_update_eval_copy_datablock) when the glTF exporter ran on the
  multi-scene applicants.blend, live and in the background. Export from a `--factory-startup` session instead (same code, same meshes).
  Do heavy rebuilds in background processes, then reopen the file in Sayandip's window.
- The glTF exporter flips V on every UV map, TEXCOORD_1 included: `optimize_glb.mjs` flips both back.
- TEXCOORD_1 stays float32 (ids 0-5 sit outside the 0-1 range quantisation expects); POSITION stays float32 (see v1).
- A big area light in front of the camera mirrors in the black visor and washes out the face: set `visible_glossy = False`
  on front keys/fills (LD2_Key, LD2_Fill) and give the glass a side kicker instead.
- Look-dev per-object data without custom props: `Object.color` (tint; alpha = inner-glow multiplier) and `pass_index`
  (expression cell) read by Object Info in the shared `AP_LookDev` material (object-linked slot on linked duplicates).
