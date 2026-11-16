# ADR-0002: Separate LED ownership from sleep prevention

- Status: Accepted
- Decision date: 2026-11-14–15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

Sidepulse's report aggregation hides completion while another task remains active. Display reports
also affect sleep accounting. A single report-driven output cannot reliably provide
partial-completion playback and independent power intent.

## Decision

Keep the dedicated device in Manual/custom mode. The utility is the sole animation controller and
uses direct `sidepulse write` through the existing transport. Retain Sidepulse's service and
existing safeguards for sleep management.

Derive LED and power intents independently from the same T3 state. Publish one minimal
`sidepulse-t3code` working/idle scope, with no thread IDs, titles, messages, or per-task reports.
Refresh it every ten seconds and clear it on shutdown. Completion playback never releases an active
working claim.

Remove only Sidepulse harness hooks and reconcile only confirmed obsolete scopes. Preserve unrelated
hooks, settings, and publishers.

## Alternatives and consequences

This replaces the initial proposal to drive both LEDs and sleep through aggregate status reports.
Replacing Sidepulse's power implementation is out of scope. Manual mode also disables the service's
physical-lid animations for this device; restoring those is separate work.

Hook migration and bounded power delivery were validated. Sidepulse has no general report lease, so
simultaneous controller failure can leave stale working state;
[ADR-0004](0004-local-launcher-and-credentials.md) improves cleanup without guaranteeing it.

## Evidence

- [Design: Sidepulse integration](../design.md#sidepulse-integration).
- [Handoff: hook migration and power integration](../handoff.md#hook-migration-and-power-integration--2026-11-15).
- [Sources: Sidepulse inspection](../sources.md#installed-source-inspection--2026-11-14).
