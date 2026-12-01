import type { ReactNode } from "react";
import { GlassSurface, cx } from "@firstfifty/glass-web";
import "./product.css";

export interface ResumeLine {
  id: string;
  /** The line as it reads now (tailored, built from facts). */
  text: string;
  /** The generic line it replaced, kept for the before/after view. */
  before?: string;
  /** The fact it was built from (FactChip index). */
  fact?: number;
}

export interface ResumeSection {
  title: string;
  lines: ResumeLine[];
}

export interface ResumeSheetProps {
  name: string;
  /** Under the name: the target role. */
  headline: string;
  sections: ResumeSection[];
  /** Top-right slot: usually an AtsMeter. */
  aside?: ReactNode;
  /** A footnote such as "Example profile, for illustration." */
  note?: ReactNode;
  headingLevel?: 2 | 3;
  className?: string;
}

/**
 * The resume in Resume Studio: a glass sheet whose every tailored line names the fact it came
 * from. The "before" text sits under the line for the morph and is hidden from assistive tech.
 */
export function ResumeSheet({
  name,
  headline,
  sections,
  aside,
  note,
  headingLevel = 3,
  className,
}: ResumeSheetProps) {
  const H = `h${headingLevel}` as const;
  const Sub = `h${headingLevel + 1}` as "h3" | "h4";
  return (
    <GlassSurface
      as="article"
      material="frost"
      radius="sheet"
      elevation="floating"
      className={cx("ffp-resume", className)}
    >
      <header className="ffp-resume__head">
        <div>
          <H className="ffp-resume__name">{name}</H>
          <p className="ffp-resume__headline">{headline}</p>
        </div>
        {aside}
      </header>
      {sections.map((s) => (
        <section key={s.title} className="ffp-resume__section">
          <Sub className="ffp-resume__title">{s.title}</Sub>
          <ul className="ffp-resume__lines">
            {s.lines.map((l) => (
              <li key={l.id} className="ffp-line" data-ffp-line={l.id}>
                <span className="ffp-line__stack">
                  {l.before && (
                    <span className="ffp-line__before" aria-hidden="true">
                      {l.before}
                    </span>
                  )}
                  <span className="ffp-line__text">{l.text}</span>
                </span>
                {l.fact != null && (
                  <span className="ffp-line__src">
                    <span className="sr-only">(from fact </span>
                    {l.fact}
                    <span className="sr-only">)</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {note && <p className="ffp-resume__note">{note}</p>}
    </GlassSurface>
  );
}
