---
name: blender-session-safety
description: Blender 5.3 crashes seen on 1 Dec 2026 (glTF export on multi-scene files, live mesh rebuilds) and the safe workflow for Sayandip's live window
metadata:
  type: project
---
Blender 5.3 crashed (EXCEPTION_ACCESS_VIOLATION in deg_update_eval_copy_datablock) when the glTF exporter ran on a multi-scene file (hero-v2 applicants.blend), both in his live window and in `-b` background runs. Exporting from a `--factory-startup` session that rebuilds the meshes from the same script works.

**Why:** the crash killed Sayandip's live Blender mid-build (the file had been saved minutes before, so nothing was lost).

**How to apply:** keep procedural builds and exports in background processes (`-b file --python script -- --save`, export from `--factory-startup`), save often, and use the connector only for light work: viewing, framing and small edits. Reopen the saved file in his window to show results. See [[hero-perf-findings]] for the web-side numbers.
