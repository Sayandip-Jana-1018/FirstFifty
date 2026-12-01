"""Procedural "skeleton job card" faces (no words, no brands) as a packed mask atlas.

One Non-Color image, 1024 x 1920: three 1024 x 640 card faces stacked in v.
Channels are masks, coloured in the material:
  R = UI print (logo tile, title and subtitle bars, chips, text lines, divider)
  G = verified badge (disc + tick), lit teal when a real card is scanned
  B = action pill, lit teal on real cards / the hero card
"""
import numpy as np

W, H = 1024, 640
CW, CH = 1.6, 1.0
PX = CW / W


def _grid():
    xs = (np.arange(W) + 0.5) / W * CW - CW / 2
    ys = (np.arange(H) + 0.5) / H * CH - CH / 2
    return np.meshgrid(xs, ys)  # rows = v (bottom row first, Blender's convention)


X, Y = _grid()


def rbox(cx, cy, hw, hh, r):
    qx = np.abs(X - cx) - hw + r
    qy = np.abs(Y - cy) - hh + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def bar(x0, x1, cy, hh):
    return rbox((x0 + x1) / 2, cy, (x1 - x0) / 2, hh, hh)


def circle(cx, cy, r):
    return np.hypot(X - cx, Y - cy) - r


def seg(ax, ay, bx, by):
    px, py = X - ax, Y - ay
    dx, dy = bx - ax, by - ay
    t = np.clip((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(px - t * dx, py - t * dy)


def fill(d):
    return np.clip(0.5 - d / PX, 0, 1)


def stroke(d, w):
    return np.clip(0.5 - (np.abs(d) - w / 2) / PX, 0, 1)


VARIANTS = [
    dict(title=0.66, sub=0.40, chips=[(-0.70, -0.50), (-0.46, -0.24), (-0.20, -0.06)], lines=[1.30, 1.12, 0.86], glyph="ring"),
    dict(title=0.52, sub=0.46, chips=[(-0.70, -0.42), (-0.38, -0.16)], lines=[1.22, 1.30, 0.70], glyph="diamond"),
    dict(title=0.74, sub=0.30, chips=[(-0.70, -0.54), (-0.50, -0.30), (-0.26, -0.12), (-0.08, 0.10)], lines=[1.06, 1.26, 0.94], glyph="bars"),
]


def face(v):
    R = np.zeros((H, W), np.float32)
    G = np.zeros((H, W), np.float32)
    B = np.zeros((H, W), np.float32)
    # logo tile with an abstract glyph cut out of it
    tile = fill(rbox(-0.62, 0.30, 0.085, 0.085, 0.026))
    if v["glyph"] == "ring":
        cut = stroke(circle(-0.62, 0.30, 0.035), 0.016)
    elif v["glyph"] == "diamond":
        cut = fill(np.abs(X + 0.62) + np.abs(Y - 0.30) - 0.045)
    else:
        cut = np.maximum(fill(bar(-0.66, -0.58, 0.322, 0.010)), fill(bar(-0.66, -0.60, 0.278, 0.010)))
    R = np.maximum(R, tile * 0.55 * (1 - cut))
    R = np.maximum(R, fill(bar(-0.48, -0.48 + v["title"], 0.34, 0.03)) * 0.95)
    R = np.maximum(R, fill(bar(-0.48, -0.48 + v["sub"], 0.245, 0.018)) * 0.5)
    for x0, x1 in v["chips"]:
        R = np.maximum(R, stroke(bar(x0, x1, 0.07, 0.042), 0.007) * 0.65)
        R = np.maximum(R, fill(bar(x0 + 0.035, x1 - 0.035, 0.07, 0.009)) * 0.4)
    for i, ln in enumerate(v["lines"]):
        R = np.maximum(R, fill(bar(-0.70, -0.70 + ln, -0.08 - 0.075 * i, 0.012)) * 0.32)
    R = np.maximum(R, fill(bar(-0.70, 0.70, -0.325, 0.0025)) * 0.18)
    R = np.maximum(R, fill(circle(-0.67, -0.41, 0.017)) * 0.6)
    R = np.maximum(R, fill(bar(-0.62, -0.40, -0.41, 0.010)) * 0.3)
    # action pill
    pill = fill(bar(0.36, 0.70, -0.41, 0.046))
    B = np.maximum(B, pill)
    R = np.maximum(R, pill * 0.25)
    # verified badge: soft disc + tick
    G = np.maximum(G, fill(circle(0.62, 0.31, 0.062)) * 0.35)
    tick = np.minimum(seg(0.592, 0.312, 0.612, 0.288), seg(0.612, 0.288, 0.652, 0.338))
    G = np.maximum(G, np.clip(0.5 - (tick - 0.007) / PX, 0, 1))
    G = np.maximum(G, stroke(circle(0.62, 0.31, 0.062), 0.006))
    return R, G, B


def atlas():
    rows = [np.dstack(face(v) + (np.ones((H, W), np.float32),)) for v in VARIANTS]
    return np.concatenate(rows, axis=0)  # (3H, W, 4), bottom row first


def to_image(bpy, name="face_atlas", path=None):
    data = atlas()
    if bpy.data.images.get(name) is not None:
        bpy.data.images.remove(bpy.data.images[name])
    img = bpy.data.images.new(name, W, H * 3, alpha=True, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(data.astype(np.float32).ravel())
    img.update()
    if path:
        img.filepath_raw = path
        img.file_format = "PNG"
        img.save()
    img.pack()
    return img
