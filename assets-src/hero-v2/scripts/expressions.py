"""The Applicant's expression atlas, drawn procedurally (numpy signed distance fields, our own code).

1024 x 512 RGBA, transparent, 4 columns x 2 rows of 256 px cells, read left to right, top to bottom:
  row 0: anxious, refreshing, slumped, shocked     row 1: wonder, joy, star-eyes, cheering
Each cell maps onto the visor's display face (UV0 0-1), so glyphs are drawn in face metres
(0.4584 x 0.2961 m) and look right on the model although the cell is square.
Straight (unpremultiplied) alpha: a white emissive core with a soft halo, plus a few coloured accents.

    "$BL" -b --factory-startup --python assets-src/hero-v2/scripts/expressions.py   (writes export/expressions.png)
"""
import math
import os

import numpy as np

NAMES = ["anxious", "refreshing", "slumped", "shocked", "wonder", "joy", "star-eyes", "cheering"]
COLS, ROWS, CELL, SS = 4, 2, 256, 2
FW, FH, FR = 0.48 * 0.955, 0.31 * 0.955, 0.105 * 0.955
N = CELL * SS
X, Y = np.meshgrid(((np.arange(N) + 0.5) / N - 0.5) * FW, (0.5 - (np.arange(N) + 0.5) / N) * FH)  # rows top-first
PX = max(FW, FH) / N

CORE = (0.97, 0.985, 1.0)
SWEAT, BLUSH, GOLD, TONGUE, TEAL = (0.55, 0.86, 1.0), (1.0, 0.56, 0.74), (1.0, 0.85, 0.40), (1.0, 0.47, 0.62), (0.23, 0.91, 0.77)
EX, EY, MY, BY, SW = 0.098, 0.012, -0.072, 0.088, 0.0115


# ------------------------------------------------------------------ signed distance helpers (metres)
def circle(cx, cy, r):
    return np.hypot(X - cx, Y - cy) - r


def ellipse(cx, cy, rx, ry):
    return (np.hypot((X - cx) / rx, (Y - cy) / ry) - 1.0) * min(rx, ry)


def seg(ax, ay, bx, by):
    px, py, dx, dy = X - ax, Y - ay, bx - ax, by - ay
    h = np.clip((px * dx + py * dy) / (dx * dx + dy * dy), 0.0, 1.0)
    return np.hypot(px - dx * h, py - dy * h)


def polyline(pts, hw):
    d = np.full(X.shape, 1e9)
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        d = np.minimum(d, seg(ax, ay, bx, by))
    return d - hw


def arc(cx, cy, r, a0, a1, hw):
    """Stroke along the arc from angle a0 to a1 (degrees, counter-clockwise)."""
    a0, a1 = math.radians(a0), math.radians(a1)
    ang = np.mod(np.arctan2(Y - cy, X - cx) - a0, 2 * math.pi)
    on = ang <= (a1 - a0)
    d_arc = np.abs(np.hypot(X - cx, Y - cy) - r)
    e0 = np.hypot(X - (cx + r * math.cos(a0)), Y - (cy + r * math.sin(a0)))
    e1 = np.hypot(X - (cx + r * math.cos(a1)), Y - (cy + r * math.sin(a1)))
    t = np.where(on, ang / max(a1 - a0, 1e-6), np.where(e0 < e1, 0.0, 1.0))  # position along the arc, 0-1
    return np.where(on, d_arc, np.minimum(e0, e1)) - hw, t


def polygon(pts):
    d = np.full(X.shape, 1e9)
    inside = np.zeros(X.shape, bool)
    for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
        d = np.minimum(d, seg(ax, ay, bx, by))
        cond = ((ay > Y) != (by > Y)) & (X < (bx - ax) * (Y - ay) / ((by - ay) or 1e-12) + ax)
        inside ^= cond
    return np.where(inside, -d, d)


def star(cx, cy, R, r, points=5, rot=90.0):
    pts = []
    for i in range(points * 2):
        a = math.radians(rot) + math.pi * i / points
        rr = R if i % 2 == 0 else r
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return polygon(pts)


def sparkle(cx, cy, R):
    return star(cx, cy, R, R * 0.28, points=4, rot=90.0)


def rbox(cx, cy, hw, hh, r):
    qx, qy = np.abs(X - cx) - hw + r, np.abs(Y - cy) - hh + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def smin(a, b, k=0.006):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)


# ------------------------------------------------------------------ the eight faces: lists of (sdf, colour, alpha)
def face(i):
    L = []
    both = (-1, 1)
    if i == 0:  # anxious: worried brows, tall eyes, wobbly mouth, a sweat drop
        for s in both:
            L.append((ellipse(s * EX, EY - 0.004, 0.025, 0.036), CORE, 1.0))
            L.append((polyline([(s * 0.132, BY - 0.012), (s * 0.07, BY + 0.016)], SW * 0.85), CORE, 1.0))
        xs = np.linspace(-0.046, 0.046, 25)
        L.append((polyline([(x, MY + 0.008 * math.sin(x / 0.046 * 2.5 * math.pi)) for x in xs], SW * 0.8), CORE, 1.0))
        drop = smin(circle(0.178, 0.036, 0.019), polygon([(0.178, 0.086), (0.1615, 0.042), (0.1945, 0.042)]))
        L.append((drop, SWEAT, 1.0))
    elif i == 1:  # refreshing: eyes looking down at the phone, a tiny spinner
        for s in both:
            L.append((np.maximum(ellipse(s * EX, EY - 0.008, 0.027, 0.03), Y - (EY - 0.004)), CORE, 1.0))
            L.append((polyline([(s * 0.062, EY + 0.006), (s * 0.134, EY + 0.006)], SW * 0.8), CORE, 1.0))
        d, t = arc(0.0, MY - 0.004, 0.026, -170.0, 110.0, SW * 0.9)
        L.append((d, CORE, 0.25 + 0.75 * np.clip(t, 0, 1) ** 0.8))
        L.append((circle(0.026 * math.cos(math.radians(110)), MY - 0.004 + 0.026 * math.sin(math.radians(110)), SW * 1.2), CORE, 1.0))
    elif i == 2:  # slumped: heavy lids, sad brows, a frown
        for s in both:
            L.append((np.maximum(ellipse(s * EX, EY - 0.004, 0.029, 0.022), Y - (EY - 0.004)), CORE, 1.0))
            L.append((polyline([(s * 0.064, EY - 0.0), (s * 0.134, EY - 0.014)], SW * 0.8), CORE, 1.0))
            L.append((polyline([(s * 0.068, BY - 0.004), (s * 0.132, BY - 0.022)], SW * 0.8), CORE, 0.85))
        L.append((arc(0.0, MY - 0.036, 0.036, 40.0, 140.0, SW * 0.85)[0], CORE, 1.0))
    elif i == 3:  # shocked: ring eyes, tiny pupils, raised brows, an "O" mouth
        for s in both:
            L.append((np.abs(circle(s * EX, EY + 0.004, 0.034)) - SW * 0.85, CORE, 1.0))
            L.append((circle(s * EX, EY + 0.004, 0.011), CORE, 1.0))
            L.append((arc(s * EX, 0.058, 0.045, 62.0, 118.0, SW * 0.8)[0], CORE, 1.0))
            L.append((polyline([(s * 0.168, 0.078), (s * 0.19, 0.1)], SW * 0.7), CORE, 0.9))
        L.append((np.abs(ellipse(0.0, MY - 0.004, 0.02, 0.028)) - SW * 0.8, CORE, 1.0))
    elif i == 4:  # wonder: big shiny eyes, small "o", sparkles
        for s in both:
            eye = np.maximum(circle(s * EX, EY, 0.04), -circle(s * EX + 0.013, EY + 0.015, 0.012))
            eye = np.maximum(eye, -circle(s * EX - 0.013, EY - 0.016, 0.0055))
            L.append((eye, CORE, 1.0))
        L.append((ellipse(0.0, MY, 0.013, 0.016), CORE, 1.0))
        L.append((sparkle(0.176, 0.076, 0.024), GOLD, 1.0))
        L.append((sparkle(-0.178, -0.058, 0.016), CORE, 1.0))
        L.append((sparkle(0.158, -0.07, 0.011), CORE, 0.9))
    elif i == 5:  # joy: happy closed eyes, open smile, blush
        for s in both:
            L.append((arc(s * EX, EY - 0.018, 0.03, 22.0, 158.0, SW)[0], CORE, 1.0))
            L.append((ellipse(s * 0.158, -0.04, 0.026, 0.012), BLUSH, 0.8))
        mouth = np.maximum(circle(0.0, MY + 0.022, 0.046), Y - (MY + 0.022))
        L.append((mouth, CORE, 1.0))
        L.append((np.maximum(mouth + 0.004, circle(0.0, MY - 0.03, 0.025)), TONGUE, 1.0))
    elif i == 6:  # star-eyes
        for s in both:
            L.append((star(s * EX, EY + 0.002, 0.048, 0.02), GOLD, 1.0))
            L.append((star(s * EX, EY + 0.002, 0.022, 0.009), CORE, 1.0))
        mouth = np.maximum(circle(0.0, MY + 0.02, 0.042), Y - (MY + 0.02))
        L.append((mouth, CORE, 1.0))
        L.append((np.maximum(mouth + 0.004, circle(0.0, MY - 0.026, 0.022)), TONGUE, 1.0))
        L.append((sparkle(0.182, 0.088, 0.017), CORE, 1.0))
        L.append((sparkle(-0.186, 0.082, 0.012), GOLD, 1.0))
        L.append((sparkle(0.175, -0.07, 0.011), GOLD, 0.9))
    elif i == 7:  # cheering: squeezed > < eyes, big open mouth, confetti
        for s in both:
            L.append((polyline([(s * 0.13, EY + 0.032), (s * 0.078, EY), (s * 0.13, EY - 0.032)], SW), CORE, 1.0))
        mouth = np.maximum(ellipse(0.0, MY + 0.028, 0.058, 0.058), Y - (MY + 0.028))
        L.append((mouth, CORE, 1.0))
        L.append((np.maximum(mouth + 0.004, circle(0.0, MY - 0.034, 0.03)), TONGUE, 1.0))
        for (cx, cy, c) in ((0.172, 0.062, TEAL), (0.192, -0.02, GOLD), (-0.18, 0.068, BLUSH), (-0.178, -0.032, TEAL)):
            L.append((circle(cx, cy, 0.0075), c, 1.0))
        L.append((sparkle(0.152, 0.104, 0.014), CORE, 1.0))
        L.append((sparkle(-0.15, 0.104, 0.011), GOLD, 1.0))
    return L


def render_cell(i):
    """Premultiplied 'over' compositing: halos first, then cores. Returns straight RGBA (N x N x 4)."""
    rgb = np.zeros(X.shape + (3,))
    a = np.zeros(X.shape)
    layers = face(i)
    for d, col, alpha in layers:  # halo
        g = 0.42 * np.exp(-np.maximum(d, 0.0) / 0.011) * np.clip(alpha, 0, 1)
        g = np.where(d < 0, 0.42 * np.clip(alpha, 0, 1), g)
        rgb = np.array(col) * g[..., None] + rgb * (1 - g[..., None])
        a = g + a * (1 - g)
    for d, col, alpha in layers:  # core
        c = np.clip(0.5 - d / PX, 0.0, 1.0) * alpha
        rgb = np.array(col) * c[..., None] + rgb * (1 - c[..., None])
        a = c + a * (1 - c)
    # keep everything inside the display face's rounded rectangle, fading to zero at its border
    win = np.clip((-rbox(0.0, 0.0, FW / 2, FH / 2, FR) - 0.002) / 0.008, 0.0, 1.0)
    rgb *= win[..., None]
    a *= win
    pre = np.concatenate([rgb, a[..., None]], axis=-1)
    pre = pre.reshape(CELL, SS, CELL, SS, 4).mean(axis=(1, 3))  # 2x2 supersampling
    out = pre.copy()
    nz = out[..., 3] > 1e-6
    out[..., :3][nz] = pre[..., :3][nz] / pre[..., 3][nz][..., None]
    out[..., :3][~nz] = 0.0
    return np.clip(out, 0.0, 1.0)


def draw():
    atlas = np.zeros((ROWS * CELL, COLS * CELL, 4))
    for i in range(len(NAMES)):
        r, c = divmod(i, COLS)
        atlas[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = render_cell(i)
    return atlas  # rows top-first


def save(path, name="AP_Expressions"):
    import bpy
    atlas = draw()
    img = bpy.data.images.get(name)
    if img is not None:
        bpy.data.images.remove(img)
    img = bpy.data.images.new(name, COLS * CELL, ROWS * CELL, alpha=True)
    img.colorspace_settings.name = "sRGB"  # before writing pixels (v1 gotcha)
    img.alpha_mode = "STRAIGHT"
    img.pixels.foreach_set(np.flipud(atlas).astype(np.float32).ravel())  # Blender rows are bottom-first
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    img.pack()
    return img


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    save(os.path.join(os.path.dirname(here), "export", "expressions.png"))
    print("ATLAS written")
