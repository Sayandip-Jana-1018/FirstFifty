"""Look-dev scenes for the Applicant (procedural light only: no HDRIs, textures, models or add-ons).

Scenes: LD_Closeup (anxious, stormy crimson, phone glow), LD_StarEyes (star-eyes, arms up, brand teal,
lightning rim), LD_Crowd (60 linked duplicates in an indigo liquid-glass world, anxious -> cheering, DOF).
Every figure is a linked duplicate of a mesh built by build_applicant.py; per object: `color` = glass tint
(alpha = inner-glow multiplier), `pass_index` = expression cell (0 anxious ... 7 cheering).

Run after build_applicant.py and expressions.py, through the connector (common.run_script) or with -b.
"""
import importlib
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, os.path.join(ROOT, "assets-src", "hero", "scripts"))
sys.path.insert(0, HERE)
import applicant_mesh as am  # noqa: E402
import common  # noqa: E402

importlib.reload(common)
importlib.reload(am)
hexc = common.hex_rgba


# ------------------------------------------------------------------ node helpers
class NT:
    def __init__(self, tree):
        self.t = tree
        self.n = tree.nodes
        self.n.clear()

    def node(self, kind, x=0, y=0, **props):
        nd = self.n.new(kind)
        nd.location = (x, y)
        for k, v in props.items():
            setattr(nd, k, v)
        return nd

    def link(self, a, b):
        self.t.links.new(a, b)

    def math(self, op, a, b=None, x=0, y=0, c=None):
        nd = self.node("ShaderNodeMath", x, y, operation=op)
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                nd.inputs[i].default_value = v
            else:
                self.link(v, nd.inputs[i])
        return nd.outputs[0]

    def vmath(self, op, a, b, x=0, y=0):
        nd = self.node("ShaderNodeVectorMath", x, y, operation=op)
        for i, v in enumerate((a, b)):
            i = 3 if (op == "SCALE" and i == 1) else i
            if isinstance(v, (int, float)):
                nd.inputs[i].default_value = v
            elif isinstance(v, tuple):
                nd.inputs[i].default_value = v[:3]
            else:
                self.link(v, nd.inputs[i])
        return nd.outputs[0]

    def mixc(self, fac, a, b, x=0, y=0):
        nd = self.node("ShaderNodeMix", x, y, data_type="RGBA")
        ins = {s.identifier: s for s in nd.inputs}
        for key, v in (("Factor_Float", fac), ("A_Color", a), ("B_Color", b)):
            if isinstance(v, (int, float)):
                ins[key].default_value = v
            elif isinstance(v, tuple):
                ins[key].default_value = v
            else:
                self.link(v, ins[key])
        return {s.identifier: s for s in nd.outputs}["Result_Color"]

    def mixs(self, fac, a, b, x=0, y=0):
        nd = self.node("ShaderNodeMixShader", x, y)
        self.link(fac, nd.inputs[0])
        self.link(a, nd.inputs[1])
        self.link(b, nd.inputs[2])
        return nd.outputs[0]


def principled(T, x, y, **vals):
    b = T.node("ShaderNodeBsdfPrincipled", x, y)
    for k, v in vals.items():
        if isinstance(v, bpy.types.NodeSocket):
            T.link(v, b.inputs[k])
        else:
            b.inputs[k].default_value = v
    return b


# ------------------------------------------------------------------ the Applicant look-dev material
def applicant_material():
    mat = bpy.data.materials.get("AP_LookDev") or bpy.data.materials.new("AP_LookDev")
    mat.use_nodes = True
    T = NT(mat.node_tree)
    out = T.node("ShaderNodeOutputMaterial", 1400, 0)
    pid = T.node("ShaderNodeSeparateXYZ", -1200, 300)
    T.link(T.node("ShaderNodeUVMap", -1400, 300, uv_map="PartID").outputs[0], pid.inputs[0])
    uv = T.node("ShaderNodeSeparateXYZ", -1200, -300)
    T.link(T.node("ShaderNodeUVMap", -1400, -300, uv_map="UVMap").outputs[0], uv.inputs[0])
    oi = T.node("ShaderNodeObjectInfo", -1400, 0)
    part, mask = pid.outputs[0], pid.outputs[1]
    is_visor = T.math("COMPARE", part, 5.0, -1000, 400, c=0.5)
    is_phone = T.math("COMPARE", part, 4.0, -1000, 250, c=0.5)
    is_disp = T.math("GREATER_THAN", mask, 0.5, -1000, 100)
    tint, glow = oi.outputs["Color"], oi.outputs["Alpha"]
    # expression cell from pass_index: u' = (col + u) / 4, v' = (1 - row + v) / 2
    idx = oi.outputs["Object Index"]
    col = T.math("MODULO", idx, 4.0, -1000, -150)
    row = T.math("FLOOR", T.math("DIVIDE", idx, 4.0, -1100, -250), None, -1000, -250)
    u = T.math("ADD", col, T.math("MINIMUM", T.math("MAXIMUM", uv.outputs[0], 0.002, -1000, -350), 0.998, -900, -350), -800, -150)
    v = T.math("ADD", T.math("SUBTRACT", 1.0, row, -900, -250), T.math("MINIMUM", T.math("MAXIMUM", uv.outputs[1], 0.002, -1000, -450), 0.998, -900, -450), -800, -300)
    uvc = T.node("ShaderNodeCombineXYZ", -650, -200)
    T.link(T.math("DIVIDE", u, 4.0, -700, -150), uvc.inputs[0])
    T.link(T.math("DIVIDE", v, 2.0, -700, -300), uvc.inputs[1])
    atlas = T.node("ShaderNodeTexImage", -500, -200, image=bpy.data.images["AP_Expressions"], extension="EXTEND",
                   interpolation="Cubic")
    T.link(uvc.outputs[0], atlas.inputs[0])
    face_strength = T.node("ShaderNodeValue", -500, -450, label="FaceGlow")
    face_strength.outputs[0].default_value = 7.0
    face = T.vmath("SCALE", atlas.outputs["Color"], T.math("MULTIPLY", T.math("MULTIPLY", atlas.outputs["Alpha"], face_strength.outputs[0], -300, -400), is_disp, -150, -400), -150, -200)
    face = T.vmath("ADD", face, T.vmath("SCALE", tint, T.math("MULTIPLY", is_disp, 0.05, -300, -550), -150, -550), 0, -300)
    # shell: frosted tinted glass, crisp clear coat, soft inner glow towards the rim
    lw = T.node("ShaderNodeLayerWeight", -700, 500)
    lw.inputs[0].default_value = 0.45
    rim = T.math("POWER", lw.outputs["Facing"], 2.4, -500, 500)
    gstr = T.math("MULTIPLY", T.math("ADD", T.math("MULTIPLY", rim, 1.1, -350, 500), 0.07, -200, 500), glow, -50, 500)
    shell = principled(T, 200, 600, **{"Base Color": tint, "Roughness": 0.3, "IOR": 1.45, "Transmission Weight": 0.82,
                                       "Coat Weight": 1.0, "Coat Roughness": 0.02, "Coat IOR": 1.5,
                                       "Emission Color": tint, "Emission Strength": gstr})
    # visor: black glass with the glowing face
    visor = principled(T, 200, 0, **{"Base Color": (0.006, 0.006, 0.012, 1), "Roughness": 0.05, "Coat Weight": 1.0,
                                     "Coat Roughness": 0.0, "Emission Color": face, "Emission Strength": 1.0})
    # phone: dark frosted body; the screen shows stacked job cards (brick rows)
    scr_col = T.node("ShaderNodeRGB", -500, -800, label="ScreenColor")
    scr_col.outputs[0].default_value = (0.62, 0.9, 1.0, 1.0)
    brick = T.node("ShaderNodeTexBrick", -500, -1000, offset=0.0, squash=1.0)
    uvv = T.node("ShaderNodeCombineXYZ", -650, -1000)
    T.link(T.math("MULTIPLY_ADD", uv.outputs[0], 0.86, -800, -950, c=0.07), uvv.inputs[0])
    T.link(uv.outputs[1], uvv.inputs[1])
    T.link(uvv.outputs[0], brick.inputs["Vector"])
    for k, val in (("Color1", (1, 1, 1, 1)), ("Color2", (0.8, 0.8, 0.8, 1)), ("Mortar", (0.12, 0.12, 0.12, 1)),
                   ("Scale", 1.0), ("Mortar Size", 0.025), ("Brick Width", 2.0), ("Row Height", 0.23)):
        brick.inputs[k].default_value = val
    scr = T.vmath("MULTIPLY", brick.outputs["Color"], scr_col.outputs[0], -300, -900)
    scr = T.vmath("SCALE", scr, T.math("MULTIPLY", is_disp, 5.0, -300, -1050), -150, -900)
    phone = principled(T, 200, -600, **{"Base Color": (0.03, 0.03, 0.05, 1), "Roughness": 0.25, "Coat Weight": 1.0,
                                        "Coat Roughness": 0.03, "Emission Color": scr, "Emission Strength": 1.0})
    sh = T.mixs(is_visor, shell.outputs[0], visor.outputs[0], 700, 200)
    sh = T.mixs(is_phone, sh, phone.outputs[0], 950, 0)
    T.link(sh, out.inputs[0])
    return mat


# ------------------------------------------------------------------ world, backdrop, liquid masses
def liquid_world(name, deep, mid, light, strength=1.0):
    w = bpy.data.worlds.get(name) or bpy.data.worlds.new(name)
    w.use_nodes = True
    T = NT(w.node_tree)
    tc = T.node("ShaderNodeTexCoord", -900, 0)
    sep = T.node("ShaderNodeSeparateXYZ", -700, 100)
    T.link(tc.outputs["Generated"], sep.inputs[0])
    noise = T.node("ShaderNodeTexNoise", -700, -150)
    T.link(tc.outputs["Generated"], noise.inputs["Vector"])
    noise.inputs["Scale"].default_value = 1.6
    noise.inputs["Detail"].default_value = 0.5
    noise.inputs["Distortion"].default_value = 0.6
    ramp = T.node("ShaderNodeValToRGB", -450, -150)
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.35, deep
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.68, light
    e = ramp.color_ramp.elements.new(0.52)
    e.color = mid
    T.link(noise.outputs["Fac"], ramp.inputs[0])
    up = T.math("MULTIPLY_ADD", sep.outputs[2], 0.5, -450, 100, c=0.5)
    col = T.mixc(T.math("POWER", up, 1.5, -300, 100), deep, ramp.outputs[0], -150, 0)
    bg = T.node("ShaderNodeBackground", 50, 0)
    T.link(col, bg.inputs[0])
    bg.inputs[1].default_value = strength
    T.link(bg.outputs[0], T.node("ShaderNodeOutputWorld", 250, 0).inputs[0])
    return w


def emissive_liquid_material(name, deep, mid, light, scale=0.22, strength=1.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    T = NT(mat.node_tree)
    tc = T.node("ShaderNodeTexCoord", -900, 0)
    noise = T.node("ShaderNodeTexNoise", -700, 0)
    T.link(tc.outputs["Object"], noise.inputs["Vector"])
    for k, v in (("Scale", scale), ("Detail", 0.4), ("Roughness", 0.4), ("Distortion", 0.9)):
        noise.inputs[k].default_value = v
    ramp = T.node("ShaderNodeValToRGB", -450, 0)
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = 0.32, deep
    els[1].position, els[1].color = 0.74, light
    els.new(0.53).color = mid
    T.link(noise.outputs["Fac"], ramp.inputs[0])
    em = T.node("ShaderNodeEmission", -150, 0)
    T.link(ramp.outputs[0], em.inputs[0])
    em.inputs[1].default_value = strength
    T.link(em.outputs[0], T.node("ShaderNodeOutputMaterial", 100, 0).inputs[0])
    return mat


def glossy_mass_material(name, base, glow):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    T = NT(mat.node_tree)
    b = principled(T, 0, 0, **{"Base Color": base, "Roughness": 0.2, "Coat Weight": 1.0, "Coat Roughness": 0.02,
                               "Transmission Weight": 0.45, "Emission Color": glow, "Emission Strength": 0.3})
    T.link(b.outputs[0], T.node("ShaderNodeOutputMaterial", 300, 0).inputs[0])
    return mat


def plane(col, name, size, loc, rot, mat):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=size / 2)
    me = bpy.data.meshes.get(name) or bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(mat)
    ob = common.new_mesh_object(name, me, col)
    ob.location, ob.rotation_euler = loc, rot
    return ob


def liquid_mass(col, name, loc, radius, mat, seed):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=20, radius=1.0)
    me = bpy.data.meshes.get(name) or bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.materials.clear()
    me.materials.append(mat)
    ob = common.new_mesh_object(name, me, col)
    ob.location = loc
    rnd = random.Random(seed)
    ob.scale = (radius * rnd.uniform(0.85, 1.3), radius * rnd.uniform(0.8, 1.1), radius * rnd.uniform(0.75, 1.15))
    ob.rotation_euler = (rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3))
    tex = bpy.data.textures.get("LD_MassNoise") or bpy.data.textures.new("LD_MassNoise", "CLOUDS")
    tex.noise_scale = 1.6
    d = ob.modifiers.new("Displace", "DISPLACE")
    d.texture, d.strength, d.mid_level, d.texture_coords = tex, 0.22, 0.5, "LOCAL"
    s = ob.modifiers.new("Subsurf", "SUBSURF")
    s.levels, s.render_levels = 1, 2
    return ob


def area_light(col, name, loc, target, color, power, size, size_y=None):
    ld = bpy.data.lights.get(name) or bpy.data.lights.new(name, "AREA")
    ld.color, ld.energy = color[:3], power
    ld.shape = "RECTANGLE" if size_y else "DISK"
    ld.size = size
    if size_y:
        ld.size_y = size_y
    ob = bpy.data.objects.get(name)
    if ob is None:
        ob = bpy.data.objects.new(name, ld)
    col.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    ob.visible_camera = False
    return ob


def phone_glow(col, name, ob, pose, color, power):
    """An area light just off the posed phone screen, aimed along the screen normal (glTF -> Blender -> object)."""
    P = am.poses()[pose]
    c = am.pose_point(am.PHONE_C + am.PHONE_N * (am.PHONE_T / 2 + 0.025), am.PHONE, P)
    tip = am.pose_point(am.PHONE_C + am.PHONE_N * 0.6, am.PHONE, P)
    to_bl = lambda v: ob.matrix_basis @ Vector((v.x, -v.z, v.y))  # noqa: E731
    lt = area_light(col, name, to_bl(c), to_bl(tip), color, power, 0.1, 0.18)
    lt.visible_glossy = False
    return lt


def camera(col, name, loc, target, lens, focus, fstop):
    cd = bpy.data.cameras.get(name) or bpy.data.cameras.new(name)
    cd.lens, cd.sensor_width = lens, 36.0
    cd.dof.use_dof, cd.dof.aperture_fstop = True, fstop
    cd.dof.focus_distance = (Vector(focus) - Vector(loc)).length
    cd.dof.aperture_blades = 7
    ob = bpy.data.objects.get(name)
    if ob is None:
        ob = bpy.data.objects.new(name, cd)
    col.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return ob


def applicant(col, name, mesh, loc, yaw, tint, expr, mat, glow=1.0, scale=1.0):
    ob = common.new_mesh_object(name, bpy.data.meshes[mesh], col)  # linked duplicate: shared mesh data
    ob.material_slots[0].link = "OBJECT"
    ob.material_slots[0].material = mat
    ob.location, ob.rotation_euler, ob.scale = loc, (0, 0, math.radians(yaw)), (scale,) * 3
    ob.color = (*tint[:3], glow)
    ob.pass_index = expr
    return ob


def setup_scene(name, world, res=(1920, 1200), samples=256):
    sc = bpy.data.scenes.get(name) or bpy.data.scenes.new(name)
    sc.render.engine = "CYCLES"
    sc.cycles.device = "GPU"
    sc.cycles.samples, sc.cycles.adaptive_threshold = samples, 0.01
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces, sc.cycles.transmission_bounces, sc.cycles.glossy_bounces = 12, 12, 6
    sc.cycles.diffuse_bounces, sc.cycles.transparent_max_bounces = 3, 8
    sc.cycles.sample_clamp_indirect = 8.0
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = res[0], res[1], 100
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "AgX"
    try:
        sc.view_settings.look = "AgX - Punchy"
    except TypeError:
        pass
    sc.world = world
    return sc


def shot_collection(sc, name):
    return common.ensure_collection(name, sc)


# ------------------------------------------------------------------ the three shots
def closeup(mat):
    deep, mid, light = hexc("#14010A"), hexc("#5E0A1F"), hexc("#E0284A")
    sc = setup_scene("LD_Closeup", liquid_world("LD_World_Crimson", deep, mid, hexc("#8C1230"), 0.55))
    col = shot_collection(sc, "LD1_Closeup")
    hero = applicant(col, "LD1_Applicant", "AP_Hi_phoneUp", (0, 0, 0), -6, hexc("#FF9DB0"), 0, mat, glow=0.9)
    far = emission_material("LD_BoltFar", hexc("#FFC2D0"), 12.0)
    lightning(col, "LD1_FarBolt", (-3.4, 7.0, 7.0), (-2.6, 7.0, 1.5), far, 3, depth=0.03, jag=0.5)
    lightning(col, "LD1_FarBoltGlow", (-3.4, 7.05, 7.0), (-2.6, 7.05, 1.5), bolt_glow("LD_BoltGlowCrimson", hexc("#FF5A78"), 1.5), 3, depth=0.35, jag=0.5)
    plane(col, "LD1_Backdrop", 26, (0, 7.5, 2.5), (math.radians(90), 0, 0),
          emissive_liquid_material("LD_Liquid_Crimson", deep, mid, light, 0.18, 0.9))
    gm = glossy_mass_material("LD_Mass_Crimson", hexc("#B3123A"), hexc("#5E0A1F"))
    for i, (loc, r) in enumerate((((-2.6, 3.4, 2.4), 1.1), ((2.4, 4.2, 0.9), 1.4), ((1.1, 2.4, 2.9), 0.6),
                                   ((-1.4, -0.9, 0.35), 0.35))):
        liquid_mass(col, f"LD1_Mass{i}", loc, r, gm, 11 + i)
    area_light(col, "LD1_RimL", (-1.7, 1.5, 2.3), (0, 0, 1.25), hexc("#FF3048"), 380, 1.6)
    area_light(col, "LD1_RimR", (1.7, 1.3, 1.9), (0, 0, 1.2), hexc("#FF4A7A"), 260, 1.4)
    area_light(col, "LD1_Fill", (0.6, -3.0, 1.6), (0, 0, 1.2), hexc("#7A1430"), 60, 3.0)
    phone_glow(col, "LD1_PhoneGlow", hero, "phoneUp", hexc("#7FE0FF"), 40)
    camera(col, "LD1_Cam", (-1.75, -2.55, 1.2), (-0.1, 0, 1.13), 55, (-0.03, -0.3, 1.27), 2.2)
    sc.camera = bpy.data.objects["LD1_Cam"]
    return sc


def lightning(col, name, start, end, mat, seed, depth=0.022, jag=0.35, levels=6):
    rnd = random.Random(seed)
    pts = [Vector(start), Vector(end)]
    off = jag
    for _ in range(levels):
        nxt = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            m = (a + b) / 2
            m.x += rnd.uniform(-off, off)
            m.y += rnd.uniform(-off * 0.3, off * 0.3)
            nxt += [m, b]
        pts, off = nxt, off * 0.55
    cu = bpy.data.curves.get(name) or bpy.data.curves.new(name, "CURVE")
    cu.splines.clear()
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution = "3D", depth, 2
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1.0)
        sp.points[i].radius = 1.0 - 0.6 * i / (len(pts) - 1)
    cu.materials.clear()
    cu.materials.append(mat)
    ob = bpy.data.objects.get(name) or bpy.data.objects.new(name, cu)
    if ob.name not in col.objects:
        col.objects.link(ob)
    return ob, pts


def emission_material(name, color, strength):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    T = NT(mat.node_tree)
    em = T.node("ShaderNodeEmission", 0, 0)
    em.inputs[0].default_value, em.inputs[1].default_value = color, strength
    T.link(em.outputs[0], T.node("ShaderNodeOutputMaterial", 200, 0).inputs[0])
    return mat


def bolt_glow(name, color, strength):
    """Soft halo tube around a bolt: mostly transparent emission (DOF softens it further)."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    T = NT(mat.node_tree)
    lw = T.node("ShaderNodeLayerWeight", -400, 200)
    lw.inputs[0].default_value = 0.6
    em = T.node("ShaderNodeEmission", -200, 0)
    em.inputs[0].default_value, em.inputs[1].default_value = color, strength
    tr = T.node("ShaderNodeBsdfTransparent", -200, -150)
    fac = T.math("MULTIPLY_ADD", lw.outputs["Facing"], 0.22, -200, 250, c=0.78)
    T.link(T.mixs(fac, em.outputs[0], tr.outputs[0], 50, 0), T.node("ShaderNodeOutputMaterial", 250, 0).inputs[0])
    return mat


def star_eyes(mat):
    deep, mid, light = hexc("#021A17"), hexc("#0B6B5E"), hexc("#3BE8C4")
    sc = setup_scene("LD_StarEyes", liquid_world("LD_World_Teal", deep, mid, hexc("#1FAF95"), 0.5))
    col = shot_collection(sc, "LD2_StarEyes")
    applicant(col, "LD2_Applicant", "AP_Hi_cheer", (0, 0, 0.0), -12, hexc("#A6FFEC"), 6, mat, glow=1.15)
    plane(col, "LD2_Backdrop", 30, (0, 8.0, 2.5), (math.radians(90), 0, 0),
          emissive_liquid_material("LD_Liquid_Teal", deep, mid, light, 0.17, 0.85))
    gm = glossy_mass_material("LD_Mass_Teal", hexc("#17B597"), hexc("#0B6B5E"))
    for i, (loc, r) in enumerate((((-2.9, 3.6, 1.0), 1.3), ((2.8, 4.4, 3.1), 1.2), ((-1.7, 2.0, 3.4), 0.5),
                                   ((1.6, -1.0, 0.2), 0.42))):
        liquid_mass(col, f"LD2_Mass{i}", loc, r, gm, 21 + i)
    bolt = emission_material("LD_Bolt", hexc("#E9E2FF"), 40.0)
    glowm = bolt_glow("LD_BoltGlow", hexc("#B9A8FF"), 1.2)
    for nm, a, b, d, j, lv, sd in (("LD2_Bolt", (2.4, 6.2, 7.5), (1.6, 6.0, -0.5), 0.03, 1.1, 7, 7),
                                   ("LD2_BoltBranchA", (2.15, 6.1, 4.6), (3.7, 6.3, 2.2), 0.016, 0.55, 6, 9),
                                   ("LD2_BoltBranchB", (1.9, 6.1, 2.6), (0.9, 6.2, 1.0), 0.012, 0.4, 5, 12)):
        lightning(col, nm, a, b, bolt, sd, depth=d, jag=j, levels=lv)
        lightning(col, nm + "Glow", a, b, glowm, sd, depth=d * 6, jag=j, levels=lv)
    area_light(col, "LD2_Key", (-1.3, -2.4, 2.6), (0, 0, 1.2), hexc("#9FFFEA"), 260, 2.2).visible_glossy = False  # its disc washed out the visor
    area_light(col, "LD2_Kicker", (-2.6, 0.4, 1.9), (0, 0, 1.3), hexc("#C8FFF3"), 220, 0.6)  # side highlight on the glass
    area_light(col, "LD2_Flash", (1.3, 2.4, 2.6), (0, 0, 1.3), hexc("#E4DAFF"), 5500, 0.4)
    area_light(col, "LD2_FlashL", (-1.4, 2.2, 2.0), (0, 0, 1.2), hexc("#C9BFFF"), 1600, 0.5)
    area_light(col, "LD2_Fill", (0.4, -3.2, 0.6), (0, 0, 1.0), hexc("#0E5C50"), 80, 3.0).visible_glossy = False  # keeps the visor face clear
    camera(col, "LD2_Cam", (0.4, -2.5, 0.72), (0.02, 0, 1.24), 35, (0.0, -0.3, 1.4), 3.2)
    sc.camera = bpy.data.objects["LD2_Cam"]
    return sc


def crowd(mat, n_rows=6, n_cols=10):
    deep, mid, light = hexc("#07061F"), hexc("#2B2F77"), hexc("#7B6CFF")
    sc = setup_scene("LD_Crowd", liquid_world("LD_World_Indigo", deep, mid, hexc("#4B44B8"), 0.55), samples=320)
    col = shot_collection(sc, "LD3_Crowd")
    floor_mat = bpy.data.materials.get("LD_Floor") or bpy.data.materials.new("LD_Floor")
    floor_mat.use_nodes = True
    T = NT(floor_mat.node_tree)
    fb = principled(T, 0, 0, **{"Base Color": hexc("#0C0B2A"), "Roughness": 0.18, "Coat Weight": 0.6,
                                "Coat Roughness": 0.05})
    T.link(fb.outputs[0], T.node("ShaderNodeOutputMaterial", 300, 0).inputs[0])
    plane(col, "LD3_Floor", 60, (0, 0, 0), (0, 0, 0), floor_mat)
    plane(col, "LD3_Backdrop", 40, (0, 11.0, 3.0), (math.radians(90), 0, 0),
          emissive_liquid_material("LD_Liquid_Indigo", deep, mid, light, 0.15, 0.9))
    gm = glossy_mass_material("LD_Mass_Indigo", hexc("#5A4FE0"), hexc("#2B2F77"))
    for i, (loc, r) in enumerate((((-5.5, 7.5, 3.6), 1.9), ((5.8, 8.5, 1.6), 2.2), ((0.6, 9.5, 5.2), 1.2),
                                   ((-3.4, -3.2, 2.6), 0.55), ((3.6, -2.6, 0.4), 0.6))):
        liquid_mass(col, f"LD3_Mass{i}", loc, r, gm, 31 + i)
    rnd = random.Random(2026)
    glass = ["#C9B8FF", "#B3A4FF", "#D9C9FF", "#A9B9FF", "#E2D4FF", "#BBAEFF"]
    count = 0
    for r in range(n_rows):
        for c in range(n_cols):
            x = (c - (n_cols - 1) / 2) * 0.8 + rnd.uniform(-0.17, 0.17) + (0.4 if r % 2 else 0.0)
            y = -1.2 + r * 0.95 + rnd.uniform(-0.15, 0.15)
            # the wave: cheering on the right, still anxious on the left, a soft diagonal boundary
            cheer = (x + 0.35 * (y + 1.2) + rnd.uniform(-0.6, 0.6)) > 0.1
            if cheer:
                mesh = "AP_Pose_cheer" if rnd.random() < 0.8 else "AP_LOD0"
                expr = rnd.choice([7, 7, 6, 5]) if mesh == "AP_Pose_cheer" else rnd.choice([4, 5])
                z = rnd.uniform(0.0, 0.2) if mesh == "AP_Pose_cheer" else 0.0
                glow = 1.15
            else:
                mesh = rnd.choice(["AP_LOD0", "AP_Pose_refresh", "AP_Pose_refresh", "AP_Pose_slump"])
                expr = {"AP_Pose_slump": 2, "AP_Pose_refresh": 1}.get(mesh, rnd.choice([0, 0, 3]))
                z, glow = 0.0, 0.85
            yaw = rnd.uniform(-22, 22) - x * 3.0
            applicant(col, f"LD3_Applicant_{count:02d}", mesh, (x, y, z), yaw, hexc(rnd.choice(glass)), expr, mat,
                      glow=glow, scale=rnd.uniform(0.93, 1.05))
            count += 1
    hero = bpy.data.objects["LD3_Applicant_24"]
    area_light(col, "LD3_Key", (-3.5, -4.5, 5.0), (0, 1.0, 0.8), hexc("#B9AEFF"), 900, 4.0)
    area_light(col, "LD3_RimL", (-4.0, 6.0, 3.5), (0, 1.0, 1.0), hexc("#7E6BFF"), 1400, 3.0)
    area_light(col, "LD3_RimR", (4.5, 5.5, 2.8), (0, 1.0, 1.0), hexc("#8FB0FF"), 1100, 3.0)
    focus = hero.location + Vector((0, 0, 1.25))
    camera(col, "LD3_Cam", (0.3, -7.2, 2.3), (0.1, 1.2, 0.9), 40, focus, 2.0)
    sc.camera = bpy.data.objects["LD3_Cam"]
    return sc, count


def main():
    mat = applicant_material()
    closeup(mat)
    star_eyes(mat)
    _, n = crowd(mat)
    return {"crowd": n}


if __name__ == "__main__":
    print("LOOKDEV", main())
    if "--save" in sys.argv:
        bpy.ops.wm.save_mainfile()
