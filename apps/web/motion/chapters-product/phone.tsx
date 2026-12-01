import type { ReactNode } from "react";
import { cx } from "@firstfifty/glass-web";
import { Icon } from "@/components/product/icons";

export { PHONE_FRAME } from "./phone-frame";

function StatusBar() {
  return (
    <div className="ffp-status" aria-hidden="true">
      <span>9:41</span>
      <span className="ffp-status__icons">
        <Icon name="signal" />
        <Icon name="wifi" />
        <Icon name="battery" />
      </span>
    </div>
  );
}

/**
 * A phone: a glass bezel around a screen laid out at 390x844 logical pixels and scaled to the
 * frame (`--ffp-phone-k`, exact from JS, stepped by CSS without it). `variant="hero"` is c6's frame
 * at PHONE_FRAME; "inline" sizes it by the parent.
 */
export function PhoneFrame({
  children,
  label,
  variant = "inline",
  decorative = false,
  className,
}: {
  children: ReactNode;
  /** What the phone shows, for assistive tech ("Example: the FirstFifty feed"). */
  label?: string;
  variant?: "hero" | "inline";
  decorative?: boolean;
  className?: string;
}) {
  return (
    <figure
      className={cx("ffp-phone", className)}
      data-ffp-phone=""
      data-variant={variant}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : "group"}
    >
      <div className="ffp-phone__screen">
        <StatusBar />
        {children}
      </div>
    </figure>
  );
}
