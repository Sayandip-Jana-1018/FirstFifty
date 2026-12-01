import type { AnchorHTMLAttributes, ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cx } from "./GlassSurface";

type CommonProps = {
  icon?: ReactNode;
  label: ReactNode;
  /** A second, quieter line: a count, a status, a hint. */
  detail?: ReactNode;
  /** Selected tiles turn to accent-tinted glass; on a button this also sets aria-pressed. */
  selected?: boolean;
  className?: string;
};

type ButtonTile = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof CommonProps | "children"> & {
    href?: undefined;
    as?: "button";
  };
type LinkTile = CommonProps &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof CommonProps | "children"> & {
    href: string;
    as?: "a";
  };
type StaticTile = CommonProps &
  Omit<HTMLAttributes<HTMLDivElement>, keyof CommonProps | "children"> & {
    href?: undefined;
    as: "div";
  };

export type GlassTileProps = ButtonTile | LinkTile | StaticTile;

/**
 * A glass tile: an icon over a label, like SplitIT's quick actions (Add, Settle, Scan, Insights).
 * A button by default, a link with `href`, or a plain block with as="div".
 */
export function GlassTile(props: GlassTileProps) {
  const { icon, label, detail, selected, className, as, ...rest } = props;
  const shared = {
    className: cx("ff-glass", as !== "div" && "ff-press", "ff-tile", className),
    "data-material": selected ? "tint" : "frost",
    "data-radius": "tile",
    "data-elevation": "raised",
  };
  const content = (
    <>
      {icon && (
        <span className="ff-tile__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{label}</span>
      {detail != null && <span className="ff-tile__detail">{detail}</span>}
    </>
  );
  if (as === "div") {
    return (
      <div {...(rest as HTMLAttributes<HTMLDivElement>)} {...shared}>
        {content}
      </div>
    );
  }
  if (typeof rest.href === "string") {
    return (
      <a
        {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}
        {...shared}
        aria-current={selected ? "true" : undefined}
      >
        {content}
      </a>
    );
  }
  const { type = "button", ...button } = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button {...button} {...shared} type={type} aria-pressed={selected}>
      {content}
    </button>
  );
}
