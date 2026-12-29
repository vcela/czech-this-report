import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";
import type { Report } from "./audit/types";
import { RETENTION } from "./site";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  db = new Database(path.join(DATA_DIR, "reports.db"));
  db.pragma("journal_mode = WAL");
  // Every query runs on the web server's only thread, so a slow disk stalls all
  // visitors. NORMAL skips the fsync per write; in WAL mode a power cut can lose
  // the last few writes but never corrupts the file.
  db.pragma("synchronous = NORMAL");
  db.pragma("cache_size = -16000");
  db.pragma("temp_store = MEMORY");
  // Deleted rows are overwritten instead of lingering in free pages.
  db.pragma("secure_delete = FAST");
  db.exec(`
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      overall INTEGER NOT NULL,
      data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_reports_url ON reports(url, created_at);
    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_id TEXT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      host TEXT NOT NULL,
      verify_token TEXT NOT NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (user_id, host)
    );
    CREATE TABLE IF NOT EXISTS site_reports (
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      report_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (site_id, report_id)
    );
    -- ponytail: raw events, aggregated at read time. Fine for small sites;
    -- add daily rollup tables when a site sends millions of rows.
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      ts INTEGER NOT NULL,
      day TEXT NOT NULL,
      type TEXT NOT NULL,
      visitor TEXT NOT NULL,
      entry INTEGER NOT NULL DEFAULT 0,
      path TEXT,
      source TEXT,
      source_label TEXT,
      campaign TEXT,
      query TEXT,
      name TEXT,
      value REAL,
      device TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_events_day ON events(site_id, day, type, visitor, entry);
    DROP INDEX IF EXISTS idx_events_site_day;
    CREATE INDEX IF NOT EXISTS idx_events_entry ON events(site_id, visitor, ts) WHERE entry = 1;
    CREATE INDEX IF NOT EXISTS idx_events_conv ON events(site_id, ts) WHERE type IN ('form','event');
    CREATE INDEX IF NOT EXISTS idx_events_campaign ON events(site_id, campaign) WHERE campaign IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_events_visitor ON events(site_id, visitor, ts);
    CREATE TABLE IF NOT EXISTS daily_salt (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS google_tokens (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      refresh_token TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS api_cache (
      key TEXT PRIMARY KEY,
      fetched_at INTEGER NOT NULL,
      data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS url_index (
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      url TEXT NOT NULL,
      verdict TEXT,
      coverage TEXT,
      last_crawl TEXT,
      checked_at INTEGER NOT NULL,
      PRIMARY KEY (site_id, url)
    );
    CREATE TABLE IF NOT EXISTS bot_hits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      ts INTEGER NOT NULL,
      bot TEXT NOT NULL,
      verified INTEGER,
      path TEXT,
      status INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_bot_hits ON bot_hits(site_id, ts);
    CREATE TABLE IF NOT EXISTS geo_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      run_at INTEGER NOT NULL,
      prompt TEXT NOT NULL,
      cited INTEGER NOT NULL,
      mentioned INTEGER NOT NULL,
      cited_urls TEXT NOT NULL,
      answer TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_geo ON geo_results(site_id, run_at);
    CREATE TABLE IF NOT EXISTS ai_suggestions (
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      data TEXT NOT NULL,
      PRIMARY KEY (site_id, kind)
    );
    CREATE TABLE IF NOT EXISTS competitors (
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      domain TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL,
      report_id TEXT,
      added_at INTEGER NOT NULL,
      PRIMARY KEY (site_id, domain)
    );
    CREATE TABLE IF NOT EXISTS ai_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      site_id TEXT,
      ts INTEGER NOT NULL,
      day TEXT NOT NULL,
      month TEXT NOT NULL,
      kind TEXT NOT NULL,
      credits INTEGER NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      searches INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_ai_usage ON ai_usage(user_id, month);
    CREATE TABLE IF NOT EXISTS site_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS campaign_costs (
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      campaign TEXT NOT NULL,
      amount REAL NOT NULL,
      PRIMARY KEY (site_id, campaign)
    );
    CREATE TABLE IF NOT EXISTS uptime_checks (
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      at INTEGER NOT NULL,
      ok INTEGER NOT NULL,
      ms INTEGER,
      detail TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_uptime_checks_ok ON uptime_checks(site_id, at, ok, ms);
    DROP INDEX IF EXISTS idx_uptime_checks;
    CREATE TABLE IF NOT EXISTS uptime_incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      started_at INTEGER NOT NULL,
      ended_at INTEGER,
      detail TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_uptime_incidents ON uptime_incidents(site_id, started_at);
    -- What happens in the public tool: counts only, nothing about the visitor.
    CREATE TABLE IF NOT EXISTS tool_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts INTEGER NOT NULL,
      day TEXT NOT NULL,
      kind TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      ms INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_tool_events ON tool_events(ts, kind, detail, ms);
    CREATE TABLE IF NOT EXISTS client_reports (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      report_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      locale TEXT NOT NULL,
      client_name TEXT NOT NULL,
      intro TEXT NOT NULL DEFAULT '',
      done_items TEXT NOT NULL DEFAULT '',
      hidden_checks TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL,
      revoked_at INTEGER,
      views INTEGER NOT NULL DEFAULT 0,
      last_view_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_client_reports ON client_reports(user_id, created_at);
    CREATE TABLE IF NOT EXISTS client_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL REFERENCES client_reports(token) ON DELETE CASCADE,
      ts INTEGER NOT NULL,
      kind TEXT NOT NULL,
      checks TEXT NOT NULL DEFAULT '[]',
      message TEXT NOT NULL DEFAULT '',
      seen_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_client_feedback ON client_feedback(token, ts);
    CREATE TABLE IF NOT EXISTS waitlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      plan TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      locale TEXT NOT NULL,
      created_at TEXT NOT NULL,
      seen_at INTEGER
    );
  `);
  // Columns added after the first release (SQLite has no ADD COLUMN IF NOT EXISTS).
  for (const col of [
    "goal_paths TEXT NOT NULL DEFAULT ''",
    "gsc_property TEXT",
    "indexnow_key TEXT",
    "indexnow_last_at INTEGER",
    "bot_key TEXT",
    "geo_prompts TEXT NOT NULL DEFAULT ''",
    "brand TEXT NOT NULL DEFAULT ''",
    "snippet_found_at INTEGER",
    "indexnow_ok_at INTEGER",
    "indexnow_error TEXT",
    "group_id INTEGER REFERENCES site_groups(id) ON DELETE SET NULL",
    "uptime_on INTEGER NOT NULL DEFAULT 1",
    "up_state TEXT",
    "up_fails INTEGER NOT NULL DEFAULT 0",
    "up_changed_at INTEGER",
    "up_checked_at INTEGER",
    "up_detail TEXT",
  ]) {
    try {
      db.exec(`ALTER TABLE sites ADD COLUMN ${col}`);
    } catch {
      /* already there */
    }
  }
  for (const col of ["reports ADD COLUMN owner_id INTEGER", "reports ADD COLUMN screenshot TEXT", "leads ADD COLUMN seen_at INTEGER"]) {
    try {
      db.exec(`ALTER TABLE ${col}`);
    } catch {
      /* already there */
    }
  }
  // Sites added before these keys existed.
  db.exec(`UPDATE sites SET indexnow_key = lower(hex(randomblob(16))) WHERE indexnow_key IS NULL;
           UPDATE sites SET bot_key = lower(hex(randomblob(24))) WHERE bot_key IS NULL;`);
  db.pragma("foreign_keys = ON");
  bootstrapAdmin(db);
  prune(db);
  return db;
}

/**
 * First account from ADMIN_EMAIL / ADMIN_PASSWORD, so a fresh deploy needs no
 * shell. Only while no account exists — it never overwrites a password, so
 * the variables are harmless if left set, but best removed after first login.
 * Hash format matches verifyPassword in auth.ts and scripts/create-user.mjs.
 */
function bootstrapAdmin(conn: Database.Database): void {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return;
  if (password.length < 12) {
    console.error("ADMIN_PASSWORD must be at least 12 characters; no account created.");
    return;
  }
  if (conn.prepare("SELECT 1 FROM users LIMIT 1").get()) return;
  const salt = randomBytes(16);
  const hash = `scrypt$${salt.toString("hex")}$${scryptSync(password, salt, 64).toString("hex")}`;
  conn
    .prepare("INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)")
    .run(email, hash, new Date().toISOString());
  console.log(`Created the first account for ${email}`);
}

/** Enforce the retention published in the privacy policy: on start and daily from the scheduler. */
export function prune(conn: Database.Database = getDb()): void {
  const cutoff = (days: number) =>
    new Date(Date.now() - days * 86_400_000).toISOString();
  try {
    conn
      // Reports of a registered site are its history; they live as long as the site does.
      .prepare(
        `DELETE FROM reports WHERE created_at < ? AND id NOT IN (SELECT report_id FROM site_reports)
         AND id NOT IN (SELECT report_id FROM client_reports WHERE revoked_at IS NULL)`
      )
      .run(cutoff(RETENTION.reportDays));
    conn.prepare("DELETE FROM sessions WHERE expires_at < ?").run(new Date().toISOString());
    const analyticsCutoff = Date.now() - RETENTION.analyticsDays * 86_400_000;
    conn.prepare("DELETE FROM events WHERE ts < ?").run(analyticsCutoff);
    conn.prepare("DELETE FROM bot_hits WHERE ts < ?").run(analyticsCutoff);
    conn.prepare("DELETE FROM geo_results WHERE run_at < ?").run(analyticsCutoff);
    conn.prepare("DELETE FROM uptime_incidents WHERE started_at < ?").run(analyticsCutoff);
    conn.prepare("DELETE FROM ai_usage WHERE ts < ?").run(analyticsCutoff);
    conn.prepare("DELETE FROM tool_events WHERE ts < ?").run(analyticsCutoff);
    conn.prepare("DELETE FROM client_feedback WHERE ts < ?").run(Date.now() - RETENTION.leadDays * 86_400_000);
    conn.prepare("DELETE FROM client_reports WHERE created_at < ?").run(Date.now() - RETENTION.clientReportDays * 86_400_000);
    conn.prepare("DELETE FROM waitlist WHERE created_at < ?").run(cutoff(RETENTION.waitlistDays));
    conn.prepare("DELETE FROM api_cache WHERE fetched_at < ?").run(Date.now() - 7 * 86_400_000);
    conn
      .prepare("DELETE FROM leads WHERE created_at < ?")
      .run(cutoff(RETENTION.leadDays));
  } catch (error) {
    // Never let housekeeping take the site down.
    console.error("Retention prune failed", error);
  }
}

/** `ownerId` makes the report private: only that account opens it (clients get their own link). */
export function saveReport(report: Report, ownerId: number | null = null): void {
  getDb()
    .prepare("INSERT INTO reports (id, url, created_at, overall, data, owner_id) VALUES (?, ?, ?, ?, ?, ?)")
    .run(report.id, report.url, report.createdAt, report.overall, JSON.stringify(report), ownerId);
}

export function updateReport(report: Report, screenshot: string | null): void {
  getDb()
    .prepare("UPDATE reports SET overall = ?, data = ?, screenshot = ? WHERE id = ?")
    .run(report.overall, JSON.stringify(report), screenshot, report.id);
}

export function getReportMeta(id: string): { ownerId: number | null; screenshot: string | null } | null {
  const row = getDb().prepare("SELECT owner_id, screenshot FROM reports WHERE id = ?").get(id) as
    | { owner_id: number | null; screenshot: string | null }
    | undefined;
  return row ? { ownerId: row.owner_id, screenshot: row.screenshot } : null;
}

export function getReport(id: string): Report | null {
  const row = getDb()
    .prepare("SELECT data FROM reports WHERE id = ?")
    .get(id) as { data: string } | undefined;
  if (!row) return null;
  const report = JSON.parse(row.data) as Report;
  // A restart in the middle of a PageSpeed run would leave the report waiting forever.
  if (report.perf.source === "pending" && Date.now() - Date.parse(report.createdAt) > 3 * 60_000) report.perf.source = "basic";
  return report;
}

export function saveLead(lead: {
  reportId?: string;
  name: string;
  email: string;
  message: string;
}): void {
  getDb()
    .prepare(
      "INSERT INTO leads (report_id, name, email, message, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .run(
      lead.reportId ?? null,
      lead.name,
      lead.email,
      lead.message,
      new Date().toISOString()
    );
}

const inFlight = new Map<string, Promise<unknown>>();

/**
 * Memoise a slow external call (Google, OpenAI) in the database for `ttlMs`.
 * Up to `staleMs` past that the old value is returned at once and refreshed in
 * the background, so a page never waits for someone else's API.
 */
export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>, staleMs = 0): Promise<T> {
  const conn = getDb();
  const row = conn.prepare("SELECT fetched_at, data FROM api_cache WHERE key = ?").get(key) as
    | { fetched_at: number; data: string }
    | undefined;
  const age = row ? Date.now() - row.fetched_at : Infinity;
  if (row && age < ttlMs) return JSON.parse(row.data) as T;
  let job = inFlight.get(key) as Promise<T> | undefined;
  if (!job) {
    job = fn()
      .then((fresh) => {
        // dropCached() while the call ran: the result belongs to the old state, so don't store it.
        if (inFlight.get(key) === job)
          conn
            .prepare("INSERT OR REPLACE INTO api_cache (key, fetched_at, data) VALUES (?, ?, ?)")
            .run(key, Date.now(), JSON.stringify(fresh));
        return fresh;
      })
      .finally(() => {
        if (inFlight.get(key) === job) inFlight.delete(key);
      });
    inFlight.set(key, job);
  }
  if (row && age < ttlMs + staleMs) {
    job.catch((e) => console.error(`Background refresh failed for ${key.split(":")[0]}`, e));
    return JSON.parse(row.data) as T;
  }
  return job;
}

export function dropCached(prefix: string): void {
  for (const k of inFlight.keys()) if (k.startsWith(prefix)) inFlight.delete(k);
  getDb().prepare("DELETE FROM api_cache WHERE substr(key, 1, ?) = ?").run(prefix.length, prefix);
}

const memory = new Map<string, { until: number; value: unknown }>();

/** Keep the result of a heavy local query for a minute; the key must hold everything it depends on. */
export function memo<T>(key: string, fn: () => T, ttlMs = 60_000): T {
  const hit = memory.get(key);
  if (hit && hit.until > Date.now()) return hit.value as T;
  const value = fn();
  if (memory.size > 500) memory.clear();
  memory.set(key, { until: Date.now() + ttlMs, value });
  return value;
}
