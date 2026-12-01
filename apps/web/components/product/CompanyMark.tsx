import { cx } from "@firstfifty/glass-web";
import "./product.css";

/** An employer's monogram in a glass square: initials only, never a real logo in marketing UI. */
export function CompanyMark({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span className={cx("ffp-mark", className)} aria-hidden="true">
      {initials}
    </span>
  );
}
