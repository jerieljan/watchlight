# ADR-0009: Use explicit locality to select working motion

- Status: Accepted
- Decision date: 2026-11-15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

The user wanted to distinguish local-only work from activity involving remote machines without
changing power policy.

## Decision

Update, 2026-11-16: [ADR-0012](0012-dot-display.md) replaces the Dot endpoint scanner with
synchronized cyan double pulses. The Pro scanner and locality selection rules below remain
unchanged.

Accept boolean `local` on each environment and in legacy single-server configuration. Only
`local: true` means this Mac; omitted or false means remote. Reject other value types. Do not infer
locality from IDs, URLs, or credential mode.

Any busy remote environment selects cyan KITT-style `cyan-scanner`; otherwise busy local work
selects `cyan-roll`. Idle remote servers do not select scanning. Use existing activity rules,
including waiting/background work, and recompute motion after completion. Keep
unknown/input/error/completion priority and power intent unchanged.

Bundle indexed-pulse programs for two/eight LEDs. Custom animation directories must supply the
matching scanner assets.

## Alternatives and consequences

This promotes only the locality part of the extension exploration. Crank input and provider colors
remain [proposed](0011-focus-and-provider-extensions.md). Existing local configurations need the
explicit flag before restart or their work will appear remote.

Simulated state/transport checks and CLI dry runs passed. Firmware playback and physical scanner
timing remain unverified.

## Evidence

- [Design: locality animation](../design.md#locality-animation--accepted-2026-11-15).
- [Handoff: locality implementation](../handoff.md#locality-animation-implemented--2026-11-15).
- [Sources: scanner checks](../sources.md#scanner-implementation-checks--2026-11-15).
