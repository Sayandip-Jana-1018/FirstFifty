/**
 * The public brand (ADR-0012). Every user-facing name, tagline and domain reads from here.
 * Internal package names keep the codename "firstfifty" for good.
 * The real name replaces `name` once Sayandip picks it (naming workshop, ADR-0013).
 */
export const brand = {
  /** Shown to users. Provisional until the naming ADR lands. */
  name: "FirstFifty",
  provisional: true,
  tagline: "Every real tech job in India.",
  promise: "Straight from the company, minutes after it's posted.",
  closingLine: "Be among the first fifty to apply.",
  /** Set when the domain is bought. */
  domain: null as string | null,
} as const;

export type Brand = typeof brand;
