# ADR-0004: Use a supervised foreground controller and private configuration

- Status: Accepted
- Decision date: 2026-11-15
- Recorded: 2026-11-16, retrospectively from the sources below

## Context

The original bounded observer needed a usable local launch path and better failure cleanup.
Credentials and installed-package asset paths should not be embedded in tracked configuration.

## Decision

Use private JSONC configuration and user-managed dedicated credentials. Flags override environment
variables, which override saved settings; reload requires restart. Reject token-bearing files
accessible to group/others. Bundle selected two/eight-LED assets with their upstream license, and
support explicit device/asset overrides.

Allow continuous foreground operation with user-managed credentials. Temporary local credentials
remain bounded and launcher-owned, with revocation on exit. Live LEDs and live power are separate
opt-ins; console-only remains the default.

One launcher owns the single-instance lock, temporary credentials, startup reconciliation, and
worker supervision through private IPC. The worker cleans up on signals or launcher disconnect.
Recover stale locks only when recorded processes are dead; fail closed when ownership is ambiguous.
Clean enabled outputs before authentication and again after worker failure.

## Alternatives and consequences

This supersedes the bounded-only restriction for user-managed credentials and the dependency on
animation files inside an installed Python package. The launcher supervises this utility, not coding
harnesses.

Credential renewal is manual. There is no automatic crash restart, service installation, or
unattended deployment. Loss of both processes, the device, or the machine can defeat cleanup;
next-launch reconciliation does not provide a lease guarantee.

## Evidence

- [Design: local launcher reliability](../design.md#local-launcher-reliability--accepted-2026-11-15).
- [Handoff: local reliability](../handoff.md#local-reliability-and-saved-configuration--2026-11-15).
