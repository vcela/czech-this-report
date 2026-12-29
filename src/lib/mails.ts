import type { Locale } from "./i18n";
import { planName } from "./i18n/monitoring";
import { buildMail, type BuiltMail } from "./mailTemplate";
import { SITE_URL } from "./site";

/** Pure builders of the single e-mails; see mailTemplate.ts for what may be in them. */

const COPY = {
  cs: {
    leadSubject: "Poptávka z Czech Th!s Report", leadEyebrow: "Poptávka z Reportu",
    email: "E-mail", site: "Kontrolovaný web", openReport: "Otevřít report",
    waitSubject: "Zájem o hlídání webů", waitEyebrow: "Zájem o hlídání webů", plan: "Vybraný tarif",
    via: "Odesláno přes formulář na",
  },
  en: {
    leadSubject: "Enquiry via Czech Th!s Report", leadEyebrow: "Enquiry from Report",
    email: "E-mail", site: "Audited website", openReport: "Open the report",
    waitSubject: "Website monitoring waitlist", waitEyebrow: "Website monitoring waitlist", plan: "Chosen plan",
    via: "Sent through the form on",
  },
};

export interface LeadMail {
  locale: Locale;
  name: string;
  email: string;
  message: string;
  report?: { id: string; host: string };
}

/** Quoted in the reply to the customer. */
export function leadMail(lead: LeadMail, at = new Date()): BuiltMail {
  const t = COPY[lead.locale];
  const href = lead.report && `${SITE_URL}/${lead.locale}/report/${lead.report.id}`;
  return buildMail({
    locale: lead.locale,
    subject: `${t.leadSubject}: ${lead.name}`,
    eyebrow: t.leadEyebrow,
    heading: lead.name,
    message: lead.message,
    rows: [
      { label: t.email, value: lead.email, href: `mailto:${lead.email}` },
      ...(lead.report ? [{ label: t.site, value: lead.report.host }] : []),
    ],
    button: href ? { label: t.openReport, href } : undefined,
    via: t.via,
    siteUrl: SITE_URL,
    at,
  });
}

/** Quoted in the reply to the customer. */
export function waitlistMail(w: { locale: Locale; email: string; plan: string; note: string }, at = new Date()): BuiltMail {
  const t = COPY[w.locale];
  const plan = planName(w.locale, w.plan);
  return buildMail({
    locale: w.locale,
    subject: `${t.waitSubject}: ${plan}`,
    eyebrow: t.waitEyebrow,
    heading: w.email,
    message: w.note,
    rows: [{ label: t.plan, value: plan }],
    via: t.via,
    siteUrl: SITE_URL,
    at,
  });
}

/** For the account owner only: links to the dashboard. */
export function clientAnswerMail(
  a: { clientName: string; host: string; kind: "wants" | "thanks"; findings: string[]; message: string; token: string },
  at = new Date()
): BuiltMail {
  const thanks = a.kind === "thanks";
  return buildMail({
    locale: "cs",
    subject: `${a.clientName}: ${thanks ? "děkuje za report" : "odpověď na report"} (${a.host})`,
    eyebrow: thanks ? "Klient děkuje za report" : "Odpověď klienta na report",
    heading: a.clientName,
    message: a.message,
    rows: [{ label: "Web", value: a.host }],
    lists: a.findings.length ? [{ title: "Klient chce vyřešit", items: a.findings.map((text) => ({ text })) }] : [],
    note: thanks ? "Klient děkuje a nic dalšího nepotřebuje." : undefined,
    button: { label: "Otevřít odpověď", href: `${SITE_URL}/cs/dashboard/clients/${a.token}` },
    via: "Odesláno z",
    siteUrl: SITE_URL,
    at,
  });
}
