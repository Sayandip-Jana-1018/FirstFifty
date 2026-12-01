"""Build the pre-fractured card (shards.glb): our own Voronoi fracture in bmesh.

No add-ons: for each seed, bisect a copy of the card with the bisector plane of
every other seed (clear the far side, fill the cut). Seeds are 3D points with a
small z jitter, so cuts are slightly tilted yet still form an exact partition.
Seeds are denser around the impact point (0.38, 0.12): shards are smaller there.

Writes build/shard_seeds.json and build/crack_mask.png (the 2D cell borders,
used by the sequence's crack effect).
"""
import importlib
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

importlib.reload(common)

COUNT = 24
RNG_SEED = 50


def make_seeds(count=COUNT, rng_seed=RNG_SEED):
    rng = random.Random(rng_seed)
    ix, iy = common.IMPACT
    seeds = []
    tries = 0
    while len(seeds) < count and tries < 200000:
        tries += 1
        r = 1.3 * rng.random() ** 2.1
        a = rng.random() * 2 * math.pi
        x, y = ix + r * math.cos(a), iy + r * math.sin(a)
        if abs(x) > 0.75 or abs(y) > 0.44:
            continue
        dmin = 0.05 + 0.2 * r
        if any((x - sx) ** 2 + (y - sy) ** 2 < dmin * dmin for sx, sy, _ in seeds):
            continue
        seeds.append((x, y, rng.uniform(-0.010, 0.010)))
    # Order shards by distance from the impact (Shard_00 is nearest).
    seeds.sort(key=lambda s: (s[0] - ix) ** 2 + (s[1] - iy) ** 2)
    return seeds


def cell(seeds, i):
    bm = common.card_bmesh(seg=16, bevel=0.006)
    si = Vector(seeds[i])
    for j, sj in enumerate(seeds):
        if j == i:
            continue
        sj = Vector(sj)
        mid = (si + sj) * 0.5
        nrm = (sj - si).normalized()
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=mid, plane_no=nrm, clear_outer=True)
        boundary = [e for e in bm.edges if e.is_boundary]
        if boundary:
            res = bmesh.ops.holes_fill(bm, edges=boundary, sides=0)
            for f in res["faces"]:
                f.material_index = 1
                f.smooth = False
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for e in bm.edges:
        e.smooth = all(f.smooth for f in e.link_faces)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="BEAUTY", ngon_method="BEAUTY")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    common.apply_card_uvs(bm, inner_material_index=1)
    # Volume centroid (divergence theorem over the closed triangle mesh).
    vol, acc = 0.0, Vector((0, 0, 0))
    for f in bm.faces:
        a, b, c = (lp.vert.co for lp in f.loops)
        v = a.dot(b.cross(c)) / 6.0
        vol += v
        acc += v * (a + b + c) / 4.0
    centroid = acc / vol
    bmesh.ops.translate(bm, verts=bm.verts, vec=-centroid)
    return bm, centroid, vol


def crack_mask(seeds, size=1024, width_px=2.2):
    """Grayscale image of the 2D cell borders in card UV space (u right, v up)."""
    import numpy as np
    h = size * 5 // 8  # keep the card's 1.6:1 aspect on a 1024x640 image
    us = (np.arange(size) + 0.5) / size
    vs = (np.arange(h) + 0.5) / h
    X = us[None, :] * common.CARD_W - common.CARD_W / 2
    Y = vs[:, None] * common.CARD_H - common.CARD_H / 2
    S = np.array([[s[0], s[1]] for s in seeds])
    d2 = (X[..., None] - S[:, 0]) ** 2 + (Y[..., None] - S[:, 1]) ** 2
    order = np.argsort(d2, axis=-1)
    i1, i2 = order[..., 0], order[..., 1]
    s1, s2 = S[i1], S[i2]
    d1 = np.take_along_axis(d2, i1[..., None], -1)[..., 0]
    dd = np.take_along_axis(d2, i2[..., None], -1)[..., 0]
    gap = (dd - d1) / (2 * np.linalg.norm(s2 - s1, axis=-1))  # distance to the bisector
    px = common.CARD_W / size
    m = np.clip(1.0 - gap / (width_px * px), 0.0, 1.0) ** 1.5
    return m.astype(np.float32), size, h


def build():
    scene = common.ensure_scene("Assets")
    col = common.ensure_collection("Asset_Shards", scene)
    seeds = make_seeds()
    glass = common.simple_material("CardGlass", base=(0.92, 0.96, 1.0, 1.0), rough=0.04, transmission=1.0, ior=1.5)
    core = common.simple_material("ShardCore", base=(0.85, 0.9, 1.0, 1.0), rough=0.35, transmission=0.9, ior=1.5)
    total_tris, total_vol, info = 0, 0.0, []
    for i in range(len(seeds)):
        bm, c, vol = cell(seeds, i)
        tris = len(bm.faces)
        name = "Shard_%02d" % i
        me = common.bmesh_to_mesh(bm, name, [glass, core])
        bm.free()
        ob = common.new_mesh_object(name, me, col)
        ob.location = common.to_blender_matrix() @ c
        total_tris += tris
        total_vol += vol
        info.append({"name": name, "centroid": [round(v, 5) for v in c], "tris": tris})
    os.makedirs(common.BUILD, exist_ok=True)
    with open(os.path.join(common.BUILD, "shard_seeds.json"), "w") as fh:
        json.dump({"impact": common.IMPACT, "seeds": seeds, "shards": info}, fh, indent=1)
    # Crack mask as a packed image in the .blend and a PNG in build/.
    m, w, h = crack_mask(seeds)
    if bpy.data.images.get("crack_mask") is not None:
        bpy.data.images.remove(bpy.data.images["crack_mask"])
    img = bpy.data.images.new("crack_mask", w, h, alpha=False, float_buffer=False)
    import numpy as np
    img.colorspace_settings.name = "Non-Color"  # set BEFORE writing pixels (it reloads the buffer)
    rgba = np.dstack([m, m, m, np.ones_like(m)]).ravel()
    img.pixels.foreach_set(rgba)
    img.update()
    img.filepath_raw = os.path.join(common.BUILD, "crack_mask.png")
    img.file_format = "PNG"
    img.save()
    img.pack()
    return {"shards": len(seeds), "tris": total_tris, "volume_sum": round(total_vol, 6)}


if __name__ == "__main__":
    print("BUILD_SHARDS", build())
