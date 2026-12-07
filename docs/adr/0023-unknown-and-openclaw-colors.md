# Use yellow for unavailable T3 status and orange for OpenClaw work

Accepted 2026-12-07. The user selected OpenClaw's previous working yellow (`#FFE000`) for the T3
unknown or disconnected pulse. Use the startup animation's orange (`#FF7000`) for both OpenClaw work
tempos. On Pro, use `#9F8C00` for the two dimmer LEDs in the yellow pulse to retain its brightness
gradient. Keep the existing timing and LED layout for all six programs.

The new filenames are `yellow-idle-{2,8}.LED`, `orange-roll-{2,8}.LED`, and
`orange-roll-slow-{2,8}.LED`. Custom overrides can use the new filenames. Existing custom
directories can fall back to the bundled programs for these cues.

This supersedes the colors for the T3 unknown cue in [ADR-0012](0012-dot-display.md) and OpenClaw
work in [ADR-0020](0020-openclaw-cues.md).
