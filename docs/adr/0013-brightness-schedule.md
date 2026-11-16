# ADR-0013: Configure brightness with a daily local schedule

Status: Accepted, 2026-11-17.

## Context

The user moved the Dot to a Mac mini and found its working animation too bright at night. They
requested configuration-based brightness controls and a basic schedule. The controller owns direct
LED programs while Sidepulse handles an independent aggregate power report.

## Decision

Add `brightness` (0–100 percent, default 100) and optional `brightnessSchedule` entries containing
`at` (unique 24-hour `HH:MM`) and `brightness`. Sort entries; the most recent daily entry applies
until the next, wrapping across midnight. Nonempty schedules override the base value for the whole
day. Use the clock and local time zone of the host running this controller.

Select brightness at startup and every output-loop pass. Use the same program-level brightness
instruction as the installed Sidepulse library, scaling any authored brightness instructions. Zero
sends off without changing activity or power. Apply settings to all selected devices. Keep
100-percent programs unchanged and preserve explicit off during cleanup.

Deduplicate on animation and percentage for looping programs. Rewriting restarts their phase. For
finite startup and completion, retain the initial level until they finish or are interrupted by
existing activity rules. A brightness-only change must not replay completion or extend its deadline.
The next animation uses the current level. Configuration changes still require restart.

## Alternatives and consequences

- Changing Sidepulse service settings would not reliably control programs owned by this utility.
- Scaling RGB literals would need extra handling for program semantics. The installed library
  already uses the firmware brightness instruction.
- Separate brightness writes would replace active programs. Rewriting finite programs could replay
  notifications, so schedule changes can take about five seconds to affect them.
- Percentages are quantized to 0–255 device levels, not calibrated perceived light. Very small
  percentages may round to zero. No gamma correction is added.
- Local clock selection handles resume and clock changes without replaying missed events. Repeated
  daylight-saving hours repeat their local period; skipped hours use the latest entry.
- Weekday rules, per-device levels, explicit time zones and hot reload remain outside scope.

## Evidence and validation

See [sources](../sources.md) for installed-library and simulator evidence, [design](../design.md)
for current behavior, and [handoff](../handoff.md) for checks and physical-validation limits.
