import { brand } from "@firstfifty/brand";
import { GlassButton } from "@firstfifty/glass-web";

/** The top bar: the wordmark (back to top) and the waitlist pill (scrolls to c9). Server-rendered. */
export function Nav() {
  return (
    <header className="ffs-nav">
      <a
        href="#top"
        className="ffs-brand"
        data-scroll="top"
        aria-label={`${brand.name}, back to top`}
      >
        {/* A small SVG wordmark: next/image adds nothing here, and it is never the LCP element. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/hero/wordmark.svg" alt="" width={111} height={28} decoding="async" />
      </a>
      <GlassButton href="#c9" size="sm" className="ffs-nav-cta" data-scroll="c9">
        Join the waitlist
      </GlassButton>
    </header>
  );
}
