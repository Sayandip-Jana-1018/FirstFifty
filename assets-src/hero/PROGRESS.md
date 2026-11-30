# Hero assets: progress log

Resume file for the Blender build of the Phase 0 hero demo ("Signal from noise").
Spec: `prototypes/hero-demo/ASSET-CONTRACT.md`. Commands run from the repo root in Git Bash unless noted.
`BL="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"`

## Done
- [x] `hero.blend` (scenes `Assets`, `Sequence`, `Stills`), all built by scripts in `scripts/`.
- [x] GLBs built, optimised (meshopt), verified (18 checks) and published: card 812 tris, shards 24 / 1,392 tris,
  envelope 416 tris; 126,712 bytes combined (43 KB brotli). `manifest.json` has the `glb` keys + notes.
- [x] Sequence scene (`build_sequence.py`): 120 cards (48 fakes), beam sweep, 14 fakes shatter (336 shard objects),
  10 real cards fuse into `HeroCard`. Drafts reviewed (orchestrator feedback applied: lens corridor, less density,
  red-glitch fakes, edge-only teal, beam sheet fades as it passes the lens, sheen gradient on the hero).
- [x] Stills scene (`build_stills.py`), `assets/LICENSES.md` drafted.
- [ ] Renders in progress: desktop -> mobile -> posters (one background process at a time), then stills.

## Next
1. When renders finish: `"$BL" -b --factory-startup assets-src/hero/hero.blend -S Stills --python assets-src/hero/scripts/render_stills.py`
2. Contact sheets: `cd assets-src/hero && node scripts/contact_sheet.mjs renders/desktop renders/contact_desktop.png 6 213 2`
   (and mobile: `... renders/mobile renders/contact_mobile.png 10 108 1`), view them.
3. Encode: `node scripts/encode.mjs all` then `node scripts/write_manifest.mjs`.
4. Final numbers into `assets/LICENSES.md` (if needed) and the report; final Blender screenshot; leave hero.blend open.

## Commands
Rebuild GLB sources + raw export:  `"$BL" -b assets-src/hero/hero.blend --python assets-src/hero/scripts/build_assets.py -- --save`
Optimise + verify + manifest:       `cd assets-src/hero && node scripts/optimize_glb.mjs && node scripts/verify_glb.mjs && node scripts/write_manifest.mjs`
Rebuild the sequence (connector):   `common.run_script(r".../scripts/build_sequence.py")` then save; or `build_stills.py` likewise.
Draft (Cycles, 16 spp, half res):   `"$BL" -b --factory-startup assets-src/hero/hero.blend -S Sequence --python assets-src/hero/scripts/render_seq.py -- --mode draft --frames 1,21,41`
Final renders:                      `... render_seq.py -- --mode desktop` | `--mode mobile` | `--mode posters` (timings in renders/timing_<mode>.json)

## Gotchas found
- Set material slots BEFORE `bm.to_mesh()`; clearing slots afterwards drops `material_index` (common.bmesh_to_mesh).
- Set an image's colorspace BEFORE writing pixels (it reloads the buffer); pass float32 to `pixels.foreach_set`.
- gltf-transform `prune()` drops TEXCOORD not used by a texture: `prune({ keepAttributes: true })`; declare KHR_mesh_quantization.
- Blender's glTF exporter flips V; `optimize_glb.mjs` flips it back so UV0 matches the contract literally.
- Blender 5.3: exporter option is `export_texcoords`; `Action.fcurves` is gone (use `anim_utils.action_ensure_channelbag_for_slot`).
- Vector Transform (Normal, World->Object) returned zero in Cycles here; use Texture Coordinate > Normal + Geometry > Backfacing.
- Background renders MUST pass `-S Sequence` / `-S Stills`: frame_set() on an inactive scene doesn't animate (mobile came out static once).
- AgX crushes the ink-950 world to 0: `encode.mjs` lifts blacks so frames/posters match the page #05060A exactly.
