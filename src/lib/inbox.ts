import { isOwner, type User } from "./auth";
import { getDb } from "./db";

/** Everything people sent: answers from clients, enquiries and the waitlist. "Done" is `seen_at`. */
export type InboxKind = "feedback" | "lead" | "waitlist";

export interface InboxItem {
  kind: InboxKind;
  id: number;
  ts: number;
  done: boolean;
  /** Who wrote: client's name, or the sender's name. */
  who: string;
  email: string | null;
  message: string;
  /** feedback: wants/thanks; waitlist: plan */
  detail: string;
  checks: string[];
  token: string | null;
  reportId: string | null;
}

const FEEDBACK = "client_feedback f JOIN client_reports c ON c.token = f.token WHERE c.user_id = ?";

export function inbox(user: User): InboxItem[] {
  const db = getDb();
  const items: InboxItem[] = (
    db.prepare(`SELECT f.id, f.ts, f.seen_at, f.kind detail, f.checks, f.message, f.token, c.client_name who FROM ${FEEDBACK}`).all(user.id) as {
      id: number; ts: number; seen_at: number | null; detail: string; checks: string; message: string; token: string; who: string;
    }[]
  ).map((r) => ({ kind: "feedback", id: r.id, ts: r.ts, done: !!r.seen_at, who: r.who, email: null, message: r.message, detail: r.detail, checks: JSON.parse(r.checks), token: r.token, reportId: null }));
  if (isOwner(user)) {
    for (const r of db.prepare("SELECT * FROM leads").all() as { id: number; report_id: string | null; name: string; email: string; message: string; created_at: string; seen_at: number | null }[])
      items.push({ kind: "lead", id: r.id, ts: Date.parse(r.created_at), done: !!r.seen_at, who: r.name, email: r.email, message: r.message, detail: "", checks: [], token: null, reportId: r.report_id });
    for (const r of db.prepare("SELECT * FROM waitlist").all() as { id: number; email: string; plan: string; note: string; created_at: string; seen_at: number | null }[])
      items.push({ kind: "waitlist", id: r.id, ts: Date.parse(r.created_at), done: !!r.seen_at, who: r.email, email: r.email, message: r.note, detail: r.plan, checks: [], token: null, reportId: null });
  }
  return items.sort((a, b) => b.ts - a.ts);
}

export function inboxCount(user: User): number {
  const db = getDb();
  const n = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;
  let sum = n(`SELECT COUNT(*) n FROM ${FEEDBACK} AND f.seen_at IS NULL`, user.id);
  if (isOwner(user)) sum += n("SELECT COUNT(*) n FROM leads WHERE seen_at IS NULL") + n("SELECT COUNT(*) n FROM waitlist WHERE seen_at IS NULL");
  return sum;
}

export function setInboxDone(user: User, kind: string, id: number, done: boolean): void {
  const at = done ? Date.now() : null;
  const db = getDb();
  if (kind === "feedback")
    db.prepare("UPDATE client_feedback SET seen_at = ? WHERE id = ? AND token IN (SELECT token FROM client_reports WHERE user_id = ?)").run(at, id, user.id);
  else if (isOwner(user) && kind === "lead") db.prepare("UPDATE leads SET seen_at = ? WHERE id = ?").run(at, id);
  else if (isOwner(user) && kind === "waitlist") db.prepare("UPDATE waitlist SET seen_at = ? WHERE id = ?").run(at, id);
}
