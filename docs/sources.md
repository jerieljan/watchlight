# Research sources

## Terminal program resume

OSC 7577 lets the launcher report its PID, timestamp, argument vector, and working directory to the
terminal. The terminal supplies a per-pane token to authenticate the record and chooses when to
restore it. Explicit user exits clear the record. Terminal shutdown preserves it.
[Rex Program Resume Protocol](https://www.superlogical.com/rex/docs/build/program-resume)

## XDG Base Directory Specification

Version 0.8 defines absolute overrides, user config and state defaults, ordered config and data
search paths, and the private session runtime directory. It calls for a warning and a suitable
replacement when the session runtime directory is unset. Watchlight leaves creation and lifecycle of
the session directory to the operating system.
[XDG Base Directory Specification](https://specifications.freedesktop.org/basedir/latest/)

## T3 unread Done indicator — 2026-12-01

The local server reported `0.1.14-nightly.20261201.5550`. A read-only shell subscription returned
`lastVisitedAt` on all 306 threads in the initial snapshot. Among 237 completed threads with both
timestamps and no stop request, 29 finished after their last recorded visit. These counts describe
the timestamp comparison only. Higher-priority sidebar labels can take precedence over Done.

T3 compares valid completion and visit times using strict greater-than. It excludes cancelled and
interrupted runs. A server value of `null` suppresses the unread indicator. If the field is absent,
the sidebar uses a client-local visit time that Watchlight cannot observe. Mark unread can move the
server visit time backward. Watchlight now retains the field from snapshots and thread updates. The
live check covered one local snapshot. Visit transitions and remote servers were outside that check.
[Sidebar comparison](https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/Sidebar.logic.ts#L784-L806),
[visit broadcasts](https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/packages/client-runtime/src/state/threadVisits.ts#L10-L13),
and
[label priority](https://github.com/pingdotgg/t3code/blob/eca5cb0c0f51c33faeb75d7fc7115729a7f20e28/apps/web/src/components/sidebar/SidebarThreadRow.tsx#L873-L948).

In T3 v0.1.13, the
[shell contract](https://github.com/pingdotgg/t3code/blob/v0.1.13/packages/contracts/src/orchestrationV2.ts#L2418-L2469)
includes the optional thread wait flag and pending background tasks. The
[wait rules](https://github.com/pingdotgg/t3code/blob/v0.1.13/packages/shared/src/orchestrationV2PendingBackgroundWork.ts#L60-L122)
recognize a thread wait or blocking delegate and distinguish explicitly awaited commands and
monitors. Field availability on each configured remote server still needs live validation.

## Sidepulse update compatibility — 2026-11-28

Compared the previously checked `0.2.4.dev39+g20ca7fdd6` with the installed
`0.2.4.dev109+g4ebe1a384`. Sidepulse now discovers more unmounted Dots and exposes them through
`sidepulse list --json` as `SidePulse Dot` with `/dev/sidepulse-usb/Dot-BBB-AAA` selectors. The
installed CLI resolves these logical USB selectors itself. The mounted Pro listing still provides
the model and drive path used by this controller.
[Upstream comparison](https://github.com/inteliwear/sidepulse/compare/20ca7fdd6...4ebe1a384)

In the installed source, the service skips Manual devices when applying Dark Hours and automatic lid
animations. Explicit `write --device` still goes directly through the local transport. Built-in T3
Code monitoring is a separate activity source, disabled by default. Local `sidepulse doctor`
reported it disabled during this check. Version 1 `program_status` reports still receive `ok: true`
from the running service. It showed the temporary scope as working, then idle, and removed it on
clear.

## Brightness compatibility — 2026-11-17

Installed Sidepulse `0.2.4.dev39+g20ca7fdd6` implements `led_status.apply_brightness` by inserting
`brightness N` (0–255), or scaling existing authored brightness instructions. The controller follows
that approach and uses explicit off for zero. Its `write` command has no brightness flag. The
[upstream LED format](https://github.com/inteliwear/sidepulse/blob/main/LEDS_FORMAT.md) also
documents brightness as RGB scaling, resetting to 255 when a program is parsed without an
instruction. This is source and simulator evidence, not verification of every device firmware
version.

Direct Bun checks loaded the installed package's `sdled.wasm` using the exports documented by its
`led_wasm.py` wrapper. All bundled programs passed 80 parses covering their applicable LED counts at
0, 1, 5, 30 and 100 percent. Simulator output for a white program matched the expected RGB values at
0, 5, 30 and 100 percent. These checks sent no hardware writes.

These dated notes record what was inspected at the time. Descriptions of this project's
implementation inside older notes are historical comparisons, not current behavior. See
[README](../README.md) and [handoff](handoff.md) for the current implementation and validation
limits. Recorded versions establish inspection history, not compatibility with every newer release.

## Both-display user observation — 2026-11-17

The user reported updating the private config to select both displays and restarting the runtime.
After observing it for a while, they confirmed that all animations look in order and approved the
commit. They noted differences in light strength and color between devices but accepted the current
output. The cause is unverified; no instrumented brightness/color or playback timing measurements
were made. This report supersedes earlier pending visual-observation notes, not remaining failure or
power validation gaps.

## Dot implementation checks — 2026-11-16

The installed CLI remains `0.2.4.dev39+g20ca7fdd6`. All fourteen bundled programs passed
`sidepulse write --dry-run` after the Dot edits. Direct configuration, state, and fake-transport
checks ran from standard input; no test files or fixtures were created. A full controller run with
simulated T3 events and transport confirmed independent startup/completion durations, shared power
reports, and shutdown cleanup. These checks do not establish firmware playback timing.

A bounded Dot-only preview then sent startup fade, local pulse, remote double pulse, completion, and
explicit off through the actual writer. All writes were accepted, ending off. No Pro writes or power
reports were sent by this preview. Appearance has not been independently observed.

Read-only inspection of the installed Sidepulse settings found custom (Manual) mode entries for both
connected devices. The current private controller configuration selects Pro with eight LEDs. The
launcher/worker PIDs remain active, and Rex process inspection confirmed the project controller
pane. No private connection details or device identities are recorded here.

## Dot discovery and dry runs — 2026-11-16

Read-only `sidepulse --version` reports `0.2.4.dev39+g20ca7fdd6`. `sidepulse list --json` discovers
both a SidePulse Dot with firmware `1.1.14` and a SidePulse Pro with firmware `1.1.0`, using drive
transport. Machine-specific selectors and serial numbers are omitted here.

Installed `sidepulse write --help` supports explicit device selection and `--dry-run`. Dry runs
targeting the discovered Dot accepted all eight applicable bundled programs: two-LED startup, roll,
scanner, completion, ember, and purple, plus shared amber and immediate-off. No programs were
written. This establishes CLI acceptance only, not firmware playback or physical appearance.

Local code inspection confirms `AnimationOutput.open` recognizes the exact Pro/Dot model names and
rejects a configured count mismatch. `output.ts` selects count-specific files; `controller.ts`
reserves 4,350 ms for Dot completion and 4,720 ms for startup. Configuration defaults remain Pro
with eight LEDs. The launcher holds one global controller lock and cleanup uses the configured
device. There is no simultaneous-display output or automatic device fallback.

The Dot remote program alternates 240 ms indexed cyan pulses. Its local program uses 760 ms pulses
with a 260 ms stagger and a 320 ms initial fade. Their visual distinction is unverified. The
proposed synchronized double pulse in ADR-0012 is a design candidate, not an upstream requirement or
observed device behavior. Manual mode, running controller state, and power settings were not
inspected or changed for this planning pass.

## Scanner implementation checks — 2026-11-15

Added project-specific `cyan-scanner-{2,8}.LED` programs using the same indexed hex-color, duration,
pulse, delay, and repeat syntax already used in bundled cyan-roll assets. The eight-LED file is 409
bytes/four physical lines and sweeps 0–7 then 6–1; the two-LED file is 55 bytes/four physical lines
and alternates 0–1. Both are below the upstream documented 512-byte/20-line limits. Installed
`sidepulse write --dry-run --device <project-local-placeholder> -` returned successfully for each,
without writing or sending. This establishes CLI acceptance, not firmware parse or physical timing.
No firmware version or live output was inspected. Runtime checks used synthetic state and a
process-local fake transport; they did not contact T3 servers or devices.

## Extension feasibility inspection — 2026-11-15

Read the complete referenced battery/recovery thread and inspected the current project code without
contacting monitored T3 servers or sending device/power commands. Crank's read-only `crank_health`
reported version 2.3.6. Its `crank_schema` lists `appLifecycle/appFocused` and `appDefocused`, both
under an event-cost trigger available on this Mac, with app name, bundle ID, PID, and path values.
Shell actions are supported. No rules were created, changed, or fired; startup replay and
missed-event reconciliation were not verified.

Inspected source at `820f620e3d63cfb03f3587aa2c6844b9c57295bb`, matching the local nightly
previously recorded here, rather than assuming current main matches installed servers:

- [Orchestration shell contract](https://github.com/pingdotgg/t3code/blob/820f620e3d63cfb03f3587aa2c6844b9c57295bb/packages/contracts/src/orchestrationV2.ts):
  `OrchestrationV2ThreadShell` includes `providerInstanceId`; pending subagent work can also carry
  an optional provider ID. A thread's provider is not necessarily a complete breakdown of every
  active nested execution.
- [Server contract](https://github.com/pingdotgg/t3code/blob/820f620e3d63cfb03f3587aa2c6844b9c57295bb/packages/contracts/src/server.ts):
  `ServerProvider` has stable `instanceId` and optional `accentColor`; initial config and
  config/provider update payloads carry providers.
- [Provider-instance contract](https://github.com/pingdotgg/t3code/blob/820f620e3d63cfb03f3587aa2c6844b9c57295bb/packages/contracts/src/providerInstance.ts):
  instance configuration supports optional accent color. The schema only requires nonempty text, so
  an LED client must separately validate/convert supported RGB values.

The current client already subscribes to server config but decodes only protocol/capability
metadata, ignores subsequent config events, and discards thread provider IDs. The source evidence
supports extending those subscriptions; it does not establish actual accent values, permissions,
update delivery, or remote-version compatibility today. No new credential was issued or existing
private configuration read.

The [current LED format reference](https://github.com/inteliwear/sidepulse/blob/main/LEDS_FORMAT.md)
describes indexed assignments, delayed pulses, and repeat, sufficient in principle for a
forward/reverse scanner. It states a 512-byte/20-physical-line firmware program limit. Existing
bundled programs already use indexed delayed pulses and repeat; no generated scanner was validated
or played. Current upstream also documents roll commands, whose installed-firmware compatibility was
not checked and is unnecessary for the proposed approach.

Research was collected on 2026-11-14. Upstream main branches and discussion examples can differ from
the user's installed versions. Links are evidence to inspect, not a guarantee that an interface is
stable.

## MVP dependency compatibility

The console MVP pins Effect 4.1.4, TypeScript 7.0.2, Bun types 1.4.4, and Biome 2.6.7 in
`package.json`/`bun.lock`; it was run with Bun 1.3.1. The
[Effect installation guide](https://effect.website/docs/v3/getting-started/installation/) confirms
Bun support but is explicitly version-3 documentation. Version-4 APIs used here were checked against
the installed package declarations and exercised by the CLI/runtime checks rather than inferred from
that older guide.

## Local installed-version evidence — 2026-11-14

Direct CLI help, authenticated local HTTP/WebSocket responses, and the running server's served
client assets were inspected. Running server: `0.1.10-nightly.20261114.4682`; PATH CLI:
`0.1.10-nightly.20261112.4564`. Live findings take precedence over older examples for this server
only.

- `t3 auth session issue --scope orchestration:read --ttl 10m --json` can issue a dedicated bearer
  credential without a pairing-link exchange. Session validation confirmed only
  `orchestration:read`; the temporary session was revoked afterward. Pairing-link exchange and
  long-term renewal were not tested.
- HTTP `/api/orchestration/shell` accepted the protocol-2 header. POST
  `/api/auth/websocket-ticket/rpc` supplied a ticket for `/ws` with `orchestrationProtocol=2`. RPC
  uses request/chunk/ack frames. No connection secrets or machine-specific configuration are
  recorded here.
- Served `utils-W6VaK57g.js` defines optional subscription inputs `afterSequence`,
  `httpSnapshotFallback`, `knownProjectIdentities`, `requestCompletionMarker`, `omitIdleSubagents`,
  and `omitOlderSettled`.
- Served `runtime-BDyYTDDu.js` confirms that snapshots carrying `resolvedRepositoryIdentityRoots`
  update project repository metadata while retaining thread state. Such an enrichment snapshot with
  zero threads was observed live; it is not a replacement thread snapshot.
- `requestCompletionMarker` produces `synchronized` after stream synchronization. It is not a
  successful-task-completion signal. Task interpretation must use run/status fields, whose full
  transition semantics remain to be exercised.
- Shell summaries expose `latestRunId`, `latestRunCompletedAt`, `activeRunId`, `activityRunStatus`,
  `pendingRuntimeRequest`, `pendingBackgroundTasks`, and lineage/delegation fields. They also
  contain titles and `latestVisibleMessage` text: read-only is not status-only. Validation output
  omitted conversation text.

See `handoff.md` for observed events and remaining validation gaps. No upstream source
re-verification, remote subscription, or hardware check was performed in this local pass.

## T3 status stream

### Heartbeat and lifecycle source review — 2026-11-15

Checked upstream HEAD `4f829644f668f7e3ac2ed0351003c7de722ca09d` and tag
`v0.1.10-nightly.20261114.4682` (`820f620e3d63cfb03f3587aa2c6844b9c57295bb`), matching the server
version previously recorded here. The running local/remote versions were not queried again.

- [RPC protocol at the recorded nightly](https://github.com/pingdotgg/t3code/blob/820f620e3d63cfb03f3587aa2c6844b9c57295bb/packages/client-runtime/src/rpc/protocol.ts)
  documents five-second pings and a fifteen-second no-frame timeout.
  [Session construction](https://github.com/pingdotgg/t3code/blob/820f620e3d63cfb03f3587aa2c6844b9c57295bb/packages/client-runtime/src/rpc/session.ts)
  supplies that timeout to Effect's socket protocol and disables its internal retries, leaving retry
  ownership to the supervisor. Our client also sends five-second pings but allows forty-five seconds
  without an incoming message.
- [The supervisor](https://github.com/pingdotgg/t3code/blob/820f620e3d63cfb03f3587aa2c6844b9c57295bb/packages/client-runtime/src/connection/supervisor.ts)
  uses randomized exponential reconnect delays with a five-minute ceiling and resets backoff after
  thirty seconds of established connectivity. Our thirty-second capped retry has no random variation
  and measures the entire connection attempt when deciding to reset.
- [The web/desktop adapter](https://github.com/pingdotgg/t3code/blob/4f829644f668f7e3ac2ed0351003c7de722ca09d/apps/web/src/connection/platform.ts)
  emits an application-active signal when visibility returns.
  [The mobile adapter](https://github.com/pingdotgg/t3code/blob/4f829644f668f7e3ac2ed0351003c7de722ca09d/apps/mobile/src/connection/platform.ts)
  records background entry and signals on return;
  [its classifier](https://github.com/pingdotgg/t3code/blob/820f620e3d63cfb03f3587aa2c6844b9c57295bb/apps/mobile/src/connection/app-state-wakeups.ts)
  treats at least ten seconds in background as a long suspension. These adapters do not establish a
  blanket policy of closing every hidden app's socket. The supervisor probes established sessions
  and repairs failed connections on lifecycle/network signals.
- The project's installed Effect 4.1.4 `src/rpc/RpcClient.ts:makePinger` confirms a default
  five-second interval, decoded-frame liveness, and a guard requiring a ping before a late timer can
  declare silence when no response is outstanding. Our manual heartbeat has no corresponding resume
  guard.

These findings support retaining the current heartbeat interval pending a deliberate transport
change. Network/wake recovery and outage retry pacing are separate potential improvements. No
heartbeat, retry, power, or lifecycle behavior was changed, and no live connection or battery
validation was performed.

[Issue #10929: external read-only status client](https://github.com/pingdotgg/t3code/issues/10929)

A maintainer recommends read-only pairing with `orchestration.subscribeShell`, the stream used by
first-party thread lists. It carries a snapshot, thread/project updates and removals, pending-input
flags, and activity information. It supports sequence-based reconnect and snapshot fallback. A
completion marker is capability-dependent. `subscribeThread` includes conversation bodies and is
unnecessary for this display.

Crucially, the maintainer describes first-party implementation behavior, not a versioned public SDK
or published external-client contract. `@t3tools/contracts` supplies the schemas. Follow the
installed version and advertised capabilities. September examples of pairing routes, token
lifetimes, permission breadth, and field names must be rechecked rather than treated as constants.

[Core graph and data model](https://github.com/pingdotgg/t3code/blob/main/docs/orchestration-v2/core-graph-and-data-model.md)

T3 distinguishes app threads, user-visible runs, execution nodes, and provider sessions. Durable
event sequence boundaries support snapshot-and-stream consistency. These concepts guide
interpretation, but shell projection fields must be inspected directly.

## Authentication and environments

[Environment authentication](https://github.com/pingdotgg/t3code/blob/main/docs/internals/environment-auth.md)

Environment sessions carry scoped authorization. WebSocket tickets avoid putting long-lived session
tokens in socket URLs. MCP client sessions are a separate audience and cannot be assumed usable on
the ordinary client WebSocket. Read-only does not necessarily mean status-only; inspect current
permissions.

[T3 Connect](https://github.com/pingdotgg/t3code/blob/main/docs/internals/t3-connect.md)

Connect brokers environment access; application traffic goes to each environment. Do not assume one
local server relays every linked environment's status. Explicit environment configuration is the
proposed initial design.

[MCP Events discussion #19534](https://github.com/pingdotgg/t3code/discussions/19534)

Includes a community report of a separate bridge using `subscribeShell`. This supports feasibility
but is not proof of a fully tested implementation. Incoming automation webhooks and MCP event
delivery are not required for the chosen client architecture.

## Sidepulse

### Installed-source inspection — 2026-11-14

Inspected CLI help and the installed Python package for `0.2.4.dev39+g20ca7fdd6`; no reports or
device commands were sent.

- `cli.py:cmd_report` submits a program-status report through `program_transport.py:submit_status`
  to the existing daemon. It does not itself take ownership of hardware. An unavailable daemon
  produces an error rather than being automatically started.
- `program_status.py:ProgramState.submit/_apply_update` stores one current state per
  sender/publisher/scope. Reusing the scope replaces its state; `status.id` is not a separate
  session key. `clear` removes that scope. Request IDs support deduplication; a reused ID with
  different content is rejected.
- `program_presentation.py:ProgramMonitor.snapshot` hides completed entries when any entry counts as
  active, and filters completed entries older than 1,200 seconds. `models.py:MODE_PRIORITY` places
  errors/input requests and working above completion. There is no partial-completion animation queue
  in this report path.
- `service.py:_sync_outputs` maps the aggregate mode through configured animations and device
  display settings. `led_status.py` maps working/done/input-or-error/idle to their display states.
  The service remains the sole writer in the report-based proposal.
- `program_status.py` has no general expiry for working reports. Disabling hooks does not clear
  their stored reports. Reconciliation of stale scopes is a separate migration step.
- `daemon_runtime.py:update_agent_awake_request` uses `keep_awake.py:AWAKE_GRACE_SECONDS` (300
  seconds) for completed/input/error states. Synthetic display reports also affect sleep accounting
  and active-session counts; power behavior was not exercised.
- An alternative daemon `write_led` command has a bounded output hold and automatic restoration. It
  is not needed for the preferred report-based first approach and was not invoked.

These are installed-code findings, not a physical-device demonstration. Current device
configuration, forwarded sources, hook-upgrade behavior, and animation timing remain to be
validated.

### Manual output and sleep-policy separation

Further installed-source inspection confirms that explicit local `sidepulse write --device ...`
calls `device_writer.py:write_normalized_led_program` directly. It validates the program and writes
through the existing USB/file transport; it does not submit program status. The menu-bar
application's manual writer uses a different daemon `write_led` path, with a default temporary hold.
Do not confuse these paths.

`service.py:_sync_outputs` and `play_lid_animation` skip devices configured with
`LED_DISPLAY_CUSTOM`. This suggests per-device custom mode can relinquish automatic animation
control while leaving the daemon running. This configuration has not been changed or tested on
hardware. It also relinquishes the service's physical lid animations for that device.

`daemon_runtime.py:poll` runs sleep control independently of the LED display mode.
`awake_policy_should_hold` returns true for policy `always`, uses reported activity for `agents`,
and false for `never`. Battery safeguards, helper availability, and clamshell conditions still
apply. Manual LED writes do not count as activity. Thus activity-based sleep prevention still needs
reports (potentially one minimal aggregate scope), while always-on prevention does not. The user's
current power policy was not inspected or changed.

### Stock animation assets and supplied profile

The installed package includes `sidepulse/resources/animations/{cyan-roll,lid-open}-{2,8}.LED`, plus
`amber-pulse.LED`, `ember-idle-{2,8}.LED`, `purple-idle-{2,8}.LED`, `off.LED`, and
`immediate-off.LED`. `led_status.py:builtin_animation_file_name` selects count-specific variants.
The stock files are directly readable; no upstream download is needed.

`cyan-roll` ends with `repeat`. `lid-open` has no repeat and ends with `off 320ms ease-out`;
declared steps total nominally 810 ms (two LEDs) or 1,150 ms (eight LEDs, accounting for parallel
commands and offsets). `immediate-off.LED` contains `off`. These timings have not been checked on
hardware.

The user-supplied project file `sidepulse-current-profile.json` names these presets and contains no
embedded custom programs. It maps both completed and idle to `lid-open`; the user subsequently
specified idle-off for this utility. `service.py` defines `SERVICE_POLL_SECONDS = 1.0` and skips
writing unchanged program text. Therefore report acknowledgements do not establish playback start,
and repeated reports with the same animation do not guarantee a replay.

[Repository and README](https://github.com/inteliwear/sidepulse)

Sidepulse exposes CLI status reporting and device output. Its documented aggregate priority puts
working above completed, which motivates separate transient completion handling. Hardware transport
reuse remains a proposed boundary to verify.

[Program status protocol](https://github.com/inteliwear/sidepulse/blob/main/docs/protocol/program-status.md)

Documents JSON reports, local socket ingestion, state ownership, and daemon responsibilities. The
daemon owns more than LEDs, including sleep-related behavior. Determine whether output can be
controlled independently before replacing or bypassing it.

[LED program format](https://github.com/inteliwear/sidepulse/blob/main/LEDS_FORMAT.md)

Reference for device programs if direct output becomes the selected approach. No device model or
transport has been confirmed in this project yet.

## Bundled animation provenance — 2026-11-15

Copied the selected two/eight-LED cyan-roll, lid-open, ember-idle and purple-idle programs, plus
amber-pulse and immediate-off, from the previously identified installed Sidepulse package. Its MIT
license, copyright 2026 Peter Kuhar, is preserved at `assets/animations/LICENSE`. These are the
stock files previously used for supervised checks, now independent of the installed Python package
location.

## Multiple subscriptions and Effect cleanup — 2026-11-15

No new remote-server or upstream protocol verification was performed for the multi-environment
implementation. It reuses the protocol-2 interfaces already observed locally. In-memory loopback
servers exercised two independent subscriptions, sequence resume, and rejection of incompatible
capabilities; these simulations do not establish remote installed-version compatibility or
delegation semantics.

The installed Effect 4.1.4 `src/internal/effect.ts` implementation of
`callbackOptions`/`asyncFinalizer` runs the returned callback cleanup on interruption, not on an
ordinary resumed failure. A simulated incompatible stream exposed an unclosed heartbeat/socket on
that path. Explicit failure cleanup in `src/connection.ts` now closes them before retry or
isolation. Repeated launcher subprocess checks verified natural, bounded shutdown after
authentication rejection, protocol rejection, and reconnect.

## OpenClaw gateway on the Mac mini

OpenClaw 2026.11.12 accepts a roster subscription with an active-only initial list. The live gateway
rejected session-only reads from a paired device without a verified profile. It accepted
`operator.read` on the same identity and returned a zero active count on a fresh device-token
connection. The SDK is pinned to the installed release. See the upstream
[client guide](https://docs.openclaw.ai/gateway/clients) and
[scope reference](https://docs.openclaw.ai/gateway/operator-scopes).

## OpenClaw cue metadata on 2026.11.12

The installed Gateway session row implementation exposes direct run status, active run IDs, parent
and child metadata and paused subagent state in compact roster reads. The installed automation
handler returns `state.lastMeaningfulResult.outcome` from `cron.get`. The runner preserves that
result across quiet checks. Both approval list handlers return arrays of pending requests with
expiry timestamps. The server uses client delivery capabilities when deciding which clients can
receive approvals. Watchlight leaves those capabilities empty. See the
[gateway roster contract](https://docs.openclaw.ai/gateway/protocol/rpc-bootstrap-and-events),
[automation result semantics](https://docs.openclaw.ai/automation/cron-jobs/payloads), and
[approval methods](https://docs.openclaw.ai/gateway/protocol/rpc-devices-nodes-and-approvals).
