import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./GlassSurface";

type CommonProps = {
  /** primary: accent-tinted glass (glass.tint). secondary: frosted glass (glass.frost). */
  variant?: "primary" | "secondary";
  /** sm 44 px, md 48 px (default), lg 54 px tall: every size meets the 44 px target. */
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
  iconEnd?: ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
  className?: string;
  children?: ReactNode;
};

type ButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof CommonProps> & { href?: undefined };
type LinkProps = CommonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof CommonProps> & { href: string };

export type GlassButtonProps = ButtonProps | LinkProps;

/**
 * SplitIT's pill button in glass. A link when given `href`, otherwise a button (type="button" by
 * default). Icon-only buttons need an aria-label.
 */
export function GlassButton(props: GlassButtonProps) {
  const {
    variant = "primary",
    size = "md",
    icon,
    iconEnd,
    loading = false,
    fullWidth = false,
    className,
    children,
    ...rest
  } = props;
  const shared = {
    className: cx("ff-glass", "ff-press", "ff-button", className),
    "data-material": variant === "primary" ? "tint" : "frost",
    "data-radius": "pill",
    "data-elevation": "raised",
    "data-size": size,
    "data-full-width": fullWidth ? "" : undefined,
    "data-icon-only": children == null && (icon || iconEnd) ? "" : undefined,
    "aria-busy": loading || undefined,
  };
  const content = (
    <>
      {loading ? (
        <span className="ff-spinner" aria-hidden="true" />
      ) : icon ? (
        <span className="ff-button__icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      {children != null && <span className="ff-button__label">{children}</span>}
      {iconEnd && (
        <span className="ff-button__icon" aria-hidden="true">
          {iconEnd}
        </span>
      )}
    </>
  );

  if (typeof rest.href === "string") {
    const anchor = rest as Omit<LinkProps, keyof CommonProps>;
    return (
      <a {...anchor} {...shared} aria-disabled={loading || undefined}>
        {content}
      </a>
    );
  }
  const { type = "button", disabled, ...button } = rest as Omit<ButtonProps, keyof CommonProps>;
  return (
    <button {...button} {...shared} type={type} disabled={disabled || loading}>
      {content}
    </button>
  );
}
