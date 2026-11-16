# ADR-0003: Derive completion and display from current aggregate state

- Status: Accepted
- Decision date: 2026-11-14–15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

One task may finish while another still runs. Reconnects, child work, and replayed history must not
create misleading completion flashes.

## Decision

Play one bounded completion notification, then recompute from current caches: resume working if
activity remains, otherwise turn off. Combine nearby completions rather than build an unbounded
queue. New work interrupts final completion playback. Pending input and errors retain priority over
completion; unavailable or unrecognized state takes unknown priority and cancels playback.

Count waiting runs and background work as activity. Suppress delegated/internal-child completion
notifications while retaining activity accounting. Distinguish cancellation/interruption from
successful completion.

Suppress historical/replayed completions during startup and synchronization. Restore current state
after reconnect; missed transient flashes are acceptable. A stream's `synchronized` marker means
synchronization finished, not a task finished.

## Alternatives and consequences

Do not restore a saved animation after a timer: the underlying work may have changed. Do not infer
completion or idle from silence. A durable completion queue is deferred.

Local concurrent top-level work and an awaited native-subagent scenario have live evidence. Remote
same-environment subagents have user-reported evidence. Detached background work and
cross-environment delegation remain separate validation gaps.

## Evidence

- [Design: display requirements](../design.md#display-requirements) and
  [recovery](../design.md#recovery).
- [Handoff: concurrent threads](../handoff.md#three-concurrent-threads--2026-11-15) and
  [subagent check](../handoff.md#follow-up-queue-and-subagent-check--2026-11-15).
