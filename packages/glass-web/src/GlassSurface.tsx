import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

/** The five materials (DESIGN-SYSTEM.md, Glass materials). */
export type GlassMaterial = "clear" | "frost" | "tint" | "prism" | "solid";
export type GlassRadius = "chip" | "input" | "card" | "tile" | "sheet" | "hero" | "pill";
export type GlassElevation = "flat" | "raised" | "floating" | "overlay";

type OwnProps<T extends ElementType> = {
  as?: T;
  /** frost (default) for cards that carry text; clear for floating controls; solid for dense tables. */
  material?: GlassMaterial;
  radius?: GlassRadius;
  elevation?: GlassElevation;
  className?: string;
  children?: ReactNode;
};

export type GlassSurfaceProps<T extends ElementType = "div"> = OwnProps<T> &
  Omit<ComponentPropsWithoutRef<T>, keyof OwnProps<T>>;

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * A surface of glass: ordinary markup, drawn by styles.css. Reduced transparency, more contrast
 * and browsers without backdrop-filter get glass.solid automatically. Never stack more than two.
 */
export function GlassSurface<T extends ElementType = "div">({
  as,
  material = "frost",
  radius = "card",
  elevation = "raised",
  className,
  children,
  ...rest
}: GlassSurfaceProps<T>) {
  const Tag: ElementType = as ?? "div";
  return (
    <Tag
      {...rest}
      className={cx("ff-glass", className)}
      data-material={material}
      data-radius={radius}
      data-elevation={elevation}
    >
      {children}
    </Tag>
  );
}
