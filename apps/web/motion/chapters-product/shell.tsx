import type { ReactNode } from "react";
import { cx } from "@firstfifty/glass-web";
import type { ChapterId } from "../story/contract";
import "./chapters.css";

/**
 * A product chapter's root. Enhanced finds it by `data-ffp-chapter`. One viewport tall, centred;
 * the cinematic build owns the scroll length and pinning around it.
 */
export function ChapterShell({
  id,
  as = "section",
  className,
  children,
}: {
  id: ChapterId;
  as?: "section" | "footer";
  className?: string;
  children: ReactNode;
}) {
  const Tag = as;
  return (
    <Tag
      data-ffp-chapter={id}
      className={cx("ffp-chapter", `ffp-${id}`, className)}
      aria-labelledby={as === "section" ? `ffp-${id}-title` : undefined}
    >
      <div className="ffp-stage">{children}</div>
    </Tag>
  );
}

/** Eyebrow, headline and lede: centred, bold Plus Jakarta Sans on the liquid world. */
export function ChapterHead({
  id,
  eyebrow,
  title,
  lede,
  className,
}: {
  id: ChapterId;
  eyebrow: string;
  title: ReactNode;
  lede?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cx("ffp-head", className)}>
      <p
        className="ff-glass ffp-eyebrow"
        data-material="frost"
        data-radius="pill"
        data-elevation="flat"
        data-ffp-in=""
      >
        {eyebrow}
      </p>
      <h2 id={`ffp-${id}-title`} className="ffp-display ff-on-liquid" data-ffp-in="">
        {title}
      </h2>
      {lede && (
        <p className="ffp-lede" data-ffp-in="">
          {lede}
        </p>
      )}
    </header>
  );
}

/** "Example data" label: every number in these chapters is example data, and says so. */
export function ExampleNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cx("ff-glass", "ffp-example", className)}
      data-material="frost"
      data-radius="pill"
      data-elevation="flat"
      data-ffp-example=""
    >
      {children}
    </p>
  );
}
