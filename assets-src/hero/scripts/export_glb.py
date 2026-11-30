"""Export the three asset collections of the `Assets` scene to raw GLBs in build/.

glTF binary, +Y up, transforms as built (card/envelope at the origin, shards at
their centroids), no animation, no cameras or lights. Then run
    node scripts/optimize_glb.mjs
to write the meshopt-compressed files to prototypes/hero-demo/public/hero/.
"""
import importlib
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

importlib.reload(common)

SETS = {"card": "Asset_Card", "shards": "Asset_Shards", "envelope": "Asset_Envelope"}


def export_all():
    sc = bpy.data.scenes["Assets"]
    vl = sc.view_layers[0]
    os.makedirs(common.BUILD, exist_ok=True)
    # Rest pose for the envelope (flap closed, letter inside).
    if "Flap" in sc.objects:
        sc.objects["Flap"].rotation_euler = (0.0, 0.0, 0.0)
    if "Letter" in sc.objects:
        sc.objects["Letter"].location = (0.0, 0.0, 0.0)
    out = {}
    for key, colname in SETS.items():
        col = bpy.data.collections[colname]
        for ob in sc.objects:
            ob.hide_set(False, view_layer=vl)
            ob.select_set(ob.name in col.all_objects, view_layer=vl)
        path = os.path.join(common.BUILD, key + ".glb")
        with bpy.context.temp_override(scene=sc, view_layer=vl):
            bpy.ops.export_scene.gltf(
                filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                export_apply=True, export_texcoords=True, export_normals=True,
                export_tangents=False, export_materials="EXPORT", export_cameras=False,
                export_lights=False, export_animations=False, export_extras=False,
            )
        out[key] = os.path.getsize(path)
    for ob in sc.objects:
        ob.select_set(False, view_layer=vl)
    return out


if __name__ == "__main__":
    print("EXPORT_GLB", export_all())
