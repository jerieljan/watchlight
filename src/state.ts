import type { ShellEvent, Thread } from "./protocol";

export type Animation =
  | "cyan-roll"
  | "lid-open"
  | "immediate-off"
  | "amber-pulse"
  | "ember-idle"
  | "purple-idle";
export type Power = "working" | "idle" | "unknown";
export interface Intent {
  animation: Animation;
  power: Power;
  health: "synchronizing" | "live" | "disconnected";
  activeThreads: number;
}
const workingStates = new Set(["preparing", "starting", "running", "waiting"]);
const knownStates = new Set([
  ...workingStates,
  "idle",
  "queued",
  "completed",
  "interrupted",
  "failed",
  "cancelled",
  "rolled_back",
]);
const visible = (t: Thread) => !t.archivedAt && !t.settledAt;
// Waiting runs and background work retain power, even when user input is pending.
export const isWorking = (t: Thread) =>
  (t.pendingBackgroundTasks?.length ?? 0) > 0 ||
  workingStates.has(t.activityRunStatus ?? "") ||
  (t.activeRunId !== null && workingStates.has(t.status));
const completionKey = (t: Thread) =>
  t.latestRunId && t.latestRunCompletedAt
    ? `${t.id}/${t.latestRunId}`
    : undefined;
const userVisible = (t: Thread) =>
  t.lineage.relationshipToParent !== "subagent" &&
  !t.lineage.sideChat &&
  !t.delegatedFrom;

/** One environment for the local MVP. No conversation bodies or persistent history. */
export class ActivityState {
  threads = new Map<string, Thread>();
  sequence: number | undefined;
  health: Intent["health"] = "synchronizing";
  private seen = new Set<string>();
  private completionUntil = 0;
  private finalCompletion = false;
  private lastPower: Power = "unknown";

  constructor(readonly completionMs: number) {}

  completionWritten(now: number) {
    // Allow a full playback after transport acknowledgement, not event receipt.
    if (this.completionUntil > 0)
      this.completionUntil = now + this.completionMs;
  }

  connecting() {
    this.health = "synchronizing";
    this.completionUntil = 0;
  }
  disconnected() {
    this.health = "disconnected";
    this.completionUntil = 0;
  }
  resetCursor() {
    this.sequence = undefined;
    this.connecting();
  }

  private remember(t: Thread) {
    const key = completionKey(t);
    if (key) this.seen.add(key);
    // Notification deduplication is bounded, and sequence checks also reject replays.
    while (this.seen.size > 4096) {
      const oldest = this.seen.values().next();
      if (oldest.done) break;
      this.seen.delete(oldest.value);
    }
  }

  apply(event: ShellEvent, now: number): void {
    if (event.kind === "snapshot-required") {
      this.resetCursor();
      return;
    }
    if (event.kind === "synchronized") {
      if (this.sequence === undefined)
        throw new Error("Synchronization arrived without a snapshot");
      this.health = "live";
      return;
    }
    if (event.kind === "snapshot") {
      // Repository enrichment is not a replacement of the thread cache.
      if (event.resolvedRepositoryIdentityRoots !== undefined) return;
      this.threads = new Map(
        [...event.snapshot.threads, ...event.snapshot.archivedThreads].map(
          (t) => [t.id, t],
        ),
      );
      for (const t of this.threads.values()) this.remember(t);
      this.sequence = event.snapshot.snapshotSequence;
      this.completionUntil = 0;
      return;
    }
    if (this.sequence === undefined)
      throw new Error("Update arrived without a snapshot");
    if (event.sequence <= this.sequence) return;
    this.sequence = event.sequence;
    if (event.kind === "thread.removed") {
      const previous = this.threads.get(event.threadId);
      if (
        previous &&
        Boolean(previous.archivedAt) === (event.location === "archive")
      )
        this.threads.delete(event.threadId);
      return;
    }
    if (event.kind !== "thread.updated") return;
    const t = event.thread;
    const previous = this.threads.get(t.id);
    const key = completionKey(t);
    const completed =
      this.health === "live" &&
      previous !== undefined &&
      key !== undefined &&
      !this.seen.has(key) &&
      t.status === "completed" &&
      !t.latestRunStopRequested &&
      userVisible(t) &&
      event.location === "active" &&
      visible(t);
    this.remember(t);
    this.threads.set(t.id, t);
    if (completed && now >= this.completionUntil) {
      this.completionUntil = now + this.completionMs;
      this.finalCompletion = ![...this.threads.values()].some(isWorking);
    }
  }

  intent(now: number): Intent {
    const all = [...this.threads.values()];
    const activeThreads = all.filter(isWorking).length;
    const unknown = all.some(
      (t) =>
        !knownStates.has(t.status) ||
        (t.activityRunStatus != null &&
          !workingStates.has(t.activityRunStatus)),
    );
    // Preserve the last confirmed request through an outage; never infer idle.
    // This is a console-only policy, not yet safe for unattended live output.
    if (this.health === "live" && !unknown)
      this.lastPower = activeThreads ? "working" : "idle";
    const base = { power: this.lastPower, health: this.health, activeThreads };
    if (this.health !== "live" || unknown)
      return { ...base, animation: "purple-idle" };
    const current = all.filter(visible);
    if (current.some((t) => t.pendingRuntimeRequest !== null)) {
      this.completionUntil = 0;
      return { ...base, animation: "amber-pulse" };
    }
    if (current.some((t) => t.status === "failed")) {
      this.completionUntil = 0;
      return { ...base, animation: "ember-idle" };
    }
    if (this.finalCompletion && activeThreads) this.completionUntil = 0;
    if (now < this.completionUntil) return { ...base, animation: "lid-open" };
    return {
      ...base,
      animation: activeThreads ? "cyan-roll" : "immediate-off",
    };
  }
}
