/**
 * Audit worker — one audit per process, then exit.
 *
 * A single audit peaks at 300–400 MB (jsdom builds a DOM, axe builds a second
 * tree over it) and V8 never returns those pages to the OS: measured, the web
 * process sat at 557 MB after three audits and a forced global.gc() moved RSS
 * by 1 MB. Hosting is billed on RSS over time, so the leftovers were most of
 * the bill — and with the container's 512 MB heap cap the third heavy audit
 * OOM-killed the whole service. Exiting the process is the only thing that
 * actually gives the memory back.
 *
 * Compiled to dist-worker/worker.js by tsconfig.worker.json (CommonJS — this
 * runs as a plain node process, not through the Next bundler).
 */
import * as nodeModule from "node:module";
(nodeModule as { enableCompileCache?: () => void }).enableCompileCache?.(); // Node 22.8+; must stay above the other imports: they are what it speeds up
import { AuditError, runAudit, type AuditHooks } from "./run";
import type { AuditErrorCode, AuditStep, Report } from "./types";

export type WorkerRequest = { url: string; prevId?: string };
export type WorkerResponse =
  | { type: "step"; step: AuditStep }
  | { type: "page"; page: Parameters<NonNullable<AuditHooks["onPage"]>>[0] }
  | { type: "fallback"; report: Report }
  | { type: "done"; report: Report }
  | { type: "error"; code: AuditErrorCode; message: string };

const send = (msg: WorkerResponse, then?: () => void) => process.send?.(msg, undefined, undefined, then);
// Exit only once the IPC frame is flushed, and hard: jsdom's requestAnimation
// Frame loop keeps the event loop alive, so a graceful exit would hang.
const reply = (msg: WorkerResponse) => send(msg, () => process.exit(0));

/** axe blocks this process for seconds, so wait until the message has really left. */
const flushed = () => new Promise<void>((r) => setImmediate(r));

process.on("message", async (req: WorkerRequest) => {
  try {
    const report = await runAudit(req.url, req.prevId, {
      onStep: (step) => void send({ type: "step", step }),
      onPage: (page) => void send({ type: "page", page }),
      onFallback: (r) => void send({ type: "fallback", report: r }),
      settle: flushed,
    });
    reply({ type: "done", report });
  } catch (e) {
    reply({
      type: "error",
      code: e instanceof AuditError ? e.code : "unreachable",
      message: e instanceof Error ? e.message : String(e),
    });
  }
});
