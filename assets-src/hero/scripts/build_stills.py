"""Build the `Stills` scene: the hero glass card (three-quarter view) and the envelope
with the letter peeking out, each framed by its own camera, transparent film.

Render with: blender -b --factory-startup hero.blend --python scripts/render_stills.py
"""
import importlib
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
import build_sequence as seq  # noqa: E402

importlib.reload(common)
importlib.reload(seq)


def letter_mask(w=1040, h=656):
    """Skeleton offer letter (no words): header bar, seal, text lines, signature stroke."""
    xs = (np.arange(w) + 0.5) / w * 1.3 - 0.65
    ys = (np.arange(h) + 0.5) / h * 0.82 - 0.41
    X, Y = np.meshgrid(xs, ys)
    px = 1.3 / w

    def bar(x0, x1, cy, hh):
        cx, hw = (x0 + x1) / 2, (x1 - x0) / 2
        qx = np.abs(X - cx) - hw + hh
        qy = np.abs(Y - cy)
        d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy - hh), 0) - hh
        return np.clip(0.5 - d / px, 0, 1)

    ink = np.zeros((h, w), np.float32)
    ink = np.maximum(ink, bar(-0.55, -0.12, 0.30, 0.022) * 0.9)
    ink = np.maximum(ink, bar(-0.55, -0.30, 0.235, 0.012) * 0.5)
    for i, ln in enumerate((1.0, 0.94, 1.02, 0.7, 0.98, 0.86, 0.5)):
        ink = np.maximum(ink, bar(-0.55, -0.55 + ln * 1.0, 0.12 - 0.058 * i, 0.009) * 0.38)
    t = np.linspace(0, 1, 400)
    sx, sy = -0.52 + 0.3 * t, -0.33 + 0.025 * np.sin(t * 14) * (1 - t)
    sig = np.zeros_like(ink)
    for x0, y0 in zip(sx, sy):
        sig = np.maximum(sig, np.clip(0.5 - (np.hypot(X - x0, Y - y0) - 0.004) / px, 0, 1))
    ink = np.maximum(ink, sig * 0.7)
    seal = np.clip(0.5 - (np.hypot(X - 0.47, Y - 0.27) - 0.055) / px, 0, 1)
    rgba = np.dstack([ink, seal, np.zeros_like(ink), np.ones_like(ink)]).astype(np.float32)
    name = "letter_mask"
    if bpy.data.images.get(name) is not None:
        bpy.data.images.remove(bpy.data.images[name])
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(rgba.ravel())
    img.update()
    img.pack()
    return img


def mat_letter():
    mat = bpy.data.materials.get("M_Letter") or bpy.data.materials.new("M_Letter")
    g = seq.Graph(mat)
    tc = g.node("ShaderNodeTexCoord")
    img = g.node("ShaderNodeTexImage", image=bpy.data.images["letter_mask"], interpolation="Linear", extension="EXTEND")
    g.put(img.inputs["Vector"], tc.outputs["UV"])
    sep = g.node("ShaderNodeSeparateColor")
    g.put(sep.inputs[0], img.outputs["Color"])
    front = g.math("LESS_THAN", g.obj_normal_y(), -0.5)
    paper = g.mixc(g.math("MULTIPLY", sep.outputs[0], front), g.rgb("#F2F5FA"), g.rgb("#5A6275"))
    col = g.mixc(g.math("MULTIPLY", sep.outputs[1], front), paper, g.signal())
    pr = g.node("ShaderNodeBsdfPrincipled")
    g.put(pr.inputs["Base Color"], col)
    pr.inputs["Roughness"].default_value = 0.6
    g.output(g.adds(pr.outputs[0], g.emission(g.signal(), g.math("MULTIPLY", sep.outputs[1], g.math("MULTIPLY", front, 0.8)))))
    return mat


def mat_frost():
    mat = bpy.data.materials.get("M_EnvelopeFrost") or bpy.data.materials.new("M_EnvelopeFrost")
    g = seq.Graph(mat)
    pr = g.node("ShaderNodeBsdfPrincipled")
    pr.inputs["Base Color"].default_value = (0.9, 0.93, 1.0, 1.0)
    pr.inputs["Roughness"].default_value = 0.22
    pr.inputs["IOR"].default_value = 1.45
    pr.inputs["Transmission Weight"].default_value = 1.0
    edge = g.edge_mask()
    rim = g.emission(g.rgb("#DDE6FF"), g.math("MULTIPLY", edge, 0.6))
    g.output(g.adds(pr.outputs[0], rim))
    return mat


def mat_seal():
    mat = bpy.data.materials.get("M_Seal") or bpy.data.materials.new("M_Seal")
    g = seq.Graph(mat)
    pr = g.node("ShaderNodeBsdfPrincipled")
    g.put(pr.inputs["Base Color"], g.signal())
    pr.inputs["Roughness"].default_value = 0.25
    g.output(g.adds(pr.outputs[0], g.emission(g.signal(), 1.2)))
    return mat


def camera(col, name, loc, target, lens):
    cd = bpy.data.cameras.get(name) or bpy.data.cameras.new(name)
    cd.lens = lens
    cd.sensor_fit = "HORIZONTAL"
    cd.sensor_width = 36
    ob = bpy.data.objects.new(name, cd)
    col.objects.link(ob)
    ob.location = loc
    seq.look_at(ob, target)
    return ob


def build():
    scene = common.ensure_scene("Stills")
    seq.setup_render(scene)
    scene.render.film_transparent = True
    # Glass stays opaque in alpha (it refracts the dark world): emission on a see-through
    # pixel cannot survive straight-alpha PNG/AVIF, and the print must stay crisp.
    scene.cycles.film_transparent_glass = False
    scene.render.use_motion_blur = False
    scene.render.image_settings.color_mode = "RGBA"
    scene.world = bpy.data.worlds["W_Ink"]
    col = common.ensure_collection("Stills_All", scene)
    letter_mask()

    # Card: hero material, settled state (print on, no flash), three-quarter view, at x = 0
    card = bpy.data.objects.new("Still_Card", bpy.data.meshes["Card"])
    col.objects.link(card)
    card.material_slots[0].link = "OBJECT"
    card.material_slots[0].material = bpy.data.materials["M_HeroCard"]
    seq.set_props(card, build=1, flash=0, print=1)
    card.rotation_euler = (math.radians(-9), math.radians(4), math.radians(-30))

    # Envelope at x = 10 (out of the card camera's view): open flap, letter half out
    env = bpy.data.objects.new("Still_Envelope", bpy.data.meshes["Envelope"])
    col.objects.link(env)
    flap = bpy.data.objects.new("Still_Flap", bpy.data.meshes["Flap"])
    col.objects.link(flap)
    letter = bpy.data.objects.new("Still_Letter", bpy.data.meshes["Letter"])
    col.objects.link(letter)
    frost, paper, seal = mat_frost(), mat_letter(), mat_seal()
    for ob, mats in ((env, [frost]), (flap, [frost, seal]), (letter, [paper])):
        for i, m in enumerate(mats):
            ob.material_slots[i].link = "OBJECT"
            ob.material_slots[i].material = m
    flap.parent = env
    flap.location = (0, 0, 0.45)
    flap.rotation_euler = (math.radians(-192), 0, 0)  # open past vertical, resting behind the letter
    letter.parent = env
    letter.location = (0, 0, 0.34)
    env.location = (10, 0, -0.12)
    env.rotation_euler = (math.radians(-8), math.radians(3), math.radians(-24))

    # Lights: crisp strips for edges, soft key, rim from behind; mirrored per subject
    for x0 in (0.0, 10.0):
        seq.area_light(col, "S_Key_%d" % x0, (x0 - 2.4, -3.0, 2.6), (x0, 0, 0), 2.0, 220, (0.92, 0.95, 1.0))
        seq.area_light(col, "S_StripTop_%d" % x0, (x0 + 0.4, -1.6, 2.2), (x0, 0, 0), 0.12, 160, (1, 1, 1), size_y=4.0)
        seq.area_light(col, "S_RimL_%d" % x0, (x0 - 2.2, 2.4, 0.6), (x0, 0, 0), 0.2, 500, (0.85, 0.9, 1.0), size_y=3.0)
        seq.area_light(col, "S_RimR_%d" % x0, (x0 + 2.3, 2.0, -0.3), (x0, 0, 0), 0.2, 420, (0.85, 0.9, 1.0), size_y=3.0)
        seq.area_light(col, "S_Under_%d" % x0, (x0, -0.6, -1.6), (x0, 0, 0), 2.0, 60, size_y=0.5, signal=True)
    # Background glow plane behind each subject so the glass has something to refract
    for x0 in (0.0, 10.0):
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(v) for v in ((-4, 0, -2.5), (4, 0, -2.5), (4, 0, 2.5), (-4, 0, 2.5))])
        me = bpy.data.meshes.get("StillGlow_%d" % x0) or bpy.data.meshes.new("StillGlow_%d" % x0)
        me.clear_geometry()
        me.materials.clear()
        me.materials.append(bpy.data.materials["M_GlowBG"])
        bm.to_mesh(me)
        bm.free()
        gl = common.new_mesh_object("StillGlow_%d" % x0, me, col)
        gl.location = (x0, 3.5, 0)
        gl.scale = (0.3, 1, 0.3)
        seq.ray_vis(gl, camera=False, diffuse=False, shadow=False)

    camera(col, "Cam_StillCard", (0.0, -5.6, 0.55), (0, 0, 0), 85)
    camera(col, "Cam_StillEnvelope", (10.0, -5.4, 0.9), (10.0, 0, 0.12), 85)
    scene.camera = bpy.data.objects["Cam_StillCard"]
    return {"ok": True}


if __name__ == "__main__":
    print("BUILD_STILLS", build())
