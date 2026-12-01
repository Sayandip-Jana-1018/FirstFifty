import { brand } from "@firstfifty/brand";
import { GlassSurface } from "@firstfifty/glass-web";
import { WaitlistForm } from "@/components/product/WaitlistForm";
import { ChapterShell } from "../shell";

/**
 * c9 "The offer": the upper half stays clear for the cinematic envelope and fireworks; the closing
 * line and the waitlist sit in a glass sheet in the lower half (STORY-CONTRACT.md, c9).
 */
export function C9Static() {
  return (
    <ChapterShell id="c9">
      <div className="ffp-c9__clear" aria-hidden="true" />
      <GlassSurface
        material="frost"
        radius="hero"
        elevation="overlay"
        className="ffp-c9__sheet"
        data-ffp-sheet=""
      >
        <h2 id="ffp-c9-title" className="ffp-c9__title" data-ffp-closing="">
          {brand.closingLine}
        </h2>
        <p className="ffp-c9__lede">
          Real jobs from companies&rsquo; own hiring systems, ranked for you. Free to start.
        </p>
        <WaitlistForm />
      </GlassSurface>
    </ChapterShell>
  );
}
