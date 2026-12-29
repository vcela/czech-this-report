"use server";

import { headers } from "next/headers";
import { getDb } from "@/lib/db";
import { isLocale } from "@/lib/i18n";
import { PLANS } from "@/lib/i18n/monitoring";
import { TO_EMAIL, sendMail } from "@/lib/mail";
import { waitlistMail } from "@/lib/mails";
import { clientIp, rateLimited } from "@/lib/rateLimit";
import { logUse } from "@/lib/usage";

export type WaitlistState = { done?: true; error?: "email" | "rate-limit"; email?: string; note?: string; plan?: string } | undefined;

export async function joinWaitlist(_prev: WaitlistState, fd: FormData): Promise<WaitlistState> {
  if (fd.get("website")) return { done: true }; // honeypot
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const note = String(fd.get("note") ?? "").trim().slice(0, 2000);
  const plan = PLANS.find((p) => p.id === fd.get("plan"))?.id ?? "unsure";
  if (rateLimited("waitlist", clientIp(await headers()), 5)) return { error: "rate-limit", email, note, plan };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "email", email, note, plan };
  const l = String(fd.get("locale"));
  const locale = isLocale(l) ? l : "en";
  // Signing up again just updates the choice; the answer never says the address was already there.
  const known = getDb().prepare("SELECT 1 FROM waitlist WHERE email = ?").get(email);
  getDb()
    .prepare(
      `INSERT INTO waitlist (email, plan, note, locale, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET plan = excluded.plan, note = CASE WHEN excluded.note = '' THEN note ELSE excluded.note END`
    )
    .run(email, plan, note, locale, new Date().toISOString());
  if (!known) {
    logUse("waitlist", plan);
    await sendMail(TO_EMAIL, waitlistMail({ locale, email, plan, note }), email);
  }
  return { done: true };
}
