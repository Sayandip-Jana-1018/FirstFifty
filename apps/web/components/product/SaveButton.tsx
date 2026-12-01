"use client";

import { useState } from "react";
import { cx } from "@firstfifty/glass-web";
import { Icon } from "./icons";

export interface SaveButtonProps {
  /** What is being saved, for the accessible name: "Save Backend Engineer at Example Labs". */
  subject: string;
  defaultSaved?: boolean;
  disabled?: boolean;
  /** Called after the toggle. The landing page passes nothing: saving there stays on the device. */
  onSavedChange?: (saved: boolean) => void;
  className?: string;
}

/** A round glass toggle with a bookmark. Local state only; the app wires it to the API later. */
export function SaveButton({
  subject,
  defaultSaved = false,
  disabled,
  onSavedChange,
  className,
}: SaveButtonProps) {
  const [saved, setSaved] = useState(defaultSaved);
  return (
    <button
      type="button"
      className={cx("ff-glass", "ff-press", "ffp-save", className)}
      data-material={saved ? "tint" : "clear"}
      data-radius="pill"
      data-elevation="flat"
      aria-pressed={saved}
      aria-label={`Save ${subject}`}
      disabled={disabled}
      onClick={() => {
        const next = !saved;
        setSaved(next);
        onSavedChange?.(next);
      }}
    >
      <Icon name="bookmark" />
    </button>
  );
}
