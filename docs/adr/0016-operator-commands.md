# Inspect a running controller and recover its power scope

Accepted 2026-12-01. Watchlight needs to explain which source owns a display while another source
can still keep the Mac awake. An operator also needs to diagnose setup and clear stale power after a
crash.

[ADR-0017](0017-in-memory-logs.md) supersedes the snapshot storage described below.

The worker publishes the hub's ranked display signals, source summaries, brightness, accepted LED
writes, and the last acknowledged power report in a private snapshot inside the controller lock. It
replaces the file atomically on changes and refreshes it every five seconds during monitoring.
Status reads the snapshot without launching a second observer. It checks the recorded owner and
rejects snapshots more than fifteen seconds old. Releasing the lock removes the snapshot. A status
write failure leaves activity monitoring running.

Doctor uses the startup configuration parser, device selection, and animation loader. It can inspect
the next launch while the current one runs. The offline recovery check uses the same T3 state
transitions, OpenClaw observation, display selection, and power-report decision as the worker.

Explicit recovery acquires the launcher lock before sending a clear report under Watchlight's
existing scope. It holds the lock until Sidepulse acknowledges the clear or the bounded attempts
fail. Either surviving process or ambiguous ownership blocks the operation. Using the existing lock
also allows recovery alongside an older installation's lock format. Run recovery with the same user
and configuration root as the controller.
