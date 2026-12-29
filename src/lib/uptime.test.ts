import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAlertMail, nextState, share, summarizeDays } from "./uptime";

test("one failed check is a blip, two in a row is an outage", () => {
  let s = nextState("up", 0, false);
  assert.deepEqual(s, { state: "up", fails: 1, alert: null });
  s = nextState(s.state, s.fails, false);
  assert.deepEqual(s, { state: "down", fails: 2, alert: "down" });
  s = nextState(s.state, s.fails, false);
  assert.equal(s.alert, null, "no repeated down e-mails");
  s = nextState(s.state, s.fails, true);
  assert.deepEqual(s, { state: "up", fails: 0, alert: "up" });
});

test("first ever check never sends a 'back up' e-mail", () => {
  assert.equal(nextState(null, 0, true).alert, null);
});

test("a site that is down from the very first check still alerts", () => {
  const s = nextState(null, 0, false);
  assert.equal(nextState(s.state, s.fails, false).alert, "down");
});

test("day summary: share of ok checks, avg of ok response times, gaps stay null", () => {
  const now = Date.UTC(2026, 10, 15, 12);
  const h = 3_600_000;
  const rows = [
    { at: now - 2 * h, ok: 1, ms: 100 },
    { at: now - h, ok: 0, ms: null },
    { at: now, ok: 1, ms: 300 },
    { at: now - 2 * 86_400_000, ok: 1, ms: 50 },
  ];
  const days = summarizeDays(rows, now, 3);
  assert.deepEqual(days.map((d) => d.pct), [1, null, 2 / 3]);
  assert.equal(days[2].avgMs, 200);
  assert.equal(days[1].checks, 0);
  assert.equal(share(rows, now - 3 * h), 2 / 3);
  assert.equal(share([], 0), null);
});

test("one e-mail lists everything that changed and what is still down", () => {
  const now = 10 * 3_600_000;
  const site = (host: string) => ({ id: host, host, detail: "HTTP 503", since: now - 30 * 60_000 });
  const down = buildAlertMail([site("a.cz"), site("b.cz")], [], [], now);
  assert.match(down.subject, /Nedostupné weby: 2 .* 2 sites down/);
  assert.match(down.text, /Nově nedostupné:\n- a\.cz \(HTTP 503\)\n- b\.cz/);
  assert.match(down.html, /b\.cz[\s\S]*HTTP 503/);
  assert.doesNotMatch(down.text, /Stále nedostupné|Zase běží/);
  const up = buildAlertMail([], [site("a.cz")], [site("b.cz")], now);
  assert.match(up.subject, /a\.cz zase běží, stále nedostupné: 1/);
  assert.match(up.text, /Zase běží:\n- a\.cz \(výpadek trval asi 30 min\)\n\nStále nedostupné:\n- b\.cz \(HTTP 503, už 30 min\)/);
});
