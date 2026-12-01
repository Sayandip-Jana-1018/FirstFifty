import { cx } from "@firstfifty/glass-web";
import "./product.css";

export interface FreshnessBadgeProps {
  /** Minutes since the company posted it (from the posting's own timestamp). */
  minutesAgo: number;
  /** The posting has closed at the source. */
  closed?: boolean;
  /** Loading: a glass shimmer of the same size. */
  loading?: boolean;
  className?: string;
}

/** "posted 4 min ago", "posted 3 h ago", "posted 2 days ago". */
export function freshnessLabel(minutesAgo: number): string {
  const m = Math.max(0, Math.round(minutesAgo));
  if (m < 1) return "posted just now";
  if (m < 60) return `posted ${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `posted ${h} h ago`;
  const d = Math.floor(h / 24);
  return `posted ${d} ${d === 1 ? "day" : "days"} ago`;
}

/**
 * How fresh a posting is. Under 60 minutes it is "live": a signal dot that pulses three times
 * (under 5 s, so no pause control is needed) and stays still after. Closed postings say so.
 */
export function FreshnessBadge({ minutesAgo, closed, loading, className }: FreshnessBadgeProps) {
  if (loading) {
    return <span className={cx("ffp-fresh", "ffp-skeleton", className)} aria-hidden="true" />;
  }
  const live = !closed && minutesAgo < 60;
  return (
    <span
      className={cx("ffp-fresh", className)}
      data-state={closed ? "closed" : live ? "live" : "older"}
    >
      <span className="ffp-fresh__dot" aria-hidden="true" />
      <span className="ffp-fresh__label">{closed ? "closed" : freshnessLabel(minutesAgo)}</span>
    </span>
  );
}
