import type { ReactNode } from "react";
import { GlassSurface, cx } from "@firstfifty/glass-web";
import { CompanyMark } from "./CompanyMark";
import { FreshnessBadge } from "./FreshnessBadge";
import { MatchOrb } from "./MatchOrb";
import { SaveButton } from "./SaveButton";
import { Icon } from "./icons";
import "./product.css";

export type JobCardState = "new" | "seen" | "saved" | "applied" | "closed";

export interface JobCardProps {
  role: string;
  /** In marketing UI, always a fictional, generic employer ("Example Labs"). */
  employer: string;
  city: string;
  minutesAgo: number;
  /** Where we read it. Default "Official careers page". */
  source?: string;
  /** The match score, 0-100, when the user has a profile. */
  match?: number;
  state?: JobCardState;
  /** Featured: a larger orb and room for extras (skills to add). */
  featured?: boolean;
  /** Heading level for the role, so the card fits the page outline. Default h3. */
  headingLevel?: 2 | 3 | 4;
  /** Extra content under the facts: SkillsToAdd, a summary line. */
  children?: ReactNode;
  className?: string;
}

/** The posting's source: where the job was read, never a third-party board. */
export function SourceBadge({ source = "Official careers page" }: { source?: string }) {
  return (
    <span className="ffp-source">
      <Icon name="shield" />
      {source}
    </span>
  );
}

/**
 * A job in the feed: role, employer, city, freshness, source and save. States: new, seen, saved,
 * applied, closed. The whole card is not a link here; in the app the role becomes the link.
 */
export function JobCard({
  role,
  employer,
  city,
  minutesAgo,
  source,
  match,
  state = "seen",
  featured = false,
  headingLevel = 3,
  children,
  className,
}: JobCardProps) {
  const H = `h${headingLevel}` as const;
  const closed = state === "closed";
  return (
    <GlassSurface
      as="article"
      material="frost"
      radius="card"
      elevation="raised"
      className={cx("ffp-job", className)}
      data-state={state}
      data-featured={featured ? "" : undefined}
    >
      <div className="ffp-job__head">
        <CompanyMark name={employer} />
        <div className="ffp-job__titles">
          <H className="ffp-job__role">{role}</H>
          <p className="ffp-job__meta">
            <span>{employer}</span>
            <span aria-hidden="true">·</span>
            <span className="ffp-job__city">
              <Icon name="pin" />
              {city}
            </span>
            {state === "new" && <span className="ffp-tag">New</span>}
            {state === "applied" && <span className="ffp-tag">Applied</span>}
          </p>
        </div>
        {match != null && !closed && (
          <MatchOrb value={match} size={featured ? "md" : "sm"} className="ffp-job__orb" />
        )}
      </div>
      <div className="ffp-job__row">
        <span className="ffp-job__facts">
          <FreshnessBadge minutesAgo={minutesAgo} closed={closed} />
          <SourceBadge source={source} />
        </span>
        {!closed && (
          <SaveButton subject={`${role} at ${employer}`} defaultSaved={state === "saved"} />
        )}
      </div>
      {children}
    </GlassSurface>
  );
}

/** The card's loading state: glass shimmer in the card's shape, never a spinner. */
export function JobCardSkeleton({ className }: { className?: string }) {
  return (
    <GlassSurface
      material="frost"
      radius="card"
      className={cx("ffp-job", "ffp-job--skeleton", className)}
      aria-hidden="true"
    >
      <div className="ffp-job__head">
        <span className="ffp-mark ffp-skeleton" />
        <div className="ffp-job__titles">
          <span className="ffp-skeleton ffp-skeleton--line" />
          <span className="ffp-skeleton ffp-skeleton--line ffp-skeleton--short" />
        </div>
      </div>
      <div className="ffp-job__row">
        <span className="ffp-skeleton ffp-skeleton--pill" />
      </div>
    </GlassSurface>
  );
}
