import { GlassSurface } from "@firstfifty/glass-web";
import { AlertBubble, KanbanBoard } from "@/components/product";
import { ALERT, TRACKER } from "../data";
import { PhoneFrame } from "../phone";
import { ChapterHead, ChapterShell, ExampleNote } from "../shell";

/** c8 "First to know": alerts on every channel, then the tracker (HERO-V2-PLAN.md, chapter 8). */
export function C8Static() {
  return (
    <ChapterShell id="c8">
      <ChapterHead
        id="c8"
        eyebrow="Alerts and tracker"
        title={
          <>
            <span className="ffp-nowrap">Know first. Apply first.</span>{" "}
            <span className="ffp-nowrap">Track it all.</span>
          </>
        }
        lede="An alert the moment a matching job goes live, then every application in one place."
      />
      <div className="ffp-c8__grid">
        <div className="ffp-c8__alerts">
          <PhoneFrame decorative className="ffp-c8__phone">
            <div className="ffp-lock">
              <p className="ffp-lock__time">9:41</p>
            </div>
          </PhoneFrame>
          <ul className="ffp-c8__bubbles" aria-label="Example alerts">
            <li data-ffp-bubble="push">
              <AlertBubble channel="push" title={ALERT.title} detail={ALERT.detail} time="now" />
            </li>
            <li data-ffp-bubble="chat">
              <AlertBubble channel="chat" title={ALERT.title} detail={ALERT.detail} time="now" />
            </li>
            <li data-ffp-bubble="email">
              <AlertBubble channel="email" title={ALERT.title} detail={ALERT.detail} time="now" />
            </li>
          </ul>
        </div>
        <GlassSurface
          material="frost"
          radius="sheet"
          elevation="floating"
          className="ffp-c8__tracker"
          data-ffp-tracker=""
        >
          <KanbanBoard columns={TRACKER} dropSlots={["applied", "interview"]} />
        </GlassSurface>
      </div>
      <ExampleNote>Example alerts and applications, for illustration.</ExampleNote>
    </ChapterShell>
  );
}
