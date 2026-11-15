import { test } from "node:test";
import assert from "node:assert/strict";
import { nextState } from "./uptime";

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
