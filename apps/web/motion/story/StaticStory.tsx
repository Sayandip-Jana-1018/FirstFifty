import type { CSSProperties } from "react";
import { GlassButton } from "@firstfifty/glass-web";
import { CHAPTERS, STORY_LENGTH_VH } from "./contract";
import { BEATS, PRODUCT_PLACEHOLDER } from "./copy";
import { productChapters, type ProductId } from "./product";

const spec = (id: string) => CHAPTERS.find((c) => c.id === id)!;
const PRODUCT_IDS: ProductId[] = ["c6", "c7", "c8", "c9", "c10"];
/** Where the cinematic chapters end (c5's end), in contract units. */
const CINE_END = spec("c5").end;

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/**
 * The static layer: every chapter's copy as server-rendered HTML, readable without JavaScript.
 *
 * Layout (story.css): one unit `--ffs-u` is a viewport height on desktop and 13/15.5 of one on
 * mobile. With scripting, c0-c5 share one pinned stage that holds for exactly c0.start..c5.end, so
 * a chapter's copy is on stage during its own scroll range; the product chapters follow in normal
 * flow, each `len` units tall, starting at their contract offsets (the first one overlaps the
 * stage's last viewport). Without scripting, every chapter is a plain block of its own height.
 */
export function StaticStory() {
  return (
    <main id="story" className="ffs" style={{ "--ffs-total": STORY_LENGTH_VH } as Vars}>
      <div className="ffs-u" aria-hidden="true" />
      <div id="top" className="ffs-cine" style={{ "--cine-len": CINE_END } as Vars}>
        <div className="ffs-pin">
          {BEATS.map((beat) => {
            const c = spec(beat.id);
            const Heading = beat.id === "c0" ? "h1" : "h2";
            return (
              <section
                key={beat.id}
                id={beat.id}
                className="ffs-beat"
                data-ch={beat.id}
                data-pos={beat.pos}
                data-start={c.start}
                data-end={c.end}
                aria-labelledby={`${beat.id}-h`}
                style={{ "--len": c.end - c.start } as Vars}
              >
                <div className="ffs-copy">
                  <Heading id={`${beat.id}-h`} className={beat.id === "c0" ? "ffs-h1" : "ffs-h2"}>
                    {beat.heading.map((w, i) => (
                      <span key={i}>
                        {i > 0 ? " " : null}
                        <span className="ffs-w" data-at={w.at}>
                          {w.text}
                        </span>
                      </span>
                    ))}
                  </Heading>
                  {beat.sub ? <p className="ffs-sub">{beat.sub}</p> : null}
                  {beat.id === "c0" ? (
                    <div className="ffs-ctas">
                      <GlassButton href="#c9" size="lg" data-scroll="c9">
                        Join the waitlist
                      </GlassButton>
                      <GlassButton href="#c1" size="lg" variant="secondary" data-scroll="c1">
                        See how it works
                      </GlassButton>
                    </div>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      {PRODUCT_IDS.map((id, i) => {
        const c = spec(id);
        const chapter = productChapters[id];
        return (
          <section
            key={id}
            id={id}
            className={i === 0 ? "ffs-ch ffs-seam" : "ffs-ch"}
            data-chapter={id}
            style={{ "--len": c.end - c.start } as Vars}
            aria-label={chapter ? undefined : c.title}
          >
            {chapter ? (
              <chapter.Static />
            ) : (
              <div className="ffs-ph">
                <h2 className="ffs-h2 ffs-ph-h">{PRODUCT_PLACEHOLDER[id]}</h2>
              </div>
            )}
          </section>
        );
      })}
    </main>
  );
}
