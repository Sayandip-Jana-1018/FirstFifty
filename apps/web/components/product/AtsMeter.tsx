import type { CSSProperties } from "react";
import { cx } from "@firstfifty/glass-web";
import { Icon } from "./icons";
import "./product.css";

export interface AtsMeterProps {
  /** 0-100: how well the resume's keywords and format fit the role. */
  value: number;
  /** The score before tailoring, shown as "from 54". */
  from?: number;
  label?: string;
  /** What to fix next, each one doable from the user's own facts. */
  fixes?: string[];
  size?: "md" | "lg";
  loading?: boolean;
  className?: string;
}

/** A radial ATS meter (three-quarter ring) with the value as text and an optional fix list. */
export function AtsMeter({
  value,
  from,
  label = "ATS match",
  fixes,
  size = "md",
  loading,
  className,
}: AtsMeterProps) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  if (loading) {
    return (
      <div className={cx("ffp-ats", className)} data-size={size} aria-hidden="true">
        <span className="ffp-ats__dial ffp-skeleton" />
      </div>
    );
  }
  return (
    <div className={cx("ffp-ats", className)} data-size={size}>
      <div
        className="ffp-ats__dial"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={v}
        aria-valuetext={from != null ? `${v} out of 100, up from ${from}` : `${v} out of 100`}
        style={{ "--ffp-ats-value": v } as CSSProperties}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
          <circle className="ffp-ats__track" cx="50" cy="50" r="42" pathLength={100} />
          <circle className="ffp-ats__arc" cx="50" cy="50" r="42" pathLength={100} />
        </svg>
        <span className="ffp-ats__value" aria-hidden="true">
          <span data-ffp-count="">{v}</span>
        </span>
      </div>
      <div className="ffp-ats__text">
        <p className="ffp-ats__label">{label}</p>
        {from != null && (
          <p className="ffp-ats__from">
            from <span data-ffp-from="">{from}</span>
          </p>
        )}
      </div>
      {fixes && fixes.length > 0 && (
        <ul className="ffp-ats__fixes">
          {fixes.map((f) => (
            <li key={f}>
              <Icon name="arrow" />
              {f}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
