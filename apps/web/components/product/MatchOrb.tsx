import type { CSSProperties } from "react";
import { cx } from "@firstfifty/glass-web";
import "./product.css";

export interface MatchOrbProps {
  /** 0-100, or null while there is no score yet. */
  value: number | null;
  /** sm 44 px (lists), md 72 px (cards), lg 104 px (detail). */
  size?: "sm" | "md" | "lg";
  /** Show "match" under the number (md and lg). */
  showLabel?: boolean;
  loading?: boolean;
  className?: string;
}

/**
 * The match score as a glossy glass sphere: a ring that fills to the value, a slow drifting
 * light and the number in the middle. Exposed as a meter with a text value. The light drift is an
 * ambient loop: it stops under reduced motion and when html[data-motion="paused"] is set.
 */
export function MatchOrb({
  value,
  size = "md",
  showLabel = size !== "sm",
  loading,
  className,
}: MatchOrbProps) {
  if (loading) {
    return (
      <span
        className={cx("ffp-orb", "ffp-orb--loading", className)}
        data-size={size}
        aria-hidden="true"
      >
        <span className="ffp-orb__sphere ffp-skeleton" />
      </span>
    );
  }
  const v = value == null ? null : Math.max(0, Math.min(100, Math.round(value)));
  return (
    <span
      className={cx("ffp-orb", className)}
      data-size={size}
      role="meter"
      aria-label="Match score"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v ?? undefined}
      aria-valuetext={v == null ? "No score yet" : `${v} out of 100`}
      style={{ "--ffp-orb-value": v ?? 0 } as CSSProperties}
    >
      <svg className="ffp-orb__ring" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <circle className="ffp-orb__track" cx="50" cy="50" r="46" pathLength={100} />
        <circle className="ffp-orb__arc" cx="50" cy="50" r="46" pathLength={100} />
      </svg>
      <span className="ffp-orb__sphere" aria-hidden="true">
        <span className="ffp-orb__sheen" />
        <span className="ffp-orb__light" />
      </span>
      <span className="ffp-orb__value" aria-hidden="true">
        <span className="ffp-orb__num">
          <span data-ffp-count="">{v ?? "–"}</span>
          {v != null && <span className="ffp-orb__pct">%</span>}
        </span>
        {showLabel && <span className="ffp-orb__label">match</span>}
      </span>
    </span>
  );
}
