"""Render the look-dev shots (background only, never saves the .blend).

    "$BL" -b assets-src/hero-v2/applicants.blend --python assets-src/hero-v2/scripts/render_lookdev.py -- --mode draft
    "$BL" -b assets-src/hero-v2/applicants.blend --python assets-src/hero-v2/scripts/render_lookdev.py -- --mode final [--shots crowd]
Draft: 40 % size, 24 spp -> renders/lookdev/draft-<shot>.png. Final: 1920 x 1200, the scene's samples ->
renders/lookdev/<shot>.png, timings appended to build/lookdev-timing.json.
"""
import json
import os
import sys
import time

import bpy

V2 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = {"closeup": "LD_Closeup", "stareyes": "LD_StarEyes", "crowd": "LD_Crowd"}


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    mode = a[a.index("--mode") + 1] if "--mode" in a else "draft"
    shots = a[a.index("--shots") + 1].split(",") if "--shots" in a else list(SHOTS)
    return mode, shots


def main():
    mode, shots = args()
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.refresh_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    out = os.path.join(V2, "renders", "lookdev")
    os.makedirs(out, exist_ok=True)
    timing_file = os.path.join(V2, "build", "lookdev-timing.json")
    timing = json.load(open(timing_file)) if os.path.exists(timing_file) else {}
    for shot in shots:
        sc = bpy.data.scenes[SHOTS[shot]]
        sc.cycles.device = "GPU"
        if mode == "draft":
            sc.render.resolution_percentage, sc.cycles.samples = 40, 24
            path = os.path.join(out, f"draft-{shot}.png")
        else:
            sc.render.resolution_percentage = 100
            path = os.path.join(out, f"{shot}.png")
        sc.render.filepath = path
        t = time.time()
        bpy.ops.render.render(write_still=True, scene=sc.name)
        secs = round(time.time() - t, 1)
        print("RENDERED", shot, mode, secs, flush=True)
        if mode == "final":
            timing[shot] = {"secs": secs, "samples": sc.cycles.samples, "size": [sc.render.resolution_x, sc.render.resolution_y],
                            "device": "OptiX, RTX 4050 Laptop"}
            with open(timing_file, "w") as fh:
                json.dump(timing, fh, indent=1)


main()
