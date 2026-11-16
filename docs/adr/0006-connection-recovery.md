# ADR-0006: Probe recovery and cap transient retries at ten seconds

- Status: Accepted
- Decision date: 2026-11-15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

Battery use motivated a review of frequent checks. Later, opening T3 after the utility started
exposed long waits under the five-minute reconnect ceiling.

## Decision

Keep five-second heartbeats and the ordinary forty-five-second silence timeout. Use randomized
exponential retry ceilings from one to ten seconds, selecting each delay between half its ceiling
and the ceiling. Prolonged outages therefore wait 5–10 seconds between attempts; request/setup time
adds to that.

Reset backoff after thirty seconds of synchronized connectivity, or when a recovery signal wakes a
pending retry. A slow failed setup does not count as stable connectivity. Terminal
credential/protocol rejection remains isolated until restart.

Use one shared five-second local interface/address and wall-time check. Changed metadata or an
execution gap longer than fifteen seconds wakes retries. Probe synchronized sockets first; any
decoded frame preserves the connection, while fifteen seconds without a response reconnects. Restart
interrupted synchronization through the retry path. Scope all timers and sockets to controller
lifetime.

## Alternatives and consequences

The earlier deterministic thirty-second retry was replaced by randomized retries and recovery
probing. The initially implemented five-minute ceiling was then replaced by ten seconds for every
environment. The proposed focus-dependent acceleration is no longer needed for that startup problem.

Do not close healthy sockets just because T3 loses focus. No Crank rule, native wake listener,
subprocess polling, or network polling was added. Interface metadata does not detect all route/DNS
changes; wall-clock jumps or stalls can trigger a probe. Recovery never extends the uncertain-power
deadline.

Runtime simulations covered recovery paths. Battery savings and real sleep/network transitions
remain unmeasured.

## Evidence

- [Design: multiple environments](../design.md#multiple-environments--accepted-2026-11-15).
- [Handoff: desktop app startup recovery](../handoff.md#desktop-app-startup-recovery--2026-11-15).
- [Sources: heartbeat review](../sources.md#heartbeat-and-lifecycle-source-review--2026-11-15)
  records evidence at the time of research, not the final retry policy.
