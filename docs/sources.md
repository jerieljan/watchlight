# Research sources

Research was collected on 2026-11-14. Upstream main branches and discussion examples can differ from the user's installed versions. Links are evidence to inspect, not a guarantee that an interface is stable.

## MVP dependency compatibility

The console MVP pins Effect 4.1.4, TypeScript 7.0.2, Bun types 1.4.4, and Biome 2.6.7 in `package.json`/`bun.lock`; it was run with Bun 1.3.1. The [Effect installation guide](https://effect.website/docs/v3/getting-started/installation/) confirms Bun support but is explicitly version-3 documentation. Version-4 APIs used here were checked against the installed package declarations and exercised by the CLI/runtime checks rather than inferred from that older guide.

## Local installed-version evidence — 2026-11-14

Direct CLI help, authenticated local HTTP/WebSocket responses, and the running server's served client assets were inspected. Running server: `0.1.10-nightly.20261114.4682`; PATH CLI: `0.1.10-nightly.20261112.4564`. Live findings take precedence over older examples for this server only.

- `t3 auth session issue --scope orchestration:read --ttl 10m --json` can issue a dedicated bearer credential without a pairing-link exchange. Session validation confirmed only `orchestration:read`; the temporary session was revoked afterward. Pairing-link exchange and long-term renewal were not tested.
- HTTP `/api/orchestration/shell` accepted the protocol-2 header. POST `/api/auth/websocket-ticket/rpc` supplied a ticket for `/ws` with `orchestrationProtocol=2`. RPC uses request/chunk/ack frames. No connection secrets or machine-specific configuration are recorded here.
- Served `utils-W6VaK57g.js` defines optional subscription inputs `afterSequence`, `httpSnapshotFallback`, `knownProjectIdentities`, `requestCompletionMarker`, `omitIdleSubagents`, and `omitOlderSettled`.
- Served `runtime-BDyYTDDu.js` confirms that snapshots carrying `resolvedRepositoryIdentityRoots` update project repository metadata while retaining thread state. Such an enrichment snapshot with zero threads was observed live; it is not a replacement thread snapshot.
- `requestCompletionMarker` produces `synchronized` after stream synchronization. It is not a successful-task-completion signal. Task interpretation must use run/status fields, whose full transition semantics remain to be exercised.
- Shell summaries expose `latestRunId`, `latestRunCompletedAt`, `activeRunId`, `activityRunStatus`, `pendingRuntimeRequest`, `pendingBackgroundTasks`, and lineage/delegation fields. They also contain titles and `latestVisibleMessage` text: read-only is not status-only. Validation output omitted conversation text.

See `handoff.md` for observed events and remaining validation gaps. No upstream source re-verification, remote subscription, or hardware check was performed in this local pass.

## T3 status stream

[Issue #10929: external read-only status client](https://github.com/pingdotgg/t3code/issues/10929)

A maintainer recommends read-only pairing with `orchestration.subscribeShell`, the stream used by first-party thread lists. It carries a snapshot, thread/project updates and removals, pending-input flags, and activity information. It supports sequence-based reconnect and snapshot fallback. A completion marker is capability-dependent. `subscribeThread` includes conversation bodies and is unnecessary for this display.

Crucially, the maintainer describes first-party implementation behavior, not a versioned public SDK or published external-client contract. `@t3tools/contracts` supplies the schemas. Follow the installed version and advertised capabilities. September examples of pairing routes, token lifetimes, permission breadth, and field names must be rechecked rather than treated as constants.

[Core graph and data model](https://github.com/pingdotgg/t3code/blob/main/docs/orchestration-v2/core-graph-and-data-model.md)

T3 distinguishes app threads, user-visible runs, execution nodes, and provider sessions. Durable event sequence boundaries support snapshot-and-stream consistency. These concepts guide interpretation, but shell projection fields must be inspected directly.

## Authentication and environments

[Environment authentication](https://github.com/pingdotgg/t3code/blob/main/docs/internals/environment-auth.md)

Environment sessions carry scoped authorization. WebSocket tickets avoid putting long-lived session tokens in socket URLs. MCP client sessions are a separate audience and cannot be assumed usable on the ordinary client WebSocket. Read-only does not necessarily mean status-only; inspect current permissions.

[T3 Connect](https://github.com/pingdotgg/t3code/blob/main/docs/internals/t3-connect.md)

Connect brokers environment access; application traffic goes to each environment. Do not assume one local server relays every linked environment's status. Explicit environment configuration is the proposed initial design.

[MCP Events discussion #19534](https://github.com/pingdotgg/t3code/discussions/19534)

Includes a community report of a separate bridge using `subscribeShell`. This supports feasibility but is not proof of a fully tested implementation. Incoming automation webhooks and MCP event delivery are not required for the chosen client architecture.

## Sidepulse

### Installed-source inspection — 2026-11-14

Inspected CLI help and the installed Python package for `0.2.4.dev39+g20ca7fdd6`; no reports or device commands were sent.

- `cli.py:cmd_report` submits a program-status report through `program_transport.py:submit_status` to the existing daemon. It does not itself take ownership of hardware. An unavailable daemon produces an error rather than being automatically started.
- `program_status.py:ProgramState.submit/_apply_update` stores one current state per sender/publisher/scope. Reusing the scope replaces its state; `status.id` is not a separate session key. `clear` removes that scope. Request IDs support deduplication; a reused ID with different content is rejected.
- `program_presentation.py:ProgramMonitor.snapshot` hides completed entries when any entry counts as active, and filters completed entries older than 1,200 seconds. `models.py:MODE_PRIORITY` places errors/input requests and working above completion. There is no partial-completion animation queue in this report path.
- `service.py:_sync_outputs` maps the aggregate mode through configured animations and device display settings. `led_status.py` maps working/done/input-or-error/idle to their display states. The service remains the sole writer in the report-based proposal.
- `program_status.py` has no general expiry for working reports. Disabling hooks does not clear their stored reports. Reconciliation of stale scopes is a separate migration step.
- `daemon_runtime.py:update_agent_awake_request` uses `keep_awake.py:AWAKE_GRACE_SECONDS` (300 seconds) for completed/input/error states. Synthetic display reports also affect sleep accounting and active-session counts; power behavior was not exercised.
- An alternative daemon `write_led` command has a bounded output hold and automatic restoration. It is not needed for the preferred report-based first approach and was not invoked.

These are installed-code findings, not a physical-device demonstration. Current device configuration, forwarded sources, hook-upgrade behavior, and animation timing remain to be validated.

### Manual output and sleep-policy separation

Further installed-source inspection confirms that explicit local `sidepulse write --device ...` calls `device_writer.py:write_normalized_led_program` directly. It validates the program and writes through the existing USB/file transport; it does not submit program status. The menu-bar application's manual writer uses a different daemon `write_led` path, with a default temporary hold. Do not confuse these paths.

`service.py:_sync_outputs` and `play_lid_animation` skip devices configured with `LED_DISPLAY_CUSTOM`. This suggests per-device custom mode can relinquish automatic animation control while leaving the daemon running. This configuration has not been changed or tested on hardware. It also relinquishes the service's physical lid animations for that device.

`daemon_runtime.py:poll` runs sleep control independently of the LED display mode. `awake_policy_should_hold` returns true for policy `always`, uses reported activity for `agents`, and false for `never`. Battery safeguards, helper availability, and clamshell conditions still apply. Manual LED writes do not count as activity. Thus activity-based sleep prevention still needs reports (potentially one minimal aggregate scope), while always-on prevention does not. The user's current power policy was not inspected or changed.

### Stock animation assets and supplied profile

The installed package includes `sidepulse/resources/animations/{cyan-roll,lid-open}-{2,8}.LED`, plus `amber-pulse.LED`, `ember-idle-{2,8}.LED`, `purple-idle-{2,8}.LED`, `off.LED`, and `immediate-off.LED`. `led_status.py:builtin_animation_file_name` selects count-specific variants. The stock files are directly readable; no upstream download is needed.

`cyan-roll` ends with `repeat`. `lid-open` has no repeat and ends with `off 320ms ease-out`; declared steps total nominally 810 ms (two LEDs) or 1,150 ms (eight LEDs, accounting for parallel commands and offsets). `immediate-off.LED` contains `off`. These timings have not been checked on hardware.

The user-supplied project file `sidepulse-current-profile.json` names these presets and contains no embedded custom programs. It maps both completed and idle to `lid-open`; the user subsequently specified idle-off for this utility. `service.py` defines `SERVICE_POLL_SECONDS = 1.0` and skips writing unchanged program text. Therefore report acknowledgements do not establish playback start, and repeated reports with the same animation do not guarantee a replay.

[Repository and README](https://github.com/inteliwear/sidepulse)

Sidepulse exposes CLI status reporting and device output. Its documented aggregate priority puts working above completed, which motivates separate transient completion handling. Hardware transport reuse remains a proposed boundary to verify.

[Program status protocol](https://github.com/inteliwear/sidepulse/blob/main/docs/protocol/program-status.md)

Documents JSON reports, local socket ingestion, state ownership, and daemon responsibilities. The daemon owns more than LEDs, including sleep-related behavior. Determine whether output can be controlled independently before replacing or bypassing it.

[LED program format](https://github.com/inteliwear/sidepulse/blob/main/LEDS_FORMAT.md)

Reference for device programs if direct output becomes the selected approach. No device model or transport has been confirmed in this project yet.

## Bundled animation provenance — 2026-11-15

Copied the selected two/eight-LED cyan-roll, lid-open, ember-idle and purple-idle programs, plus amber-pulse and immediate-off, from the previously identified installed Sidepulse package. Its MIT license, copyright 2026 Peter Kuhar, is preserved at `assets/animations/LICENSE`. These are the stock files previously used for supervised checks, now independent of the installed Python package location.

## Multiple subscriptions and Effect cleanup — 2026-11-15

No new remote-server or upstream protocol verification was performed for the multi-environment implementation. It reuses the protocol-2 interfaces already observed locally. In-memory loopback servers exercised two independent subscriptions, sequence resume, and rejection of incompatible capabilities; these simulations do not establish remote installed-version compatibility or delegation semantics.

The installed Effect 4.1.4 `src/internal/effect.ts` implementation of `callbackOptions`/`asyncFinalizer` runs the returned callback cleanup on interruption, not on an ordinary resumed failure. A simulated incompatible stream exposed an unclosed heartbeat/socket on that path. Explicit failure cleanup in `src/connection.ts` now closes them before retry or isolation. Repeated launcher subprocess checks verified natural, bounded shutdown after authentication rejection, protocol rejection, and reconnect.
