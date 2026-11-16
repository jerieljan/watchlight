# ADR-0005: Isolate environments and bound uncertain power claims

- Status: Accepted
- Decision date: 2026-11-15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

Remote and local tasks can overlap. Failure of one environment must not discard healthy activity
elsewhere or keep an uncertain power request forever.

## Decision

Configure an explicit `environments` array with unique IDs, origins, and dedicated read-only
credentials. Keep outputs global and preserve single-server shorthand. Reject ambiguous connection
overrides and duplicate IDs/origins. Each environment owns its cache, sequence cursor, replay
suppression, synchronization health, and retry state. Terminal authentication/protocol rejection
isolates only that environment until restart.

Any synchronized active environment requests wakefulness, whether local or remote. Healthy unchanged
work has no maximum duration. Each uncertain environment retains its last confirmed working
contribution for thirty seconds from uncertainty; retries do not extend that deadline. Other
confirmed work continues to hold power.

Send idle only when all environments are synchronized and recognized idle. With incomplete
visibility and no remaining working contribution, clear the scope without claiming idle. Display can
remain unknown while healthy activity still holds power.

## Alternatives and consequences

This replaces the single-environment MVP and its unbounded console-only uncertainty policy. A
local-only power policy, automatic discovery, hot reload, and arbitrary maximum runtime for healthy
work are deferred.

Configure each server only once: different aliases for one server cannot be detected reliably.
Independent subscriptions do not need Labs Linked environments. The user keeps that feature
disabled; do not enable it for cross-environment validation.

Basic remote activity and remote completion while local work continues were observed. Remote-only
power, mixed versions, live outage handling, and cross-environment delegation are not established by
simulated streams.

## Evidence

- [Design: multiple environments](../design.md#multiple-environments--accepted-2026-11-15).
- [Handoff: multi-environment implementation](../handoff.md#multi-environment-implementation--2026-11-15).
