# Design

Accepted decisions define behavior; dated proposals and historical MVP sections retain their
original context. Later accepted updates supersede earlier restrictions and validation queues. See
[handoff](handoff.md) for current implementation status and [README](../README.md) for setup and
known limits.

See the [ADR registry](adr/README.md) for decision rationale, and superseded choices. This document
retains the detailed behavior and historical MVP context.

## Terminal resume

The foreground launcher owns the terminal resume record. A restore follows normal startup, including
exclusive ownership and fresh observation. See [ADR-0022](adr/0022-terminal-resume.md).

## XDG base directories

Resolve XDG roots before locating Watchlight files. Ignore relative environment paths and use the
default system directories when a search list contains no absolute paths. Look up general
configuration in the user root and then the ordered system roots. Look up default animations in the
user data root, the ordered system data roots, and finally the bundled assets. The first readable
file wins in both searches. Keep explicit paths and private T3 settings compatible with existing
installs.

OpenClaw credentials are persistent state and keep their existing profile separation. The controller
lock and reader files are private runtime data. Upgrade behavior and the temporary runtime fallback
are described in [ADR-0021](adr/0021-xdg-base-directories.md).

## Foreground output and history

Use short, timestamped change messages for people and `--json` for the existing machine-readable
stream. Keep the latest status and a bounded history of changes in the worker's memory. See
[ADR-0017](adr/0017-in-memory-logs.md).

## Operator commands — accepted 2026-12-01

The linked CLI provides `status` for the current worker, `doctor` for the next launch configuration,
`check-recovery` for an offline outage scenario, and `recover` for an acknowledged clear of the
Watchlight power scope. Status and doctor can run beside the foreground controller. Recovery
requires exclusive ownership through its existing lock. See
[ADR-0016](adr/0016-operator-commands.md).

## Watchlight source modules — accepted 2026-11-30

The project ID is `watchlight`. Use _Watchlight for Sidepulse_ when the hardware context helps. Keep
the hub and its source modules in this repository. T3 Code is the first source. OpenClaw observes
the local gateway. Health checks are planned. The hub owns Sidepulse output. The T3-specific scope
below describes the existing integration. The first built-in module and its playback rules are
implemented as recorded in [ADR-0014](adr/0014-module-boundary.md). User priority overrides and
health checks are future work. OpenClaw uses the local gateway described in
[ADR-0015](adr/0015-openclaw.md). [ADR-0020](adr/0020-openclaw-cues.md) sets the display rules for
OpenClaw work, waits, completion, failures, automation attention and approvals.

## Separate connection configuration — accepted 2026-11-17

ADR-0014 updates the default private path and makes this requirement conditional on enabling T3.
Require `config.jsonc` for general settings and a sibling private `servers.jsonc` object containing
only the nonempty `environments` array. An optional `serversFile` override resolves relative to the
selected config or accepts an absolute path. Missing files stop startup. Reject inline connection
settings and remove the single-server shorthand. The user explicitly chose this strict format over
backward compatibility. Existing CLI/environment connection overrides retain their single-server
restriction and precedence but do not replace either required file. Resolve both before output setup
and pass only resolved options to the worker. Neither file is hot-reloaded.

Require the private file to exclude group/other access before reading it, even for tokenless
connections, because URLs are sensitive too. Errors must not include file contents, URLs or tokens.
General settings do not require private-file permissions. Agents editing general settings should not
read the private file. Separation supports selective access but does not establish an
operating-system access boundary. Examples contain placeholders; private files are ignored by Git.

## Brightness and daily schedule — accepted 2026-11-17

Brightness controls and a daily schedule support different ambient lighting conditions. `brightness`
sets a global percentage from 0 to 100, defaulting to 100 for existing configurations.
`brightnessSchedule` contains daily `{ at: "HH:MM", brightness: number }` changes in the controller
host's local time. A nonempty schedule overrides the base percentage throughout the day; the last
entry carries across midnight. Empty or omitted schedules use the base value. Unique times are
sorted during configuration loading. Configuration edits require restart.

Apply the level to every selected display, including startup, completion and attention, through
Sidepulse's existing program brightness instruction. Preserve authored brightness steps by scaling
them. Zero sends explicit off; it does not change activity, completion bookkeeping or power intent.
The output loop reevaluates wall time every pass rather than queuing timers, so resume and clock
changes select the current period. Daylight-saving repeated hours repeat the corresponding local
period; skipped hours select the latest entry at the new local time.

Brightness changes rewrite looping programs once and restart their phase. Do not replay startup or
completion solely to change brightness; those short finite programs retain the level selected at
their initial write, and the next program uses the latest level. Existing semantic interruptions
still apply. No completion deadline changes arise solely from brightness. Console intents show the
requested percentage; accepted writes record the sent percentage. Separate per-device levels,
weekdays, explicit time zones, smooth host-driven fades and hot reload are outside this first
version. See [ADR-0013](adr/0013-brightness-schedule.md) and the handoff for validation limits.

## Dot support plan — accepted 2026-11-16

The user requested configuration-driven selection of Pro, Dot, or both, superseding the initial
single-display scope. When selection is omitted, prefer a connected Pro, then Dot. Explicit missing
devices produce an error rather than an implicit fallback. Discovery and two-LED asset selection now
support automatic selection and simultaneous output, with independent playback timing and
model-specific animation assets. Physical validation remains separate from implementation. Accepted
behavior, implementation order, and acceptance criteria are in [ADR-0012](adr/0012-dot-display.md).

Keep local work as staggered cyan pulses. Use synchronized cyan double pulses for remote work,
replacing the Dot's current endpoint scanner. The user approved the animations and requested that
Dot startup simply fade in and out in the bounce color, with no bouncing. Use the existing bounce's
purple (`#A020F0`) on both LEDs together. Timing is 900 ms in and 900 ms out, without a hold or
repeat; Dot has its own startup duration. Retain existing completion and attention programs. This
supersedes the Dot startup adaptation described in the historical startup section. Preserve one
aggregate power signal and the Pro's animations. Each selected display needs its own completion
deadline. The launcher resolves targets once and passes them to worker and cleanup. `devices`
selects explicit selectors; legacy `device` and optional `ledCount` still work. `--device` replaces
saved selection and infers count unless `--led-count` is supplied with it. Console-only mode does
not discover hardware; it shows both model variants when count is unknown.

## Locality animation — accepted 2026-11-15

The [wait tempo decision](adr/0018-wait-tempo.md) adds half-speed variants for both local and remote
activity when all active T3 threads report qualifying waits. Status includes counts of thread waits
and background job waits per environment.

The user authorized implementing the first extension. Each configured environment accepts
`local: true` for work executed on this Mac. Omitted `local` or `local: false` means remote, in each
servers-file entry. Validate an explicitly supplied value as a boolean. Do not infer locality from
environment ID, origin, or temporary-credential mode. Existing local configurations need the
explicit flag before restart to retain rolling output.

Use the existing busy-state definition, including waiting runs and background work as defined in
[ADR-0025](adr/0025-t3-background-and-errors.md). Any busy remote environment selects the cyan
KITT-style bouncing `cyan-scanner`; otherwise busy local work selects `cyan-roll`. Idle remote
environments have no effect on this choice. Unknown, pending input, errors, and completion retain
their existing priority. After completion playback, recompute the working animation from current
activity. Locality does not affect power intent, retry timing, authentication, or the stream
protocol.

Bundle two/eight-LED scanner programs using the established indexed pulse and repeat syntax. The
eight-LED variant sweeps 0 through 7, then 6 back through 1 before repeating; the Dot support
decision replaces two-LED endpoint alternation with synchronized double pulses. The device owns
playback, and existing preset deduplication prevents repeated host writes. Custom animation
directories must supply the matching scanner asset. Physical timing remains to be checked.

## Other extension exploration — 2026-11-15 (proposed, not accepted)

The user requested feasibility research into locality animations, Crank input, focus-sensitive
reconnects, and provider accents. Locality is now accepted above; Crank and provider-color
extensions remain proposals.

- Keep one LED writer. Crank could publish semantic state such as `t3Focused: true/false` through a
  private local control interface, rather than writing the device or issuing unconditional animation
  commands. The controller would retain current inputs and recompute output after interruptions.
  Fully confirmed idle plus focus could show dim white, returning off on defocus; higher-priority T3
  states would temporarily replace white. Whether white returns automatically after completion or
  requires a new focus event remains a product choice; automatic return is the proposed default.
  Focus would not establish task activity or request sleep prevention.
- Crank's installed event-based app focus/defocus triggers can provide these inputs without a
  polling script. A Unix socket plus a small CLI client is one option; loopback HTTP with a private
  credential is another. Crank restart, controller restart while T3 is already focused, missed
  defocus, lock, and sleep need an explicit reconciliation/expiry policy before implementation.
  Persisting an old focus boolean alone is insufficient. Arbitrary animation overrides, if later
  needed, should have an owner, priority, and expiry.
- The original focus-dependent retry proposal is superseded by the accepted ten-second ceiling for
  all environments, regardless of focus. Focus-triggered retry acceleration is not implemented or
  needed for that ceiling. Any future focus integration must preserve healthy sockets, heartbeat
  behavior, terminal authentication/protocol failures, replay suppression, and the thirty-second
  uncertain-power allowance.
- Provider identity and optional accents exist in source matching the recorded T3 nightly. Decode
  only environment-scoped provider IDs and validated colors from the existing shell/config
  subscriptions. Keep cyan as fallback. The current decoder drops these fields and the connection
  handler ignores later server-config events; both would need extending. Live read-only availability
  and config-update shapes still need checking against each installed server. A static user-supplied
  color map is a fallback if published accents are unavailable. Multiple concurrent providers need a
  deliberate policy: proposed initial behavior is their shared color when unambiguous, otherwise
  cyan. Preserve amber/error/purple status meanings initially; recoloring the cyan part of
  completion is a separate choice.

If provider colors are added, generated programs would need output deduplication based on motion and
color, not only today's fixed preset name.

## Agreed scope

Sidepulse displays activity recorded by T3 Code across local and remote environments. Direct Codex,
Claude, Pi, OpenCode, or other harness sessions over SSH do not need to report.

The user chose this boundary to avoid maintaining per-harness hooks, duplicate reporting, monitored
launchers, and remote helper installations. Do not reintroduce those approaches as fallback
behavior.

## Agreed architecture

Use TypeScript with Effect for the backend and Bun for package management/runtime. The user accepted
this stack and the design policies below; implementation validation remains outstanding.

One controller runs on the host connected to the Sidepulse device. It acts as a read-only T3 client
with one persistent status subscription per environment, including the local server. No additional
monitoring software is installed on remote hosts.

Use `orchestration.subscribeShell` for environment thread summaries. Begin with a snapshot, apply
streamed updates/removals, and reconnect using supported sequence/capability semantics. Avoid
detailed conversation subscriptions and repeated job-status requests. Connection keepalives and
bounded reconnect backoff are compatible with this approach.

Configure the small set of environments explicitly for the first version. Automatic T3
account/environment discovery is deferred. Authenticate as a dedicated client rather than extracting
desktop app credentials. The exact pairing, expiry, and renewal behavior must be validated against
installed versions.

## Multiple environments — accepted 2026-11-15

Use an explicit `environments` array of unique IDs, origins, and dedicated read-only credentials.
Keep output settings and duration global. The required two-file format above supersedes the original
single-server shorthand; connection flags/environment variables may override only a single
configured environment. Reject ambiguous multi-environment overrides, duplicate IDs/origins, and
insecure token-bearing configuration files. Credentials remain user-managed and changes require
restarting.

Each environment owns its thread cache, sequence cursor, replay suppression, synchronization health,
and reconnect backoff. A terminal authentication or protocol failure marks only that environment
unavailable until restart; other subscriptions and shared outputs continue. Transient failures retry
independently. The launcher owns temporary local credentials and transfers resolved credentials to
the worker over private IPC. At most one temporary local session is supported because issuance uses
the local CLI data directory.

Accepted reconnect/recovery update, 2026-11-15: reconnect delay ceilings double from one second to
ten seconds. Each delay is randomly selected between half the ceiling and the ceiling, so prolonged
outages retry every 5–10 seconds. This ceiling applies to all environments and lets the utility
discover a desktop app opened after startup without a separate app monitor. This supersedes the
earlier five-minute ceiling and the proposed focus-dependent retry acceleration. Reset backoff only
after thirty seconds of synchronized connectivity, or when a recovery signal wakes a pending retry.
Slow unsuccessful setup does not reset it. Authentication/protocol rejection remains terminal until
restart.

One shared five-second check samples local interface/address metadata and elapsed wall time without
subprocesses or network requests. Changed metadata or an execution gap longer than fifteen seconds
wakes pending retries immediately. A synchronized socket receives a Ping probe; any decoded incoming
frame confirms liveness, while fifteen seconds without one reconnects through the normal retry path.
Interrupted synchronization restarts through that path. Recovery does not extend the thirty-second
uncertain-power allowance. This lightweight mechanism detects interface/address changes and likely
resume, not every route/DNS change or a native macOS wake notification; a long event-loop stall or
wall-clock jump can also trigger a harmless probe. Heartbeats remain five seconds with a
forty-five-second silence timeout outside a recovery probe. All monitor, probe, socket, and retry
subscriptions are scoped to controller lifetime.

Own completion events once across all caches, with a playback deadline per display. Combine nearby
completions without an unbounded queue, suppress history during synchronization, and suppress
delegated/internal child completion notifications while retaining their activity for power. Pending
input, errors, and completion are evaluated globally. Any unavailable or unrecognized state takes
display priority as unknown and cancels completion playback; recovery restores current state without
replaying missed flashes.

Trust synchronized activity without a maximum run duration. An unchanged running task on a healthy
stream remains authoritative for hours. Connection, synchronization, and heartbeat failures
establish uncertainty; lack of a task transition does not. Retain each uncertain environment's last
confirmed working request for thirty seconds from uncertainty, without resetting the deadline on
retries. After that, stop using its cached activity to request wakefulness. Any other synchronized
environment confirming active work still retains the aggregate working report, regardless of the
unknown display. Send idle only when every configured environment is synchronized with recognized
idle state. Otherwise clear our scope when no working contribution remains, without asserting idle
or completion. Recovery republishes confirmed state. Keep the ten-second report refresh and existing
shutdown cleanup.

This extends the single-environment implementation described in the historical MVP sections below.
Basic live remote activity and simultaneous local/remote completion have been checked; see the
handoff for evidence. Mixed versions, live outage/recovery, and cross-environment delegation fields
still require validation. The user keeps Labs Linked environments disabled, so cross-environment
delegation is deferred; remote checks are started manually. Explicit origin checks cannot detect
different aliases for the same server; each server must be configured once. No automatic discovery,
remote helper, hot reload, or maximum duration for healthy remote work is included.

## Minimal state

Keep a cache of T3's published status, not a separate reconstruction of provider lifecycles:

- Current thread summaries keyed by environment identity and thread identity.
- Connection/synchronization health for each environment.
- Run or completion identities sufficient to avoid duplicate notifications during a live connection
  or replay.
- The current animation deadline.

T3 remains authoritative about active work, pending requests, and background work. Evaluate whether
shell summaries contain enough run and parent/child information before choosing an exact
normalization model. A thread's existence or an agent process remaining open does not itself mean
work is active.

Recompute the display from the latest cache after a transient animation expires. Never restore a
stale saved display state.

The output loop waits 250 ms between passes to reduce repeated state checks. Output changes and
expired deadlines are handled on the next pass, in addition to command execution time. The user
accepted this responsiveness tradeoff on 2026-11-15. Heartbeat and power-report refresh intervals
remain unchanged; reconnect recovery follows the policy above.

## Display requirements

The user's original sequence is below. The accepted locality extension substitutes `cyan-scanner`
for working output whenever remote work remains:

1. A and B are active: loop the stock `cyan-roll` animation.
2. A completes: play the custom `lid-open` once, then resume `cyan-roll` while B continues.
3. B completes: play the cyan/purple fill, then hold steady purple while a visible top-level
   completion remains unread. Fade off over 900 ms after the last one is read.

Use the supplied `sidepulse-current-profile.json` for other animation choices: waiting for input
uses `amber-pulse` and T3 failures use `red-idle` as specified in
[ADR-0025](adr/0025-t3-background-and-errors.md). T3 unknown or disconnected status uses
`yellow-idle`. OpenClaw work uses `orange-roll` or `orange-roll-slow` for queued or paused work. See
[ADR-0023](adr/0023-unknown-and-openclaw-colors.md) for these palette changes. The profile names
`lid-open`/`lid-closed` for physical lid events; implementing those events is separate from playing
`lid-open` on task completion. Custom display mode disables Sidepulse's automatic physical-lid
animations for this device, so their replacement remains a later integration decision. The user's
explicit idle-off requirement supersedes the export's `idle_ready: lid-open`; use `immediate-off`
for idle.

The completion program now fills outward with cyan, then outward with purple (`#7700FF`), holds
purple for three seconds, and fades off over 900 ms. The eight-LED program nominally takes 5,030 ms;
the two-LED adaptation takes 4,350 ms. The controller reserves that playback window after write
acknowledgement before returning to ongoing work. These are source-derived timings, not measured
hardware timings. The user selected this sequence through direct previews on the eight-LED Pro.
Other programs retain their stock variants.

The user approved these policies, with the animation-duration choice above superseding the earlier
separate-hold proposal:

- Pending user input or approval takes priority over completion flashes.
- New work interrupts the final completion hold.
- Combine nearby completion events into a bounded notification rather than an unbounded queue.
- Treat cancellations and interruptions separately from successful completion.
- Count background commands and monitors only while explicitly awaited. Count background child
  agents as ongoing work. Prefer user-visible run completion over notifications for every internal
  subagent/tool event.
- Use a distinct indication for unconfirmed status after a connection loss; do not infer completion
  or global idle from silence.

## Recovery

Approved first-version simplification: restore current state after startup/reconnect and suppress
historical completion flashes during synchronization. Missing transient completion notifications
while the MacBook sleeps is acceptable for this version.

Do not build a durable notification queue unless later requirements justify it. Store connection
credentials securely outside tracked files. Decide whether sequence/completion cursors need
persistence after inspecting actual stream semantics.

If T3 malfunctions, this utility cannot independently discover what its harnesses are doing. Direct
SSH work remains intentionally invisible.

## Sidepulse integration

Reuse Sidepulse's device discovery and LED transport where practical. Our utility owns global
aggregation and transient completion timing. Sidepulse's normal priority aggregation can hide one
task's completion while another remains working.

The agreed boundary is direct animation output through `sidepulse write` using Sidepulse's existing
transport. Our utility is the sole animation controller. Configure the dedicated device in custom
display mode at rollout so the service does not write automatic status or lid animations. Retain the
service for sleep prevention; replacing its power-management implementation is not part of the MVP.

Retain T3 thread/run state only in our utility. Derive two outputs from the same combined state: the
desired animation and whether to request sleep prevention. Do not copy thread identities, titles,
messages, or individual task reports into Sidepulse.

Our utility schedules `cyan-roll → lid-open → cyan-roll` for partial completion, and a cyan/purple
fill followed by steady unread purple or a fade to off for final completion.
[ADR-0019](adr/0019-unread-completions.md) defines the read transition and display priority. When a
timer expires, recompute from the latest T3 cache. Direct output supports the chosen unknown-state
program without needing an `unknown` report state. Never infer idle or successful completion from a
disconnected stream.

### Sleep prevention

The user requires our combined T3 state to steer sleep prevention as well as the display. Any
running work in any monitored environment, local or remote, requests that the MacBook remain awake,
including with its lid closed. A local-only power policy is deferred until there is practical
experience with the combined policy.

Use one stable, minimal Sidepulse report scope solely as an activity signal, with Sidepulse's sleep
policy set to `agents` at rollout. Report `working` while T3 work remains active and `idle` when
synchronized state confirms none remains. A completion animation must not change that signal while
other work continues. Attention/error/unknown animations do not by themselves establish whether work
remains active; derive power intent from the underlying T3 state, not LED brightness or animation
name.

Sidepulse still enforces its power safeguards and platform/helper constraints. Its installed
implementation may retain a 300-second grace period after a prior attention/completed state; our
working/idle signal avoids intentionally invoking completion grace. Apply the thirty-second
uncertainty allowance separately to each environment, as specified above. Confirmed active work
elsewhere continues to hold power; clear our scope only when no environment contributes working and
global idle cannot be confirmed. This releases our sleep-prevention claim without asserting idle or
completion; the display remains unknown. Recovery republishes synchronized state. Live reports
refresh every ten seconds so a daemon restart does not require a new T3 transition. Transient report
failures log a degraded warning and retry after five seconds without stopping the controller, and
shutdown clears use spaced retries; see [ADR-0024](adr/0024-power-report-resilience.md). Extended
closed-lid behavior and live outage handling still need practical validation before unattended use.

On clean shutdown clear our activity scope; on restart republish synchronized state. A crashed
publisher can leave stale `working` because Sidepulse has no general report lease. Resolve this
before unattended use. This architecture keeps power intent independent of transient animations
while leaving our T3 state authoritative for both outputs.

The user authorized migration: Sidepulse's Codex, Claude, Grok, Cursor, and Junie hooks have been
removed, preserving unrelated hooks. Five obsolete local Codex reports were cleared/suppressed; no
remote publishers were observed or changed. Determine whether Sidepulse upgrades can reinstall its
hooks before relying on unattended operation. No service installation or replacement was needed.

Disabling hooks prevents new reports but does not remove existing daemon entries. Before hardware
validation, inspect remaining entries and clear only confirmed obsolete scopes. Keep the Sidepulse
service running. Normal Codex hooks may continue updating the device during this project's
inspection work; that is not a report sent by the proposed utility.

## Validation gates before live output

1. Confirm authenticated shell subscriptions on the local installed T3 and one mini, including
   snapshots, live status, pending input, background work, and reconnect behavior.
2. Confirm the stream's actual identity and completion fields, including delegated work across
   environments, to avoid duplicated completion notifications.
3. Establish one supported Sidepulse output owner and verify the desired transient completion
   behavior.
4. Runtime selected: TypeScript, Effect, and Bun. Remaining interface/device checks proceed during
   development before enabling unattended output.

## Later behavioral validation

Once runtime work is authorized, exercise concurrent runs, sequential turns in one thread,
completion during other work, pending input, delegated/background work, duplicate replay,
cancellation, connection loss, laptop sleep, server restart, and mixed installed T3 versions. New
test files require separate user approval; these scenarios do not authorize creating them.

## Console MVP boundary

The user has authorized implementation. The first slice handles one explicitly configured
environment and prints output plans only. It treats a waiting run or pending background work as
active for power, keeps the last confirmed power intent on disconnect, and emits no power report
before initial synchronization. This outage behavior is intentionally limited to console validation;
a bounded failure policy is still required before unattended output. Eight-LED animation timing is a
configurable preview default, not a discovered device property. The supplied profile informs the
fixed MVP presets; importing arbitrary profiles and physical lid events is not implemented.

The user subsequently enabled Manual mode and authorized bounded animation-only checks, deferring
harness-hook changes and sleep prevention to the next turn. The CLI now has an explicit
`--live-animations` mode requiring a connected device selector, stock asset directory, matching LED
count, and a duration no longer than 300 seconds. Only LEDs are written; power reports remain
console plans. The connected device was identified as SidePulse Pro (eight LEDs). Writes are
serialized, duplicate programs are skipped, and the completion deadline is extended after transport
acknowledgement to allow full playback. This remains supervised validation rather than unattended
output.

## Local launcher reliability — accepted 2026-11-15

This supersedes earlier bounded-only CLI restrictions. Credential renewal belongs to the user. Save
URL/token in private JSONC outside the repository; require file permissions excluding group/other
access when a token is present. Flags override environment variables, which override saved settings.
Reload by restarting. Bundle selected stock programs with explicit overrides supported. The Dot
support decision supersedes the fixed eight-LED mount default with Pro-first discovery.

User-managed credentials allow continuous foreground operation. Temporary local credentials still
require a bounded run. Keep console-only as the default unless live outputs are explicitly enabled
in configuration or flags.

A local supervising launcher and worker form one controller, not another T3 monitoring service. The
launcher owns the single-instance lock and temporary credentials. It reconciles enabled outputs
before authentication, supervises worker exit, and repeats cleanup after failure. The worker handles
signals and IPC disconnect. Stale locks are recovered only when recorded launcher/worker PIDs are
dead; ambiguous locks fail closed. No automatic crash restart or service installation is included.

Sidepulse has no report lease. Process separation improves single-process failure cleanup but cannot
guarantee cleanup after simultaneous process loss, device loss, or machine failure. The next launch
clears enabled outputs before synchronization. Do not claim unattended validation.
Closed-lid/concurrent-work validation and remote integration are deferred at the user's request.

## Startup Ball Bounce — accepted 2026-11-15

With live animations enabled, the worker plays Ball Bounce once before subscribing to activity. The
eight-LED program uses the user's supplied purple/orange sequence, replacing the final repeat with
off. Its nominal window is 4,720 ms after write acknowledgement, including the supplied two-second
hold and a 900 ms ease-out fade to black. The Dot support decision replaces the two-LED bounce with
a 1,800 ms whole-pair purple fade. Normal monitoring begins after every selected display finishes
startup and its explicit off write. Existing launcher cleanup clears stale LED and power output
before authentication. Shutdown can interrupt playback and uses existing off cleanup. Console-only
operation sends no animation. Reconnects do not replay startup. This replaces the rainbow startup.
