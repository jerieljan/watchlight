# ADR-0001: Use T3 status streams as the activity authority

- Status: Accepted
- Decision date: 2026-11-14
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

The display must follow T3 work across the local laptop and headless machines without maintaining a
separate integration for each coding harness.

## Decision

Run one local TypeScript utility using Effect and Bun. Subscribe read-only to
`orchestration.subscribeShell` once per explicitly configured environment. Apply snapshots and
updates using the installed server's protocol and advertised capabilities. T3 owns task lifecycle;
retain only activity, synchronization, identity, and completion-deduplication state.

Use dedicated client credentials. Discard conversation previews and other unnecessary fields at
decoding. A read-only shell response can still contain conversation text; read-only does not mean
status-only.

## Alternatives and consequences

Per-harness hooks, SSH-session monitoring, transcript/database scraping, monitored harness
launchers, and remote helper services are outside scope. Detailed thread subscriptions and repeated
task polling are unnecessary. Automatic environment discovery is deferred.

Direct SSH work is intentionally invisible. If T3 reports incorrect state, this utility cannot
independently reconstruct the underlying work. Protocol compatibility must be checked per installed
server; upstream examples are evidence, not a stable external SDK contract.

## Evidence

- [Design: agreed scope and architecture](../design.md#agreed-scope).
- [Sources: local installed-version evidence](../sources.md#local-installed-version-evidence--2026-11-14).
