import { AtsMeter, FactChip, ResumeSheet } from "@/components/product";
import { ATS, CLAIM, FACTS, RESUME } from "../data";
import { ChapterHead, ChapterShell } from "../shell";

/** c7 "Your facts": Resume Studio builds lines only from the user's facts (HERO-V2-PLAN.md, chapter 7). */
export function C7Static() {
  return (
    <ChapterShell id="c7">
      <ChapterHead
        id="c7"
        eyebrow="Resume Studio"
        title={
          <>
            <span className="ffp-nowrap">Your facts.</span>{" "}
            <span className="ffp-nowrap">Never invented.</span>
          </>
        }
        lede="Every line on your resume is built from something you told us, and points back to it."
      />
      <div className="ffp-c7__board" data-ffp-board="">
        <div className="ffp-c7__facts">
          <p
            className="ff-glass ffp-eyebrow ffp-c7__label"
            data-material="frost"
            data-radius="pill"
            data-elevation="flat"
          >
            Your facts
          </p>
          <ul className="ffp-c7__chips">
            {FACTS.map((f) => (
              <FactChip
                key={f.index}
                as="li"
                fact={f.fact}
                index={f.index}
                state="used"
                className="ffp-c7__chip"
                id={`ffp-fact-${f.index}`}
              />
            ))}
          </ul>
          <div className="ffp-c7__claim" data-ffp-claim="">
            <FactChip fact={CLAIM} state="rejected" />
          </div>
        </div>
        <ResumeSheet
          name="Example Student"
          headline="Backend Engineer (fresher) · Bengaluru"
          sections={RESUME}
          aside={<AtsMeter value={ATS.to} from={ATS.from} />}
          note="Example profile and scores, for illustration."
          className="ffp-c7__sheet"
        />
        <svg className="ffp-c7__threads" aria-hidden="true" focusable="false">
          {FACTS.map((f) => (
            <path key={f.index} data-ffp-thread={f.index} pathLength={1} d="" />
          ))}
        </svg>
      </div>
    </ChapterShell>
  );
}
