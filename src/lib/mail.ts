import { Resend } from "resend";
import type { BuiltMail } from "./mailTemplate";
import { CREATOR } from "./site";

const DEFAULT_FROM = "Czech Th!s Report <onboarding@resend.dev>";

/**
 * Dashboard env-var UIs (Railway, Render, Vercel…) store the value exactly
 * as typed — unlike a .env file, they don't strip a surrounding "quoted
 * string". Trim stray wrapping quotes so a value copied from .env.example
 * still parses instead of producing an invalid Resend `from` field.
 */
function unquote(raw: string): string {
  const v = raw.trim();
  if (v.length >= 2 && ((v[0] === '"' && v.endsWith('"')) || (v[0] === "'" && v.endsWith("'")))) {
    return v.slice(1, -1).trim();
  }
  return v;
}

const RESEND_API_KEY = process.env.RESEND_API_KEY?.trim() || undefined;
// Must be an address on a domain verified in Resend, or their sandbox
// address (onboarding@resend.dev) while testing without a custom domain.
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL ? unquote(process.env.RESEND_FROM_EMAIL) : DEFAULT_FROM;
/** Where enquiries and waitlist sign-ups are announced. */
export const TO_EMAIL = process.env.CONTACT_TO_EMAIL ? unquote(process.env.CONTACT_TO_EMAIL) : CREATOR.email;

// Name <email@domain> or plain email@domain — same shape Resend requires.
const FROM_PATTERN = /^([^<>]+<)?[^\s<>@"]+@[^\s<>@"]+\.[^\s<>@"]+>?$/;
if (!FROM_PATTERN.test(FROM_EMAIL)) {
  console.error(
    `RESEND_FROM_EMAIL is not a valid "Name <email@domain>" address (got: ${JSON.stringify(FROM_EMAIL)}). Falling back to the Resend sandbox address; contact-form e-mails will fail until this is fixed.`
  );
}
const SAFE_FROM_EMAIL = FROM_PATTERN.test(FROM_EMAIL) ? FROM_EMAIL : DEFAULT_FROM;

let client: Resend | null = null;
function getClient(): Resend | null {
  if (!RESEND_API_KEY) return null;
  if (!client) client = new Resend(RESEND_API_KEY);
  return client;
}

/** Returns false (never throws) when not sent: everything mailed is also in the database. */
export async function sendMail(to: string, mail: BuiltMail, replyTo?: string): Promise<boolean> {
  const resend = getClient();
  if (!resend) {
    console.warn(`RESEND_API_KEY is not set — skipping e-mail "${mail.subject}".`);
    return false;
  }
  try {
    const { error } = await resend.emails.send({ from: SAFE_FROM_EMAIL, to, replyTo, ...mail });
    if (error) console.error("Resend failed to send e-mail", error);
    return !error;
  } catch (err) {
    console.error("Resend threw while sending e-mail", err);
    return false;
  }
}
