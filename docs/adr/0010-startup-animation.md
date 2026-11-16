# ADR-0010: Play Ball Bounce once before activity monitoring

- Status: Accepted
- Decision date: 2026-11-15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

The user wanted a visible startup sequence, then replaced the initial rainbow with a supplied
purple/orange Ball Bounce and requested a fade.

## Decision

Update, 2026-11-16: [ADR-0012](0012-dot-display.md) supersedes the Dot adaptation below with a
whole-pair purple fade in/out, without bouncing. That design is now implemented. The Pro's Ball
Bounce remains unchanged.

When live animations are enabled, play a finite Ball Bounce once before subscriptions. Replace the
supplied repeat with off. Preserve the two-second hold and append a 900 ms ease-out fade, reserving
4,720 ms after acknowledgement. Use an alternating two-LED adaptation.

Explicitly write off before normal monitoring. Startup reconciliation still clears stale enabled
output before authentication. Shutdown can interrupt playback through existing cleanup. Console-only
operation sends no animation; reconnects do not replay startup.

## Alternatives and consequences

This supersedes the 2,400 ms rainbow startup and the first 3,820 ms Ball Bounce without its final
fade. Custom directories need the matching Ball Bounce assets. Startup monitoring begins after
playback, so the sequence adds an initial delay; it is not a task-completion notification.

CLI dry runs accepted the programs. Physical startup appearance and timing were not validated in the
recorded change.

## Evidence

- [Design: startup Ball Bounce](../design.md#startup-ball-bounce--accepted-2026-11-15).
- [Handoff: Ball Bounce fade](../handoff.md#ball-bounce-fade-and-commit--2026-11-15).
