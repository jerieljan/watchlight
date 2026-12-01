import { Hub, powerIntent, type Power } from "./hub";
import { openclawObservation } from "./modules/openclaw";
import { signals } from "./modules/t3/manifest";
import type { Thread } from "./modules/t3/protocol";
import { AggregateState } from "./modules/t3/state";
import { nextPowerReport } from "./power";

// Exercise the same decisions as the worker, using synthetic events and elapsed time.
export function checkRecovery() {
  const hub = new Hub([{ id: "dot", ledCount: 2 }]);
  const state = new AggregateState([{ id: "local", local: true }], hub);
  const local = state.environments.get("local");
  if (!local) throw new Error("Cannot initialize the simulated T3 environment");
  const run: Thread = {
    id: "example",
    activeRunId: "run",
    latestRunId: "run",
    status: "running",
    archivedAt: null,
    settledAt: null,
    pendingRuntimeRequest: null,
    lineage: { relationshipToParent: null },
  };
  const openclaw = openclawObservation("live", 1);
  let previous: ReturnType<typeof nextPowerReport>;
  let lastReport = -Infinity;
  const observe = (
    label: string,
    now: number,
    power: Power,
    signal: string,
    expectedReport: ReturnType<typeof nextPowerReport>,
  ) => {
    const observations = [state.observe(now), openclaw];
    const actualPower = powerIntent(observations);
    const winner = hub.select("dot", observations, now);
    const report = nextPowerReport(actualPower, previous, now - lastReport);
    if (report !== expectedReport)
      throw new Error(
        `${label}: expected power report ${expectedReport ?? "none"}, got ${report ?? "none"}`,
      );
    if (report) {
      previous = report;
      lastReport = now;
    }
    if (actualPower !== power || winner?.id !== signal)
      throw new Error(
        `${label}: expected ${power} / ${signal}, got ${actualPower} / ${winner?.id ?? "off"}`,
      );
    console.log(
      `PASS  ${label}: power ${power}, planned report ${report ?? "none"}, display ${signal}`,
    );
  };
  if (openclaw.power !== undefined) throw new Error("OpenClaw claimed power");
  const snapshot = (thread: Thread, sequence: number, now: number) => {
    local.apply(
      {
        kind: "snapshot",
        snapshot: {
          schemaVersion: 2,
          snapshotSequence: sequence,
          threads: [thread],
          archivedThreads: [],
        },
      },
      now,
    );
    local.apply({ kind: "synchronized" }, now);
  };
  snapshot(run, 1, 0);
  // T3 is already displaying local work when OpenClaw becomes active.
  hub.select("dot", [state.observe(0)], 0);
  observe("Both sources active", 1, "working", signals.local.id, "working");
  local.disconnected(1000);
  observe(
    "Busy T3 disconnected",
    1000,
    "working",
    signals.unknown.id,
    undefined,
  );
  local.connecting(20000);
  observe(
    "Retry before the deadline",
    30999,
    "working",
    signals.unknown.id,
    "working",
  );
  observe(
    "Thirty seconds since disconnect",
    31000,
    "unknown",
    signals.unknown.id,
    "clear",
  );
  snapshot(run, 2, 32000);
  observe(
    "Reconnect during an active run",
    32000,
    "working",
    "openclaw.working",
    "working",
  );
  local.disconnected(33000);
  const finished = {
    ...run,
    status: "completed",
    activeRunId: null,
    latestRunCompletedAt: "example-time",
  };
  snapshot(finished, 3, 34000);
  observe(
    "Reconnect after completion without replay",
    34000,
    "idle",
    "openclaw.working",
    "idle",
  );
}
