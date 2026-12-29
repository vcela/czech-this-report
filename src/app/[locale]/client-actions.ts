"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser, requireUser } from "@/lib/auth";
import { assertPublicHost, normalizeUrl } from "@/lib/audit/fetcher";
import { auditSlotFree } from "@/lib/audit/isolate";
import {
  createClientReport, deleteClientReport, openClientReport, ownClientReport, saveClientFeedback, setClientReportAudit, updateClientReport, visibleFindings,
} from "@/lib/clientReports";
import { getDb } from "@/lib/db";
import { isLocale, type Locale } from "@/lib/i18n";
import { clientDict } from "@/lib/i18n/clients";
import { setInboxDone } from "@/lib/inbox";
import { sendMail } from "@/lib/mail";
import { clientIp, rateLimited } from "@/lib/rateLimit";
import { SITE_URL } from "@/lib/site";
import { startAudit } from "@/lib/startAudit";
import { logUse } from "@/lib/usage";

const str = (fd: FormData, key: string, max: number) => String(fd.get(key) ?? "").trim().slice(0, max);
const loc = (fd: FormData, key = "locale"): Locale => {
  const l = String(fd.get(key) ?? "");
  return isLocale(l) ? l : "en";
};
const kindOf = (fd: FormData) => (fd.get("kind") === "handover" ? "handover" : "audit");

export type CreateState = { error: "url" | "name" | "audit" | "busy"; url: string; name: string; kind: string } | undefined;

export async function createClientReportAction(_prev: CreateState, fd: FormData): Promise<CreateState> {
  const locale = loc(fd);
  const user = await requireUser(locale);
  const kind = kindOf(fd);
  const clientName = str(fd, "name", 100);
  const typed = str(fd, "url", 500);
  const fail = (error: NonNullable<CreateState>["error"]) => ({ error, url: typed, name: clientName, kind });
  let url: string;
  try {
    url = normalizeUrl(typed);
    assertPublicHost(url);
  } catch {
    return fail("url");
  }
  if (!clientName) return fail("name");
  if (!auditSlotFree()) return fail("busy");
  let token: string;
  try {
    const { report } = await startAudit(url, { ownerId: user.id, source: "account" });
    const lang = loc(fd, "lang");
    const host = new URL(report.finalUrl).hostname.replace(/^www\./, "");
    token = createClientReport(user.id, {
      reportId: report.id, kind, locale: lang, clientName, intro: clientDict(lang).intro[kind].replace("{host}", host),
    });
  } catch (e) {
    console.error("Client report audit failed", e);
    return fail("audit");
  }
  revalidatePath(`/${locale}/dashboard/clients`);
  redirect(`/${locale}/dashboard/clients/${token}`);
}

async function owned(fd: FormData) {
  const locale = loc(fd);
  const user = await requireUser(locale);
  const open = ownClientReport(user.id, String(fd.get("token") ?? ""));
  if (!open) redirect(`/${locale}/dashboard/clients`);
  const path = `/${locale}/dashboard/clients/${open.client.token}`;
  revalidatePath(path);
  return { ...open, locale, user, path };
}

export async function updateClientReportAction(fd: FormData) {
  const { client, report, user, path } = await owned(fd);
  const shown = new Set(fd.getAll("show").map(String));
  const kind = kindOf(fd);
  const host = new URL(report.finalUrl).hostname.replace(/^www\./, "");
  const template = (k: typeof kind) => clientDict(client.locale).intro[k].replace("{host}", host);
  const typed = str(fd, "intro", 4000);
  // An untouched ready-made text follows the kind of the report; an edited one stays. Forms send CRLF line ends.
  const untouched = typed.replace(/\r\n/g, "\n").trim() === template(client.kind).trim();
  updateClientReport(user.id, client.token, {
    clientName: str(fd, "name", 100) || client.clientName,
    kind,
    intro: untouched ? template(kind) : typed,
    doneItems: str(fd, "done", 4000),
    hidden: report.findings.map((f) => f.checkId).filter((id) => !shown.has(id)),
  });
  redirect(`${path}?msg=saved`);
}

export async function rescanClientReportAction(fd: FormData) {
  const { client, report, user, path } = await owned(fd);
  if (!auditSlotFree()) redirect(`${path}?msg=busy`);
  let ok = true;
  try {
    const fresh = await startAudit(report.finalUrl, { prevId: report.id, ownerId: user.id, source: "account" });
    setClientReportAudit(user.id, client.token, fresh.report.id);
  } catch (e) {
    console.error("Client report re-audit failed", e);
    ok = false;
  }
  redirect(ok ? path : `${path}?msg=audit`);
}

export async function deleteClientReportAction(fd: FormData) {
  const { client, user, locale } = await owned(fd);
  deleteClientReport(user.id, client.token);
  redirect(`/${locale}/dashboard/clients`);
}

export async function inboxDoneAction(fd: FormData) {
  const locale = loc(fd);
  const user = await requireUser(locale);
  setInboxDone(user, String(fd.get("kind") ?? ""), Number(fd.get("id")), fd.get("done") === "1");
  revalidatePath(`/${locale}/dashboard`, "layout");
}

/* ------------------------------------------------ The client's side: public */

export type AnswerState = { sent?: "wants" | "thanks"; error?: "empty" | "rate-limit" | "gone"; message?: string } | undefined;

export async function answerAction(_prev: AnswerState, fd: FormData): Promise<AnswerState> {
  const message = str(fd, "message", 4000);
  if (rateLimited("client-answer", clientIp(await headers()), 8)) return { error: "rate-limit", message };
  const open = openClientReport(String(fd.get("token") ?? ""));
  if (!open) return { error: "gone", message };
  const { client, report } = open;
  const kind = fd.get("answer") === "thanks" ? "thanks" : "wants";
  const allowed = visibleFindings(client, report, "cs");
  const wanted = new Set(fd.getAll("check").map(String));
  // Only findings this client was really shown; anything else in the form is dropped.
  const picked = kind === "wants" ? allowed.filter((f) => wanted.has(f.checkId)) : [];
  if (kind === "wants" && !picked.length && !message) return { error: "empty" };

  // The owner trying the page out shouldn't fill their own inbox.
  if ((await getUser())?.id === client.userId) return { sent: kind };
  saveClientFeedback(client.token, kind, picked.map((f) => f.checkId), message);
  logUse("client-feedback", kind);
  const owner = getDb().prepare("SELECT email FROM users WHERE id = ?").get(client.userId) as { email: string };
  const host = new URL(report.finalUrl).hostname;
  await sendMail(
    owner.email,
    `${client.clientName}: ${kind === "thanks" ? "děkuje za report" : "odpověď na report"} (${host})`,
    [
      kind === "thanks" ? "Klient děkuje a nic dalšího nepotřebuje." : picked.length ? "Klient chce vyřešit:" : "Klient napsal zprávu.",
      ...picked.map((f) => `- ${f.title}`),
      ...(message ? ["", "Zpráva:", message] : []),
      "",
      `${SITE_URL}/cs/dashboard/clients/${client.token}`,
    ].join("\n")
  );
  return { sent: kind };
}
