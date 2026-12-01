"""Build the `Card` asset (card.glb) in the `Assets` scene.

Contract: rounded glass slab 1.6 x 1.0 x 0.035, radius 0.09, small front/back
bevels, front UVs u=(x+0.8)/1.6 v=(y+0.5)/1.0, back mirrored in u, < 2,000 tris.
"""
import importlib
import os
import sys

import bmesh
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

importlib.reload(common)


def build():
    scene = common.ensure_scene("Assets")
    col = common.ensure_collection("Asset_Card", scene)
    bm = common.card_bmesh(seg=16, bevel=0.006)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="BEAUTY", ngon_method="BEAUTY")
    common.apply_card_uvs(bm)
    tris = len(bm.faces)
    mat = common.simple_material("CardGlass", base=(0.92, 0.96, 1.0, 1.0), rough=0.04, transmission=1.0, ior=1.5)
    me = common.bmesh_to_mesh(bm, "Card", [mat])
    bm.free()
    ob = common.new_mesh_object("Card", me, col)
    return {"card_tris": tris, "dims": list(ob.dimensions)}


if __name__ == "__main__":
    print("BUILD_CARD", build())
