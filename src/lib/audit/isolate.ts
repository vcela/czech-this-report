import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { AuditError, runAudit, type AuditHooks } from "./run";
import type { Report } from "./types";
import type { WorkerRequest, WorkerResponse } from "./worker";

/** Built by `tsc -p tsconfig.worker.json`, which runs before `next build`. */
const WORKER = path.join(process.cwd(), "dist-worker", "worker.js");

/**
 * Cap for one audit. It can be generous precisely because the process exits
 * afterwards: a 15-second peak costs nothing on a bill that averages RSS over
 * the month, whereas the same memory held by the web process costs all month.
 * Measured: a link-heavy homepage peaks near 700 MB inside axe, so 512 was not
 * enough — the audit died where the in-process version used to kill the server.
 */
const CHILD_HEAP_MB = 1024;

/** Fetching has its own timeouts (12 + 8 s); this is the "child wedged" backstop. */
const CHILD_TIMEOUT_MS = 60_000;

/**
 * axe runs without ever yielding, so only the parent can stop it. Past this the
 * child is killed and the report goes out without the full accessibility test
 * ("conformance: unknown"). Typical pages need 1–4 s.
 */
const A11Y_TIMEOUT_MS = 20_000;

/**
 * Run one audit in a throwaway process so its memory is returned to the OS when
 * it exits, and so an out-of-memory page kills only that audit instead of the
 * web service. Falls back to running in-process when the compiled worker is not
 * there — that is `next dev`, where the tsc step has not run.
 */
export async function runAuditIsolated(url: string, prevId?: string, hooks: AuditHooks = {}): Promise<Report> {
  inFlight++;
  try {
    return fs.existsSync(WORKER) ? await runInChild(url, prevId, hooks) : await runAudit(url, prevId, hooks);
  } finally {
    inFlight--;
  }
}

/**
 * One audit holds a cheerio tree and a full jsdom window at once, so peak
 * memory scales with concurrent audits. Shared by the public API and the
 * scheduled site audits, so together they never exceed this many children.
 */
const MAX_CONCURRENT = 2;
let inFlight = 0;
export const auditSlotFree = () => inFlight < MAX_CONCURRENT;

function runInChild(url: string, prevId: string | undefined, hooks: AuditHooks): Promise<Report> {
  return new Promise<Report>((resolve, reject) => {
    // spawn(node, [script]) rather than fork(script): fork's first argument is
    // traced by the bundler as an import, and the worker is deliberately built
    // outside the Next bundle. The "ipc" slot gives us child.send() all the same.
    const child = spawn(
      process.execPath,
      [`--max-old-space-size=${CHILD_HEAP_MB}`, WORKER],
      { stdio: ["ignore", "inherit", "inherit", "ipc"] }
    );
    let settled = false;
    let fallback: Report | undefined;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      fn();
    };
    let timer = setTimeout(
      () => finish(() => reject(new AuditError("The audit timed out", "unreachable"))),
      CHILD_TIMEOUT_MS
    );

    child.on("message", (msg: WorkerResponse) => {
      if (msg.type === "step") hooks.onStep?.(msg.step);
      else if (msg.type === "page") hooks.onPage?.(msg.page);
      else if (msg.type === "fallback") {
        const report = (fallback = msg.report);
        clearTimeout(timer);
        timer = setTimeout(() => finish(() => resolve(report)), A11Y_TIMEOUT_MS);
      } else if (msg.type === "done") finish(() => resolve(msg.report));
      else finish(() => reject(new AuditError(msg.message, msg.code)));
    });
    // Covers the OOM kill and any crash: the child is gone without a reply.
    child.on("exit", () =>
      finish(() => (fallback ? resolve(fallback) : reject(new AuditError("The audit could not be completed", "unreachable"))))
    );
    child.on("error", (e) => finish(() => reject(new AuditError(e.message, "unreachable"))));

    child.send({ url, prevId } satisfies WorkerRequest);
  });
}
