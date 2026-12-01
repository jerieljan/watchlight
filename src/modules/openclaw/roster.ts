interface Session {
  key: string;
  agentId?: string;
  sessionId?: string;
  lifecycleRevision?: string;
  status?: string;
  spawnedBy?: string;
  parentSessionKey?: string;
  subagentRunState?: string;
  hasActiveRun?: boolean;
  activeRunIds?: string[] | null;
  lastRunId?: string;
}

export interface Page {
  sessions: Session[];
  hasMore?: boolean;
  nextOffset?: number | null;
}

export class Roster {
  private watched = new Map<string, readonly string[]>();
  private failures = new Set<string>();

  update(rows: readonly Session[]) {
    const watched = new Map<string, readonly string[]>();
    const failures = new Set<string>();
    let running = 0,
      waiting = 0,
      completed = false;
    const unique = new Map(
      rows.map((row) => {
        if (typeof row.key !== "string") throw new Error("Invalid session row");
        return [
          JSON.stringify([
            row.agentId,
            row.key,
            row.sessionId,
            row.lifecycleRevision,
          ]),
          row,
        ] as const;
      }),
    );
    for (const [id, row] of unique) {
      const queued = row.status === "queued";
      const paused = row.subagentRunState === "paused" && !row.hasActiveRun;
      const active =
        queued ||
        row.hasActiveRun ||
        row.status === "running" ||
        row.subagentRunState === "active";
      if (paused || queued) waiting++;
      else if (active) running++;
      if (
        !row.sessionId ||
        row.spawnedBy ||
        row.parentSessionKey ||
        row.subagentRunState ||
        /(?:^|:)(?:cron|subagent|hook):/.test(row.key)
      )
        continue;
      if (active) {
        watched.set(id, row.activeRunIds ?? []);
        continue;
      }
      const previous = this.watched.get(id);
      const observed =
        previous &&
        (!previous.length ||
          !row.lastRunId ||
          previous.includes(row.lastRunId));
      if (observed && row.status === "done") completed = true;
      if (
        (observed || this.failures.has(id)) &&
        (row.status === "failed" || row.status === "timeout")
      )
        failures.add(id);
    }
    this.watched = watched;
    this.failures = failures;
    return { running, waiting, completed, failed: failures.size };
  }
}
