# ADR-0011: Explore semantic focus input and provider colors

- Status: Proposed
- Discussion date: 2026-11-15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

Beyond the usable MVP, the user asked about Crank-driven idle focus lighting, faster focused
reconnects, and colors based on active providers.

## Proposal

Keep one controller and one LED writer. Crank could send semantic focus state through a private
local interface; the controller could show dim white only when idle is fully confirmed. Focus alone
would not establish activity or request wakefulness.

Provider IDs and validated RGB accents could be decoded from existing shell/config streams. Keep
cyan as fallback. A shared provider color when unambiguous, otherwise cyan, is a proposed starting
policy. Preserve status colors initially. Generated output would need deduplication by both motion
and color.

## Open choices and consequences

No focus transport, restart reconciliation, expiry rule, white-light restoration policy, or
concurrent-provider color policy has been accepted. Installed-version source supports feasibility
but does not establish live accent delivery or compatible updates from every server.

The proposed focus-dependent 10–15 second reconnect ceiling was overtaken by
[ADR-0006](0006-connection-recovery.md), which uses a ten-second ceiling globally. Locality was
separately accepted and implemented in [ADR-0009](0009-locality-animation.md). This record
authorizes neither Crank rules nor provider-color implementation.

## Evidence

- [Design: other extension exploration](../design.md#other-extension-exploration--2026-11-15-proposed-not-accepted).
- [Sources: extension feasibility](../sources.md#extension-feasibility-inspection--2026-11-15).
