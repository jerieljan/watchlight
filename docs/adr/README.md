# Architecture decision records

This registry explains the choices behind Sidepulse's T3 controller. An architecture decision record
(ADR) preserves the problem, decision, alternatives, consequences, and supporting evidence.

Compiled retrospectively on 2026-11-16 from the project's development history, the
[design](../design.md), the [handoff](../handoff.md), and [source evidence](../sources.md).

“Accepted” means the choice is established by the user-approved design or later authorized work. It
does not mean every hardware, failure, or deployment scenario has been validated. “Proposed” means
discussion only. Decision dates reflect the recorded history; they are not new approvals.

## Registry

| Record                                                                                                               | Status   | Decision date |
| -------------------------------------------------------------------------------------------------------------------- | -------- | ------------- |
| [ADR-0001: Use T3 status streams as the activity authority](0001-t3-status-boundary.md)                              | Accepted | 2026-11-14    |
| [ADR-0002: Separate LED ownership from sleep prevention](0002-separate-led-and-power-output.md)                      | Accepted | 2026-11-14–15 |
| [ADR-0003: Derive completion and display from current aggregate state](0003-completion-and-state-semantics.md)       | Accepted | 2026-11-14–15 |
| [ADR-0004: Use a supervised foreground controller and private configuration](0004-local-launcher-and-credentials.md) | Accepted | 2026-11-15    |
| [ADR-0005: Isolate environments and bound uncertain power claims](0005-multiple-environments-and-power.md)           | Accepted | 2026-11-15    |
| [ADR-0006: Probe recovery and cap transient retries at ten seconds](0006-connection-recovery.md)                     | Accepted | 2026-11-15    |
| [ADR-0007: Check output state every 250 milliseconds](0007-output-loop-interval.md)                                  | Accepted | 2026-11-15    |
| [ADR-0008: Play the selected completion program through its fade](0008-completion-animation.md)                      | Accepted | 2026-11-15    |
| [ADR-0009: Use explicit locality to select working motion](0009-locality-animation.md)                               | Accepted | 2026-11-15    |
| [ADR-0010: Play Ball Bounce once before activity monitoring](0010-startup-animation.md)                              | Accepted | 2026-11-15    |
| [ADR-0011: Explore semantic focus input and provider colors](0011-focus-and-provider-extensions.md)                  | Proposed | 2026-11-15    |
| [ADR-0012: Adapt activity animations to the Dot](0012-dot-display.md)                                                | Accepted | 2026-11-16    |
| [ADR-0013: Configure brightness with a daily local schedule](0013-brightness-schedule.md)                            | Accepted | 2026-11-17    |
| [ADR-0014: Run T3 as a built-in source](0014-module-boundary.md)                                                     | Accepted | 2026-11-30    |
| [ADR-0015: Observe OpenClaw through its local gateway](0015-openclaw.md)                                             | Accepted | 2026-11-30    |
| [ADR-0016: Inspect a running controller and recover its power scope](0016-operator-commands.md)                      | Accepted | 2026-12-01    |
| [ADR-0017: Keep activity history in memory](0017-in-memory-logs.md)                                                  | Accepted | 2026-12-01    |
| [ADR-0018: Slow the working animation during confirmed waits](0018-wait-tempo.md)                                    | Accepted | 2026-12-01    |
| [ADR-0019: Hold purple for unread completions](0019-unread-completions.md)                                           | Accepted | 2026-12-01    |
| [ADR-0020: Show OpenClaw run outcomes and requests for attention](0020-openclaw-cues.md)                             | Accepted | 2026-12-02    |
| [ADR-0021: Use XDG base directories](0021-xdg-base-directories.md)                                                   | Accepted | 2026-12-06    |
| [ADR-0022: Let the terminal restart a continuous controller](0022-terminal-resume.md)                                | Accepted | 2026-12-07    |
| [ADR-0023: Use yellow for unavailable T3 status and orange for OpenClaw work](0023-unknown-and-openclaw-colors.md)   | Accepted | 2026-12-07    |
| [ADR-0024: Keep monitoring active across transient power-report failures](0024-power-report-resilience.md)           | Accepted | 2026-12-11    |
| [ADR-0025: Count awaited T3 commands and show failures in red](0025-t3-background-and-errors.md)                     | Accepted | 2026-12-12    |

## Superseded choices

These are preserved in the relevant record's alternatives and consequences, not current defaults.

| Earlier choice                                                                    | Current decision                                                                                                            |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Aggregate Sidepulse reports drive both animation and power                        | [Direct LEDs plus independent power report](0002-separate-led-and-power-output.md)                                          |
| Bounded-only controller and installed-package animation paths                     | [Continuous foreground operation with user credentials and bundled assets](0004-local-launcher-and-credentials.md)          |
| One environment and unbounded console-only uncertainty retention                  | [Independent environments and thirty-second uncertain contributions](0005-multiple-environments-and-power.md)               |
| Deterministic thirty-second retries, then a five-minute randomized ceiling        | [Ten-second randomized ceiling with recovery probes](0006-connection-recovery.md)                                           |
| Focus-dependent retry acceleration                                                | [Ten-second ceiling for every environment](0006-connection-recovery.md); focus input remains proposed                       |
| 25 ms output loop                                                                 | [250 ms loop](0007-output-loop-interval.md)                                                                                 |
| Stock completion timing, separate 3/10-second holds, or idle completion animation | [Selected completion program and idle-off](0008-completion-animation.md), updated by [ADR-0019](0019-unread-completions.md) |
| Cyan roll for all working environments                                            | [Scanner when any remote work is busy](0009-locality-animation.md)                                                          |
| Rainbow startup, then Ball Bounce without a fade                                  | [Ball Bounce with a 900 ms fade](0010-startup-animation.md); [Dot startup fade](0012-dot-display.md)                        |
| Periodic status-file snapshots on disk                                            | [In-memory status and change history](0017-in-memory-logs.md)                                                               |
| Purple pulse for T3 unknown and yellow roll for OpenClaw work                     | [Yellow pulse for T3 unknown and orange roll for OpenClaw work](0023-unknown-and-openclaw-colors.md)                        |

## Open work and evidence limits

- Crank focus input and provider colors remain [proposed](0011-focus-and-provider-extensions.md).
  Todo-step progress was explored, but would require data beyond the selected shell-status boundary.
- Intermittent early darkness has no established cause. Investigation is deferred until it recurs or
  can be reproduced reliably.
- Live remote-only power, outage/recovery, mixed installed versions, detached background work, and
  longer/post-completion closed-lid behavior remain unverified or incomplete. Cross-environment
  delegation stays deferred while Labs Linked environments is disabled.
- Single-process cleanup has checks, but simultaneous process/device/machine loss is not solved by a
  report lease. Service installation and unattended deployment remain later steps.

## Maintaining the registry

Add a numbered record for a new consequential decision and link its design section and handoff
entry. Keep proposal status until accepted. When a choice changes, name the replacement and retain
the earlier rationale. Keep current behavior in the design, validation and operational status in the
handoff, and external evidence in sources.

This registry changes documentation only. It does not enable live output, modify configuration,
restart the controller, or authorize deployment.
