import { randomBytes } from "node:crypto";
import { toUiFindings } from "./audit/fixPrompt";
import type { Report } from "./audit/types";
import { getDb, getReport } from "./db";
import type { Locale } from "./i18n";

/**
 * A report wrapped for one client: a personal intro, only the findings the owner
 * wants to show, and a way to answer. The random token is the only key to it.
 */
export type ClientKind = "audit" | "handover";

export interface ClientReport {
  token: string;
  userId: number;
  reportId: string;
  kind: ClientKind;
  locale: Locale;
  clientName: string;
  intro: string;
  /** What the owner did, one per line (handover). */
  doneItems: string;
  hidden: string[];
  createdAt: number;
  views: number;
  lastViewAt: number | null;
}

interface Row {
  token: string; user_id: number; report_id: string; kind: ClientKind; locale: Locale; client_name: string; intro: string;
  done_items: string; hidden_checks: string; created_at: number; views: number; last_view_at: number | null;
}

const fromRow = (r: Row): ClientReport => ({
  token: r.token, userId: r.user_id, reportId: r.report_id, kind: r.kind, locale: r.locale, clientName: r.client_name, intro: r.intro,
  doneItems: r.done_items, hidden: JSON.parse(r.hidden_checks) as string[], createdAt: r.created_at, views: r.views, lastViewAt: r.last_view_at,
});

export function createClientReport(
  userId: number,
  c: Pick<ClientReport, "reportId" | "kind" | "locale" | "clientName" | "intro">
): string {
  const token = randomBytes(18).toString("base64url");
  getDb()
    .prepare("INSERT INTO client_reports (token, user_id, report_id, kind, locale, client_name, intro, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(token, userId, c.reportId, c.kind, c.locale, c.clientName, c.intro, Date.now());
  return token;
}

/** For the client's link; a deleted report doesn't exist any more. */
export function openClientReport(token: string): { client: ClientReport; report: Report } | null {
  const row = getDb().prepare("SELECT * FROM client_reports WHERE token = ? AND revoked_at IS NULL").get(token) as Row | undefined;
  const report = row && getReport(row.report_id);
  return row && report ? { client: fromRow(row), report } : null;
}

/** Ownership is part of the lookup, as everywhere in the account. */
export function ownClientReport(userId: number, token: string) {
  const open = openClientReport(token);
  return open?.client.userId === userId ? open : null;
}

export const visibleFindings = (client: ClientReport, report: Report, locale: Locale) =>
  toUiFindings(report, locale).filter((f) => !client.hidden.includes(f.checkId));

export function updateClientReport(
  userId: number,
  token: string,
  f: Pick<ClientReport, "clientName" | "kind" | "intro" | "doneItems" | "hidden">
): void {
  getDb()
    .prepare("UPDATE client_reports SET client_name = ?, kind = ?, intro = ?, done_items = ?, hidden_checks = ? WHERE token = ? AND user_id = ?")
    .run(f.clientName, f.kind, f.intro, f.doneItems, JSON.stringify(f.hidden), token, userId);
}

export function setClientReportAudit(userId: number, token: string, reportId: string): void {
  getDb().prepare("UPDATE client_reports SET report_id = ? WHERE token = ? AND user_id = ?").run(reportId, token, userId);
}

/** The link stops working at once and the client's answers go with it. */
export function deleteClientReport(userId: number, token: string): void {
  getDb().prepare("DELETE FROM client_reports WHERE token = ? AND user_id = ?").run(token, userId);
}

export interface ClientReportRow extends ClientReport {
  host: string;
  overall: number;
  answers: number;
}

export function listClientReports(userId: number): ClientReportRow[] {
  const rows = getDb()
    .prepare(
      `SELECT c.*, r.url, r.overall, (SELECT COUNT(*) FROM client_feedback f WHERE f.token = c.token) answers
       FROM client_reports c JOIN reports r ON r.id = c.report_id
       WHERE c.user_id = ? AND c.revoked_at IS NULL ORDER BY c.created_at DESC`
    )
    .all(userId) as (Row & { url: string; overall: number; answers: number })[];
  return rows.map((r) => ({ ...fromRow(r), host: new URL(r.url).hostname.replace(/^www\./, ""), overall: r.overall, answers: r.answers }));
}

export function countClientView(token: string): boolean {
  return (
    getDb().prepare("UPDATE client_reports SET views = views + 1, last_view_at = ? WHERE token = ? AND revoked_at IS NULL").run(Date.now(), token).changes > 0
  );
}

export interface ClientFeedback {
  id: number;
  ts: number;
  kind: "wants" | "thanks";
  checks: string[];
  message: string;
}

export function saveClientFeedback(token: string, kind: ClientFeedback["kind"], checks: string[], message: string): void {
  getDb()
    .prepare("INSERT INTO client_feedback (token, ts, kind, checks, message) VALUES (?, ?, ?, ?, ?)")
    .run(token, Date.now(), kind, JSON.stringify(checks), message);
}

export function listClientFeedback(token: string): ClientFeedback[] {
  return (
    getDb().prepare("SELECT id, ts, kind, checks, message FROM client_feedback WHERE token = ? ORDER BY ts DESC").all(token) as (Omit<ClientFeedback, "checks"> & {
      checks: string;
    })[]
  ).map((f) => ({ ...f, checks: JSON.parse(f.checks) as string[] }));
}
