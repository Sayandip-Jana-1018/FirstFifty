import { GlassSurface, cx } from "@firstfifty/glass-web";
import { Icon, type IconName } from "./icons";
import "./product.css";

export type AlertChannel = "chat" | "push" | "email";

export interface AlertBubbleProps {
  channel: AlertChannel;
  /** "New: Backend Engineer, Bengaluru" */
  title: string;
  /** "posted 2 min ago · Official careers page" */
  detail?: string;
  /** "now", "1 min". */
  time?: string;
  className?: string;
}

const CHANNEL: Record<AlertChannel, { icon: IconName; label: string; from: string }> = {
  chat: { icon: "chat", label: "Chat alert", from: "FirstFifty alerts bot" },
  push: { icon: "bell", label: "Push notification", from: "FirstFifty" },
  email: { icon: "mail", label: "Email alert", from: "FirstFifty alerts" },
};

/**
 * One job alert as it arrives: a chat message, a push notification or an email. Generic channel
 * icons only, never another app's logo.
 */
export function AlertBubble({ channel, title, detail, time = "now", className }: AlertBubbleProps) {
  const c = CHANNEL[channel];
  return (
    <GlassSurface
      material="frost"
      radius={channel === "push" ? "tile" : "card"}
      elevation="floating"
      className={cx("ffp-alert", className)}
      data-channel={channel}
      role="group"
      aria-label={c.label}
    >
      <span className="ffp-alert__icon" aria-hidden="true">
        <Icon name={c.icon} />
      </span>
      <div className="ffp-alert__body">
        <p className="ffp-alert__from">
          <span>{channel === "email" ? `From: ${c.from}` : c.from}</span>
          <span className="ffp-alert__time">{time}</span>
        </p>
        <p className="ffp-alert__title">{title}</p>
        {detail && <p className="ffp-alert__detail">{detail}</p>}
      </div>
    </GlassSurface>
  );
}
