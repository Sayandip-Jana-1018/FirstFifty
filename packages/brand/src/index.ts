/**
 * The public brand (ADR-0012). Every user-facing name, tagline and domain reads from here.
 * Internal package names keep the codename "firstfifty" for good.
 * Brand chosen on 1 Dec 2026: FirstFifty (ADR-0013).
 */
export const brand = {
  /** Shown to users (ADR-0013). */
  name: "FirstFifty",
  provisional: false,
  /** Signal green, from the logo (ADR-0013). */
  hue: {
    bright: "#25D97C",
    mid: "#0B7A41",
    base: "#043A1F",
    deep: "#01140A",
    glow: "#93FFC8",
    tint: "#F1FFF7",
    accentOnLight: "#0A7A3F",
  },
  tagline: "Every real tech job in India.",
  promise: "Straight from the company, minutes after it's posted.",
  closingLine: "Be among the first fifty to apply.",
  /** firstfifty.in once Sayandip buys it. */
  domain: null as string | null,
} as const;

export type Brand = typeof brand;
