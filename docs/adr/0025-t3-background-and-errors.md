# Count awaited T3 commands and show failures in red

Accepted 2026-12-12. A development server can outlive the thread that started it. Count pending
commands and monitors only when T3 marks them as awaited. Apply this rule to working lights, wait
tempo, completion selection and sleep prevention. A running or waiting foreground run still counts
on its own. Subagents, background tasks and entries with missing or unrecognized kinds retain their
previous activity behavior. This narrows the background-work rule in
[ADR-0003](0003-completion-and-state-semantics.md).

A visible failed T3 thread selects the looping red pulse. Use the ember timing and LED positions
with red on both displays and dimmer outer accents on Pro. Custom directories can override
`red-idle-2.LED` and `red-idle-8.LED` and fall back to the bundled programs. Unknown T3 status still
selects yellow, pending input selects amber, and OpenClaw failures select ember.
