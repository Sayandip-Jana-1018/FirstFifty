"""Render the transparent stills from the `Stills` scene (background only, never saves).

    "$BL" -b --factory-startup assets-src/hero/hero.blend -S Stills --python assets-src/hero/scripts/render_stills.py
Writes renders/stills/card-front.png (1200x900), renders/stills/envelope.png (1200x1100)
and build/stills.json (sizes for the manifest).
"""
import json
import os
import sys
import time

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common  # noqa: E402

JOBS = (("card-front", "Cam_StillCard", 1200, 900), ("envelope", "Cam_StillEnvelope", 1200, 1100))


def main():
    scene = bpy.data.scenes["Stills"]
    if bpy.context.scene != scene:
        raise SystemExit("run with: blender -b --factory-startup hero.blend -S Stills --python render_stills.py")
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.refresh_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    scene.cycles.device = "GPU"
    scene.cycles.samples = 256
    scene.cycles.adaptive_threshold = 0.008
    out = os.path.join(common.RENDERS, "stills")
    os.makedirs(out, exist_ok=True)
    sizes = {}
    for name, cam, w, h in JOBS:
        scene.camera = bpy.data.objects[cam]
        scene.render.resolution_x, scene.render.resolution_y = w, h
        scene.render.filepath = os.path.join(out, name + ".png")
        t = time.time()
        bpy.ops.render.render(write_still=True, scene=scene.name)
        sizes[name] = {"width": w, "height": h, "secs": round(time.time() - t, 1)}
        print("RENDERED", name, sizes[name], flush=True)
    os.makedirs(common.BUILD, exist_ok=True)
    with open(os.path.join(common.BUILD, "stills.json"), "w") as fh:
        json.dump(sizes, fh, indent=1)


main()
