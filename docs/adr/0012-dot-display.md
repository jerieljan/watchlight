# ADR-0012: Adapt activity animations to the Dot

- Status: Accepted and implemented; physical validation tracked in handoff
- Recorded: 2026-11-16
- Scope: The user requested configuration-driven selection, Pro-first discovery when selection is
  omitted, and an option to use both displays. This supersedes the earlier single-display scope. The
  user approved the animation plan, with a whole-pair startup fade replacing Dot bounce.

## Context

The connected Dot is discovered by the installed Sidepulse CLI alongside the Pro. The existing
writer recognizes both models, checks the configured LED count, and loads count-specific assets.
There is no need for a new USB implementation or another activity subscription.

At planning time, two-LED programs existed but had not been observed on hardware. Local roll and
remote scanner both alternate the pair; their difference currently depends mainly on speed. A
two-LED display cannot reproduce the Pro's spatial sweep or outward fill.

## Decision

Retain one controller lock, one aggregate activity state, and one power scope. Configuration may
select Pro, Dot, or both. When no device selection is configured, discover connected supported
devices and prefer Pro, then Dot. Here, “none” means no configured selection; an explicitly selected
but missing device must produce an unavailable-device error rather than silently choosing another.
If neither model is connected, live animation startup fails with a clear message. Console-only
operation must not require hardware.

Configuration: a `devices` array of explicit Sidepulse selectors, with one entry for a single
display or two for both. Infer each LED count from its discovered model. Preserve legacy `device`
and `ledCount` settings, validating any explicit count against discovery; reject mixing the legacy
selector/count with `devices`. The existing `--device` flag overrides saved selection with one
device and infers its count unless `--led-count` is supplied with it. Reject duplicate selectors and
unsupported models. If automatic discovery finds multiple devices of the preferred model, request an
explicit selector instead of relying on listing order. Document examples using placeholders rather
than tracked machine-specific selectors.

Resolve devices once at startup and pass the resolved selection to the worker and cleanup. Do not
rediscover a different target during shutdown or unplug handling. Keep the existing CLI transport
with explicit targets, serialized writes and deduplication per device; do not use `--all`.

For both displays, share semantic activity and completion events but retain playback deadlines per
device, measured after that device's write acknowledgement. Dot completion reserves 4,350 ms and Pro
completion 5,030 ms; each returns to the current activity when its own playback finishes.
Input/error/unknown priority and new-work interruption still apply to both. Play startup on each
selected device before monitoring begins. Refactor the current single completion deadline so
acknowledgement from one display cannot reset or truncate the other's playback. Power reporting
remains once per controller, independent of either animation.

Initially preserve fail-stop behavior for a live output failure: stop the controller and attempt off
on every resolved device and power cleanup even if one device is unavailable. Continuing on a
surviving display or adding hot-plug recovery would require a separate failure-policy decision.

Use rhythm to distinguish local and remote work on the Dot:

| State                 | Dot output                                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local work            | Existing soft cyan pulses, staggered across the pair.                                                                                                |
| Any remote work       | Both LEDs pulse cyan together twice, then pause. Initial candidate: two 240 ms pulses separated by 120 ms, followed by 600 ms off; a 1,200 ms cycle. |
| Completion            | Existing whole-pair cyan, then purple, three-second purple hold, and 900 ms fade. Keep the nominal 4,350 ms playback window.                         |
| Startup               | Both LEDs fade in and out together once in the bounce's purple (`#A020F0`). No alternating positions or bounce.                                      |
| Input, error, unknown | Retain existing amber pulse, ember fade, and purple fade respectively.                                                                               |
| Idle and shutdown     | Both LEDs off.                                                                                                                                       |

The user approved these animation choices and confirmed their appearance on both displays on
2026-11-17. Brightness and color differ between devices; the cause is unverified and no compensation
was requested. Playback timing remains source-derived rather than instrumented. For startup, use
purple from the existing bounce as the single color. Initial timing is 900 ms fade in and 900 ms
fade out, with no hold or repeat: 1,800 ms total after write acknowledgement. This timing is an
implementation default, not a user-specified or measured duration. Use a model-specific startup
duration so Dot does not wait through the Pro's 4,720 ms bounce window when used alone.

Preserve semantic preset names so activity selection and custom animation directory requirements
remain compatible. Describe the Dot's remote output as a double pulse even though its asset is named
`cyan-scanner-2.LED`. This supersedes the Dot endpoint-alternation decision in
[ADR-0009](0009-locality-animation.md) and the Dot startup bounce in
[ADR-0010](0010-startup-animation.md). Keep the startup asset name for compatibility. Pro startup
and completion decisions remain in force. Do not make either LED represent an environment or
provider; both convey aggregate state.

## Implementation and validation sequence

1. Update Dot remote work to the approved double pulse and Dot startup to the whole-pair purple
   fade. Add model-specific startup timing. Keep existing local, completion, and attention assets as
   the physical-review baseline.
2. Implement configuration resolution and Pro-first discovery, then per-device writers and playback
   deadlines. Improve model/count mismatch errors. Document automatic selection, explicit selection,
   both displays, legacy compatibility, and switching in README and the example config.
3. Run existing formatting, lint, and TypeScript checks. Use direct runtime checks, without new test
   files, to cover both model/count pairs, mismatches, asset selection, completion timing, and
   missing-device cleanup. Cover Pro-only, Dot-only, both-connected automatic preference, neither
   connected, explicit missing devices, duplicates, ambiguous discovery, CLI overrides, and two
   independent completion acknowledgements. Dry-run every selected asset through the installed CLI.
4. Before physical preview, confirm the selected Dot is in Manual mode and has no competing LED
   writer. Use bounded animation-only previews, explicitly targeting the Dot and ending off. Review
   local versus remote cadence, brightness, startup, completion, and the three attention states.
   Keep power reporting disabled during these previews; do not start a second controller.
5. For a controller check, stop the current controller cleanly before switching its device/count
   settings. Exercise partial completion, final completion, input interruption, new-work
   interruption, and shutdown on Dot. Confirm the Pro receives no writes when only Dot is selected.
   Then check both-display selection, model-specific playback durations, and cleanup after one
   device is lost. Keep one aggregate power report when power validation is enabled. Clear any
   validation scope and revoke any temporary credential created for the check.
6. Record observed results and accepted timing, then update the decision status and handoff. Report
   dry-run acceptance separately from visible hardware playback.

## Boundaries and acceptance

Success means either or both supported models can be configured, omitted selection prefers Pro then
Dot, local and remote work are visibly distinct on Dot, completion plays through its fade on each
display, and cleanup affects only the resolved devices. Activity priority, T3 subscriptions, sleep
policy, and the Pro's animation behavior stay unchanged. Unplugging Dot must not redirect output to
Pro. Existing device-loss and simultaneous-process-loss limitations remain; reconnecting display
hardware automatically is a separate change.

Service installation, unattended deployment, new test files, and runtime device fallback are outside
this plan. A successful dry run does not establish firmware timing, physical orientation, perceived
brightness, or Manual mode.

## Evidence

- [Sources: Dot discovery and dry runs](../sources.md#dot-discovery-and-dry-runs--2026-11-16).
- [Design: Dot support plan](../design.md#dot-support-plan--accepted-2026-11-16).
