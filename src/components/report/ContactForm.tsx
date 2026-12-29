"use client";

import { useState } from "react";
import type { Locale } from "@/lib/i18n";

export interface ContactLabels {
  title: string;
  text: string;
  name: string;
  email: string;
  message: string;
  messagePrefill: string;
  messagePrefillWp: string;
  send: string;
  sending: string;
  sent: string;
  error: string;
  privacy: string;
}

export function ContactForm({
  labels,
  locale,
  reportId,
  contactEmail,
  privacyLink,
  wordpress,
}: {
  labels: ContactLabels;
  locale: Locale;
  reportId?: string;
  contactEmail: string;
  privacyLink: { href: string; label: string };
  wordpress?: boolean;
}) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "sending") return;
    const fd = new FormData(e.currentTarget);
    setState("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: fd.get("name"),
          email: fd.get("email"),
          message: fd.get("message"),
          website: fd.get("website"), // honeypot
          locale,
          reportId,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        console.error("Contact form submission failed", data);
      }
      setState(res.ok ? "sent" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <section
      id="hire"
      aria-labelledby="hire-title"
      className="sheet p-6 sm:p-10"
    >
      <h2 id="hire-title" className="mb-2 text-2xl font-bold">
        {labels.title}
      </h2>
      <p className="mb-6 max-w-2xl leading-relaxed text-muted">{labels.text}</p>

      {state === "sent" ? (
        <p role="status" className="text-lg font-semibold text-score-green">
          {labels.sent}
        </p>
      ) : (
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 max-w-2xl">
          <div>
            <label htmlFor="hire-name" className="block text-sm font-medium mb-1.5">
              {labels.name}
            </label>
            <input id="hire-name" name="name" required autoComplete="name" className="field" />
          </div>
          <div>
            <label htmlFor="hire-email" className="block text-sm font-medium mb-1.5">
              {labels.email}
            </label>
            <input
              id="hire-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="field"
            />
          </div>
          {/* honeypot — hidden from real users, tempting for bots */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="hire-website">Website</label>
            <input id="hire-website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="hire-message" className="block text-sm font-medium mb-1.5">
              {labels.message}
            </label>
            <textarea
              id="hire-message"
              name="message"
              required
              rows={4}
              defaultValue={wordpress ? labels.messagePrefillWp : labels.messagePrefill}
              className="field"
            />
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
            <button
              type="submit"
              disabled={state === "sending"}
              className="btn btn-main"
            >
              {state === "sending" ? labels.sending : labels.send}
            </button>
            {state === "error" && (
              <p role="alert" className="text-sm text-score-red">
                {labels.error}{" "}
                <a className="underline" href={`mailto:${contactEmail}`}>
                  {contactEmail}
                </a>
              </p>
            )}
          </div>
          <p className="sm:col-span-2 text-sm text-muted">{labels.privacy}{" "}
            <a className="underline hover:text-foreground" href={privacyLink.href}>{privacyLink.label}</a>
          </p>
        </form>
      )}
    </section>
  );
}
