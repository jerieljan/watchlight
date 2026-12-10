# Show OpenClaw run outcomes and requests for attention

Accepted 2026-12-02. This extends the active-count display in [ADR-0015](0015-openclaw.md).
[ADR-0023](0023-unknown-and-openclaw-colors.md) later replaced yellow work motion with orange.

Use the visible session roster to show yellow motion during work. Halve the tempo when every working
session is queued or explicitly paused. An active follow-up in a paused child takes precedence over
its pause. Only an observed top-level run qualifies for a terminal cue. On success play the existing
completion fill, hold and fade once, then resume display selection. Steady unread purple belongs to
T3. Cancellation, missing rows and historical terminal states produce no completion cue. Show ember
for an observed failure or timeout while that session still reports the failure. A connection or
sequence gap starts a fresh baseline.

Pulse amber while a selected, enabled automation's last meaningful result is blocked or needs
attention, or while a visible execution or plugin approval is pending. Job IDs are an explicit
selection. Approval observation uses a separately paired identity with approval permission. Poll
pending lists without advertising approval delivery capability, so the display does not become a
destination for decisions. The source contributes no sleep claim.
