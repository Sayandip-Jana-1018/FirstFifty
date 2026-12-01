"""Shared helpers for the FirstFifty hero asset scripts (Blender 5.3, bpy + bmesh).

Every build script is idempotent: it clears only the collection it owns and
rebuilds it, so it can be re-run through the Blender connector
(exec(open(path).read())) or in the background:
    blender -b assets-src/hero/hero.blend --python assets-src/hero/scripts/<script>.py
"""
import math
import os

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
HERO_SRC = os.path.join(ROOT, "assets-src", "hero")
BUILD = os.path.join(HERO_SRC, "build")
RENDERS = os.path.join(HERO_SRC, "renders")
PUBLIC = os.path.join(ROOT, "prototypes", "hero-demo", "public", "hero")

# Palette (prototypes/hero-demo/ASSET-CONTRACT.md, "Look")
INK_950 = "#05060A"
INK_900 = "#0A0D18"
INDIGO = "#2B2F77"
SIGNAL = "#3BE8C4"  # provisional brand hue: lives in ONE place, the FF_Signal node group
DANGER = "#FF3B4E"
TEXT_1 = "#F2F5FA"
TEXT_2 = "#AAB2C5"

# Card spec
CARD_W, CARD_H, CARD_T, CARD_R = 1.6, 1.0, 0.035, 0.09
IMPACT = (0.38, 0.12)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h, a=1.0):
    h = h.lstrip("#")
    return tuple(srgb_to_linear(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4)) + (a,)


def ensure_scene(name):
    sc = bpy.data.scenes.get(name)
    if sc is None:
        sc = bpy.data.scenes.new(name)
    return sc


def ensure_collection(name, scene=None):
    """Return an empty collection `name` linked under `scene` (cleared of its own objects)."""
    scene = scene or bpy.context.scene
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
    if col.name not in scene.collection.children:
        scene.collection.children.link(col)
    for ob in list(col.all_objects):
        data = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if data is not None and data.users == 0:
            if isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
            elif isinstance(data, bpy.types.Light):
                bpy.data.lights.remove(data)
            elif isinstance(data, bpy.types.Camera):
                bpy.data.cameras.remove(data)
    for child in list(col.children):
        col.children.unlink(child)
    return col


def new_mesh_object(name, mesh, col):
    old = bpy.data.objects.get(name)
    if old is not None:
        bpy.data.objects.remove(old, do_unlink=True)
    ob = bpy.data.objects.new(name, mesh)
    col.objects.link(ob)
    return ob


def signal_group():
    """FF_Signal: the single place the provisional brand hue lives in Blender."""
    ng = bpy.data.node_groups.get("FF_Signal")
    if ng is None:
        ng = bpy.data.node_groups.new("FF_Signal", "ShaderNodeTree")
        ng.interface.new_socket("Color", in_out="OUTPUT", socket_type="NodeSocketColor")
        out = ng.nodes.new("NodeGroupOutput")
        rgb = ng.nodes.new("ShaderNodeRGB")
        rgb.name = rgb.label = "Signal"
        rgb.location = (-200, 0)
        ng.links.new(rgb.outputs[0], out.inputs[0])
    ng.nodes["Signal"].outputs[0].default_value = hex_rgba(SIGNAL)
    return ng


def simple_material(name, base=(0.9, 0.95, 1.0, 1.0), rough=0.05, transmission=1.0, ior=1.5,
                    alpha=1.0, metallic=0.0):
    """A plain Principled material for glTF export (the web replaces it)."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (-300, 0)
    bsdf.inputs["Base Color"].default_value = base
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Transmission Weight"].default_value = transmission
    bsdf.inputs["IOR"].default_value = ior
    bsdf.inputs["Alpha"].default_value = alpha
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    return mat


def rounded_rect_outline(w, h, r, seg):
    """Counter-clockwise outline of a rounded rectangle centred at the origin."""
    pts = []
    corners = [(w / 2 - r, h / 2 - r, 0.0), (-w / 2 + r, h / 2 - r, 0.5 * math.pi),
               (-w / 2 + r, -h / 2 + r, math.pi), (w / 2 - r, -h / 2 + r, 1.5 * math.pi)]
    for cx, cy, a0 in corners:
        for i in range(seg + 1):
            a = a0 + (0.5 * math.pi) * i / seg
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def offset_outline(pts, w, h, r, inset):
    """Inset a rounded-rect outline (same parametrisation, radius r - inset)."""
    out = []
    seg = len(pts) // 4 - 1
    return rounded_rect_outline(w - 2 * inset, h - 2 * inset, r - inset, seg)


def card_uv(x, y, nz):
    """Contract mapping: front u=(x+0.8)/1.6, v=(y+0.5)/1.0; the back mirrors u."""
    u = (x + CARD_W / 2) / CARD_W
    v = (y + CARD_H / 2) / CARD_H
    if nz < -0.3:
        u = 1.0 - u
    return min(max(u, 0.0), 1.0), min(max(v, 0.0), 1.0)


def to_blender_matrix():
    """Math/glTF space (x right, y up, z towards camera) -> Blender (Z up, front facing -Y)."""
    from mathutils import Matrix
    return Matrix.Rotation(math.radians(90.0), 3, "X")


def card_bmesh(seg=16, bevel=0.006):
    """The glass card in math/glTF space: a rounded slab with quarter-round bevels.

    Rings from front to back: front border, bevel mid, side top, side bottom,
    bevel mid, back border. Front/back faces are flat n-gons, sides smooth.
    """
    import bmesh
    bm = bmesh.new()
    h = CARD_T / 2.0
    b = bevel
    c45 = math.cos(math.radians(45.0))
    spec = [(b, h), (b - b * c45, h - b + b * c45), (0.0, h - b),
            (0.0, -(h - b)), (b - b * c45, -(h - b + b * c45)), (b, -h)]
    rings = []
    for off, z in spec:
        pts = rounded_rect_outline(CARD_W - 2 * off, CARD_H - 2 * off, CARD_R - off, seg)
        rings.append([bm.verts.new((x, y, z)) for x, y in pts])
    n = len(rings[0])
    front = bm.faces.new(rings[0])
    back = bm.faces.new(list(reversed(rings[-1])))
    for f in (front, back):
        f.smooth = False
    for k in range(len(rings) - 1):
        a, c = rings[k], rings[k + 1]
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((a[i], c[i], c[j], a[j]))
            f.smooth = True
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for e in bm.edges:
        e.smooth = not any(not f.smooth for f in e.link_faces)
    return bm


def apply_card_uvs(bm, inner_material_index=None):
    """Write contract UVs on every face (inner cut faces get a thickness-strip projection)."""
    uv = bm.loops.layers.uv.verify()
    bm.normal_update()
    for f in bm.faces:
        inner = inner_material_index is not None and f.material_index == inner_material_index
        for lp in f.loops:
            x, y, z = lp.vert.co
            if inner:
                lp[uv].uv = (min(max((x + CARD_W / 2) / CARD_W, 0.0), 1.0), min(max(z / CARD_T + 0.5, 0.0), 1.0))
            else:
                lp[uv].uv = card_uv(x, y, f.normal.z)


def bmesh_to_mesh(bm, name, materials=(), to_blender=True):
    """Write bm to mesh `name`. Material slots are set BEFORE the geometry: clearing
    slots afterwards would drop the material_index attribute."""
    import bmesh
    if to_blender:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=to_blender_matrix())
    bm.normal_update()
    me = bpy.data.meshes.get(name)
    if me is None:
        me = bpy.data.meshes.new(name)
    else:
        me.clear_geometry()
    me.materials.clear()
    for m in materials:
        me.materials.append(m)
    bm.to_mesh(me)
    me.update()
    return me


def run_script(path):
    """Helper for the connector: exec a script file with __file__ set."""
    g = {"__file__": path, "__name__": "__main__"}
    with open(path, encoding="utf-8") as fh:
        exec(compile(fh.read(), path, "exec"), g)
    return g
