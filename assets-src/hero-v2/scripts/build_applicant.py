"""Build the Applicant meshes in scene `Applicant` and export the raw GLBs + metadata to build/.

Idempotent. Run it in the background (rebuilding meshes that look-dev objects use and exporting in the same
live session crashed Blender 5.3 in the depsgraph, 1 Dec 2026):
  "$BL" -b assets-src/hero-v2/applicants.blend --python assets-src/hero-v2/scripts/build_applicant.py -- --build-only --save
  "$BL" -b --factory-startup --python assets-src/hero-v2/scripts/build_applicant.py      (fresh session: build + export, no save;
   exporting from the multi-scene applicants.blend crashes the 5.3 glTF exporter, so export from a clean session)
Then:  cd assets-src/hero-v2 && node scripts/optimize_glb.mjs && node scripts/verify_glb.mjs
"""
import importlib
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
V2 = os.path.dirname(HERE)
ROOT = os.path.dirname(os.path.dirname(V2))
BUILD = os.path.join(V2, "build")
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "assets-src", "hero", "scripts"))  # v1 helpers (common.py)
import applicant_mesh as am  # noqa: E402
import common  # noqa: E402

importlib.reload(am)
importlib.reload(common)

POSE_SHOWCASE = ["refresh", "slump", "flinch", "cheer"]


def export_material():
    """Plain glass for the GLB; the web replaces it with the instanced Applicant shader."""
    return common.simple_material("Applicant", base=common.hex_rgba("#C9B8FF"), rough=0.2, transmission=1.0, ior=1.45)


def build():
    sc = bpy.data.scenes.get("Applicant") or bpy.context.scene
    sc.name = "Applicant"
    sc.unit_settings.system = "METRIC"
    mat = export_material()
    col = common.ensure_collection("AP_Export", sc)
    poses = am.poses()
    tris = {}
    for lod in (0, 1):
        bm, t = am.build(lod)
        me = common.bmesh_to_mesh(bm, f"AP_LOD{lod}", (mat,))
        bm.free()
        tris[lod] = t
        ob = common.new_mesh_object(f"Applicant_LOD{lod}", me, col)
        ob.hide_set(lod == 1)
    showcase = common.ensure_collection("AP_Poses", sc)
    for i, name in enumerate(POSE_SHOWCASE):
        bm, _ = am.build(0, poses[name])
        me = common.bmesh_to_mesh(bm, f"AP_Pose_{name}", (mat,))
        bm.free()
        ob = common.new_mesh_object(f"Applicant_{name}", me, showcase)
        ob.location = (1.0 + 0.9 * i, 0.0, 0.0)
    for name in ("refresh", "cheer", "phoneUp"):  # high-res render meshes for the look-dev close-ups (not exported)
        bm, _ = am.build("hi", poses[name])
        common.bmesh_to_mesh(bm, f"AP_Hi_{name}", (mat,)).use_fake_user = True
        bm.free()
    return tris, poses


def v3(v):
    return [round(c, 4) for c in v]


def q4(q):  # glTF / three.js order: [x, y, z, w]
    return [round(q.x, 5), round(q.y, 5), round(q.z, 5), round(q.w, 5)]


def export(tris, poses):
    sc = bpy.data.scenes["Applicant"]
    vl = sc.view_layers[0]
    os.makedirs(BUILD, exist_ok=True)
    sizes = {}
    for lod, fname in ((0, "applicant.glb"), (1, "applicant-lod1.glb")):
        target = bpy.data.objects[f"Applicant_LOD{lod}"]
        for ob in sc.objects:
            if ob == target:
                ob.hide_set(False, view_layer=vl)
            ob.select_set(ob == target, view_layer=vl)
        path = os.path.join(BUILD, fname)
        with bpy.context.temp_override(scene=sc, view_layer=vl):
            bpy.ops.export_scene.gltf(
                filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                export_texcoords=True, export_normals=True, export_tangents=False, export_materials="EXPORT",
                export_cameras=False, export_lights=False, export_animations=False, export_extras=False,
            )
        sizes[fname] = os.path.getsize(path)
        target.select_set(False, view_layer=vl)
    bpy.data.objects["Applicant_LOD1"].hide_set(True, view_layer=vl)
    vz = am.head_surface_z(0.0, am.VISOR_CY)[0] + am.VISOR_LIFT
    meta = {
        "triangles": {f"lod{k}": {"total": sum(v), "byPart": dict(zip(am.PART_NAMES, v))} for k, v in tris.items()},
        "rawBytes": sizes,
        "heightM": am.HEIGHT,
        "pivots": {k: v3(v) for k, v in am.PIVOTS.items()},
        "visor": {"centre": [0.0, am.VISOR_CY, round(vz, 4)], "normal": [0, 0, 1],
                  "faceSizeM": [round(am.VISOR_W * am.VISOR_FACE, 4), round(am.VISOR_H * am.VISOR_FACE, 4)]},
        "phoneScreen": {"centre": v3(am.PHONE_C + am.PHONE_N * (am.PHONE_T / 2)), "normal": v3(am.PHONE_N),
                        "up": v3(am.PHONE_UP),
                        "sizeM": [round(am.PHONE_W - 2 * am.PHONE_BEZEL, 4), round(am.PHONE_H - 2 * am.PHONE_BEZEL, 4)]},
        "poses": {k: {"head": q4(p["head"]), "armL": q4(p["armL"]), "armR": q4(p["armR"]), "phone": q4(p["phone"]),
                      "root": q4(p["root"]), "lift": p["lift"], "squash": p["squash"]} for k, p in poses.items()},
    }
    with open(os.path.join(BUILD, "applicant-meta.json"), "w") as fh:
        json.dump(meta, fh, indent=1)
    return meta


def main(mode="all"):
    """mode: "build" (meshes only), "export" (export the saved meshes; safe in a fresh process), "all"."""
    if mode == "export":
        return export({lod: am.build(lod)[1] for lod in (0, 1)}, am.poses())
    tris, poses = build()
    return export(tris, poses) if mode == "all" else {"triangles": tris}


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    mode = "export" if "--export-only" in argv else "build" if "--build-only" in argv else "all"
    print("APPLICANT", mode, json.dumps(main(mode)["triangles"]))
    if "--save" in argv:
        bpy.ops.wm.save_mainfile()
