import type { ShellEvent, Thread } from "./protocol";

export type Animation =
  | "cyan-roll"
  | "cyan-scanner"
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
  environments: EnvironmentIntent[];
}
export interface EnvironmentIntent {
  id: string;
  local: boolean;
  health: Intent["health"];
  activeThreads: number;
  confirmed: boolean;
  power: Power;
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

/** One independent stream cache. No conversation bodies or persistent history. */
export class ActivityState {
  threads = new Map<string, Thread>();
  sequence: number | undefined;
  health: Intent["health"] = "synchronizing";
  private seen = new Set<string>();
  private lastPower: Power = "unknown";
  private uncertainSince: number | undefined;

  constructor(
    readonly id: string,
    readonly local: boolean,
    private readonly completed: (now: number) => void,
  ) {}

  connecting(now = performance.now()) {
    this.summary(now);
    this.health = "synchronizing";
    this.uncertainSince ??= now;
  }
  disconnected(now = performance.now()) {
    this.summary(now);
    this.health = "disconnected";
    this.uncertainSince ??= now;
  }
  resetCursor(now = performance.now()) {
    this.sequence = undefined;
    this.connecting(now);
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
      this.resetCursor(now);
      return;
    }
    if (event.kind === "synchronized") {
      if (this.sequence === undefined)
        throw new Error("Synchronization arrived without a snapshot");
      this.health = "live";
      this.summary(now);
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
    this.summary(now);
    if (completed) this.completed(now);
  }

  summary(now: number): EnvironmentIntent {
    const all = [...this.threads.values()];
    const activeThreads = all.filter(isWorking).length;
    const unknown = all.some(
      (t) =>
        !knownStates.has(t.status) ||
        (t.activityRunStatus != null &&
          !workingStates.has(t.activityRunStatus)),
    );
    const confirmed = this.health === "live" && !unknown;
    if (confirmed) {
      this.lastPower = activeThreads ? "working" : "idle";
      this.uncertainSince = undefined;
    } else this.uncertainSince ??= now;
    return {
      id: this.id,
      local: this.local,
      health: this.health,
      activeThreads,
      confirmed,
      power: confirmed
        ? this.lastPower
        : this.lastPower === "working" &&
            now - (this.uncertainSince ?? now) < 30_000
          ? "working"
          : "unknown",
    };
  }
}

/** One completion deadline and two independent outputs across all environments. */
export class AggregateState {
  readonly environments: Map<string, ActivityState>;
  private completionUntil = 0;
  private finalCompletion = false;

  constructor(
    environments: { id: string; local: boolean }[],
    readonly completionMs: number,
  ) {
    this.environments = new Map(
      environments.map(({ id, local }) => [
        id,
        new ActivityState(id, local, (now) => this.completed(now)),
      ]),
    );
  }

  private completed(now: number) {
    const summaries = [...this.environments.values()].map((state) =>
      state.summary(now),
    );
    if (summaries.some((summary) => !summary.confirmed)) return;
    if (now >= this.completionUntil)
      this.completionUntil = now + this.completionMs;
    this.finalCompletion = summaries.every(
      (summary) => summary.activeThreads === 0,
    );
  }

  completionWritten(now: number) {
    // Allow a full playback after transport acknowledgement, not event receipt.
    if (this.completionUntil > 0)
      this.completionUntil = now + this.completionMs;
  }

  intent(now: number): Intent {
    const environments = [...this.environments.values()].map((state) =>
      state.summary(now),
    );
    const confirmed = environments.every(
      (environment) => environment.confirmed,
    );
    const activeThreads = environments.reduce(
      (sum, environment) => sum + environment.activeThreads,
      0,
    );
    const power: Power = environments.some(
      (environment) => environment.power === "working",
    )
      ? "working"
      : confirmed
        ? "idle"
        : "unknown";
    const health: Intent["health"] = environments.some(
      (environment) => environment.health === "disconnected",
    )
      ? "disconnected"
      : environments.some(
            (environment) => environment.health === "synchronizing",
          )
        ? "synchronizing"
        : "live";
    const base = { power, health, activeThreads, environments };
    if (!confirmed) {
      this.completionUntil = 0;
      return { ...base, animation: "purple-idle" };
    }
    const all = [...this.environments.values()].flatMap((state) => [
      ...state.threads.values(),
    ]);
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
    const remoteWorking = environments.some(
      (environment) => !environment.local && environment.activeThreads > 0,
    );
    return {
      ...base,
      animation: remoteWorking
        ? "cyan-scanner"
        : activeThreads
          ? "cyan-roll"
          : "immediate-off",
    };
  }
}
