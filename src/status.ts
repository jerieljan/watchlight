import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import type { Signal } from "./hub";
import { controllerOwner, lockDirectory } from "./lifecycle";

const snapshot = join(lockDirectory, "status.json");
const statusRecord = Schema.Struct({
  worker: Schema.Number,
  updated: Schema.Number,
  report: Schema.String,
});
const decodeStatus = Schema.decodeUnknownSync(statusRecord);

export function explainSelection(candidates: readonly Signal[]) {
  const [first, second] = candidates;
  if (!first) return "No active signal";
  if (!second) return `${first.id} is the only signal`;
  const others = candidates
    .slice(1)
    .map((s) => `${s.id} (${s.priority})`)
    .join(", ");
  if (first.priority === second.priority)
    return `${first.id} is selected at priority ${first.priority}. A tie keeps the current signal, or uses signal ID for a new tie. Other candidates: ${others}`;
  return `${first.id} has highest priority (${first.priority}). Other candidates: ${others}`;
}

export class StatusPublisher {
  private previous: string | undefined;
  private lastWrite = -Infinity;
  private failed = false;

  publish(report: string) {
    const now = performance.now();
    if (
      now - this.lastWrite < 5000 &&
      (this.failed || report === this.previous)
    )
      return;
    this.lastWrite = now;
    try {
      writeFileSync(
        `${snapshot}.tmp`,
        JSON.stringify({
          worker: process.pid,
          updated: Date.now(),
          report,
        }),
        { mode: 0o600 },
      );
      renameSync(`${snapshot}.tmp`, snapshot);
      this.previous = report;
      this.failed = false;
    } catch {
      if (!this.failed)
        console.error(
          "Cannot publish current status; check the controller lock directory",
        );
      this.failed = true;
    }
  }
}

export function currentStatus() {
  const owner = controllerOwner();
  if (!owner) throw new Error("Watchlight is stopped.");
  if (!owner.worker && !owner.launcher)
    throw new Error("Watchlight is stopped. Its controller lock is stale.");
  if (!owner.worker)
    throw new Error(
      "The launcher is active. Worker status is unavailable during startup or shutdown.",
    );
  let data: typeof statusRecord.Type;
  try {
    data = decodeStatus(JSON.parse(readFileSync(snapshot, "utf8")));
    if (data.worker !== owner.worker) throw new Error();
  } catch {
    throw new Error(
      "The controller has no current status yet. If it predates this command, restart it once.",
    );
  }
  if (
    !owner.launcher ||
    Date.now() - data.updated > 15000 ||
    data.updated > Date.now() + 1000
  )
    throw new Error(
      "The worker status is stale. Check the foreground controller.",
    );
  return `Watchlight status at ${new Date(data.updated).toISOString()}\n${data.report}`;
}
