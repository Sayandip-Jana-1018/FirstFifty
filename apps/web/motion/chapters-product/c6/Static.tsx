import { JobCard, SkillsToAdd } from "@/components/product";
import { Icon, type IconName } from "@/components/product/icons";
import { FEED } from "../data";
import { PhoneFrame } from "../phone";
import { ChapterHead, ChapterShell, ExampleNote } from "../shell";

const NOTES: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "bell",
    title: "Posted 4 min ago",
    body: "Read from the company's own careers page, minutes after it went up.",
  },
  {
    icon: "spark",
    title: "A 96% match",
    body: "Scored against the facts on your profile. Example score.",
  },
  {
    icon: "plus",
    title: "3 skills to add",
    body: "The gaps, named kindly, so you know what to learn next.",
  },
];

/** c6 "Made for you": the dive lands in the app's feed (HERO-V2-PLAN.md, chapter 6). */
export function C6Static() {
  const [featured, ...rest] = FEED;
  return (
    <ChapterShell id="c6">
      <ChapterHead
        id="c6"
        eyebrow="Made for you"
        title={
          <>
            <span className="ffp-nowrap">Ranked for you.</span>{" "}
            <span className="ffp-nowrap">Gaps named, kindly.</span>
          </>
        }
        lede="Every job is scored against your own facts, with the skills to add spelled out."
        className="ffp-c6__head"
      />

      <PhoneFrame variant="hero" label="Example: the FirstFifty feed on a phone">
        <div className="ffp-app">
          <div className="ffp-app__bar" data-ffp-app-in="">
            <span className="ffp-app__logo" aria-hidden="true">
              F
            </span>
            <div>
              <h3 className="ffp-app__title">For you</h3>
              <p className="ffp-app__sub">Ranked by fit · example data</p>
            </div>
          </div>
          <ul className="ffp-app__filters" aria-label="Filters" data-ffp-app-in="">
            <li>Bengaluru</li>
            <li>Backend</li>
            <li>Fresher</li>
          </ul>
          <ul className="ffp-app__feed">
            <li data-ffp-card="">
              <JobCard
                role={featured.role}
                employer={featured.employer}
                city={featured.city}
                minutesAgo={featured.minutesAgo}
                match={featured.match}
                state={featured.state}
                headingLevel={4}
                featured
              >
                <SkillsToAdd skills={featured.skills ?? []} />
              </JobCard>
            </li>
            {rest.map((job) => (
              <li key={job.role} data-ffp-card="">
                <JobCard
                  role={job.role}
                  employer={job.employer}
                  city={job.city}
                  minutesAgo={job.minutesAgo}
                  match={job.match}
                  state={job.state}
                  headingLevel={4}
                />
              </li>
            ))}
          </ul>
          <div className="ffp-app__tabs" aria-hidden="true" data-ffp-app-in="">
            <span data-active="">
              <Icon name="feed" />
              Feed
            </span>
            <span>
              <Icon name="bookmark" />
              Saved
            </span>
            <span>
              <Icon name="bell" />
              Alerts
            </span>
            <span>
              <Icon name="tracker" />
              Tracker
            </span>
          </div>
        </div>
      </PhoneFrame>

      <ul className="ffp-c6__notes">
        {NOTES.map((n) => (
          <li key={n.title} className="ff-glass" data-material="frost" data-radius="card">
            <span className="ffp-c6__note-icon" aria-hidden="true">
              <Icon name={n.icon} />
            </span>
            <span>
              <strong>{n.title}</strong>
              {n.body}
            </span>
          </li>
        ))}
      </ul>
      <ExampleNote className="ffp-c6__example">
        Example feed and scores, for illustration.
      </ExampleNote>
    </ChapterShell>
  );
}
