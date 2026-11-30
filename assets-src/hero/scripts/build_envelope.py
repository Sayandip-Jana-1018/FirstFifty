"""Build the envelope asset (envelope.glb) in the `Assets` scene.

Contract: node `Envelope` (body, 1.4 x 0.9 x ~0.02, centred), child `Flap`
(origin on the hinge line at the top edge; opens by rotating about local X,
0 = closed, -pi = fully open: it swings towards the camera and over the top),
child `Letter` (a sheet inside the pocket that slides up along +Y).
The body is an open-top pocket so the letter really comes out of it.
"""
import importlib
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

importlib.reload(common)

EW, EH = 1.4, 0.9


def prism(bm, pts, z0, z1, mat=0, smooth=False):
    """Extrude a CCW 2D outline between z0 < z1 (math space, front = +z)."""
    bot = [bm.verts.new((x, y, z0)) for x, y in pts]
    top = [bm.verts.new((x, y, z1)) for x, y in pts]
    faces = [bm.faces.new(top), bm.faces.new(list(reversed(bot)))]
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        faces.append(bm.faces.new((bot[i], bot[j], top[j], top[i])))
    for f in faces:
        f.material_index = mat
        f.smooth = smooth
    return faces


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def tip_arc_triangle(base_half, top_y, tip_y, tip_r, seg=8):
    """CCW: left base, arc around the tip (left to right), right base."""
    h = top_y - tip_y
    half = math.atan2(base_half, h)          # half the apex angle
    d = tip_r / math.sin(half)              # apex -> circle centre distance
    cy = tip_y + d
    # Tangent points sit where each side's outward normal points: pi+half and 2pi-half.
    a_start = math.pi + half                 # normal of the left side points down-left
    a_end = 2 * math.pi - half
    pts = [(-base_half, top_y)]
    for i in range(seg + 1):
        a = a_start + (a_end - a_start) * i / seg
        pts.append((tip_r * math.cos(a), cy + tip_r * math.sin(a)))
    pts.append((base_half, top_y))
    return pts


def planar_uvs(bm, w, h, mirror_back=True):
    uv = bm.loops.layers.uv.verify()
    bm.normal_update()
    for f in bm.faces:
        for lp in f.loops:
            x, y, _ = lp.vert.co
            u, v = (x + w / 2) / w, (y + h / 2) / h
            if mirror_back and f.normal.z < -0.3:
                u = 1.0 - u
            lp[uv].uv = (min(max(u, 0.0), 1.0), min(max(v, 0.0), 1.0))


def finish(bm, name, materials):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="BEAUTY", ngon_method="BEAUTY")
    for e in bm.edges:
        e.smooth = all(f.smooth for f in e.link_faces)
    tris = len(bm.faces)
    me = common.bmesh_to_mesh(bm, name, materials)
    bm.free()
    return me, tris


def build():
    scene = common.ensure_scene("Assets")
    col = common.ensure_collection("Asset_Envelope", scene)
    frost = common.simple_material("EnvelopeFrost", base=(0.86, 0.9, 0.97, 1.0), rough=0.32, transmission=1.0, ior=1.45)
    paper = common.simple_material("LetterPaper", base=common.hex_rgba("#F2F5FA"), rough=0.75, transmission=0.0)
    seal = common.simple_material("Seal", base=common.hex_rgba(common.SIGNAL), rough=0.28, transmission=0.0)

    # Body: front + back panels, side and bottom gussets (open top), raised V flaps on the front.
    bm = bmesh.new()
    outline = common.rounded_rect_outline(EW, EH, 0.02, 4)
    prism(bm, outline, 0.006, 0.010)
    prism(bm, outline, -0.010, -0.006)
    prism(bm, rect(-0.699, -0.44, -0.693, 0.45), -0.006, 0.006)
    prism(bm, rect(0.693, -0.44, 0.699, 0.45), -0.006, 0.006)
    prism(bm, rect(-0.68, -0.449, 0.68, -0.443), -0.006, 0.006)
    prism(bm, [(-0.698, 0.448), (-0.698, -0.448), (-0.035, -0.03)], 0.010, 0.0112)
    prism(bm, [(0.698, -0.448), (0.698, 0.448), (0.035, -0.03)], 0.010, 0.0112)
    prism(bm, [(-0.698, -0.448), (0.698, -0.448), (0.06, 0.035), (-0.06, 0.035)], 0.0112, 0.0124)
    planar_uvs(bm, EW, EH)
    me_body, t_body = finish(bm, "Envelope", [frost])
    body = common.new_mesh_object("Envelope", me_body, col)

    # Flap, built in its own space: hinge line on local y = 0 (top edge of the body).
    bm = bmesh.new()
    tri = tip_arc_triangle(0.698, 0.0, -0.43, 0.06, seg=10)
    prism(bm, tri, 0.0126, 0.0138, mat=0)
    disc = [(0.05 * math.cos(2 * math.pi * i / 24), -0.33 + 0.05 * math.sin(2 * math.pi * i / 24)) for i in range(24)]
    prism(bm, disc, 0.0138, 0.0160, mat=1, smooth=False)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for lp in f.loops:
            x, y, _ = lp.vert.co
            lp[uv].uv = ((x + EW / 2) / EW, (y + EH) / EH)
    me_flap, t_flap = finish(bm, "Flap", [frost, seal])
    flap = common.new_mesh_object("Flap", me_flap, col)
    flap.parent = body
    flap.location = common.to_blender_matrix() @ Vector((0.0, EH / 2, 0.0))

    # Letter: inside the pocket, centred, slides up along +Y.
    bm = bmesh.new()
    prism(bm, common.rounded_rect_outline(1.30, 0.82, 0.01, 3), -0.0008, 0.0008)
    planar_uvs(bm, 1.30, 0.82)
    me_letter, t_letter = finish(bm, "Letter", [paper])
    letter = common.new_mesh_object("Letter", me_letter, col)
    letter.parent = body
    return {"tris": t_body + t_flap + t_letter, "body": t_body, "flap": t_flap, "letter": t_letter}


if __name__ == "__main__":
    print("BUILD_ENVELOPE", build())
