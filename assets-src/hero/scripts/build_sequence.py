"""Build the `Sequence` scene: beats s1-s3 of "Signal from noise" as one camera dolly.

Timeline (120 frames = the desktop sequence; mobile samples it at 60 points):
  s1   1-34  a storm of job cards streams past in depth; fakes flicker red
  s2  35-77  a scanner beam sweeps the storm; fakes crack and shatter, real cards glow teal
  s3  78-120 real cards fly together and fuse into the hero glass card (front-on at 120)

Everything is procedural and deterministic (fixed RNG seeds). Requires the Assets
scene (build_assets.py) for the Card and Shard meshes. Idempotent.
"""
import importlib
import math
import os
import random
import sys

import bpy
from bpy_extras import anim_utils
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
import face_atlas  # noqa: E402

importlib.reload(common)
importlib.reload(face_atlas)
hexc = common.hex_rgba

FRAMES = 120
S1_END, S2_END = 34, 77
N_CARDS = 120
FAKE_RATIO = 0.4
MAX_SHATTER = 14
MAX_CONVERGE = 10
CAM_START = Vector((0.0, -12.0, 0.45))
CAM_END = Vector((0.0, 0.0, 0.0))
HERO = Vector((0.0, 4.0, 0.0))
LENS_DESKTOP = 43.2   # hero card = 48% of the 16:9 frame width at the end
LENS_MOBILE = 73.8    # hero card = 82% of the 9:16 frame width at the end
TAN_D = (18 / LENS_DESKTOP, 18 / LENS_DESKTOP * 9 / 16)
TAN_M = (18 / LENS_MOBILE, 18 / LENS_MOBILE * 16 / 9)
BEAM_F0, BEAM_F1 = 37, 73
BEAM_PIVOT_BACK = 14.0
BEAM_ANGLE = math.radians(34)


# ----------------------------------------------------------------------------- timing curves
def smoothstep(a, b, x):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def _cam_speed(u):
    return 1.0 if u < 0.58 else 0.5 * (1 + math.cos(math.pi * (u - 0.58) / 0.42))


_S = [0.0]
for _i in range(1, 2001):
    _S.append(_S[-1] + _cam_speed((_i - 0.5) / 2000) / 2000)


def cam_s(f):
    u = min(max((f - 1) / (FRAMES - 1), 0.0), 1.0)
    return _S[int(round(u * 2000))] / _S[-1]


def cam_loc(f):
    return CAM_START.lerp(CAM_END, cam_s(f))


def cam_rot(f):
    s = cam_s(f)
    sway = (1 - s) ** 2
    return Euler((math.radians(90 - 3.2 * sway), math.radians(1.2 * sway * math.sin(f * 0.05)),
                  math.radians(2.5 * sway * math.cos(f * 0.04))), "XYZ")


def beam_theta(f):
    """Sweep angle: slowest while the sheet crosses the middle of the frame."""
    t = min(max((f - BEAM_F0) / (BEAM_F1 - BEAM_F0), 0.0), 1.0)
    x = 2 * t - 1
    return BEAM_ANGLE * (0.3 * x + 0.7 * x ** 3)


def beam_pivot(f):
    return cam_loc(f) + Vector((0.0, -BEAM_PIVOT_BACK, 0.0))


def in_view(p, f, margin=1.08):
    c, r = cam_loc(f), cam_rot(f).to_matrix()
    q = r.transposed() @ (p - c)
    if q.z > -0.4:
        return False, 0.0
    d = -q.z
    for tx, ty in (TAN_D, TAN_M):
        if abs(q.x / d) < tx * margin and abs(q.y / d) < ty * margin:
            return True, d
    return False, d


# ----------------------------------------------------------------------------- animation helpers
def channelbag(ob):
    if ob.animation_data is None:
        ob.animation_data_create()
    ad = ob.animation_data
    if ad.action is None:
        ad.action = bpy.data.actions.new(ob.name + "_act")
    if ad.action_slot is None:
        slot = ad.action.slots.new(id_type="OBJECT", name=ob.name)
        ad.action_slot = slot
    return anim_utils.action_ensure_channelbag_for_slot(ad.action, ad.action_slot)


def keys(cb, path, index, pts, interp="BEZIER", handles="AUTO_CLAMPED"):
    """pts: list of (frame, value) or (frame, value, (hl_f, hl_v), (hr_f, hr_v)) with FREE handles."""
    fc = cb.fcurves.find(path, index=index) or cb.fcurves.new(path, index=index)
    kp = fc.keyframe_points
    start = len(kp)
    kp.add(len(pts))
    for k, p in zip(list(kp)[start:], pts):
        k.co = (p[0], p[1])
        k.interpolation = interp
        if len(p) > 2:
            k.handle_left_type = k.handle_right_type = "FREE"
            k.handle_left = p[2]
            k.handle_right = p[3]
        else:
            k.handle_left_type = k.handle_right_type = handles
    fc.update()
    return fc


def vis_keys(cb, on_frames):
    """on_frames: list of (frame, visible) switches; CONSTANT interpolation."""
    for path in ("hide_render", "hide_viewport"):
        keys(cb, path, 0, [(f, 0.0 if v else 1.0) for f, v in on_frames], interp="CONSTANT")


def ballistic(cb, path, f0, f1, p0, v, a):
    """Exact parabola p0 + v t + a t^2/2 between f0 and f1 (cubic Bezier with handles at 1/3 and 2/3)."""
    T = f1 - f0
    for i in range(3):
        pe = p0[i] + v[i] * T + 0.5 * a[i] * T * T
        ve = v[i] + a[i] * T
        keys(cb, path, i, [
            (f0, p0[i], (f0 - T / 3, p0[i] - v[i] * T / 3), (f0 + T / 3, p0[i] + v[i] * T / 3)),
            (f1, pe, (f1 - T / 3, pe - ve * T / 3), (f1 + T / 3, pe + ve * T / 3)),
        ])


def set_props(ob, **kw):
    for k, v in kw.items():
        ob[k] = float(v)


# ----------------------------------------------------------------------------- materials
class Graph:
    def __init__(self, mat):
        if mat.node_tree is None:
            mat.use_nodes = True
        self.nt = mat.node_tree
        self.nt.nodes.clear()
        self.n = 0

    def node(self, t, **kw):
        nd = self.nt.nodes.new(t)
        nd.location = (-200 * (self.n % 8), -180 * (self.n // 8))
        self.n += 1
        for k, v in kw.items():
            setattr(nd, k, v)
        return nd

    def put(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.nt.links.new(v, sock)
        elif v is not None:
            sock.default_value = v

    def math(self, op, a, b=None, c=None, clamp=False):
        nd = self.node("ShaderNodeMath", operation=op, use_clamp=clamp)
        self.put(nd.inputs[0], a)
        if b is not None:
            self.put(nd.inputs[1], b)
        if c is not None:
            self.put(nd.inputs[2], c)
        return nd.outputs[0]

    def attr(self, name):
        return self.node("ShaderNodeAttribute", attribute_type="OBJECT", attribute_name=name).outputs["Fac"]

    def rgb(self, value):
        nd = self.node("ShaderNodeRGB")
        nd.outputs[0].default_value = hexc(value) if isinstance(value, str) else value
        return nd.outputs[0]

    def signal(self):
        nd = self.node("ShaderNodeGroup")
        nd.node_tree = common.signal_group()
        return nd.outputs[0]

    def _sock(self, nd, ident, outputs=False):
        return next(s for s in (nd.outputs if outputs else nd.inputs) if s.identifier == ident)

    def mixc(self, f, a, b):
        nd = self.node("ShaderNodeMix", data_type="RGBA", clamp_factor=True)
        self.put(self._sock(nd, "Factor_Float"), f)
        self.put(self._sock(nd, "A_Color"), a)
        self.put(self._sock(nd, "B_Color"), b)
        return self._sock(nd, "Result_Color", True)

    def scale(self, col, s):
        nd = self.node("ShaderNodeVectorMath", operation="SCALE")
        self.put(nd.inputs[0], col)
        self.put(self._sock(nd, "Scale"), s)
        return nd.outputs[0]

    def add(self, a, b):
        nd = self.node("ShaderNodeVectorMath", operation="ADD")
        self.put(nd.inputs[0], a)
        self.put(nd.inputs[1], b)
        return nd.outputs[0]

    def emission(self, col, strength=1.0):
        nd = self.node("ShaderNodeEmission")
        self.put(nd.inputs["Color"], col)
        self.put(nd.inputs["Strength"], strength)
        return nd.outputs[0]

    def transparent(self, col=(1, 1, 1, 1)):
        nd = self.node("ShaderNodeBsdfTransparent")
        nd.inputs["Color"].default_value = col
        return nd.outputs[0]

    def mixs(self, f, a, b):
        nd = self.node("ShaderNodeMixShader")
        self.put(nd.inputs[0], f)
        self.put(nd.inputs[1], a)
        self.put(nd.inputs[2], b)
        return nd.outputs[0]

    def adds(self, a, b):
        nd = self.node("ShaderNodeAddShader")
        self.put(nd.inputs[0], a)
        self.put(nd.inputs[1], b)
        return nd.outputs[0]

    def output(self, shader):
        nd = self.node("ShaderNodeOutputMaterial", target="ALL")
        self.put(nd.inputs["Surface"], shader)

    def thin_glass(self, rough=0.08, tint=(0.95, 0.95, 0.96, 1.0), boost=1.0, frost=0.025, tint_socket=None):
        fr = self.node("ShaderNodeFresnel")
        fr.inputs["IOR"].default_value = 1.5
        gl = self.node("ShaderNodeBsdfGlossy", distribution="GGX")
        gl.inputs["Roughness"].default_value = rough
        tr = self.node("ShaderNodeBsdfTransparent")
        if tint_socket is not None:
            self.put(tr.inputs["Color"], tint_socket)
        else:
            tr.inputs["Color"].default_value = tint
        tl = self.node("ShaderNodeBsdfTranslucent")
        tl.inputs["Color"].default_value = (0.9, 0.92, 0.95, 1.0)
        body = self.mixs(frost, tr.outputs[0], tl.outputs[0])
        f = self.math("MULTIPLY_ADD", fr.outputs[0], boost, 0.015)
        return self.mixs(f, body, gl.outputs[0])

    def edge_mask(self):
        return self.math("LESS_THAN", self.math("ABSOLUTE", self.obj_normal_y()), 0.97)

    def obj_normal_y(self):
        tc = self.node("ShaderNodeTexCoord")
        sep = self.node("ShaderNodeSeparateXYZ")
        self.put(sep.inputs[0], tc.outputs["Normal"])
        return sep.outputs["Y"]

    def front_mask(self):
        # front face hit from outside only (Cycles flips N on backfacing hits, so test Backfacing too)
        geo = self.node("ShaderNodeNewGeometry")
        outside = self.math("SUBTRACT", 1.0, geo.outputs["Backfacing"])
        return self.math("MULTIPLY", self.math("LESS_THAN", self.obj_normal_y(), -0.5), outside)

    def face_masks(self, u, v, variant):
        img = self.node("ShaderNodeTexImage", image=bpy.data.images["face_atlas"], interpolation="Linear", extension="EXTEND")
        va = self.math("DIVIDE", self.math("ADD", v, variant), 3.0)
        cmb = self.node("ShaderNodeCombineXYZ")
        self.put(cmb.inputs["X"], u)
        self.put(cmb.inputs["Y"], va)
        self.put(img.inputs["Vector"], cmb.outputs[0])
        sep = self.node("ShaderNodeSeparateColor")
        self.put(sep.inputs[0], img.outputs["Color"])
        return sep.outputs[0], sep.outputs[1], sep.outputs[2]

    def fog_and_fade(self, shader, start=9.0, density=0.05, fade=None):
        cam = self.node("ShaderNodeCameraData")
        d = self.math("MAXIMUM", self.math("SUBTRACT", cam.outputs["View Distance"], start), 0.0)
        fog = self.math("SUBTRACT", 1.0, self.math("EXPONENT", self.math("MULTIPLY", d, -density)))
        haze = self.adds(self.transparent(), self.emission(self.rgb(common.INDIGO), 0.05))
        out = self.mixs(fog, shader, haze)
        if fade is not None:
            out = self.mixs(fade, out, self.transparent())
        return out


def mat_storm():
    mat = bpy.data.materials.get("M_StormCard") or bpy.data.materials.new("M_StormCard")
    g = Graph(mat)
    tc = g.node("ShaderNodeTexCoord")
    uvs = g.node("ShaderNodeSeparateXYZ")
    g.put(uvs.inputs[0], tc.outputs["UV"])
    u, v = uvs.outputs["X"], uvs.outputs["Y"]
    fake, flick, scan, crack, fade, variant = (g.attr(n) for n in ("fake", "flicker", "scan", "crack", "fade", "variant"))
    red = g.math("MULTIPLY", flick, fake, clamp=True)
    real = g.math("SUBTRACT", 1.0, fake)
    # glitch: horizontal band offsets while a fake flickers
    wn = g.node("ShaderNodeTexWhiteNoise", noise_dimensions="2D")
    cmb = g.node("ShaderNodeCombineXYZ")
    g.put(cmb.inputs["X"], g.math("FLOOR", g.math("MULTIPLY", v, 22.0)))
    g.put(cmb.inputs["Y"], g.math("FLOOR", g.math("MULTIPLY", flick, 9.0)))
    g.put(wn.inputs["Vector"], cmb.outputs[0])
    off = g.math("MULTIPLY", g.math("SUBTRACT", wn.outputs["Value"], 0.5), g.math("MULTIPLY", red, 0.1))
    ui, badge, btn = g.face_masks(g.math("ADD", u, off), v, variant)
    front = g.front_mask()
    # print: cool grey, red while a fake flickers
    ui_col = g.mixc(red, g.rgb(common.TEXT_2), g.rgb(common.DANGER))
    ui_amt = g.math("MULTIPLY", g.math("MULTIPLY_ADD", btn, 0.5, g.math("MULTIPLY", ui, 1.1)),
                    g.math("MULTIPLY", front, g.math("MULTIPLY_ADD", red, 2.0, 1.0)))
    e = g.scale(ui_col, ui_amt)
    # teal when a real card is scanned: badge, pill, soft edge glow
    lw = g.node("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.12
    rs = g.math("MULTIPLY", scan, real)
    edge = g.edge_mask()
    teal_amt = g.math("ADD",
                      g.math("MULTIPLY", g.math("MULTIPLY_ADD", badge, 4.0, g.math("MULTIPLY", btn, 1.6)), g.math("MULTIPLY", rs, front)),
                      g.math("MULTIPLY", rs, g.math("MULTIPLY", edge, 1.4)))
    e = g.add(e, g.scale(g.signal(), teal_amt))
    # red wash on the whole pane while flickering
    e = g.add(e, g.scale(g.rgb(common.DANGER), g.math("MULTIPLY", red, g.math("MULTIPLY", edge, 2.2))))
    # scanner line: where the beam plane slices the glass (beam-local x = distance to the plane)
    btc = g.node("ShaderNodeTexCoord")
    btc.object = bpy.data.objects["Beam"]
    bsep = g.node("ShaderNodeSeparateXYZ")
    g.put(bsep.inputs[0], btc.outputs["Object"])
    bx = g.math("DIVIDE", bsep.outputs["X"], 0.03)
    sline = g.math("EXPONENT", g.math("MULTIPLY", g.math("MULTIPLY", bx, bx), -1.0))
    scol = g.mixc(fake, g.mixc(0.5, g.rgb("#FFFFFF"), g.signal()), g.mixc(0.35, g.rgb(common.DANGER), g.rgb("#FFFFFF")))
    e = g.add(e, g.scale(scol, g.math("MULTIPLY", sline, 9.0)))
    # crack lines (the real shard borders) revealed outward from the impact point
    cimg = g.node("ShaderNodeTexImage", image=bpy.data.images["crack_mask"], interpolation="Linear", extension="EXTEND")
    g.put(cimg.inputs["Vector"], tc.outputs["UV"])
    du = g.math("MULTIPLY", g.math("SUBTRACT", u, 0.7375), 1.6)
    dv = g.math("SUBTRACT", v, 0.62)
    dist = g.math("SQRT", g.math("ADD", g.math("MULTIPLY", du, du), g.math("MULTIPLY", dv, dv)))
    reveal = g.math("MULTIPLY", g.math("SUBTRACT", g.math("MULTIPLY", crack, 1.9), dist), 12.0, clamp=True)
    line = g.math("MULTIPLY", cimg.outputs["Color"], reveal)
    e = g.add(e, g.scale(g.mixc(0.45, g.rgb(common.DANGER), g.rgb("#FFFFFF")), g.math("MULTIPLY", line, 8.0)))
    # fakes: glass with a faint red cast that deepens while they glitch
    tint = g.mixc(g.math("MULTIPLY", fake, g.math("MULTIPLY_ADD", flick, 0.35, 0.18)), (0.95, 0.95, 0.96, 1.0), g.rgb("#FF5A6A"))
    surf = g.adds(g.thin_glass(tint_socket=tint), g.emission(e, 1.0))
    g.output(g.fog_and_fade(surf, fade=fade))
    return mat


def mat_shard_core():
    mat = bpy.data.materials.get("M_ShardCore") or bpy.data.materials.new("M_ShardCore")
    g = Graph(mat)
    flick, fade = g.attr("flicker"), g.attr("fade")
    hot = g.emission(g.mixc(0.3, g.rgb(common.DANGER), g.rgb("#FFFFFF")), g.math("MULTIPLY", flick, 7.0))
    surf = g.adds(g.thin_glass(rough=0.18, tint=(0.85, 0.88, 0.95, 1.0), boost=1.6), hot)
    g.output(g.fog_and_fade(surf, fade=fade))
    return mat


def mat_hero():
    mat = bpy.data.materials.get("M_HeroCard") or bpy.data.materials.new("M_HeroCard")
    g = Graph(mat)
    pr = g.node("ShaderNodeBsdfPrincipled")
    pr.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    pr.inputs["Roughness"].default_value = 0.012
    pr.inputs["IOR"].default_value = 1.52
    pr.inputs["Transmission Weight"].default_value = 1.0
    pr.inputs["Transmission Dispersion Scale"].default_value = 1.0
    pr.inputs["Transmission Dispersion Abbe Number"].default_value = 14.0
    tc = g.node("ShaderNodeTexCoord")
    uvs = g.node("ShaderNodeSeparateXYZ")
    g.put(uvs.inputs[0], tc.outputs["UV"])
    ui, badge, btn = g.face_masks(uvs.outputs["X"], uvs.outputs["Y"], 0.0)
    front = g.front_mask()
    prn, flash, build = g.attr("print"), g.attr("flash"), g.attr("build")
    pf = g.math("MULTIPLY", prn, front)
    e = g.scale(g.rgb(common.TEXT_1), g.math("MULTIPLY", ui, g.math("MULTIPLY", pf, 1.4)))
    e = g.add(e, g.scale(g.signal(), g.math("MULTIPLY", g.math("MULTIPLY_ADD", badge, 7.0, g.math("MULTIPLY", btn, 1.8)), pf)))
    lw = g.node("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.15
    e = g.add(e, g.scale(g.mixc(0.55, g.signal(), g.rgb("#FFFFFF")),
                         g.math("MULTIPLY", flash, g.math("MULTIPLY_ADD", lw.outputs["Fresnel"], 5.0, 0.15))))
    surf = g.adds(pr.outputs[0], g.emission(e, 1.0))
    g.output(g.mixs(build, g.transparent(), surf))
    return mat


def mat_beam():
    mat = bpy.data.materials.get("M_Beam") or bpy.data.materials.new("M_Beam")
    g = Graph(mat)
    tc = g.node("ShaderNodeTexCoord")
    sep = g.node("ShaderNodeSeparateXYZ")
    g.put(sep.inputs[0], tc.outputs["Object"])
    y, z = sep.outputs["Y"], sep.outputs["Z"]
    vert = g.math("SUBTRACT", 1.0, g.math("SMOOTH_MIN", g.math("POWER", g.math("ABSOLUTE", g.math("DIVIDE", z, 6.0)), 2.0), 1.0, 0.1), clamp=True)
    along = g.math("MULTIPLY", g.math("MULTIPLY", g.math("SUBTRACT", y, BEAM_PIVOT_BACK + 2.5), 0.2, clamp=True),
                   g.math("EXPONENT", g.math("MULTIPLY", g.math("MAXIMUM", g.math("SUBTRACT", y, BEAM_PIVOT_BACK + 8.0), 0.0), -0.045)))
    geo = g.node("ShaderNodeNewGeometry")
    dot = g.node("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    g.put(dot.inputs[0], geo.outputs["Normal"])
    g.put(dot.inputs[1], geo.outputs["Incoming"])
    slab = g.math("DIVIDE", 1.0, g.math("MAXIMUM", g.math("ABSOLUTE", dot.outputs["Value"]), 0.08))
    slab = g.math("MINIMUM", g.math("MULTIPLY", slab, slab), 60.0)
    amt = g.math("MULTIPLY", g.math("MULTIPLY", vert, along), g.math("MULTIPLY", slab, g.attr("beam")))
    col = g.mixc(0.5, g.rgb("#FFFFFF"), g.signal())
    sheet = g.math("MULTIPLY", g.math("MULTIPLY", vert, along), g.math("MULTIPLY", g.attr("beam"), 8.0))
    g.output(g.adds(g.transparent(), g.emission(col, g.math("MULTIPLY", g.math("ADD", amt, sheet), 0.03))))
    return mat


def mat_glow_bg():
    mat = bpy.data.materials.get("M_GlowBG") or bpy.data.materials.new("M_GlowBG")
    g = Graph(mat)
    tc = g.node("ShaderNodeTexCoord")
    sep = g.node("ShaderNodeSeparateXYZ")
    g.put(sep.inputs[0], tc.outputs["Object"])
    rx = g.math("DIVIDE", sep.outputs["X"], 13.0)
    rz = g.math("DIVIDE", sep.outputs["Z"], 6.5)
    r = g.math("SQRT", g.math("ADD", g.math("MULTIPLY", rx, rx), g.math("MULTIPLY", rz, rz)))
    fall = g.math("POWER", g.math("SUBTRACT", 1.0, r, clamp=True), 2.2)
    g.output(g.emission(g.rgb(common.INDIGO), g.math("MULTIPLY", fall, 0.32)))
    return mat


def mat_dust():
    mat = bpy.data.materials.get("M_Dust") or bpy.data.materials.new("M_Dust")
    g = Graph(mat)
    geo = g.node("ShaderNodeNewGeometry")
    s = g.math("MULTIPLY_ADD", g.math("POWER", geo.outputs["Random Per Island"], 3.0), 3.5, 0.25)
    col = g.mixc(0.15, g.rgb("#C9D4FF"), g.signal())
    g.output(g.fog_and_fade(g.emission(col, s), start=4.0, density=0.05))
    return mat


# ----------------------------------------------------------------------------- scene pieces
def look_at(ob, target, track="-Z", up="Y"):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat(track, up).to_euler()


def ray_vis(ob, camera=True, diffuse=True, glossy=True, transmission=True, shadow=True, scatter=True):
    ob.visible_camera, ob.visible_diffuse, ob.visible_glossy = camera, diffuse, glossy
    ob.visible_transmission, ob.visible_shadow, ob.visible_volume_scatter = transmission, shadow, scatter


def area_light(col, name, loc, target, size, energy, color=(1, 1, 1), size_y=None, signal=False):
    lt = bpy.data.lights.get(name) or bpy.data.lights.new(name, "AREA")
    lt.shape = "RECTANGLE"
    lt.size = size
    lt.size_y = size_y if size_y is not None else size
    lt.energy = energy
    lt.color = color
    if signal:
        lt.color = hexc(common.SIGNAL)[:3]
        try:  # drive the light from FF_Signal so the brand hue stays one variable
            lt.use_nodes = True
            nt = lt.node_tree
            em = next(n for n in nt.nodes if n.type == "EMISSION")
            grp = nt.nodes.new("ShaderNodeGroup")
            grp.node_tree = common.signal_group()
            nt.links.new(grp.outputs[0], em.inputs["Color"])
            lt.color = (1, 1, 1)
        except Exception:
            pass
    ob = bpy.data.objects.new(name, lt)
    col.objects.link(ob)
    ob.location = loc
    look_at(ob, target)
    ob.visible_camera = False
    return ob


def setup_render(scene):
    scene.render.engine = "CYCLES"
    cy = scene.cycles
    cy.device = "GPU"
    cy.samples = 96
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.025
    cy.adaptive_min_samples = 16
    cy.use_denoising = True
    cy.denoiser = "OPTIX"
    cy.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    cy.max_bounces = 12
    cy.diffuse_bounces = 2
    cy.glossy_bounces = 4
    cy.transmission_bounces = 12
    cy.transparent_max_bounces = 64
    cy.volume_bounces = 0
    cy.caustics_reflective = False
    cy.caustics_refractive = False
    cy.blur_glossy = 0.6
    cy.sample_clamp_indirect = 6.0
    cy.sample_clamp_direct = 0.0
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = 0.35
    scene.render.film_transparent = False
    scene.render.use_persistent_data = True
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.render.resolution_percentage = 100
    scene.render.fps = 30
    scene.frame_start, scene.frame_end = 1, FRAMES
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    vs = scene.view_settings
    try:
        vs.view_transform = "AgX"
        vs.look = "AgX - Medium High Contrast"
    except TypeError:
        pass
    vs.exposure = 0.0
    scene.display_settings.display_device = "sRGB"


def world(scene):
    w = bpy.data.worlds.get("W_Ink") or bpy.data.worlds.new("W_Ink")
    if not w.node_tree:
        w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = hexc(common.INK_950)
    bg.inputs["Strength"].default_value = 1.0
    scene.world = w


def cameras(col):
    rig = []
    for name, lens, fstop in (("Cam_Desktop", LENS_DESKTOP, 2.4), ("Cam_Mobile", LENS_MOBILE, 3.6)):
        cd = bpy.data.cameras.get(name) or bpy.data.cameras.new(name)
        cd.lens = lens
        cd.sensor_fit = "HORIZONTAL"
        cd.sensor_width = 36.0
        cd.clip_start, cd.clip_end = 0.05, 200.0
        cd.dof.use_dof = True
        cd.dof.aperture_fstop = fstop
        cd.dof.aperture_blades = 7
        ob = bpy.data.objects.new(name, cd)
        col.objects.link(ob)
        rig.append(ob)
    desk, mob = rig
    cb = channelbag(desk)
    for i in range(3):
        keys(cb, "location", i, [(f, cam_loc(f)[i]) for f in range(1, FRAMES + 1)], interp="LINEAR")
        keys(cb, "rotation_euler", i, [(f, cam_rot(f)[i]) for f in range(1, FRAMES + 1)], interp="LINEAR")
    mob.parent = desk  # same dolly, its own lens (portrait framing)
    focus = bpy.data.objects.new("Focus", None)
    col.objects.link(focus)
    fcb = channelbag(focus)
    pts = []
    for f in range(1, FRAMES + 1, 4):
        d = 7.5 - 3.5 * smoothstep(70, 112, f)
        pts.append((f, cam_loc(f) + Vector((0, d, 0)) if f < 112 else HERO))
    pts.append((FRAMES, HERO))
    for i in range(3):
        keys(fcb, "location", i, [(f, p[i]) for f, p in pts])
    for ob in rig:
        ob.data.dof.focus_object = focus
    # stop down at the end so the hero card is crisp edge to edge
    for ob, f0, f1 in ((desk, 2.4, 5.6), (mob, 3.6, 8.0)):
        ob.data.dof.keyframe_insert("aperture_fstop", frame=96)
        ob.data.dof.aperture_fstop = f1
        ob.data.dof.keyframe_insert("aperture_fstop", frame=112)
        ob.data.dof.aperture_fstop = f0
    return desk, mob


class Card:
    pass


def clear_of_lens(c, min_dist=2.6, min_view_depth=3.6):
    """No card passes within ~1.5 card widths of the lens, nor fills the frame while in view."""
    for f in range(1, FRAMES + 1, 2):
        p = c.p0 + c.v * (f - 1)
        if (p - cam_loc(f)).length < min_dist:
            return False
        ok, d = in_view(p, f, margin=1.15)
        if ok and d < min_view_depth:
            return False
    return True


def make_cards(rng):
    cards = []
    tries = 0
    while len(cards) < N_CARDS and tries < 50000:
        tries += 1
        # place each card in front of the camera as it is at a random moment of the dolly,
        # so the frustum stays populated from s1 to s3
        fr = rng.uniform(1, 92)
        cy = cam_loc(fr)
        d = rng.uniform(4.0, 38.0)
        y = cy.y + d + 0.04 * (fr - 1)
        x = rng.uniform(-1, 1) * (0.55 * d + 0.5)
        z = cy.z + rng.uniform(-1, 1) * (0.46 * d + 0.4)
        p = Vector((x, y, z))
        if y - CAM_START.y < 4.0 and abs(x) < 1.0 and abs(z - CAM_START.z) < 0.6:
            continue
        if any((c.p0 - p).length < 1.25 for c in cards):
            continue
        c = Card()
        c.p0 = p
        c.v = Vector((rng.uniform(-0.006, 0.006), -rng.uniform(0.02, 0.055), rng.uniform(-0.004, 0.004)))
        if not clear_of_lens(c):
            continue
        c.r0 = Vector((rng.uniform(-0.6, 0.6), rng.uniform(-0.5, 0.5), rng.uniform(-0.7, 0.7)))
        c.w = Vector((rng.uniform(-0.012, 0.012), rng.uniform(-0.01, 0.01), rng.uniform(-0.014, 0.014)))
        c.variant = rng.randrange(3)
        cards.append(c)
    k = int(round(len(cards) * FAKE_RATIO))
    fakes = set(rng.sample(range(len(cards)), k))
    for i, c in enumerate(cards):
        c.fake = i in fakes
        c.idx = i
    return cards


def pose(c, f):
    t = f - 1
    return c.p0 + c.v * t, c.r0 + c.w * t


def bearing(p, f):
    q = p - beam_pivot(f)
    return math.atan2(q.x, q.y)


def scan_frame(c):
    prev = None
    for f in range(BEAM_F0 - 1, BEAM_F1 + 2):
        p, _ = pose(c, f)
        if p.y - cam_loc(f).y < 0.3:
            return None
        s = bearing(p, f) - beam_theta(f)
        if prev is not None and prev > 0 >= s:  # theta sweeps up past the card's bearing
            return f
        prev = s
    return None


def build():
    rng = random.Random(1018)
    scene = common.ensure_scene("Sequence")
    setup_render(scene)
    world(scene)
    face_atlas.to_image(bpy, path=os.path.join(common.BUILD, "face_atlas.png"))
    if bpy.data.images.get("crack_mask") is None:
        raise RuntimeError("run build_shards.py first (crack_mask image)")
    m_hero = mat_hero()
    m_beam, m_bg, m_dust = mat_beam(), mat_glow_bg(), mat_dust()

    c_cam = common.ensure_collection("Seq_Cameras", scene)
    c_light = common.ensure_collection("Seq_Lights", scene)
    c_cards = common.ensure_collection("Seq_Cards", scene)
    c_shards = common.ensure_collection("Seq_Shards", scene)
    c_hero = common.ensure_collection("Seq_Hero", scene)
    c_fx = common.ensure_collection("Seq_FX", scene)
    for a in list(bpy.data.actions):
        if a.users == 0:
            bpy.data.actions.remove(a)

    desk, mob = cameras(c_cam)
    scene.camera = desk

    # light rig: storm key + rims along the path, hero softbox, teal underglow
    for i, x in enumerate((-5.0, 0.0, 5.0)):
        area_light(c_light, "L_StormStrip%d" % i, (x, 8, 8), (x * 0.6, 8, 0), 0.35, 450, (0.82, 0.88, 1.0), size_y=22)
    area_light(c_light, "L_StormSide", (11, 6, 2.5), (0, 8, 0), 0.5, 600, (0.9, 0.93, 1.0), size_y=8)
    area_light(c_light, "L_StormBack", (-8, 22, 4), (0, 4, 0), 1.0, 1400, (0.75, 0.8, 1.0), size_y=10)
    area_light(c_light, "L_HeroKey", (-2.6, 1.2, 3.2), HERO, 2.5, 260, (0.9, 0.93, 1.0))
    area_light(c_light, "L_RimLeft", (-2.6, 6.8, 0.7), (0, 4, 0), 0.25, 900, (0.85, 0.9, 1.0), size_y=4.0)
    area_light(c_light, "L_RimRight", (2.8, 6.4, -0.5), (0, 4, 0), 0.25, 900, (0.85, 0.9, 1.0), size_y=4.0)
    area_light(c_light, "L_Under", (0, 3.2, -1.6), (0, 4, 0), 3.0, 120, size_y=0.6, signal=True)

    # background light field and dust
    import bmesh
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(v) for v in ((-20, 0, -10), (20, 0, -10), (20, 0, 10), (-20, 0, 10))])
    bgm = bpy.data.meshes.get("BG_Glow") or bpy.data.meshes.new("BG_Glow")
    bgm.clear_geometry()
    bgm.materials.clear()
    bgm.materials.append(m_bg)
    bm.to_mesh(bgm)
    bm.free()
    bg = common.new_mesh_object("BG_Glow", bgm, c_fx)
    bg.location = (0, 26, 0.6)
    ray_vis(bg, diffuse=False, shadow=False)

    import bmesh
    bm = bmesh.new()
    drng = random.Random(7)
    made = 0
    while made < 450:
        p = Vector((drng.uniform(-14, 14), drng.uniform(-10, 34), drng.uniform(-7, 7)))
        if abs(p.x) < 1.3 and abs(p.z) < 0.9 and 1.0 < p.y < 6.0:
            continue
        s = 0.006 + 0.014 * drng.random() ** 2
        vs = [bm.verts.new(p + Vector(o) * s) for o in ((1, 1, 1), (1, -1, -1), (-1, 1, -1), (-1, -1, 1))]
        for a, b, c in ((0, 1, 2), (0, 3, 1), (0, 2, 3), (1, 3, 2)):
            bm.faces.new((vs[a], vs[b], vs[c]))
        made += 1
    dme = bpy.data.meshes.get("Dust") or bpy.data.meshes.new("Dust")
    dme.clear_geometry()
    dme.materials.clear()
    dme.materials.append(m_dust)
    bm.to_mesh(dme)
    bm.free()
    dust = common.new_mesh_object("Dust", dme, c_fx)
    ray_vis(dust, diffuse=False, glossy=False, shadow=False)

    # beam: a vertical light curtain swinging about a pivot behind the camera
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in ((0, 0, -9), (0, 70, -9), (0, 70, 9), (0, 0, 9))]
    bm.faces.new(vs)
    bme = bpy.data.meshes.get("Beam") or bpy.data.meshes.new("Beam")
    bme.clear_geometry()
    bme.materials.clear()
    bme.materials.append(m_beam)
    bm.to_mesh(bme)
    bm.free()
    beam = common.new_mesh_object("Beam", bme, c_fx)
    m_storm, m_core = mat_storm(), mat_shard_core()  # the storm material reads the Beam object's space
    ray_vis(beam, diffuse=False, shadow=False, transmission=False)
    set_props(beam, beam=0.0)
    bcb = channelbag(beam)
    fr = list(range(BEAM_F0 - 3, BEAM_F1 + 4))
    for i in range(3):
        keys(bcb, "location", i, [(f, beam_pivot(f)[i]) for f in fr], interp="LINEAR")
    keys(bcb, "rotation_euler", 2, [(f, -beam_theta(f)) for f in fr], interp="LINEAR")
    # the visible sheet fades while it passes the lens (no full-frame wash); scanlines on cards continue
    def beam_env(f):
        env = smoothstep(BEAM_F0 - 3, BEAM_F0 + 2, f) * (1 - smoothstep(BEAM_F1 - 3, BEAM_F1 + 3, f))
        return env * smoothstep(0.8, 2.2, BEAM_PIVOT_BACK * abs(math.sin(beam_theta(f))))
    keys(bcb, '["beam"]', 0, [(f, beam_env(f)) for f in fr], interp="LINEAR")
    vis_keys(bcb, [(1, False), (BEAM_F0 - 3, True), (BEAM_F1 + 4, False)])
    keys(bcb, "scale", 0, [(BEAM_F0 - 2, 1e-4), (BEAM_F0, 1.0), (BEAM_F1, 1.0), (BEAM_F1 + 2, 1e-4)], interp="CONSTANT")

    # moving fill that rides with the beam (glossy sweep on the glass)
    bfl = area_light(c_light, "L_BeamFill", (0, 0, 0), (0, 1, 0), 0.4, 0.0, size_y=10)
    bfl.data.color = (0.8, 1.0, 0.95)
    fcb = channelbag(bfl)
    for i in range(3):
        keys(fcb, "location", i, [(f, (beam_pivot(f) + Vector((math.sin(beam_theta(f)), math.cos(beam_theta(f)), 0)) * (BEAM_PIVOT_BACK + 6.0))[i]) for f in fr], interp="LINEAR")
    keys(fcb, "rotation_euler", 0, [(fr[0], math.radians(90))])
    keys(fcb, "rotation_euler", 2, [(f, -beam_theta(f) + math.radians(90)) for f in fr], interp="LINEAR")
    bfl.data.keyframe_insert("energy", frame=BEAM_F0 - 3)
    bfl.data.energy = 900
    bfl.data.keyframe_insert("energy", frame=BEAM_F0 + 3)
    bfl.data.keyframe_insert("energy", frame=BEAM_F1 - 3)
    bfl.data.energy = 0
    bfl.data.keyframe_insert("energy", frame=BEAM_F1 + 3)

    # cards
    card_me = bpy.data.meshes["Card"]
    shard_src = [bpy.data.objects["Shard_%02d" % i] for i in range(24)]
    impact_b = common.to_blender_matrix() @ Vector((common.IMPACT[0], common.IMPACT[1], 0.0))
    cards = make_cards(rng)
    stats = {"cards": len(cards), "fakes": 0, "shattered": 0, "converged": 0, "shards": 0}

    for c in cards:
        c.fs = scan_frame(c)
    fakes_in_view = []
    for c in cards:
        if c.fake and c.fs is not None:
            p, _ = pose(c, c.fs + 4)
            ok, d = in_view(p, c.fs + 4, margin=1.0)
            if ok and 3.5 < d < 22:
                fakes_in_view.append((d, c))
    fakes_in_view.sort(key=lambda t: t[0])
    shatter_set = {c.idx for _, c in fakes_in_view[:MAX_SHATTER]}

    conv = []
    for c in cards:
        if not c.fake:
            p, _ = pose(c, 80)
            ok, d = in_view(p, 80, margin=1.6)
            if ok and 5.5 < d < 20:
                conv.append(c)
    conv.sort(key=lambda c: (pose(c, 80)[0] - HERO).length)
    conv = conv[:MAX_CONVERGE]
    conv_set = {c.idx for c in conv}
    n_conv = max(len(conv), 2)
    for rank, c in enumerate(conv):
        c.c1 = int(round(94 + 16 * rank / (n_conv - 1)))
        dist = (pose(c, 80)[0] - HERO).length
        c.c0 = max(78, c.c1 - int(round(16 + 10 * min(dist / 12, 1))))

    for c in cards:
        ob = bpy.data.objects.new("Card_%03d" % c.idx, card_me)
        c_cards.objects.link(ob)
        ob.material_slots[0].link = "OBJECT"
        ob.material_slots[0].material = m_storm
        set_props(ob, fake=c.fake, flicker=0, scan=0, crack=0, fade=0, variant=c.variant)
        cb = channelbag(ob)
        end_f = FRAMES + 5
        if c.idx in conv_set:
            end_f = c.c0
        p_end, r_end = pose(c, end_f)
        for i in range(3):
            keys(cb, "location", i, [(1, c.p0[i]), (end_f, p_end[i])], interp="LINEAR")
            keys(cb, "rotation_euler", i, [(1, c.r0[i]), (end_f, r_end[i])], interp="LINEAR")
        flick = [(1, 0.0)]
        if c.fake:
            stats["fakes"] += 1
            f = rng.randint(2, 9)
            stop = (c.fs if c.fs is not None else S2_END)
            while f < stop:
                flick.append((f, rng.uniform(0.35, 0.9)))
                f += rng.randint(1, 3)
                flick.append((f, 0.0))
                f += rng.randint(4, 13)
        if c.fake and c.fs is not None:
            fs = c.fs
            flick = [k for k in flick if k[0] < fs] + [(fs, 1.0)]
            keys(cb, '["crack"]', 0, [(fs, 0.0), (fs + 3, 1.0)], interp="LINEAR")
            fsh = fs + 4
            vis_keys(cb, [(1, True), (fsh, False)])
            if c.idx in shatter_set:
                stats["shattered"] += 1
                M = Matrix.Translation(pose(c, fsh)[0]) @ Euler(pose(c, fsh)[1]).to_matrix().to_4x4()
                R = Euler(pose(c, fsh)[1]).to_matrix()
                for j, src in enumerate(shard_src):
                    sh = bpy.data.objects.new("Shard_c%03d_%02d" % (c.idx, j), src.data)
                    c_shards.objects.link(sh)
                    sh.material_slots[0].link = "OBJECT"
                    sh.material_slots[0].material = m_storm
                    sh.material_slots[1].link = "OBJECT"
                    sh.material_slots[1].material = m_core
                    set_props(sh, fake=1, flicker=1, scan=0, crack=1, fade=0, variant=c.variant)
                    off = src.location.copy()
                    radial = off - impact_b
                    radial.y = 0
                    dist = radial.length
                    radial = radial.normalized() if dist > 1e-6 else Vector((1, 0, 0))
                    out_dir = (radial * rng.uniform(0.7, 1.0) + Vector((0, -rng.uniform(0.25, 0.9), 0))).normalized()
                    speed = 0.018 + 0.05 * math.exp(-dist / 0.35) + rng.uniform(0, 0.012)
                    v = c.v + R @ out_dir * speed
                    a = Vector((0, 0, -0.0055))
                    p0 = M @ off
                    scb = channelbag(sh)
                    ballistic(scb, "location", fsh, FRAMES + 8, p0, v, a)
                    r0 = pose(c, fsh)[1]
                    spin = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))).normalized() * rng.uniform(0.06, 0.2)
                    for i in range(3):
                        keys(scb, "rotation_euler", i, [(fsh, r0[i]), (FRAMES + 8, r0[i] + spin[i] * (FRAMES + 8 - fsh))], interp="LINEAR")
                    vis_keys(scb, [(1, False), (fsh, True)])
                    keys(scb, '["flicker"]', 0, [(fsh, 1.0), (fsh + 3, 0.6), (fsh + 14, 0.0)])
                    keys(scb, '["crack"]', 0, [(fsh, 1.0), (fsh + 10, 0.0)])
                    keys(scb, '["fade"]', 0, [(92, 0.0), (102, 1.0)])
                    stats["shards"] += 1
        elif c.fake:
            keys(cb, '["fade"]', 0, [(S2_END - 2, 0.0), (S2_END + 4, 1.0)])
        keys(cb, '["flicker"]', 0, flick, interp="CONSTANT")
        if not c.fake:
            sk = [(1, 0.0)]
            if c.fs is not None:
                sk += [(c.fs - 1, 0.0), (c.fs + 1, 1.0), (c.fs + 10, 0.38)]
            if c.idx in conv_set:
                stats["converged"] += 1
                base = 0.38 if c.fs is not None else 0.0
                sk += [(c.c0, max(base, 0.3)), (c.c1 - 2, 0.95)]
                p0, r0 = pose(c, c.c0)
                mid = p0.lerp(HERO, 0.55)
                side = (p0 - HERO)
                swirl = Vector((-side.z, 0, side.x)).normalized() * (0.18 * side.length) if side.length > 1e-3 else Vector()
                mid += swirl + Vector((0, 0, 0.1 * side.length))
                cm = (c.c0 + c.c1) // 2
                T = cm - c.c0
                for i in range(3):
                    fc = cb.fcurves.find("location", index=i)
                    kp = fc.keyframe_points
                    kp[-1].interpolation = "BEZIER"
                    kp[-1].handle_right_type = "FREE"
                    kp[-1].handle_left_type = "FREE"
                    kp[-1].handle_left = (c.c0 - T / 3, p0[i] - c.v[i] * T / 3)
                    kp[-1].handle_right = (c.c0 + T / 3, p0[i] + c.v[i] * T / 3)
                    kp.add(2)
                    kp[-2].co, kp[-1].co = (cm, mid[i]), (c.c1, HERO[i])
                    for k in (kp[-2], kp[-1]):
                        k.interpolation = "BEZIER"
                        k.handle_left_type = k.handle_right_type = "AUTO_CLAMPED"
                    fc.update()
                    # unwrap to the nearest front-on orientation
                    tgt = 2 * math.pi * round(r0[i] / (2 * math.pi))
                    fr_ = cb.fcurves.find("rotation_euler", index=i)
                    rk = fr_.keyframe_points
                    rk[-1].interpolation = "BEZIER"
                    rk.add(1)
                    rk[-1].co = (c.c1, tgt)
                    rk[-1].interpolation = "BEZIER"
                    fr_.update()
                keys(cb, '["fade"]', 0, [(c.c1 - 6, 0.0), (c.c1, 1.0)])
                vis_keys(cb, [(1, True), (c.c1 + 1, False)])
            else:
                keys(cb, '["fade"]', 0, [(78, 0.0), (91, 1.0)])
            keys(cb, '["scan"]', 0, sk)

    # sheen: a gradient light panel between camera and hero, seen only in reflections
    msh = bpy.data.materials.get("M_Sheen") or bpy.data.materials.new("M_Sheen")
    gs = Graph(msh)
    stc = gs.node("ShaderNodeTexCoord")
    ssep = gs.node("ShaderNodeSeparateXYZ")
    gs.put(ssep.inputs[0], stc.outputs["Object"])
    diag = gs.math("ADD", gs.math("MULTIPLY", ssep.outputs["Z"], 0.9), gs.math("MULTIPLY", ssep.outputs["X"], -0.35))
    ramp = gs.math("POWER", gs.math("MULTIPLY", gs.math("SUBTRACT", diag, 0.05), 1.6, clamp=True), 1.6)
    gs.output(gs.emission(gs.rgb("#E8EEFF"), gs.math("MULTIPLY", ramp, 3.2)))
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(v) for v in ((-1.6, 0, -1.0), (1.6, 0, -1.0), (1.6, 0, 1.0), (-1.6, 0, 1.0))])
    shm = bpy.data.meshes.get("HeroSheen") or bpy.data.meshes.new("HeroSheen")
    shm.clear_geometry()
    shm.materials.clear()
    shm.materials.append(msh)
    bm.to_mesh(shm)
    bm.free()
    sheen = common.new_mesh_object("HeroSheen", shm, c_hero)
    sheen.location = (0.0, 1.0, 0.0)
    ray_vis(sheen, camera=False, diffuse=False, glossy=True, transmission=False, shadow=False, scatter=False)

    # hero card
    hero = bpy.data.objects.new("HeroCard", card_me)
    c_hero.objects.link(hero)
    hero.material_slots[0].link = "OBJECT"
    hero.material_slots[0].material = m_hero
    set_props(hero, build=0, flash=0, print=0)
    hero.location = HERO
    hcb = channelbag(hero)
    keys(hcb, '["build"]', 0, [(93, 0.0), (108, 1.0)])
    keys(hcb, '["flash"]', 0, [(97, 0.0), (107, 1.0), (118, 0.0)])
    keys(hcb, '["print"]', 0, [(105, 0.0), (116, 1.0)])
    for i, (a0, a1) in enumerate(((math.radians(7), 0.0), (0.0, 0.0), (math.radians(-5), 0.0))):
        keys(hcb, "rotation_euler", i, [(95, a0), (115, a1)])
    keys(hcb, "location", 1, [(95, HERO.y + 0.25), (115, HERO.y)])
    vis_keys(hcb, [(1, False), (93, True)])

    scene.frame_set(FRAMES)
    return stats


if __name__ == "__main__":
    print("BUILD_SEQUENCE", build())
