import { test } from "node:test";
import assert from "node:assert/strict";
import { nextState, share, summarizeDays } from "./uptime";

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
