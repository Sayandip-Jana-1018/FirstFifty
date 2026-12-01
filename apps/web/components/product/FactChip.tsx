import { cx } from "@firstfifty/glass-web";
import { Icon } from "./icons";
import "./product.css";

export type FactChipState = "idle" | "used" | "rejected";

export interface FactChipProps {
  /** The fact, in the user's own words. */
  fact: string;
  /** A short reference shown on the chip and on every line built from it ("1", "2"). */
  index?: number;
  /** idle: in the fact bank. used: a line was built from it. rejected: a claim that isn't a fact. */
  state?: FactChipState;
  /** Shown under a rejected claim. Default "Not in your facts". */
  note?: string;
  as?: "div" | "li";
  className?: string;
  id?: string;
}

/**
 * A fact from the user's fact bank, as a glass chip. Tailored lines may only be built from these
 * (CLAUDE.md, product rule 3); anything else is shown as rejected with "Not in your facts".
 */
export function FactChip({
  fact,
  index,
  state = "idle",
  note = "Not in your facts",
  as = "div",
  className,
  id,
}: FactChipProps) {
  const Tag = as;
  const rejected = state === "rejected";
  return (
    <Tag
      id={id}
      className={cx("ff-glass", "ffp-fact", className)}
      data-material={state === "used" ? "tint" : "frost"}
      data-radius="pill"
      data-elevation="raised"
      data-state={state}
    >
      <span className="ffp-fact__badge" aria-hidden="true">
        {rejected ? <Icon name="x" /> : index != null ? index : <Icon name="check" />}
      </span>
      <span className="ffp-fact__text">
        {index != null && !rejected && <span className="sr-only">Fact {index}: </span>}
        {rejected && <span className="sr-only">Claim: </span>}
        {fact}
      </span>
      {rejected && <span className="ffp-fact__note">{note}</span>}
    </Tag>
  );
}
