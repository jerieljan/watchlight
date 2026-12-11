import type { ShellEvent, Thread } from "./protocol";

import type { Hub, Power, Observation } from "../../hub";
import { signals } from "./manifest";
type Health = "synchronizing" | "live" | "disconnected";
export interface EnvironmentIntent {
  id: string;
  local: boolean;
  health: Health;
  activeThreads: number;
  threadWaits: number;
  backgroundWaits: number;
  unreadCompletions: number;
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
type BackgroundTask = NonNullable<Thread["pendingBackgroundTasks"]>[number];
// Older summaries may omit the kind. Keep counting unclassified work.
const countsAsWork = (task: BackgroundTask) =>
  task.awaited === true || (task.kind !== "command" && task.kind !== "monitor");
export const isWorking = (t: Thread) =>
  t.pendingBackgroundTasks?.some(countsAsWork) === true ||
  workingStates.has(t.activityRunStatus ?? "") ||
  (t.activeRunId !== null && workingStates.has(t.status));
const completionKey = (t: Thread) =>
  t.latestRunId && t.latestRunCompletedAt
    ? `${t.id}/${t.latestRunId}`
    : undefined;
function waitingOnBackground(t: Thread) {
  const foreground = t.activityRunStatus ?? (t.activeRunId ? t.status : null);
  if (foreground && foreground !== "waiting" && workingStates.has(foreground))
    return false;
  const tasks = t.pendingBackgroundTasks?.filter(countsAsWork);
  return (
    tasks !== undefined &&
    tasks.length > 0 &&
    tasks.every(
      (task) =>
        task.awaited === true &&
        (task.kind === "command" || task.kind === "monitor"),
    )
  );
}
const userVisible = (t: Thread) =>
  t.lineage.relationshipToParent !== "subagent" &&
  !t.lineage.sideChat &&
  !t.delegatedFrom;

function hasUnreadCompletion(t: Thread) {
  return (
    visible(t) &&
    userVisible(t) &&
    t.status === "completed" &&
    !t.latestRunStopRequested &&
    !!t.latestRunCompletedAt &&
    !!t.lastVisitedAt &&
    Date.parse(t.latestRunCompletedAt) > Date.parse(t.lastVisitedAt)
  );
}

/** One independent stream cache. No conversation bodies or persistent history. */
export class ActivityState {
  threads = new Map<string, Thread>();
  sequence: number | undefined;
  health: Health = "synchronizing";
  private seen = new Set<string>();
  private lastPower: Power = "unknown";
  private uncertainSince: number | undefined;

  constructor(
    readonly id: string,
    readonly local: boolean,
    private readonly completed: (now: number, tracksVisits: boolean) => void,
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
    if (completed) this.completed(now, t.lastVisitedAt !== undefined);
  }

  summary(now: number): EnvironmentIntent {
    const all = [...this.threads.values()];
    const active = all.filter(isWorking);
    const activeThreads = active.length;
    const threadWaits = active.filter((t) => t.blockedOnThreadWait).length;
    const backgroundWaits = active.filter(
      (t) => !t.blockedOnThreadWait && waitingOnBackground(t),
    ).length;
    const unknown = all.some(
      (t) =>
        !knownStates.has(t.status) ||
        (t.activityRunStatus != null && !knownStates.has(t.activityRunStatus)),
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
      unreadCompletions: all.filter(hasUnreadCompletion).length,
      threadWaits,
      backgroundWaits,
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

/** Shared activity and power, with completion playback tracked per display. */
export class AggregateState {
  readonly environments: Map<string, ActivityState>;
  private finalCompletion = false;
  private completion: typeof signals.completed | typeof signals.completedHold =
    signals.completed;

  constructor(
    environments: { id: string; local: boolean }[],
    private readonly playback: Pick<Hub, "trigger" | "cancel">,
  ) {
    this.environments = new Map(
      environments.map(({ id, local }) => [
        id,
        new ActivityState(id, local, (now, tracksVisits) =>
          this.completed(now, tracksVisits),
        ),
      ]),
    );
  }

  private completed(now: number, tracksVisits: boolean) {
    const summaries = [...this.environments.values()].map((state) =>
      state.summary(now),
    );
    if (summaries.some((summary) => !summary.confirmed)) return;
    this.finalCompletion = summaries.every(
      (summary) => summary.activeThreads === 0,
    );
    const next =
      this.finalCompletion &&
      (tracksVisits || summaries.some((env) => env.unreadCompletions > 0))
        ? signals.completedHold
        : signals.completed;
    if (next !== this.completion) this.playback.cancel(this.completion);
    this.completion = next;
    this.playback.trigger(next, now);
  }

  observe(now: number): Observation {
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
    const health: Health = environments.some(
      (environment) => environment.health === "disconnected",
    )
      ? "disconnected"
      : environments.some(
            (environment) => environment.health === "synchronizing",
          )
        ? "synchronizing"
        : "live";
    const summary = environments
      .map(
        (env) =>
          `${env.id} (${env.local ? "local" : "remote"}) ${env.health}, ${env.activeThreads} active, ${env.unreadCompletions} known unread${env.confirmed ? "" : " (unconfirmed)"}${env.threadWaits ? `, ${env.threadWaits} waiting on threads` : ""}${env.backgroundWaits ? `, ${env.backgroundWaits} waiting on background jobs` : ""}, power ${env.power}`,
      )
      .join("\n    ");
    const base = {
      power,
      summary,
      details: { health, activeThreads, environments },
    };
    if (!confirmed) {
      this.playback.cancel(this.completion);
      return { ...base, signals: [signals.unknown] };
    }
    const all = [...this.environments.values()].flatMap((state) => [
      ...state.threads.values(),
    ]);
    const current = all.filter(visible);
    if (current.some((t) => t.pendingRuntimeRequest !== null)) {
      this.playback.cancel(this.completion);
      return { ...base, signals: [signals.input] };
    }
    if (current.some((t) => t.status === "failed")) {
      this.playback.cancel(this.completion);
      return { ...base, signals: [signals.failed] };
    }
    if (this.finalCompletion && activeThreads)
      this.playback.cancel(this.completion);
    if (!activeThreads)
      return {
        ...base,
        signals: environments.some((env) => env.unreadCompletions > 0)
          ? [signals.unread]
          : [],
      };
    const allWaiting = environments.every(
      (env) => env.threadWaits + env.backgroundWaits === env.activeThreads,
    );
    const remoteWorking = environments.some(
      (environment) => !environment.local && environment.activeThreads > 0,
    );
    const work = remoteWorking ? signals.remote : signals.local;
    const wait = remoteWorking ? signals.remoteWait : signals.localWait;
    return { ...base, signals: [allWaiting ? wait : work] };
  }
}
