# ADR-0007: Check output state every 250 milliseconds

- Status: Accepted
- Decision date: 2026-11-15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

The controller checked output state every 25 ms even though the device plays animation programs
itself. The user wanted fewer routine checks without a larger scheduling redesign.

## Decision

Wait 250 ms between output-loop passes. Keep heartbeat, power-refresh, and sleep-policy intervals
independent.

## Alternatives and consequences

This replaces the 25 ms loop. Event/deadline-driven scheduling was discussed but not selected for
this change. Output transitions and expired deadlines may wait until the next pass, plus command
execution time. The loop does not stream animation frames and this change does not lower device
playback frame rate.

The user accepted the responsiveness tradeoff and planned to report issues during use. Fewer checks
do not establish measured battery savings.

## Evidence

- [Design: minimal state](../design.md#minimal-state).
- [Handoff: output loop interval](../handoff.md#output-loop-interval--2026-11-15).
