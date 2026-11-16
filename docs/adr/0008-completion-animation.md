# ADR-0008: Play the selected completion program through its fade

- Status: Accepted
- Decision date: 2026-11-15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

The user previewed completion variants and selected a cyan/purple outward fill with a visible hold
and fade. Returning to ongoing work too soon would truncate it.

## Decision

Use the custom `lid-open` programs: cyan outward fill, purple (`#7700FF`) outward fill, three-second
purple hold, and 900 ms fade off. Reserve 5,030 ms for eight LEDs and 4,350 ms for two LEDs after
write acknowledgement.

Retain amber for input, ember for errors, purple for unknown, and immediate-off for idle. Working
motion follows [ADR-0009](0009-locality-animation.md). Serialize and deduplicate device writes.

## Alternatives and consequences

This replaces the original stock completion timing and the early separate 3/10-second hold
suggestions. Explicit idle-off overrides the supplied profile's idle `lid-open` mapping. The preset
name does not enable physical-lid event handling.

The eight-LED selection was previewed on hardware. The two-LED adaptation and precise hardware
timing remain unverified; these windows come from program source. CLI acknowledgement alone does not
prove sustained physical playback.

## Evidence

- [Design: display requirements](../design.md#display-requirements).
- [Handoff: completion animation selected](../handoff.md#completion-animation-selected--2026-11-15).
