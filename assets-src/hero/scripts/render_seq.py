"""Render the hero sequence, drafts and posters with Cycles + OptiX (background only).

    BL="/c/Program Files/Blender Foundation/Blender 5.3/blender.exe"
    "$BL" -b --factory-startup assets-src/hero/hero.blend -S Sequence --python assets-src/hero/scripts/render_seq.py -- --mode draft
    ... -- --mode desktop            # 120 frames, 1280x720 -> renders/desktop/0001.png..
    ... -- --mode mobile             # 60 frames, 540x960, sampled evenly over frames 1..120 (subframes)
    ... -- --mode posters            # s1/s2/s3 midpoints at 1600x900 and 720x1280
Options: --frames 1,11,21 (subset)  --samples N  --scale 0.5  --threshold 0.03
Writes renders/timing_<mode>.json. Never saves the .blend.
--factory-startup keeps Sayandip's preferences untouched (the GPU is chosen here, in memory only).
"""
import argparse
import json
import os
import sys
import time

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common  # noqa: E402

FRAMES = 120
POSTER_FRAMES = {1: 17.5, 2: 56.0, 3: 99.0}   # midpoints of s1 (1-34), s2 (35-77), s3 (78-120)


def args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--mode", default="draft", choices=["draft", "draft-mobile", "desktop", "mobile", "posters"])
    p.add_argument("--frames", default="")
    p.add_argument("--samples", type=int, default=0)
    p.add_argument("--scale", type=float, default=0)
    p.add_argument("--threshold", type=float, default=0)
    return p.parse_args(argv)


def gpu(scene):
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.refresh_devices()
    names = []
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
        if d.use:
            names.append(d.name)
    scene.cycles.device = "GPU"
    return names


def render_still(scene, frame, path):
    whole = int(frame)
    scene.frame_set(whole, subframe=frame - whole)
    scene.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True, scene=scene.name)
    return time.time() - t


def main():
    a = args()
    scene = bpy.data.scenes["Sequence"]
    # The scene must be the ACTIVE one (blender ... -S Sequence): frame_set() on an inactive scene
    # does not evaluate its animation in background mode, and every frame renders identically.
    if bpy.context.scene != scene:
        raise SystemExit("run with: blender -b --factory-startup hero.blend -S Sequence --python render_seq.py -- ...")
    devices = gpu(scene)
    r = scene.render
    cy = scene.cycles
    out_root = common.RENDERS
    jobs = []  # (camera, frame, path, w, h)
    desk, mob = bpy.data.objects["Cam_Desktop"], bpy.data.objects["Cam_Mobile"]
    if a.mode in ("draft", "draft-mobile"):
        frames = [int(x) for x in a.frames.split(",")] if a.frames else list(range(1, FRAMES, 10)) + [FRAMES]
        cam, (w, h) = (desk, (1280, 720)) if a.mode == "draft" else (mob, (540, 960))
        s = a.scale or (0.5 if a.mode == "draft" else 0.6)
        cy.samples = a.samples or 16
        cy.adaptive_threshold = a.threshold or 0.08
        r.use_motion_blur = False
        for f in frames:
            jobs.append((cam, f, os.path.join(out_root, a.mode, "%04d.png" % f), int(w * s), int(h * s)))
    elif a.mode == "desktop":
        frames = [int(x) for x in a.frames.split(",")] if a.frames else range(1, FRAMES + 1)
        for f in frames:
            jobs.append((desk, f, os.path.join(out_root, "desktop", "%04d.png" % f), 1280, 720))
    elif a.mode == "mobile":
        ks = [int(x) for x in a.frames.split(",")] if a.frames else range(1, 61)
        for k in ks:
            f = 1 + (k - 1) * (FRAMES - 1) / 59.0
            jobs.append((mob, f, os.path.join(out_root, "mobile", "%04d.png" % k), 540, 960))
    else:
        for n, f in POSTER_FRAMES.items():
            jobs.append((desk, f, os.path.join(out_root, "posters", "poster-%d-desktop.png" % n), 1600, 900))
            jobs.append((mob, f, os.path.join(out_root, "posters", "poster-%d-mobile.png" % n), 720, 1280))
    if a.samples and a.mode not in ("draft", "draft-mobile"):
        cy.samples = a.samples
    if a.threshold and a.mode not in ("draft", "draft-mobile"):
        cy.adaptive_threshold = a.threshold
    if a.mode == "posters":
        cy.samples = a.samples or 160
        cy.adaptive_threshold = a.threshold or 0.015
    times = []
    t0 = time.time()
    for cam, f, path, w, h in jobs:
        scene.camera = cam
        r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
        os.makedirs(os.path.dirname(path), exist_ok=True)
        dt = render_still(scene, f, path)
        times.append({"frame": f, "file": os.path.basename(path), "secs": round(dt, 2)})
        print("RENDERED", os.path.basename(path), "frame", round(f, 3), "%.2fs" % dt, flush=True)
    info = {"mode": a.mode, "devices": devices, "samples": cy.samples, "adaptive_threshold": cy.adaptive_threshold,
            "denoiser": cy.denoiser, "motion_blur": r.use_motion_blur, "count": len(times),
            "total_secs": round(time.time() - t0, 1),
            "mean_secs": round(sum(t["secs"] for t in times) / max(len(times), 1), 2), "frames": times}
    os.makedirs(out_root, exist_ok=True)
    with open(os.path.join(out_root, "timing_%s.json" % a.mode), "w") as fh:
        json.dump(info, fh, indent=1)
    print("DONE", json.dumps({k: v for k, v in info.items() if k != "frames"}), flush=True)


main()
