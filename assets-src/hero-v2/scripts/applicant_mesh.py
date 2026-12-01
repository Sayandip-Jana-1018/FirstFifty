"""The Applicant: procedural geometry (Blender 5.3, bmesh + mathutils). All ours, no imports of art.

Built in glTF space (metres, +Y up, facing +Z, origin at the feet); `build()` returns a bmesh in that
space and the caller rotates it into Blender space (v1 common.bmesh_to_mesh does that).

Per corner attributes (UV layers, exported as TEXCOORD_0 / TEXCOORD_1):
  UVMap  (UV0): display surfaces (visor face, phone screen) span exactly 0-1 over their own panel,
                v growing upwards; shells get a front planar projection u = 0.5 + x/0.8, v = y/1.7.
  PartID (UV1): x = part id (0 body, 1 head, 2 left arm, 3 right arm, 4 phone, 5 visor),
                y = 1 on display surfaces (visor face, phone screen), else 0.
The character's left is +X (it faces +Z). The right hand (-X) holds the phone.
"""
import math

import bmesh
from mathutils import Matrix, Quaternion, Vector

HEIGHT = 1.70
BODY, HEAD, ARM_L, ARM_R, PHONE, VISOR = range(6)
PART_NAMES = ["body", "head", "armL", "armR", "phone", "visor"]

# Proportions (designer-toy, ~2.4 heads tall)
TORSO_C, TORSO_HH, TORSO_R, TORSO_TAPER, TORSO_N = 0.615, 0.355, 0.25, 0.09, 2.6
HEAD_C, HEAD_A, HEAD_B, HEAD_CZ, HEAD_N = Vector((0.0, 1.355, 0.0)), 0.345, 0.345, 0.305, 2.5
VISOR_CY, VISOR_W, VISOR_H, VISOR_R = 1.325, 0.48, 0.31, 0.105
VISOR_FACE = 0.955          # display face = outline scaled by this; UV0 0-1 spans the display face
VISOR_LIFT, VISOR_SINK = 0.016, -0.006
LEG_X, LEG_TOP, LEG_BOT, LEG_R0, LEG_R1 = 0.108, 0.34, 0.088, 0.074, 0.088
ARM_R0, ARM_R1 = 0.068, 0.082
PHONE_SCALE = 1.5  # 1.5x life size so it reads in the crowd (orchestrator, 1 Dec 2026)
PHONE_W, PHONE_H, PHONE_T, PHONE_CR, PHONE_BEZEL = (v * PHONE_SCALE for v in (0.105, 0.195, 0.018, 0.024, 0.008))

PIVOTS = {
    "root": Vector((0.0, 0.0, 0.0)),
    "neck": Vector((0.0, 1.0, 0.0)),
    "shoulderL": Vector((0.232, 0.845, 0.0)),
    "shoulderR": Vector((-0.232, 0.845, 0.0)),
}
ARM_L_END = PIVOTS["shoulderL"] + Vector((0.075, -0.345, 0.0))        # hangs, slightly outwards
ARM_R_END = PIVOTS["shoulderR"] + Vector((0.07, -0.215, 0.285))       # forearm forward, phone at chest
PIVOTS["wristR"] = ARM_R_END.copy()

# Phone frame at rest: `up` = bottom-to-top of the phone, `n` = screen normal (towards the face).
_PH_UP = Vector((0.0, math.sin(math.radians(38)), math.cos(math.radians(38))))
_PH_N = Vector((0.0, math.cos(math.radians(38)), -math.sin(math.radians(38))))
_YAW = Matrix.Rotation(math.radians(-16), 3, "Y")                    # turn the screen towards the body
PHONE_UP, PHONE_N = (_YAW @ _PH_UP).normalized(), (_YAW @ _PH_N).normalized()
PHONE_C = ARM_R_END + PHONE_N * (ARM_R1 * 0.55 + PHONE_T / 2) + PHONE_UP * 0.085  # hand grips the lower half

LOD = {
    0: dict(head=(20, 11), torso=(16, 9), leg=(8, 6), arm=(8, 7), visor=(5, (VISOR_FACE, 0.5)), phone=3),
    1: dict(head=(12, 7), torso=(10, 6), leg=(6, 4), arm=(6, 5), visor=(2, (VISOR_FACE,)), phone=1),
    # Blender-only render variant for close-ups (same shape and attributes, finer tessellation; never exported)
    "hi": dict(head=(56, 30), torso=(40, 22), leg=(20, 12), arm=(20, 13), visor=(12, (VISOR_FACE, 0.8, 0.6, 0.4, 0.2)),
               phone=6),
}


def spow(c, e):
    return math.copysign(abs(c) ** e, c)


def shell_uv(co):
    return (min(max(0.5 + co.x / 0.8, 0.0), 1.0), min(max(co.y / HEIGHT, 0.0), 1.0))


class Builder:
    def __init__(self):
        self.bm = bmesh.new()
        self.uv0 = self.bm.loops.layers.uv.new("UVMap")
        self.uv1 = self.bm.loops.layers.uv.new("PartID")
        self.part = {}

    def vert(self, co, part):
        v = self.bm.verts.new(co)
        self.part[v] = part
        return v

    def face(self, verts, part, mask=0.0, uvfn=None, smooth=True):
        f = self.bm.faces.new(verts)
        f.smooth = smooth
        for lp in f.loops:
            lp[self.uv0].uv = uvfn(lp.vert.co) if uvfn else shell_uv(lp.vert.co)
            lp[self.uv1].uv = (float(part), mask)
        return f

    def revolve(self, profile, around, origin, axis, ref, part, sx=1.0, sz=1.0, le=1.0, phase=0.0):
        """Surface of revolution: profile = [(t, r), ...], first and last r == 0 (poles)."""
        axis = axis.normalized()
        ref = (ref - axis * ref.dot(axis)).normalized()
        side = axis.cross(ref)
        rings = []
        for t, r in profile[1:-1]:
            ring = []
            for j in range(around):
                a = phase + 2 * math.pi * j / around
                p = origin + axis * t + ref * (sx * r * spow(math.cos(a), le)) + side * (sz * r * spow(math.sin(a), le))
                ring.append(self.vert(p, part))
            rings.append(ring)
        p0 = self.vert(origin + axis * profile[0][0], part)
        p1 = self.vert(origin + axis * profile[-1][0], part)
        for j in range(around):
            k = (j + 1) % around
            self.face((p0, rings[0][k], rings[0][j]), part)
            self.face((p1, rings[-1][j], rings[-1][k]), part)
            for i in range(len(rings) - 1):
                a, b = rings[i], rings[i + 1]
                self.face((a[j], a[k], b[k], b[j]), part)


def capsule_profile(length, r0, r1, lat):
    """Tapered capsule along t in [-r0, length + r1]; `lat` bands (poles included)."""
    n = lat - 1
    a, b = (n + 1) // 2, n - (n + 1) // 2
    prof = [(-r0, 0.0)]
    for i in range(1, a + 1):
        th = -math.pi / 2 + math.pi / 2 * i / a
        prof.append((r0 * math.sin(th), r0 * math.cos(th)))
    for i in range(b):
        th = math.pi / 2 * i / b
        prof.append((length + r1 * math.sin(th), r1 * math.cos(th)))
    prof.append((length + r1, 0.0))
    return prof


def super_profile(cy, hh, r, n, lat, taper=0.0):
    """Superellipse side profile (bottom pole to top pole) for the torso and the head."""
    e = 2.0 / n
    prof = []
    for i in range(lat + 1):
        th = -math.pi / 2 + math.pi * i / lat
        t = cy + hh * spow(math.sin(th), e)
        rr = r * abs(math.cos(th)) ** e if 0 < i < lat else 0.0
        rr *= 1.0 - taper * (t - cy) / hh
        prof.append((t, rr))
    return prof


def head_surface_z(x, y):
    """Front surface of the head (z > 0) at (x, y), and its outward normal."""
    n = HEAD_N
    qx, qy = abs(x / HEAD_A) ** n, abs((y - HEAD_C.y) / HEAD_B) ** n
    rest = max(1.0 - qx - qy, 1e-6)
    z = HEAD_CZ * rest ** (1.0 / n)
    g = Vector((n / HEAD_A * spow(x / HEAD_A, n - 1), n / HEAD_B * spow((y - HEAD_C.y) / HEAD_B, n - 1),
                n / HEAD_CZ * (z / HEAD_CZ) ** (n - 1)))
    return z, g.normalized()


def rounded_rect(w, h, r, seg):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0.0), (-w / 2 + r, h / 2 - r, 0.5 * math.pi),
                       (-w / 2 + r, -h / 2 + r, math.pi), (w / 2 - r, -h / 2 + r, 1.5 * math.pi)):
        for i in range(seg + 1):
            a = a0 + 0.5 * math.pi * i / seg
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def build_visor(B, seg, face_rings):
    outline = rounded_rect(VISOR_W, VISOR_H, VISOR_R, seg)
    fw, fh = VISOR_W * VISOR_FACE, VISOR_H * VISOR_FACE

    def on_head(x, y, lift):  # lift along +Z only, so (x, y) and the UVs stay exact
        return Vector((x, y, head_surface_z(x, y)[0] + lift))

    def face_uv(co):
        return (min(max(co.x / fw + 0.5, 0.0), 1.0), min(max((co.y - VISOR_CY) / fh + 0.5, 0.0), 1.0))

    def ring(scale, lift):
        return [B.vert(on_head(x * scale, VISOR_CY + y * scale, lift), VISOR) for x, y in outline]

    sink = ring(1.0, VISOR_SINK)
    rings = [ring(s, VISOR_LIFT) for s in face_rings]
    centre = B.vert(on_head(0.0, VISOR_CY, VISOR_LIFT), VISOR)
    n = len(outline)
    for j in range(n):
        k = (j + 1) % n
        B.face((sink[j], sink[k], rings[0][k], rings[0][j]), VISOR, 0.0, face_uv)          # lip (glass rim)
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            B.face((a[j], a[k], b[k], b[j]), VISOR, 1.0, face_uv)
        B.face((rings[-1][j], rings[-1][k], centre), VISOR, 1.0, face_uv)


def build_phone(B, seg):
    up, nrm = PHONE_UP, PHONE_N
    right = up.cross(nrm).normalized()  # screen-space +u
    outline = rounded_rect(PHONE_W, PHONE_H, PHONE_CR, seg)
    bez = PHONE_BEZEL
    inner = rounded_rect(PHONE_W - 2 * bez, PHONE_H - 2 * bez, PHONE_CR - bez * 0.8, seg)
    sw, sh = PHONE_W - 2 * bez, PHONE_H - 2 * bez

    def P(x, y, z):
        return PHONE_C + right * x + up * y + nrm * z

    def screen_uv(co):
        d = co - PHONE_C
        return (min(max(d.dot(right) / sw + 0.5, 0.0), 1.0), min(max(d.dot(up) / sh + 0.5, 0.0), 1.0))

    front = [B.vert(P(x, y, PHONE_T / 2), PHONE) for x, y in outline]
    back = [B.vert(P(x, y, -PHONE_T / 2), PHONE) for x, y in outline]
    n = len(outline)
    for j in range(n):
        k = (j + 1) % n
        B.face((back[j], back[k], front[k], front[j]), PHONE)
    B.face(list(reversed(back)), PHONE)
    if seg >= 2:
        scr = [B.vert(P(x, y, PHONE_T / 2 + 0.0006), PHONE) for x, y in inner]
        for j in range(n):
            k = (j + 1) % n
            B.face((front[j], front[k], scr[k], scr[j]), PHONE)
        B.face(scr, PHONE, 1.0, screen_uv, smooth=False)
    else:
        B.face(front, PHONE, 1.0, screen_uv, smooth=False)


def build(lod=0, pose=None):
    """Return (bmesh in glTF space, per-part triangle counts)."""
    L = LOD[lod]
    B = Builder()
    X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
    # body: bean torso + two stub legs with flat soles
    B.revolve(super_profile(0.0, TORSO_HH, TORSO_R, TORSO_N, L["torso"][1], TORSO_TAPER), L["torso"][0],
              Vector((0, TORSO_C, 0)), Y, X, BODY, sx=1.0, sz=0.86, le=1.0)
    for sx in (-1, 1):
        top = Vector((sx * LEG_X, LEG_TOP, 0.0))
        bot = Vector((sx * LEG_X, LEG_BOT, 0.018))
        B.revolve(capsule_profile((bot - top).length, LEG_R0, LEG_R1, L["leg"][1]), L["leg"][0], top,
                  bot - top, Z, BODY, sx=1.0, sz=1.12)
    # head (superellipsoid) + visor
    B.revolve(super_profile(0.0, HEAD_B, 1.0, HEAD_N, L["head"][1]), L["head"][0], HEAD_C, Y, X, HEAD,
              sx=HEAD_A, sz=HEAD_CZ, le=2.0 / HEAD_N)
    build_visor(B, L["visor"][0], L["visor"][1])
    # arms
    for part, sh, end in ((ARM_L, PIVOTS["shoulderL"], ARM_L_END), (ARM_R, PIVOTS["shoulderR"], ARM_R_END)):
        d = end - sh
        B.revolve(capsule_profile(d.length, ARM_R0, ARM_R1, L["arm"][1]), L["arm"][0], sh, d, Z, part)
    build_phone(B, L["phone"])
    # flat soles: nothing below the ground
    for v in B.bm.verts:
        if v.co.y < 0.0:
            v.co.y = 0.0
    bmesh.ops.triangulate(B.bm, faces=B.bm.faces[:])
    tris = [0] * 6
    for f in B.bm.faces:
        tris[int(round(f.loops[0][B.uv1].uv.x))] += 1
    if pose:
        apply_pose(B, pose)
    return B.bm, tris


# ---------------------------------------------------------------- poses (mirrored by the web vertex shader)
def q_euler(x=0.0, y=0.0, z=0.0):
    from mathutils import Euler
    return Euler((math.radians(x), math.radians(y), math.radians(z)), "XYZ").to_quaternion()


def _frame(n, up):
    r = up.cross(n).normalized()
    return Matrix((r, up, n)).transposed()


def _cheer_arm_r():
    d0 = (ARM_R_END - PIVOTS["shoulderR"]).normalized()
    dT = Vector((-0.62, 0.76, 0.18)).normalized()
    q_arm = d0.rotation_difference(dT)
    # wrist: the raised phone shows its screen to the front (+Z), top up
    want = _frame(Vector((0.05, 0.25, 1.0)).normalized(), Vector((0.0, 1.0, -0.25)).normalized())
    have = _frame(PHONE_N, PHONE_UP)
    q_total = (want @ have.inverted()).to_quaternion()
    q_wrist = q_arm.inverted() @ q_total
    return q_arm, q_wrist


def _phone_up(q_head, q_arm):
    """Wrist rotation that aims the raised phone's screen at the (nodding) visor."""
    vc = Vector((0.0, VISOR_CY, head_surface_z(0.0, VISOR_CY)[0]))
    vc = q_head @ (vc - PIVOTS["neck"]) + PIVOTS["neck"]
    pc = q_arm @ (PHONE_C - PIVOTS["shoulderR"]) + PIVOTS["shoulderR"]
    d = (vc - pc).normalized()
    return PHONE_N.rotation_difference(q_arm.inverted() @ d)


def poses():
    qa, qw = _cheer_arm_r()
    I = Quaternion()
    qh_up, qa_up = q_euler(x=12), q_euler(x=-34)
    return {
        "rest": dict(head=I, armL=I, armR=I, phone=I, root=I, lift=0.0, squash=1.0),
        "refresh": dict(head=q_euler(x=16), armL=I, armR=q_euler(x=-8), phone=I, root=I, lift=0.0, squash=1.0),
        "slump": dict(head=q_euler(x=26, z=-5), armL=q_euler(z=-6, x=-6), armR=q_euler(x=10), phone=I,
                      root=q_euler(x=5), lift=0.0, squash=0.95),
        "flinch": dict(head=q_euler(x=-10), armL=q_euler(z=28, x=-14), armR=q_euler(x=-18, z=-10), phone=I,
                       root=q_euler(x=-6), lift=0.0, squash=0.97),
        "cheer": dict(head=q_euler(x=-12), armL=q_euler(z=148, x=-8), armR=qa, phone=qw, root=I, lift=0.0,
                      squash=1.03),
        "phoneUp": dict(head=qh_up, armL=q_euler(z=-4, x=-10), armR=qa_up, phone=_phone_up(qh_up, qa_up), root=I,
                        lift=0.0, squash=0.99),
    }


def pose_point(p, part, P):
    v = p.copy()
    if part == PHONE:
        v = P["phone"] @ (v - PIVOTS["wristR"]) + PIVOTS["wristR"]
    if part in (ARM_R, PHONE):
        v = P["armR"] @ (v - PIVOTS["shoulderR"]) + PIVOTS["shoulderR"]
    if part == ARM_L:
        v = P["armL"] @ (v - PIVOTS["shoulderL"]) + PIVOTS["shoulderL"]
    if part in (HEAD, VISOR):
        v = P["head"] @ (v - PIVOTS["neck"]) + PIVOTS["neck"]
    s = P["squash"]
    v = Vector((v.x / math.sqrt(s), v.y * s, v.z / math.sqrt(s)))
    v = P["root"] @ v
    v.y += P["lift"]
    return v


def apply_pose(B, P):
    for v in B.bm.verts:
        v.co = pose_point(v.co, B.part[v], P)
