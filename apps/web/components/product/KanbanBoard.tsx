import { GlassSurface, cx } from "@firstfifty/glass-web";
import { CompanyMark } from "./CompanyMark";
import "./product.css";

export interface KanbanCardData {
  id: string;
  role: string;
  /** Fictional, generic employer in marketing UI. */
  employer: string;
  /** "Applied on the company's site", "Interview on Thursday". */
  meta?: string;
  /** Glow for good news (an offer). */
  highlight?: boolean;
}

export interface KanbanColumnData {
  id: string;
  title: string;
  cards: KanbanCardData[];
}

export interface KanbanBoardProps {
  columns: KanbanColumnData[];
  label?: string;
  /** Columns that show an empty drop target at the top (while a card is moving between columns). */
  dropSlots?: string[];
  headingLevel?: 3 | 4;
  className?: string;
}

export function KanbanCard({ card, className }: { card: KanbanCardData; className?: string }) {
  return (
    <GlassSurface
      as="article"
      material="frost"
      radius="card"
      elevation="raised"
      className={cx("ffp-kcard", className)}
      data-card-id={card.id}
      data-highlight={card.highlight ? "" : undefined}
    >
      <CompanyMark name={card.employer} />
      <div className="ffp-kcard__text">
        <p className="ffp-kcard__role">{card.role}</p>
        <p className="ffp-kcard__meta">
          {card.employer}
          {card.meta ? ` · ${card.meta}` : ""}
        </p>
      </div>
    </GlassSurface>
  );
}

/** The application tracker: columns of glass cards (Applied, Interview, Offer). */
export function KanbanBoard({
  columns,
  label = "Application tracker",
  dropSlots = [],
  headingLevel = 3,
  className,
}: KanbanBoardProps) {
  const H = `h${headingLevel}` as const;
  return (
    <div className={cx("ffp-kanban", className)} role="group" aria-label={label}>
      {columns.map((col) => (
        <section
          key={col.id}
          className="ffp-kanban__col"
          data-col={col.id}
          aria-labelledby={`ffp-kcol-${col.id}`}
        >
          <H id={`ffp-kcol-${col.id}`} className="ffp-kanban__title">
            {col.title}
            <span className="ffp-kanban__count">
              <span data-ffp-n="">{col.cards.length}</span>
              <span className="sr-only">
                {" "}
                {col.cards.length === 1 ? "application" : "applications"}
              </span>
            </span>
          </H>
          <ul className="ffp-kanban__list">
            {dropSlots.includes(col.id) && (
              <li className="ffp-kanban__slot" data-ffp-slot={col.id} aria-hidden="true" />
            )}
            {col.cards.map((card) => (
              <li key={card.id}>
                <KanbanCard card={card} />
              </li>
            ))}
            {col.cards.length === 0 && !dropSlots.includes(col.id) && (
              <li className="ffp-kanban__empty">Nothing here yet</li>
            )}
          </ul>
        </section>
      ))}
    </div>
  );
}
