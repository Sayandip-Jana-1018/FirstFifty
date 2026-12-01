import Image from "next/image";
import { brand } from "@firstfifty/brand";
import { GlassSurface } from "@firstfifty/glass-web";
import { Icon } from "@/components/product/icons";
import { ChapterShell } from "../shell";

/*
 * Draft copy: the FAQ below is for Sayandip's review before launch (BRAND.md voice; privacy items
 * are plans, not claims, until the policy is published).
 */
const FAQ: { q: string; a: string }[] = [
  {
    q: "Where do the jobs come from?",
    a: "From companies' own hiring systems and careers pages, read every few minutes. We never copy listings from job boards. Every job links to the official posting, so you apply at the source.",
  },
  {
    q: "Will FirstFifty apply for me?",
    a: "No. We never apply for you. We help you find the job and prepare your best application; you press Submit on the company's own site.",
  },
  {
    q: "Is it free?",
    a: "Free to start. A Pro plan comes later for extras such as instant alerts and unlimited resume checks. Its price, renewal and how to cancel will be shown up front, and cancelling will take one tap.",
  },
  {
    q: "Will you make things up on my resume?",
    a: "No. Resume Studio only rephrases facts you gave us, and every line shows the fact it came from. If something isn't in your facts, it doesn't go in.",
  },
  {
    q: "What happens to my data?",
    a: "Our plan: collect only what the product needs, encrypt resumes, never sell your data, and let you export or delete everything in two taps. We'll publish the full privacy policy before anyone signs up. FirstFifty is for people 18 and over.",
  },
];

const LINKS: { title: string; items: string[] }[] = [
  { title: "Product", items: ["Job feed", "Resume Studio", "Alerts", "Pricing"] },
  { title: "Company", items: ["About", "Contact"] },
  { title: "Legal", items: ["Privacy policy", "Terms"] },
];

/** c10 Footer: liquid-glass footer with the wordmark, an honest FAQ and the links to come. */
export function C10Static() {
  return (
    <ChapterShell id="c10" as="footer">
      <GlassSurface
        material="frost"
        radius="hero"
        elevation="floating"
        className="ffp-c10__panel"
        data-ffp-panel=""
      >
        <div className="ffp-c10__top">
          <div className="ffp-c10__brand">
            <Image
              src="/brand/wordmark-dark.svg"
              alt={brand.name}
              width={865}
              height={219}
              unoptimized
              className="ffp-wordmark ffp-wordmark--dark"
            />
            <Image
              src="/brand/wordmark-light.svg"
              alt={brand.name}
              width={865}
              height={219}
              unoptimized
              className="ffp-wordmark ffp-wordmark--light"
            />
            <p>
              {brand.tagline} {brand.promise}
            </p>
          </div>
          <nav className="ffp-c10__links" aria-label="Footer">
            {LINKS.map((group) => (
              <div key={group.title}>
                <h3>{group.title}</h3>
                <ul>
                  {group.items.map((item) => (
                    <li key={item}>
                      {item}
                      <span className="ffp-soon">coming soon</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <section className="ffp-c10__faq" aria-labelledby="ffp-faq-title">
          <h2 id="ffp-faq-title">Questions, answered honestly</h2>
          <div className="ffp-faq">
            {FAQ.map((f) => (
              <details key={f.q} name="ffp-faq" className="ffp-faq__item">
                <summary>
                  <span>{f.q}</span>
                  <Icon name="chevron" />
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <div className="ffp-c10__base">
          <p>
            © 2026 {brand.name}. {brand.closingLine}
          </p>
          <p>We find real chances. We never promise a job.</p>
        </div>
      </GlassSurface>
    </ChapterShell>
  );
}
