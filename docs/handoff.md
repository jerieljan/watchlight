# Handoff

## Local reliability and saved configuration — 2026-11-15

This section supersedes earlier bounded-only launcher requirements and next steps about credential renewal. The user chose manual credential management and deferred closed-lid/concurrent-work checks and remote connections.

Implemented private JSONC configuration under the user config directory, saved URL/token support, CLI/environment overrides, default SidePulse mount/eight LEDs, and bundled stock animations with the upstream MIT license. Live outputs remain opt-in in configuration or flags; duration can be omitted with a user-managed token. Temporary local sessions remain bounded to 300 seconds.

The foreground launcher holds a process-ID lock, reconciles stale enabled outputs before connecting, owns temporary credentials, and supervises a worker over IPC. It cleans up after worker failure; the worker cleans up on launcher disconnect. Signals are handled during startup as well as steady operation. Both-process loss still requires next-launch recovery. Cleanup failure is reported; crashes do not automatically restart. No service or persistent controller was installed or started.

Validation: formatting, lint, and types pass. Console subprocess checks passed duplicate-launch rejection, worker SIGKILL cleanup/exit, launcher SIGKILL followed by stale-lock recovery, timed exit, and SIGTERM. Configuration checks passed JSONC parsing, defaults, precedence, token file permissions, and invalid-option rejection. Simulated Sidepulse checks confirmed power clear and bundled off delivery. An initial filesystem-mocking attempt did not work under Bun; configuration was subsequently checked against the example file. No new test files were created. No hardware output, real power reports, or credential issuance occurred in this run.

Next: supply the user's read-only token in private configuration, then separately validate this launcher against live outputs. Closed-lid/concurrent-work checks and remote connections remain separate sessions. Unattended service deployment remains unauthorized.

## Current assignment

The user authorized hook migration and sleep-prevention integration, followed by the initial repository commit. Sidepulse hooks have been removed from Codex, Claude, Grok, Cursor, and Junie while preserving unrelated configuration and hooks. The CLI now supports bounded live power reporting as well as LEDs. The device stays in Manual mode. No persistent controller is installed. Remote validation and unattended deployment remain pending.

## Hook migration and power integration — 2026-11-15

- Inspected the installed uninstaller, ran its dry run, then used `sidepulse setup all --uninstall --no-status-bar`. Sidepulse created configuration backups. Compared non-Sidepulse hook commands and unrelated settings before/after; they were preserved for all five harnesses. Doctor shows no remaining Sidepulse log integrations. Codex/Claude's generic hook features remain enabled for unrelated uses.
- Cleared five obsolete local Codex scopes and used the installed daemon's hook-suppression flag to prevent cached hook calls from restoring those same scopes. No remote or unrelated publisher scopes were cleared. This suppression is in-memory and scoped; already-running harnesses may need restarting if they introduce other cached scopes later. Normal new sessions use the updated configs.
- Confirmed the dedicated device's display setting is `custom` (Manual), the sleep policy is already `agents`, and the sleep helper is installed. These settings were not changed. The service was kept running.
- Added `--live-power`, requiring a duration at most 300 seconds. `src/power.ts` submits a minimal working/idle report under `sidepulse-t3code`, refreshes it every ten seconds, and clears it on exit. Completion flashes never replace an active power request with done. Unknown/disconnected input holds the last request for at most thirty seconds, then clears our claim without asserting task completion. Recovery republishes confirmed state.
- Shared bounded Sidepulse process handling lives in `src/sidepulse.ts`. Delivery acknowledgements are logged separately from console intent records. Default behavior is still console-only; live animation and live power are independently opt-in.

Validation: formatting, linting, and types pass. In-memory assertions covered minimal reports, completion independence, refresh, outage release, recovery, idle, and cleanup. A twelve-second real local T3 power-only run produced one working program scope with `keep_awake_active: true`. After cleanup, the daemon reported no sessions, idle aggregate state, and `keep_awake_active: false`; the temporary T3 credential was revoked. Cached hooks did not restore the cleared scopes during these checks. Physical closed-lid behavior and actual global-idle power transitions still need observation; no sleep test was forced.

The validation process has stopped; no persistent controller is installed. Abrupt SIGKILL/process loss can still leave a working scope because Sidepulse has no lease. Bounded supervised checks and normal signal cleanup are supported, not unattended use. Run only one power publisher for this scope. Keep the battery safeguard and other existing power protections intact.

## Animation-only extension — 2026-11-15

Added `src/animations.ts` and explicit CLI options for a connected device, stock asset directory, LED count, and a bounded duration. The adapter uses the installed Sidepulse CLI only for discovery and direct LED writes, preloads the stock programs, serializes writes, skips duplicate animations, and attempts off during cleanup. Power reports remain console plans. The device identifies as an eight-LED SidePulse Pro.

Formatting, linting, and type checking pass. In-memory checks with a mocked Sidepulse process covered required live options, preset selection, duplicate suppression, and absence of report commands. A 20-second local T3 run received live activity with pending input and successfully submitted purple/amber/off LED writes, then revoked its temporary credential. The feedback question may itself have caused the pending-input indication. A separate short working/completion/working/completion/off preset sequence also completed with successful CLI writes. Both checks ended with an accepted immediate-off command. Successful CLI writes do not establish the user's visual observation; that feedback is pending. The preset sequence does not establish actual T3 completion-event behavior.

No hooks, service settings, sleep policy, or status records were changed. The remaining work is actual T3 completion-transition validation and, on the next turn, the separately requested hook/power integration. Existing harness hooks can still affect power behavior during this animation-only check.

Visual confirmation: after a repeated preset check with two five-second working periods, the user observed several cyan-roll cycles, completion, several more cyan-roll cycles, and completion again. This confirms visible working loops and both completion playbacks on the Pro. The final off command succeeded, but the user's feedback did not explicitly confirm the final off state. This was a controlled preset sequence, not a live T3 completion-transition check. Hooks and sleep prevention remained unchanged.

The user then authorized checking real T3 completion. The bounded 90-second animation-only observer finished with exit code 0. Its full log shows synchronized working, a live completion flash (`lid-open`), and a return to working (`cyan-roll`), all with successful CLI writes. The derived active-thread count remained one throughout that transition. The final off command came from timed shutdown, not an observed global-idle transition. Temporary credential revocation succeeded. No status reports were sent.

This validates a real streamed completion triggering the LED path and return-to-working behavior, but not final-task completion to idle. The observer itself ran as a T3-tracked background command, which may have kept activity present; the minimal output does not establish that attribution. A final-idle check should use an observer launched independently of the monitored T3 task. The user visually confirmed working output followed by a completion buzz/animation while the observer ran, and no further response afterward. The observer's timed shutdown intentionally ends monitoring; the source of the reported buzz was not independently established.

The user authorized the final-idle check next. A separate, detached observer with a 90-second limit was launched; the launcher command exited immediately rather than remaining a T3-tracked background command. Its completed log confirms three live working → completion → off cycles: active-thread count changed from one to zero, `lid-open` was written, and `immediate-off` followed while still connected (before shutdown). Cleanup completed and the temporary credential was revoked. No Sidepulse status reports were sent.

The user visually confirmed the initial completion-to-off pass and activity from another T3 session where they asked for the weather, reporting the expected hook-like behavior. This validates local T3-driven animation transitions across separate sessions, including final idle. It does not establish remote-environment connectivity or simultaneous multi-task completion behavior. Hooks and sleep prevention remain unchanged; their migration/integration is the next planned phase.

## Current implementation

- TypeScript with Effect 4.1.4, Bun, a lockfile, and strict type checking. The README documents execution and credentials.
- `src/protocol.ts` validates protocol-2 shell data and discards unrelated fields, including conversation previews.
- `src/connection.ts` authenticates, checks read-only permissions and synchronization capability, obtains a WebSocket ticket, subscribes to config/shell streams, acknowledges chunks, handles heartbeat/timeouts, resumes sequences, and retries with capped backoff.
- `src/state.ts` retains only activity summaries, suppresses historical/replayed and internal-child completion notifications, handles metadata enrichment, and derives independent display/power intents.
- `src/output.ts` prints JSON plans. `src/animations.ts` optionally writes LEDs during explicitly enabled bounded checks; it never sends power/status reports. `src/credentials.ts` optionally issues a ten-minute local session and revokes it on exit; external environment credentials are also supported.
- `src/power.ts` independently delivers the minimal sleep-prevention signal when explicitly enabled, including refresh, thirty-second outage release, and exit cleanup.
- One environment per process for this first slice. Waiting runs and background tasks count as active for power. Unknown/disconnected state preserves the last confirmed power intent; no idle report is inferred from silence. These conservative defaults need further validation before live output.

Validation: strict type checking passed. Direct in-memory assertions passed for concurrent/final completion timing, new-work interruption, pending input, background work, cancellation, duplicate replay, reconnect synchronization, repository enrichment, subagent suppression, schema rejection, content minimization, scope rejection, and socket cleanup. The CLI connected to the current local T3 server and printed working state for this conversation. Temporary credentials were revoked. No new test files were created. Live completion transitions, multiple environments, hardware output, and sleep behavior remain unverified.

Final checks also passed formatting/linting, archived-active-work accounting, two-LED timing, suppression of repeated completion when a timestamp changes, and live SIGTERM cleanup with successful credential revocation. `rig check` executes the passing mise check but exits nonzero solely because it requires a package `test` script (it also recommends a test runner). This is an explicit scaffold limitation: no authorized test suite exists, and no placeholder test command was added.

Next: observe actual global-idle power release and physical closed-lid behavior, validate simultaneous/background-work transitions, then extend environment configuration and aggregation. Resolve hard-crash cleanup and credential renewal before unattended operation. The local hook/manual-display migration and bounded power integration are complete; no persistent controller is installed.

The sections below retain earlier validation evidence and design history; the current implementation and accepted design supersede their planning-only status statements.

## Decisions to preserve

- Sidepulse is dedicated to T3 Code activity across the MacBook and headless Mac minis.
- Direct SSH harness sessions are intentionally unmonitored.
- No per-harness monitoring integrations, monitored launchers, or remote helper services.
- Prefer one read-only event subscription per T3 environment over polling.
- Preserve the user's partial-completion animation: done briefly, then working if another task remains; final done hold, then idle.
- Reuse Sidepulse hardware support if practical, with exactly one LED writer.
- Runtime/toolchain and animation choices are now selected below. Credential lifecycle, failure recovery, and remaining output-adapter details need implementation validation.

Read `design.md` for the full behavior and `sources.md` for upstream evidence and limitations.

## Local observations from the originating conversation

- `sidepulse` resolves to `/Users/jerieljan/.local/bin/sidepulse` on the MacBook.
- Observed version: `0.2.4.dev39+g20ca7fdd6`.
- `sidepulse doctor` reported enabled integrations for Codex, Claude, Grok, Cursor, and Junie.
- `sidepulse status` showed the originating T3 conversation as a Codex session. Adding independent T3 reporting without removing the old reporting path would duplicate it.
- CLI help exposes `report`, `write`, `setup ... --uninstall`, and `service` commands. Help alone does not establish the correct ownership arrangement for hardware output.
- No live T3 stream has been connected or validated. No mini's installed version or endpoint has been inspected. No Sidepulse device model has been confirmed.
- No hooks, services, credentials, or LED settings were changed. There were no application files in the originating scratch directory to move; this project captures the discussion as documentation.

## Original setup validation procedure (completed)

1. Confirm the current directory is this project and read `AGENTS.md`, `README.md`, and the linked design/source documents.
2. Inspect the rig metadata, scaffold files, Git status, and mise configuration. Preserve all uncommitted files; do not stage or commit them.
3. Run `rig check` after confirming declared tasks are appropriate. This is a setup check, not application testing.
4. Check that the docs consistently preserve the T3-only boundary, distinguish user requirements from proposed defaults, and identify the unresolved upstream/output interfaces.
5. Report project readiness, any small documentation corrections needed, and the next concrete interface-validation step. Do not claim connectivity, device output, or tests were verified.

Completion means the project is usable as the next working context and limitations are accurately reported. Further implementation or live integration work waits for the user's next instruction.

## Validation result — 2026-11-14

The new working thread completed the setup validation in this project directory:

- Read the project instructions, README, design, sources, and scaffold configuration.
- Confirmed that `mise.toml` contains comments only, with no declared tools or tasks.
- Ran `rig check` without repair options: it reported `Profile: non-code` and `Project check passed.` This was a scaffold check only.
- Confirmed that `master` has no commits and `HEAD` does not resolve. All project files remain untracked, with nothing staged. T3 has an internal checkpoint commit under `refs/t3/orchestration-v2/checkpoints/`; therefore, saying that Git contains no commit objects would be inaccurate. No project commit was created during validation.
- Confirmed that the docs preserve the T3-only monitoring boundary, the required partial/final completion sequence, and the distinction between requirements, proposed defaults, and unverified interfaces.

The project is ready to serve as the ongoing working context. No application tests, live connectivity, installed-version compatibility, or hardware behavior were tested. No services, hooks, pairing, or device output were changed.

This setup-only result was followed by the separately authorized local interface validation below. The Sidepulse output-ownership boundary and runtime choice remain unresolved.

## Local interface validation — 2026-11-14

- CLI version: `0.1.10-nightly.20261112.4564`. Running server version, reported by `subscribeServerConfig`: `0.1.10-nightly.20261114.4682`, orchestration protocol 2. These differ; the running server's served client bundles were inspected to confirm current schemas and snapshot handling.
- Issued a temporary ten-minute bearer session with only `orchestration:read` through `t3 auth session issue`. The local server confirmed that exact scope and permission. Credentials stayed in process memory and were not saved to project files or printed. The session was revoked after validation.
- Authenticated HTTP shell snapshots require `x-t3-orchestration-protocol: 2`; the request without it returned 400, and the request with it returned 200/schema 2.
- Acquired RPC WebSocket tickets and subscribed to `orchestration.subscribeShell`. Observed a full snapshot, a repository-identity enrichment snapshot, `synchronized`, and one live `thread.updated` event. Reconnected with `afterSequence` and received enrichment plus `synchronized`. No application or new test files were created; checks ran as temporary in-memory commands.
- The server advertises `shellResumeCompletionMarker` and `shellThreadFamilies`. The completion marker means synchronization finished, not that an agent task completed.
- Snapshot fields include run identities/timestamps, active activity state, pending requests, background tasks, and lineage. No pending requests or background tasks were present in the observed snapshot, so their live transitions remain untested. Successful task completion, cancellation, replay deduplication, stale-cursor fallback, sleep/restart, and cross-environment behavior remain untested.
- The older CLI emitted a migration-history divergence warning during session revocation. Revocation reported success. No repair, migration reconciliation, update, or restart was attempted. A matching CLI is a precaution for future credential administration, not a reason to discard direct server observations or block design work.

Remaining T3 checks: observe a known task's completion and pending/background-work transitions with a read-only subscriber. Do not create synthetic agent work without user instruction. Validate one mini afterward when its target and authorization are established.

## Sidepulse interface inspection — 2026-11-14

The user prefers using `sidepulse report` while disabling other harness hooks to minimize conflicts. Inspection of the installed version supports retaining Sidepulse's daemon as the LED writer and publishing one combined T3 scope. The utility must own parallel-task aggregation and completion timers: Sidepulse hides completed entries whenever another entry is active and does not chain the requested partial-completion animation.

No reports, LED commands, hook edits, service changes, application files, or test files were made. The user noted that the existing Codex integration can update Sidepulse during this conversation; such activity is not our hardware validation.

The next implementation proposal is a T3 state cache plus a timed global display state, initially printing intended reports without sending them. Live report/device validation follows explicit authorization. At that point, the user can disable competing hooks, remaining stale scopes must be reconciled, and the Sidepulse service stays running. Decide how to handle a publisher crash leaving stale working state and confirm power-policy effects. See `design.md` and `sources.md` for details.

## Accepted design and animation choices — 2026-11-14

The user approved the design and selected TypeScript with Effect and Bun. They supplied `sidepulse-current-profile.json` and specified looping `cyan-roll` while work remains, one `lid-open` playback on completion, then resumed working or off. This supersedes the earlier 3/10-second timing suggestions. Other animation choices follow the export, except its idle `lid-open` mapping is superseded by the explicit idle-off requirement.

Stock `.LED` files were found in the installed Sidepulse package's `resources/animations` directory. Both two-LED and eight-LED variants exist. `lid-open` is finite and ends off; `cyan-roll` repeats. No assets or settings were modified and no device output was sent. The supplied custom-animation directory was listed only; stock assets do not need to be reconstructed from those files.

Development must account for the daemon's one-second output polling, identical-program deduplication, and lack of an `unknown` report state. These affect precise playback/retriggering and the disconnected-state animation. Device model and physical timing remain unverified. No application code, tests, dependencies, or commits were added in this inspection.

## Current output and power decision

This supersedes the earlier report-driven animation proposal. The user selected control from our combined T3 state: direct `sidepulse write` animation output with the dedicated device in custom display mode, plus one minimal aggregate activity report to Sidepulse's retained sleep-management service. No per-thread data is copied to Sidepulse. Local or remote running work keeps the MacBook awake; a local-only sleep policy is deferred. Completion flashes do not release sleep prevention while other work remains active.

No device, hook, service, or power settings have been changed. At rollout, disable competing reports, reconcile obsolete scopes, use custom display mode, and set activity-based sleep prevention. Validate transport/playback timing, sleep release and closed-lid behavior, pending-input mapping, disconnects, and publisher-crash recovery. Custom mode also skips Sidepulse's physical lid animations; handling those events remains separate from the completion animation. The next development slice should print both intended animation commands and power reports before enabling live output.
