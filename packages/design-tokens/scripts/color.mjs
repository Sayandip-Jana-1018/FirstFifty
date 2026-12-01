/**
 * Colour maths shared by the token build and the contrast check. No dependencies.
 * oklchToSrgb is SplitIT's (src/lib/glass/palette.ts:141-157), so the web, the phone and the
 * liquid shader all agree on what an OKLCH value means.
 */

/** OKLCH to gamma-encoded sRGB in 0..1, clamped to the sRGB gamut per channel. */
export function oklchToSrgb(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const encode = (linear) => {
    const x = Math.max(0, Math.min(1, linear));
    return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  };
  return [
    encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** An accent: { hue, chroma, fill }. */
export function resolveOklch(value, ext, accent) {
  let [l, c, h] = value.components;
  if (ext?.tint === "accent") {
    if (!accent) throw new Error("A tinted colour needs an accent");
    c = c * accent.chroma;
    h = accent.hue + (ext.hueShift ?? 0);
  }
  if (ext?.lightness === "accent") l = accent.fill;
  return { l, c, h: ((h % 360) + 360) % 360, alpha: value.alpha ?? 1 };
}

const round = (x, d = 4) => Number(x.toFixed(d));

/** CSS for a DTCG colour, with var() for the accent-driven parts so one data-accent retints it. */
export function cssColor(value, ext) {
  const [l, c, h] = value.components;
  const alpha = value.alpha ?? 1;
  const L = ext?.lightness === "accent" ? "var(--ff-accent-l)" : `${round(l)}`;
  let C = `${round(c)}`;
  let H = `${round(h)}`;
  if (ext?.tint === "accent") {
    C = c === 0 ? "0" : `calc(${round(c)} * var(--ff-accent-c))`;
    H = ext.hueShift ? `calc(var(--ff-accent-h) + ${ext.hueShift})` : "var(--ff-accent-h)";
  }
  return alpha === 1 ? `oklch(${L} ${C} ${H})` : `oklch(${L} ${C} ${H} / ${round(alpha, 3)})`;
}

export function toHex(rgb, alpha = 1) {
  const hex = rgb
    .map((x) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
  return alpha >= 1
    ? `#${hex}`
    : `#${hex}${Math.round(alpha * 255)
        .toString(16)
        .padStart(2, "0")}`;
}

/** A over B in gamma-encoded sRGB, as browsers composite. */
export function over(top, alpha, bottom) {
  return top.map((x, i) => x * alpha + bottom[i] * (1 - alpha));
}

export function mix(a, b, t) {
  return a.map((x, i) => x + (b[i] - x) * t);
}

/** WCAG 2.x relative luminance. */
export function luminance(rgb) {
  const lin = rgb.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
