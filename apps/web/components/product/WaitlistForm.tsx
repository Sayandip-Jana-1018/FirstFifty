"use client";

import { useId, useState, type FormEvent } from "react";
import { GlassButton, cx } from "@firstfifty/glass-web";
import "./product.css";

type Status = "idle" | "invalid" | "done";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * The waitlist sign-up. It sends nothing yet: no request, no storage, nothing in the URL.
 * method="dialog" means even a submit without JavaScript goes nowhere.
 */
export function WaitlistForm({ className }: { className?: string }) {
  const id = useId();
  const [status, setStatus] = useState<Status>("idle");

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem("email") as HTMLInputElement | null;
    const value = input?.value.trim() ?? "";
    if (!EMAIL.test(value)) {
      setStatus("invalid");
      input?.focus();
      return;
    }
    setStatus("done");
  };

  return (
    <form
      method="dialog"
      noValidate
      onSubmit={onSubmit}
      className={cx("ffp-waitlist", className)}
      aria-describedby={`${id}-hint`}
    >
      <label htmlFor={`${id}-email`} className="ffp-waitlist__label">
        Email address
      </label>
      <div className="ffp-waitlist__row">
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          spellCheck={false}
          placeholder="you@example.com"
          className="ff-glass ffp-waitlist__input"
          data-material="frost"
          data-radius="pill"
          data-elevation="flat"
          aria-invalid={status === "invalid" || undefined}
          aria-describedby={status === "invalid" ? `${id}-error` : undefined}
          onChange={() => status !== "idle" && setStatus("idle")}
        />
        <GlassButton type="submit" size="lg" className="ffp-waitlist__submit">
          Join the waitlist
        </GlassButton>
      </div>
      <p id={`${id}-hint`} className="ffp-waitlist__hint">
        The waitlist opens soon. This form doesn&rsquo;t send anything yet.
      </p>
      {status === "invalid" && (
        <p id={`${id}-error`} className="ffp-waitlist__error">
          Enter an email address like name@example.com.
        </p>
      )}
      <p className="ffp-waitlist__status" role="status" aria-live="polite">
        {status === "done" ? "Thanks. The waitlist opens soon; nothing was sent." : ""}
      </p>
    </form>
  );
}
