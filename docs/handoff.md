# Handoff

## T3 background servers and error lights — 2026-12-12

[ADR-0025](adr/0025-t3-background-and-errors.md) updates activity counting and the T3 error cue.
Direct shell-event simulations covered commands and monitors left running after completion, mixed
awaited and detached jobs, foreground and child work, unread completion, power, failure, pending
input and disconnect. Both red programs passed Sidepulse dry runs. Project checks and offline
recovery passed. Live T3 server behavior and physical playback still need observation. Restart the
foreground controller to load the change.

## Current status — 2026-12-11

Codebase review follow-up fixes are in place on `master`:

- Signal handling keeps `SIGINT`, `SIGHUP`, and `SIGTERM` listeners active during shutdown, gives
  the worker a short grace period on terminal signals before forwarding `SIGTERM`, avoids duplicate
  launcher cleanup after clean worker exit, and prevents orphaned workers on startup disconnect.
- T3 WebSocket send failures are isolated as retryable errors (`T3TransientError`), unknown
  sequenced shell events advance the cursor without disabling the environment, and
  `activityRunStatus` validates against all known states while keeping `"queued"` non-working and
  `t3.unknown` at priority 60.
- Finite animations track monotonic trigger instances so consecutive `"lid-open"` completions play
  without being dropped while brightness changes during playback remain suppressed. `Hub.rank()` is
  now pure and observations are sampled once per 250 ms render pass.
- Transient `sidepulse report` failures degrade with a 5-second retry instead of crashing the
  controller, and shutdown clears use spaced 500 ms retries
  ([ADR-0024](adr/0024-power-report-resilience.md)).
- OpenClaw caps session pagination, guards missing job state fields, logs non-protocol connection
  errors, adds console labels for completion/failure/attention, and keys watched sessions without
  `lifecycleRevision`. Live-gateway verification of `lifecycleRevision` transitions on completion
  and failure (along with queued, paused, and approval cues) remains open.

## Animation colors

T3 unknown or disconnected status now pulses yellow. OpenClaw working and waiting now roll orange.
Both display models retain their previous timing and LED layout. See
[ADR-0023](adr/0023-unknown-and-openclaw-colors.md) for the new custom override filenames.

The offline recovery check passed. Direct checks covered the bundled palette, custom overrides, and
fallback to the bundled files on Dot and Pro. Sidepulse dry runs passed for all six files. Physical
playback remains unverified. Restart the foreground controller to load the new palette.

## Terminal resume

OSC 7577 reporting is enabled in the foreground launcher on `master`. Isolated pseudo-terminal
checks verified the signed start and clear records, launcher PID, arguments, working directory,
re-registration on continue, and retention on hangup and termination. Replaying the decoded command
started a fresh controller. A changed state directory blocked replay. A restart of the Rex
application with a live controller remains unverified.

## XDG base directories

Watchlight uses XDG configuration and data search, stores the controller lock and status reader
files in private runtime storage, and imports existing OpenClaw pairings into the state directory.
See [ADR-0021](adr/0021-xdg-base-directories.md) for upgrade behavior.

Formatting, lint, TypeScript, Markdown and the offline recovery command passed. Isolated CLI checks
covered XDG precedence, relative path handling, private T3 config lookup, status and logs,
stale-lock recovery, private permissions, and cleanup. An isolated controller from `master` remained
readable and blocked startup and power recovery by the new CLI. Simulated Sidepulse accepted startup
and off for both XDG and explicit animation directories, and acknowledged a recovery clear. Fixture
pairing keys and tokens migrated byte for byte, with separate identities for observation and
approvals. The checks used no live credentials, gateways or hardware.

Review follow-up checks covered default system directories when XDG lists contain no absolute paths,
the config file reported by `doctor`, and absolute OpenClaw migration paths from a relative
`--config`. Status and logs ignore stale legacy locks. An isolated older controller remained
queryable and continued to block startup and recovery. Incomplete locks report the path to inspect.

## Architecture diagram — 2026-12-02

The [editable tldraw diagram](Watchlight%20architecture.tldraw) covers the system context,
Watchlight core, T3 Code, and OpenClaw. Its fifth page, **Event lifecycle**, follows an OpenClaw
completion while a local T3 thread is working. It shows display priority, write deduplication,
playback timing, interruption, and the independent power report. The sixth page, **Animations**,
lists all 15 bundled patterns, their triggers, and their appearance on Pro and Dot. The descriptions
follow the LED programs and module manifests.

## OpenClaw display cues — 2026-12-02

Implemented [ADR-0020](adr/0020-openclaw-cues.md). A simulated gateway exercised pagination, queued
and paused work, concurrent work, completion and fade selection, timeout and retry, job attention,
approval polling and expiry, T3 priority, gaps and reconnects. Sidepulse accepted dry runs for both
slow yellow programs. The user confirmed ordinary running work displays as expected. Queued, paused
and other complex scenarios still need live verification. Job IDs and approval monitoring remain
opt-in.

## T3 unread completion display — 2026-12-01

The local read-only T3 stream supplies the visit and completion times needed to detect an unread
completion. Watchlight now retains both. After final completion the display holds steady purple
while any eligible completion remains unread, then fades off. See
[ADR-0019](adr/0019-unread-completions.md) and the [source evidence](sources.md). The user confirmed
the unread completion light works in use.

## Slow working tempo for confirmed T3 waits

The controller selects half-speed local and remote animations when every active T3 thread is waiting
on a thread or an explicitly awaited background job. See [ADR-0018](adr/0018-wait-tempo.md). Restart
the foreground controller to load the change. Physical tempo and live remote wait transitions still
need observation.

Simulated two-environment checks covered tempo transitions, higher-priority signals, recovery,
completion, and working power on both displays. Sidepulse dry runs accepted all four slow programs
at 3% brightness.

## Readable output and memory-only history

Restart the foreground controller once to use the new output. Use `watchlight --json` for the
existing JSON Lines format. From another terminal, `watchlight logs` returns the last 100 changes
and `watchlight status` reads the current worker state. Both use the private reader described in
[ADR-0017](adr/0017-in-memory-logs.md). This replaces the periodic status snapshots below. Isolated
linked-CLI checks covered both output modes, status and logs during idle, unchanged runtime file
timestamps, and cleanup after shutdown.

## Operator commands — 2026-12-01

The linked CLI now provides `status`, `doctor`, `check-recovery`, and `recover`. The user confirmed
the linked controller runs in tmux. Restart that controller once to enable worker status snapshots.
The other commands work with the prior controller installed, and recovery refuses a live owner.

Isolated CLI checks used a local simulated T3 stream, a simulated Sidepulse Dot and power
acknowledgements, and temporary configuration. They exercised the real reconnect loop through thirty
seconds of outage, observed the working-to-clear report and restored idle state, and checked that an
offline completion produced no flash. Checks also covered a read-only doctor beside an active
worker, stale and incomplete locks, a surviving worker, a failed clear acknowledgement, and clean
shutdown. A simulated two-source controller also reported an accepted yellow roll at 35%, the tied
T3 signal, and the separate acknowledged working report. The tmux controller, live gateways, real
displays, and real power scope were outside these checks.

## Linked command — 2026-12-01

Run `npm ci` and `npm link` from the checkout to make `watchlight` available on the current npm
prefix's path. Bun runs the linked command. Both lockfiles cover the same dependency versions and
checksums. Verified help and a one-second console run from another directory with an isolated config
and no sources enabled. The worker exited and the launcher released its lock.

## OpenClaw gateway observer

OpenClaw is opt-in. On the Mac mini its paired device authenticated with only `operator.read` and
subscribed to the live roster using its saved token. The gateway reported zero active sessions. The
narrower session-only scope required a verified user profile. A simulated gateway exercised
active-at-connect, interrupted observation, reconnect during a run, and idle. A later authorized
live turn returned ready. Two observers saw one active session, including one that connected
mid-run. The isolated controller recorded the Dot accepting yellow roll and then off after the count
returned to zero. Visual appearance was not observed. The combined controller was restored in tmux.
The user also confirmed that Watchlight picked up OpenClaw sessions started outside this thread.
Keep one Watchlight controller for both sources. See [ADR-0015](adr/0015-openclaw.md).

The controller now prints its commit, active module IDs, outputs, and duration on stderr at startup.

## First built-in module — 2026-11-30

The T3 observer, protocol, credentials, private settings, and recovery now live in
`src/modules/t3/`. The hub selects a display signal from enabled modules and tracks finite playback
per display. Existing installs can keep the sibling private file. New setups use
`modules/t3/servers.jsonc`. See [ADR-0014](adr/0014-module-boundary.md). Direct checks covered
synthetic T3 event replay, config precedence, permissions, disabled T3, competing signals, and
bounded isolated console runs. Live T3 streams and physical playback on this Mac mini remain
unverified after extraction. OpenClaw and user priority overrides are deferred.

## Watchlight naming and repository scope — 2026-11-30

The package, Rig metadata, and credential examples use `watchlight`. The README uses _Watchlight for
Sidepulse_. The hub and future sources belong in this repository. T3 Code is the only implemented
source. The default configuration directory is now `watchlight` under the XDG configuration root.
The power scope is still `sidepulse-t3code`. See the [design](design.md) for the agreed direction.

## Sidepulse update compatibility — 2026-11-28

Checked installed Sidepulse `0.2.4.dev109+g4ebe1a384`. Fixed LED writes to logical USB Dot selectors
so Sidepulse resolves them directly. Mounted devices still require an existing directory. The README
describes USB selection, built-in T3 monitoring and the scope of Dark Hours.

The installed CLI accepted 80 animation and brightness combinations in dry runs. The animation
writer reached the CLI for the connected Pro and a simulated USB Dot, skipped a duplicate, and
rejected a missing mount. The running service acknowledged working, idle and clear in a temporary
scope. Scope removal was confirmed. Physical LED playback, USB transfer, and closed-lid behavior
remain unverified on this build. The controller and settings were left as found.

## Current status — 2026-11-17

Brightness controls, daily schedules and the required two-file configuration format shipped in
`3449379`. General settings belong in `config.jsonc`; connection details belong in private
`servers.jsonc`. Inline connection formats are rejected. See [README](../README.md) for setup and
[ADR-0013](adr/0013-brightness-schedule.md) for brightness behavior.

Fixed brightness at 10, 30 and 100 percent has been visually confirmed. Physical schedule
transitions remain unverified. Direct checks covered schedule boundaries, midnight wrap, clock
changes, zero brightness and authored brightness scaling. All bundled programs passed 80 installed
WASM parses; simulated transport covered both models, brightness updates, finite-animation
preservation and cleanup.

Twenty-six configuration checks covered required files, rejected old formats, permissions, paths,
examples and overrides. Formatting, lint, TypeScript and Markdown checks passed. No test files were
added. Historical references below to inline configuration are superseded by the two-file format.

## Previous display status — 2026-11-17

Dot and optional simultaneous-display support are implemented. The user updated their private
configuration to select both devices, restarted the runtime, and confirmed after observation that
all animations look in order. They approved committing the change on 2026-11-17.

The MVP and the locality, Ball Bounce, and ten-second reconnect changes are committed through
`898380b`. Historical statements below about uncommitted changes, old retry ceilings, and earlier
validation queues describe their original sessions; they are not current instructions. The current
behavior is documented in [README](../README.md) and [design](design.md).

The controller supports multiple explicitly configured read-only T3 environments, independent
connection recovery, combined LED output, and a separate aggregate power signal. Local work rolls;
any active remote work selects the scanner. Live startup plays Ball Bounce with a fade. A healthy
stream can retain working power indefinitely; each uncertain environment has a thirty-second
allowance. Transient retry delays cap at ten seconds. Output checks run every 250 ms.

Recorded physical checks cover local activity across sessions, concurrent top-level completion,
awaited native subagents, basic remote activity, simultaneous local/remote completion, power
activation/release, and one short closed-lid battery task. The closed-lid check does not isolate
Sidepulse as the sole sleep assertion or establish post-completion sleep. Physical startup/scanner
timing remains unmeasured; the user has now confirmed the animations on both displays visually.

Remaining validation includes live outage/recovery, mixed versions, detached background work,
cross-environment delegation, remote-only power, longer/post-completion closed-lid operation, and
live failure cleanup. An intermittent early-darkness observation remains unresolved; investigate
only on recurrence, stronger evidence, or a new user request. Logs now include timestamps to
correlate intent, accepted writes, and observations. Linked environments remains disabled by user
preference; do not enable it to run checks.

The user reports restarting the foreground controller with both displays selected. Its current
process state was not independently inspected during commit preparation. Keep the dedicated device
in Manual mode and retain the Sidepulse service. No service installation or unattended deployment is
authorized. Preserve unrelated hooks and settings.

## Both-display observation — 2026-11-17

After updating the private configuration and restarting, the user observed both displays for a while
and reported that all animations are in order. They noted differences in perceived light strength
and color between devices, and accepted the change as it stands. Manufacturing variation or
different LEDs are possible explanations offered by the user, not established causes. No color or
brightness compensation was requested or added.

This is user-reported visual acceptance, not measured timing/color calibration or validation of
every outage, power, and cleanup scenario. No runtime restart, device writes, power reports, or
private configuration changes were performed during commit preparation.

## Dot support implementation — 2026-11-16

Implemented the approved selection and animation design in ADR-0012. `devices` selects one or more
explicit Sidepulse selectors. Omitted selection prefers Pro, then Dot; ambiguity, missing explicit
devices, unsupported models, duplicates, and count mismatches fail clearly. Legacy `device` and
optional `ledCount` remain supported. `--device` overrides saved selection and infers count unless
`--led-count` is also supplied. Console-only mode requires no hardware and shows both model variants
when count is unknown.

The launcher resolves targets once, and passes those targets to worker and cleanup. Each display has
independent writes, deduplication, startup duration, and completion deadline. Activity caches and
the power report remain shared. Dot startup is a whole-pair purple fade, 900 ms in and 900 ms out;
remote work uses synchronized cyan double pulses over a 1,200 ms cycle. Pro assets are unchanged.
Both-display startup runs concurrently; monitoring begins after both finish. Write failure stops the
controller, and cleanup attempts every selected display and the one power scope.

Direct checks from standard input covered selection/configuration edge cases, independent
acknowledgement-based completion timing, partial/final completion, input/error/unknown/new-work
interruption, locality, and shared power. Simulated transport checks loaded all assets, exercised
per-device writes and deduplication, and confirmed that a Dot write failure does not prevent Pro off
or power cleanup. A full controller simulation exercised concurrent startup, partial completion and
independent resume, one working report, and both-display off plus one clear report on shutdown. All
fourteen bundled programs passed installed CLI dry runs. No test files were added.

Formatting, lint, TypeScript, Markdown formatting, CLI help, and diff whitespace checks passed. A
bounded Dot-only preview sent startup, local work, remote work, completion, and explicit off; all
writes were accepted. No Pro command or power report was sent by that preview. This confirms
transport acceptance, not visual appearance or measured firmware playback timing.

At implementation handoff, the existing foreground controller remained on its prior revision and
Pro-only configuration. Rex was reachable using the app-bundled executable supplied by the user;
this harness shell did not resolve `rex` on PATH. Read-only inspection confirmed both devices in
Manual mode. No private configuration, controller restart, real power report, or credential action
was performed. Physical appearance was still awaiting observation then; the user's later restart and
visual acceptance are recorded above. Full outage, power, and cleanup scenarios remain separate
checks.

## Dot support planning history — 2026-11-16

The user connected a Dot alongside the Pro and requested a support plan. Their latest preference
supersedes the initial single-display scope: configuration selects Pro, Dot, or both; omitted
selection prefers a connected Pro, then Dot. Explicit missing devices report an error. Automatic
selection and both-display output require implementation, including independent playback deadlines
and cleanup for each resolved device while retaining one power scope.
[ADR-0012](adr/0012-dot-display.md) records the accepted design and ordered
implementation/validation work. The user approved the Dot animations, including synchronized cyan
double pulses for remote work, and replaced startup bounce with a simple whole-pair fade in/out
using the bounce color. Use the bounce's purple (`#A020F0`); initial proposed timing is 900 ms in
and 900 ms out with no hold or repeat. Dot startup needs a separate duration from Pro. Existing code
already recognizes Dot and loads two-LED programs, but these changes are not implemented. Keep
existing completion and attention adaptations for physical validation.

The installed Sidepulse CLI discovered both models. Dry runs accepted all eight Dot programs.
Physical playback, Manual mode, and current controller state were not checked. No live LED writes,
power reports, configuration changes, credentials, restarts, runtime edits, or commits occurred.
Next: implement device selection and multiple-display output, refine the Dot animation, and update
selection guidance, then perform bounded physical previews and controller checks as described in the
proposal. New test files remain outside this plan. This follow-up changed planning documents only;
the running controller and private configuration were not changed.

## Publication preparation — 2026-11-16

The user authorized MIT licensing, README preparation with upstream animation attribution,
documentation cleanup, and a history-level secret scan. They asked to preserve commit history unless
sensitive content requires removal.

Added the project MIT license under the existing Git author's name, package license metadata, and
README attribution to Peter Kuhar and Sidepulse. The upstream animation license remains unchanged.
The README now covers prerequisites and recorded versions, private configuration, a console-only
first run, hardware setup, output behavior, recovery, troubleshooting, and validation limits. Local
configuration and private key patterns are ignored to reduce accidental additions. Existing
untracked architecture decision records were preserved.

Validation: formatting, lint, TypeScript, CLI help, diff whitespace, and relative links in the
edited documentation passed. The root license matches the preserved MIT text with the project
copyright holder substituted. Gitleaks 8.30.1 found no secrets in the publication files or Git
history. To supplement its diff scan, all 222 unique historical blobs across 129 reachable revisions
(including local checkpoint refs) were extracted to a temporary directory and scanned in full with
the default rules and redacted reports. These counts describe the repository at review time;
automated detection cannot establish that every possible secret is absent. The ordinary local
executable path in an old handoff entry was generalized in the current file; no credential or
sensitive connection detail was found that warranted rewriting history. The Git author identity
remains normal commit metadata.

Before publication, review the README draft and final working tree, then choose the GitHub
destination and publish when requested. No GitHub repository, push, commit, runtime restart, live
device output, power report, credential action, or system-setting change was performed during this
preparation. No automated test suite or CI workflow was added.

The eleven ADRs agree with the README on accepted behavior, superseded choices, proposals, and
validation limits. The README links to the registry. Local T3 thread links and the thread catalog
were removed before publication.

## Historical validation notes

The following dated entries preserve evidence and context. Newer entries and the current status
above supersede older implementation descriptions and next steps. References to no commit,
uncommitted work, or a running process are observations from those sessions, not claims about the
current checkout or runtime.

## ADR registry — 2026-11-16

Created the [ADR registry](adr/README.md) retrospectively from development history, the design, this
handoff, and source evidence. Ten accepted records and one proposed record separate current choices
from superseded settings and unapproved extensions. This is a retrospective documentation change,
not new behavior authorization.

Git history confirms `6efe4ff` committed Ball Bounce startup and `898380b` committed locality motion
and the ten-second reconnect ceiling. These supersede the historical “prepared for commit” and
“uncommitted” notes below. This collection did not establish whether the current controller has
loaded those changes.

Current open work remains physical scanner/startup observation, the documented
failure/power/compatibility validation gaps, and the user's MIT open-source release preparation.
Crank focus input and provider colors remain proposals. Early-darkness investigation remains
deferred until recurrence or reproducible evidence. Service installation and unattended deployment
remain later steps.

Use the registry and newer entries when older next steps conflict.

## Desktop app startup recovery — 2026-11-15

Reduced the transient reconnect ceiling from five minutes to ten seconds for all environments.
Opening T3 does not itself emit a network/wake recovery signal, so the prior policy could leave
startup waiting for minutes. Prolonged outages now wait 5–10 seconds between attempts; request and
synchronization timeouts can add time. Stable-session reset, recovery signals, terminal rejection,
and power policy are unchanged. No new test files, live output, controller restart, credentials,
service changes, or commit. Restart the utility to load the change.

## Ball Bounce fade and commit — 2026-11-15

Added a 900 ms ease-out fade after the supplied two-second hold for both LED counts. Startup now
reserves 4,720 ms. Formatting, lint, TypeScript, whitespace checks and CLI dry runs passed. Startup
changes are prepared for commit; earlier locality changes remain uncommitted. No live device output
or restart performed.

## Ball Bounce startup — 2026-11-15

Replaced rainbow with the user's Ball Bounce. Eight LEDs retain the supplied sequence with repeat
replaced by off; two LEDs use an alternating adaptation. Playback waits 3,820 ms after
acknowledgement before explicit off and normal monitoring. Updated custom asset names and
documentation. Formatting, lint, TypeScript and both installed CLI dry runs passed. Physical
appearance remains unverified. No live writes, controller restart, credential or power changes, new
test files, or commit. Restart to load it. This supersedes the rainbow entry below.

## Startup rainbow implemented — 2026-11-15

Added finite rolling rainbow startup programs for eight and two LEDs. Live worker startup waits
2,400 ms after acknowledgement, explicitly clears output, then begins subscriptions and rendering.
Existing shutdown cleanup covers interruption. Console-only mode and reconnects do not play it.
Custom directories require the matching startup asset. Formatting, lint, TypeScript, and whitespace
checks passed. Installed CLI dry runs accepted both assets; physical timing and appearance remain
unverified. No live output, restart, credential action, power report, service change, new test file,
or commit performed. Restart the controller to load this change.

## Locality animation implemented — 2026-11-15

Implemented the user's requested first extension. Each environment accepts `local: true` for this
Mac; omitted/false means remote, regardless of ID, URL, or credential mode. The legacy single-server
format also accepts this flag. Explicit non-boolean values are rejected. Add the flag to existing
local entries before restarting to preserve rolling output. Private configuration was not edited.

Any busy remote environment selects the bundled cyan KITT-style scanner; otherwise local work
retains cyan-roll. Idle remote servers do not select scanning. Waiting/background work uses existing
activity rules. Unknown, input, errors, and completion retain priority, and completion expiry
recomputes the working motion. Sleep prevention and reconnect behavior are unchanged. Locality
travels through existing launcher/worker IPC and is included in console environment summaries. Both
LED-count assets are loaded by the existing output writer and use its serialized writes and preset
deduplication. Custom animation directories must include the matching new scanner asset.

Validation: formatting, lint, TypeScript, and diff whitespace checks passed. Direct runtime checks
from standard input exercised flag defaults and validation, legacy config, URL override without
locality inference, temporary-credential independence, mixed-format rejection,
local-only/remote-only/mixed activity, partial completion returning to local roll, acknowledged
completion timing, remote background work, input/error/unknown priority, final completion/off, new
remote work interrupting final completion, and unchanged uncertain-power expiry. A process-local
fake transport exercised actual asset loading, scanner-to-roll/scanner transitions, duplicate
suppression, and off cleanup for both LED counts. No test files or helpers were added. Installed
Sidepulse CLI dry runs accepted both programs without sending them; byte/line and forward/reverse
position checks passed. These checks do not establish physical bounce timing or hardware playback.

README, example config, and design now describe the migration and behavior. The running controller
was not restarted. No live device writes, power reports, credential actions, Crank changes, service
changes, or commits were performed. Next: the user tags local entries and restarts the controller,
then observes the scanner during remote work. Crank/focus and provider accents remain unimplemented
proposals.

## Beyond-MVP feasibility exploration — 2026-11-15

The user considers the MVP usable and requested exploration, not implementation. Assessed local-only
roll versus any-remote scanner, Crank-driven idle focus light and shorter retries while focused, and
provider accents. Proposed behavior and unresolved choices are recorded in `design.md`;
version-specific evidence is in `sources.md`. These proposals do not supersede accepted MVP
behavior.

Crank 2.3.6 exposes event-based focus/defocus triggers on this Mac. Source matching the recorded T3
nightly exposes provider identity in shell summaries and optional accents in the existing
server-config subscription. Live accent availability and later config events remain unverified.
Locality should be explicit because origin/credential mode does not reliably identify where work
executes. One controller should combine retained semantic inputs, keeping LED priority and power
intent separate. Focus restart/reconciliation and concurrent-provider color policy are the main
remaining design choices; scanner firmware limits/timing need validation.

Only documentation was updated for this exploration. Existing uncommitted implementation and
documentation were preserved. No runtime behavior, Crank rule, private config, credential, live
controller, device output, power report, service, or commit changed. No project validation was run
because runtime code was unchanged.

## Reconnect backoff and recovery — 2026-11-15

Implemented the user's requested recovery ideas. Transient retries now use randomized exponential
delays with a five-minute ceiling, yielding 2.5–5 minute waits during prolonged outages. Backoff
resets after thirty seconds synchronized, not after slow unsuccessful setup. A shared five-second
interface/address and wall-time check wakes retries after network metadata changes or execution gaps
longer than fifteen seconds. Connected sockets are probed first and retained on any decoded frame;
an unanswered fifteen-second probe reconnects. Pending synchronization restarts on a recovery
signal. Interface checks use local metadata, not subprocesses or network traffic. Native wake
notifications and route/DNS-only change detection are not implemented. Five-second heartbeats,
terminal rejection isolation, scope cleanup, and the existing power policy remain in place. The
earlier 250 ms output-loop change is preserved.

Formatting, lint, TypeScript, and diff whitespace checks passed. Direct in-memory runtime checks
exercised delay bounds and the cap, real retry-loop progression, stable-sync reset versus slow
failed setup, recovery interrupting a pending wait, healthy resume/network probes without socket
replacement, failed probes, terminal authentication isolation, interruption cleanup, and unavailable
interface snapshots. These checks used simulated fetch/sockets and accelerated timers from standard
input; no test files were added. No real sleep/network disruption, live connection, hardware
command, power report, controller restart, credential action, service change, or commit was
performed. Restart the controller to load the changes. Physical sleep/wake, network handoff, and
energy savings remain unmeasured.

## Upstream heartbeat review — 2026-11-15

Reviewed T3's upstream connection source, including the tag matching the previously recorded local
server nightly. Its client uses five-second pings with a fifteen-second no-frame timeout; our
heartbeat uses the same interval with a forty-five-second silence timeout. Upstream uses randomized
reconnect backoff up to five minutes and established-session probes on lifecycle/network signals.
Web/desktop visibility return and mobile resume signals support connection repair; the inspected
adapters do not establish a blanket disconnect-on-background policy. Source links and compatibility
limits are recorded in `sources.md`. No runtime code, settings, controller process, credentials, or
live outputs were changed. Sleep/wake recovery and retry pacing remain possible future improvements,
not accepted implementation changes.

## Output loop interval — 2026-11-15

Increased the output loop wait from 25 ms to 250 ms at the user's request, reducing nominal checks
from forty to four per second. Output changes and deadline handling may wait until the next pass, in
addition to command execution time. Heartbeats, reconnect timing, power-report refresh, and
sleep-prevention policy remain unchanged. Formatting, lint, TypeScript, and diff whitespace checks
passed. The user will report observed issues during ongoing use. Restart the controller to load this
change; the running controller was not restarted and no live outputs were sent. Battery savings have
not been measured.

## Completion animation selected — 2026-11-15

Saved the user-selected cyan outward fill, purple outward fill, three-second purple hold, and 900 ms
fade off in the bundled lid-open programs. Added the corresponding two-LED adaptation. Updated
controller playback windows to 5,030 ms (eight LEDs) and 4,350 ms (two LEDs), so remaining work does
not truncate the new sequence. The user selected the eight-LED sequence after direct Sidepulse
previews; the two-LED adaptation has not been physically checked. The user reported restarting the
controller to load this change. Formatting, lint, TypeScript, and diff whitespace checks passed. No
power report or credential change was performed during this update.

## User-confirmed remote subagents — 2026-11-15

The user ran the supplied prompt in a remote-targeted session and reported success. The parent
returned all three subagent results: A START `03:39:53Z`, END `03:40:23Z` (30 seconds); B START
`03:39:56Z`, END `03:40:56Z` (60 seconds); C START `03:39:58Z`, END `03:41:28Z` (90 seconds), all on
2026-11-15 UTC. These timestamps show overlapping execution, with all three started before A
finished and the parent collecting all three results.

This is user-reported validation of the remote parent/native-subagent scenario. The user did not
separately enumerate light transitions or notification counts, and controller logs and power
acknowledgements were not inspected for this check. Do not infer exact child-notification
suppression or power-release timing from the returned timestamps alone. This did not exercise
cross-environment delegation: the parent and children ran within the remote environment, and Linked
environments remains disabled. No additional tasks, controller changes, or credential actions were
performed in this follow-up.

## Simultaneous local/remote activity — 2026-11-15

The user keeps T3's Labs Linked environments feature disabled for stability/security reasons until
it becomes a regular feature. Do not enable it or attempt linked-environment delegation. Remote
checks are initiated manually by the user in a remote-targeted session. Cross-environment delegation
validation is deferred under this constraint; independent environment subscriptions do not require
that feature.

Ran a local foreground command in this conversation: UTC START `03:34:19Z`, one 150-second wait, END
`03:36:49Z`. The user manually initiated the supplied 90-second remote prompt. Read-only inspection
of the existing project controller's Rex output confirmed both environments synchronized and active:
local one plus remote one at `03:34:40.837Z`. The remote transitioned to zero active while local
remained one at `03:36:17.334Z`. The controller selected completion with aggregate power still
working, logged an accepted lid-open write at `03:36:17.477Z`, selected rolling at `03:36:18.635Z`,
and logged accepted cyan-roll at `03:36:18.757Z`. Working power acknowledgements continued
throughout, including at `03:36:20.158Z` and `03:36:30.166Z`.

This confirms live aggregation and remote partial completion returning to local working without
releasing the power request. On the following turn, the user confirmed that the lights behaved as
expected, covering partial completion returning to rolling and final completion to off. This
completes the simultaneous local/remote display check. The remote command's own timestamps were not
read. Final idle power delivery was not separately inspected after the prior response; visual off
alone does not prove power release or sleep. No controller restart, settings changes, credential
issuance, or manual output/power commands were performed. The continuous controller remains running.

Next: optional checks of final idle power delivery, remote-only power, local-first completion with
remote work remaining, outage/recovery, and mixed-version behavior when requested. Cross-environment
delegation stays deferred while Linked environments is disabled. The intermittent early-darkness
issue remains deferred.

## User-confirmed remote smoke check — 2026-11-15

The user applied the new private JSONC configuration, added one remote environment, and reported
that a newly created thread targeting that remote worked with timely display behavior. The user
reports the runtime remains ongoing in Rex. This is user-observed evidence for a basic remote
activity check; logs, precise timing, output acknowledgements, and installed remote version were not
independently inspected in this follow-up. No credentials, connection configuration, or machine
topology are recorded here.

The user explicitly deferred the intermittent early-darkness issue below until recurrence, stronger
debugging, or reliable reproduction steps. It remains unresolved; do not continue investigating it
without new evidence or a request. No controller restart, configuration change, hardware action, or
further live check was performed in this follow-up.

Next: controlled simultaneous local/remote work and cross-environment delegation validation,
including partial/final completion and continued power during remaining work. Outage/recovery, mixed
versions, and remote-only power behavior remain separate checks. The basic remote setup/check
supersedes the earlier instruction to configure the first remote before proceeding.

## Reported early darkness during implementation — 2026-11-15

The user observed completion lights followed by darkness roughly seven or eight minutes into the
multi-environment implementation, while the conversation was still working around task two of three,
after a weather query. They subsequently confirmed rolling and prompting lights were working again.
Treat this as an unresolved observation; recovery does not establish its cause.

Read the referenced weather thread through T3: it completed at `01:57:10.579Z`. This conversation's
implementation run was active from `01:51:14.325Z` until `02:00:42.782Z`. Inspected only the
matching project controller pane in Rex. The original launcher/worker were still running the
single-environment version. Its uninterrupted log contains working counts, partial completion
followed by accepted cyan-roll writes, final completion/idle/off, and renewed working/amber/working
during investigation. No disconnect, controller shutdown, or error appeared in that interval; no off
command appears between the implementation's working-start sequence and its final completion.
Existing log records have no timestamps, so exact correlation to the reported early darkness cannot
be established. Successful write acknowledgement does not prove sustained physical playback.

The implementation checks used console-only subprocesses and a process-local fake Sidepulse
transport; they did not issue hardware writes or real power reports. The live controller was not
restarted or signalled by those checks or this investigation. A read-only device listing still found
the Pro mounted. Added UTC timestamps to intent/shutdown records, acknowledged power reports, and
accepted LED-write diagnostics for future correlation. Formatting, lint, types, and diff whitespace
checks pass; a direct console check confirmed valid UTC timestamps without breaking duplicate-intent
suppression. These changes require a controller restart to take effect; private configuration and
live process remain untouched. No lifecycle workaround or speculative activity grace period was
added. Next: correlate any recurrence with timestamped desired state and accepted writes after
restart, before assigning a state/protocol or device-output cause.

## Multi-environment implementation — 2026-11-15

Implemented the user's accepted multi-environment design and power policy. Private JSONC now accepts
`environments` entries with unique IDs, origins, and server-specific read-only credentials. Existing
top-level connection configuration remains supported as one environment. Connection overrides apply
only to a single configured environment; ambiguous multi-environment overrides, duplicate
IDs/origins, invalid entries, and insecure nested-token files are rejected. Output settings remain
global. The launcher resolves credentials and transfers all connections to its worker over IPC; it
retains ownership of temporary local-session revocation.

Each environment has an independent subscription, cache, sequence cursor, replay suppression,
synchronization status, and reconnect backoff. Authentication/protocol failures leave only that
environment unavailable until configuration is fixed and the controller restarted. One shared
completion deadline handles partial/final completion across environments, with existing
attention/error priority and internal-child suppression. Unknown state takes display priority and
suppresses completion playback until all inputs are confirmed.

Confirmed active work in any synchronized environment retains power without a maximum duration,
including when another environment is unavailable. Each uncertain environment contributes its last
confirmed working state for thirty seconds; retries do not extend that deadline. When no working
contribution remains, incomplete visibility clears our scope without asserting idle. Only confirmed
idle across all configured environments sends idle. Power no longer treats a purple display as
sufficient reason to release a claim supported by healthy activity elsewhere.

Fixed a pre-existing socket/heartbeat leak exposed by terminal stream rejection: Effect callback
cancellation cleanup does not run on an ordinary resumed failure, so the connection now explicitly
cleans up before reporting failure. This also prevents failed/retried connections from retaining
timers after shutdown. Stop callbacks now explicitly remove signal listeners and clear the worker's
duration timer when shutdown is requested, rather than leaving a long duration timer alive after
SIGTERM.

Validation: `bun run check` and `git diff --check` pass. Direct in-memory checks covered
environment-separated identities, partial/final completion and acknowledged playback timing, new
work, replay suppression, delegated-child suppression, pending input, failure, background work, long
healthy runs, staggered outage deadlines, retry without deadline reset, and synchronized recovery.
Simulated Sidepulse delivery confirmed working refresh and clear without issuing real reports.
Temporary private configuration checks covered legacy/new formats, overrides, validation,
nested-token permissions, and bounded local-session requirements. Loopback HTTP/WebSocket servers
exercised the real launcher/worker with two streams, partial/final completion to idle/off, isolated
permission and incompatible-protocol failures, cursor resume, secret-free diagnostics, socket
closure, natural bounded shutdown, and lock cleanup. Check scripts ran from standard input; no new
test files or test suite were added. Temporary configurations were removed.

The user's private configuration and running Rex controller were not changed or restarted. No
hardware commands, real power reports, temporary credential issuance, remote connections, service
changes, or commits were performed. Existing uncommitted README/handoff updates were preserved.
README and the example describe configuration migration; restart remains required to load the
implementation/configuration.

An additional launcher subprocess check configured a sixty-second duration, let both simulated
environments reject credentials, then sent SIGTERM. It exited promptly with code zero and released
the lock, confirming that unavailable environments and the duration timer do not delay signal
shutdown.

Next: configure private read-only credentials/origins for the desired remote environments and
restart the existing controller when the user is ready. Then validate live multi-environment
aggregation and cross-environment delegation, including actual parent/child fields,
outages/recovery, and mixed installed versions. Those live scenarios are not established by the
simulations. This supersedes the earlier queue entry that multi-environment support itself remained
unimplemented. Service installation and unattended deployment remain later steps.

## Follow-up queue and subagent check — 2026-11-15

The user queued multi-environment support and cross-environment delegation validation after the
local subagent check. These are explicit follow-up tasks, not implemented capabilities. Add multiple
configured read-only subscriptions and combined display/power state before validating
cross-environment aggregation and delegation scenarios. Remote credentials/connectivity and mixed
versions need validation in that phase.

The user authorized a new parent thread to spawn three same-environment native subagents with 30-,
60-, and 90-second waits and `date` output. The completed parent returned A `00:25:57Z–00:26:27Z`, B
`00:26:02Z–00:27:02Z`, and C `00:26:06Z–00:27:36Z`, then completed at `00:27:40.641Z`. It collected
all three results before finishing.

The user observed two notifications, approximately 1:03 and 2:37 after their request, and ended
observation at 2:44. The first was this conversation's launch-turn completion; the second was the
parent completing. The Rex log confirms top-level active counts `2 → 1 → 0`, a partial completion
followed by resumed rolling, uninterrupted working power reports while the parent remained active,
and final completion/idle/off delivery. No additional child-completion animation appeared in that
interval. This validates the awaited native-subagent scenario in one environment; detached
background tasks and cross-environment delegation remain distinct scenarios.

Next: multi-environment support, then cross-environment delegation validation as queued above. The
user's controller remains running; no temporary credential or settings changes were needed.

## Three concurrent threads — 2026-11-15

The user authorized three top-level `codex/gpt-6-luna` threads with 30-, 90-, and 150-second waits.
All three commands started at `00:12:00Z`; their end timestamps were `00:12:30Z`, `00:13:30Z`, and
`00:14:30Z`. T3 marked those runs completed at `00:12:32.281Z`, `00:13:32.306Z`, and
`00:14:32.788Z`. This conversation's launch turn completed earlier at `00:12:11.486Z`, following the
user's request at `00:11:33.549Z`.

The user reported successful behavior and four observed notifications at approximately 40 seconds,
1:01, 2:01, and 3:06 from their request. Their approximate observations align in order with this
conversation finishing, followed by the three timed threads. The final timed-thread completion is
also global completion; there is no separate all-done notification.

The Rex controller log confirms active-thread counts `4 → 3 → 2 → 1 → 0`. Each partial completion
wrote `lid-open`, then resumed `cyan-roll`, while power stayed working. Final completion produced an
acknowledged idle power report, accepted `lid-open`, then accepted `immediate-off`. This validates
local concurrent top-level completion behavior and final idle delivery with live outputs.
Parent/child background-work accounting, live failure recovery, and remote aggregation remain
separate checks.

The user's controller remains running. No temporary credentials, settings changes, new test files,
or commits were needed. Next: parent/child background-work validation when requested, followed by
remote integration. This supersedes the next step to validate concurrent top-level threads below.

## Live launcher and closed-lid check — 2026-11-15

The user configured private JSONC and started `bun run start` in Rex with live animations and power
reporting. Inspected that existing process rather than launching a second controller. Startup
reconciliation, synchronized state, accepted LED writes, and acknowledged working/idle power reports
were visible in its terminal. The MacBook reported battery power at 77% before the check.

Launched one user-requested top-level T3 thread on `codex/gpt-6-luna` to print UTC timestamps around
a single 60-second wait, without adding sleep-prevention commands. It recorded START
`2026-11-15T00:05:14Z` and END `2026-11-15T00:06:14Z`, and T3 marked the run completed at
`00:06:15.712Z`. The user closed the lid while rolling LEDs showed, observed the rolling animation
continue, then observed the completion animation and heard T3 Desktop's usual notification sound
together. They reopened immediately after completion, approximately 62 seconds later, rather than
waiting 90 seconds.

This confirms a short local task completed on battery with the lid closed under the current setup.
Controller output also shows final active-thread count zero, an acknowledged idle report, and
accepted completion/off writes before this follow-up. The user did not separately confirm the final
off state. Other system sleep assertions were present before the check, so this does not isolate
Sidepulse as the sole cause of wakefulness. Post-completion closed-lid sleep, longer battery
operation, and live failure recovery remain unverified.

The user's continuous Rex controller remains running; it was not replaced or stopped. No temporary
credentials were issued and no power settings were changed. The final idle report released the
activity request between turns; this follow-up itself creates new T3 activity.

Next: validate controlled concurrent/background-work transitions, then remote environment
configuration and aggregation when requested. The short closed-lid check is complete;
longer/post-completion checks and hardware crash cleanup remain separate work. Service installation
and unattended deployment remain unauthorized. This section supersedes the earlier next step to
supply a token and the deferral of all closed-lid checks.

## Local reliability and saved configuration — 2026-11-15

This section supersedes earlier bounded-only launcher requirements and next steps about credential
renewal. The user chose manual credential management and deferred closed-lid/concurrent-work checks
and remote connections.

Implemented private JSONC configuration under the user config directory, saved URL/token support,
CLI/environment overrides, default SidePulse mount/eight LEDs, and bundled stock animations with the
upstream MIT license. Live outputs remain opt-in in configuration or flags; duration can be omitted
with a user-managed token. Temporary local sessions remain bounded to 300 seconds.

The foreground launcher holds a process-ID lock, reconciles stale enabled outputs before connecting,
owns temporary credentials, and supervises a worker over IPC. It cleans up after worker failure; the
worker cleans up on launcher disconnect. Signals are handled during startup as well as steady
operation. Both-process loss still requires next-launch recovery. Cleanup failure is reported;
crashes do not automatically restart. No service or persistent controller was installed or started.

Validation: formatting, lint, and types pass. Console subprocess checks passed duplicate-launch
rejection, worker SIGKILL cleanup/exit, launcher SIGKILL followed by stale-lock recovery, timed
exit, and SIGTERM. Configuration checks passed JSONC parsing, defaults, precedence, token file
permissions, and invalid-option rejection. Simulated Sidepulse checks confirmed power clear and
bundled off delivery. An initial filesystem-mocking attempt did not work under Bun; configuration
was subsequently checked against the example file. No new test files were created. No hardware
output, real power reports, or credential issuance occurred in this run.

Next: supply the user's read-only token in private configuration, then separately validate this
launcher against live outputs. Closed-lid/concurrent-work checks and remote connections remain
separate sessions. Unattended service deployment remains unauthorized.

## Current assignment

The user authorized hook migration and sleep-prevention integration, followed by the initial
repository commit. Sidepulse hooks have been removed from Codex, Claude, Grok, Cursor, and Junie
while preserving unrelated configuration and hooks. The CLI now supports bounded live power
reporting as well as LEDs. The device stays in Manual mode. No persistent controller is installed.
Remote validation and unattended deployment remain pending.

## Hook migration and power integration — 2026-11-15

- Inspected the installed uninstaller, ran its dry run, then used
  `sidepulse setup all --uninstall --no-status-bar`. Sidepulse created configuration backups.
  Compared non-Sidepulse hook commands and unrelated settings before/after; they were preserved for
  all five harnesses. Doctor shows no remaining Sidepulse log integrations. Codex/Claude's generic
  hook features remain enabled for unrelated uses.
- Cleared five obsolete local Codex scopes and used the installed daemon's hook-suppression flag to
  prevent cached hook calls from restoring those same scopes. No remote or unrelated publisher
  scopes were cleared. This suppression is in-memory and scoped; already-running harnesses may need
  restarting if they introduce other cached scopes later. Normal new sessions use the updated
  configs.
- Confirmed the dedicated device's display setting is `custom` (Manual), the sleep policy is already
  `agents`, and the sleep helper is installed. These settings were not changed. The service was kept
  running.
- Added `--live-power`, requiring a duration at most 300 seconds. `src/power.ts` submits a minimal
  working/idle report under `sidepulse-t3code`, refreshes it every ten seconds, and clears it on
  exit. Completion flashes never replace an active power request with done. Unknown/disconnected
  input holds the last request for at most thirty seconds, then clears our claim without asserting
  task completion. Recovery republishes confirmed state.
- Shared bounded Sidepulse process handling lives in `src/sidepulse.ts`. Delivery acknowledgements
  are logged separately from console intent records. Default behavior is still console-only; live
  animation and live power are independently opt-in.

Validation: formatting, linting, and types pass. In-memory assertions covered minimal reports,
completion independence, refresh, outage release, recovery, idle, and cleanup. A twelve-second real
local T3 power-only run produced one working program scope with `keep_awake_active: true`. After
cleanup, the daemon reported no sessions, idle aggregate state, and `keep_awake_active: false`; the
temporary T3 credential was revoked. Cached hooks did not restore the cleared scopes during these
checks. Physical closed-lid behavior and actual global-idle power transitions still need
observation; no sleep test was forced.

The validation process has stopped; no persistent controller is installed. Abrupt SIGKILL/process
loss can still leave a working scope because Sidepulse has no lease. Bounded supervised checks and
normal signal cleanup are supported, not unattended use. Run only one power publisher for this
scope. Keep the battery safeguard and other existing power protections intact.

## Animation-only extension — 2026-11-15

Added `src/animations.ts` and explicit CLI options for a connected device, stock asset directory,
LED count, and a bounded duration. The adapter uses the installed Sidepulse CLI only for discovery
and direct LED writes, preloads the stock programs, serializes writes, skips duplicate animations,
and attempts off during cleanup. Power reports remain console plans. The device identifies as an
eight-LED SidePulse Pro.

Formatting, linting, and type checking pass. In-memory checks with a mocked Sidepulse process
covered required live options, preset selection, duplicate suppression, and absence of report
commands. A 20-second local T3 run received live activity with pending input and successfully
submitted purple/amber/off LED writes, then revoked its temporary credential. The feedback question
may itself have caused the pending-input indication. A separate short
working/completion/working/completion/off preset sequence also completed with successful CLI writes.
Both checks ended with an accepted immediate-off command. Successful CLI writes do not establish the
user's visual observation; that feedback is pending. The preset sequence does not establish actual
T3 completion-event behavior.

No hooks, service settings, sleep policy, or status records were changed. The remaining work is
actual T3 completion-transition validation and, on the next turn, the separately requested
hook/power integration. Existing harness hooks can still affect power behavior during this
animation-only check.

Visual confirmation: after a repeated preset check with two five-second working periods, the user
observed several cyan-roll cycles, completion, several more cyan-roll cycles, and completion again.
This confirms visible working loops and both completion playbacks on the Pro. The final off command
succeeded, but the user's feedback did not explicitly confirm the final off state. This was a
controlled preset sequence, not a live T3 completion-transition check. Hooks and sleep prevention
remained unchanged.

The user then authorized checking real T3 completion. The bounded 90-second animation-only observer
finished with exit code 0. Its full log shows synchronized working, a live completion flash
(`lid-open`), and a return to working (`cyan-roll`), all with successful CLI writes. The derived
active-thread count remained one throughout that transition. The final off command came from timed
shutdown, not an observed global-idle transition. Temporary credential revocation succeeded. No
status reports were sent.

This validates a real streamed completion triggering the LED path and return-to-working behavior,
but not final-task completion to idle. The observer itself ran as a T3-tracked background command,
which may have kept activity present; the minimal output does not establish that attribution. A
final-idle check should use an observer launched independently of the monitored T3 task. The user
visually confirmed working output followed by a completion buzz/animation while the observer ran,
and no further response afterward. The observer's timed shutdown intentionally ends monitoring; the
source of the reported buzz was not independently established.

The user authorized the final-idle check next. A separate, detached observer with a 90-second limit
was launched; the launcher command exited immediately rather than remaining a T3-tracked background
command. Its completed log confirms three live working → completion → off cycles: active-thread
count changed from one to zero, `lid-open` was written, and `immediate-off` followed while still
connected (before shutdown). Cleanup completed and the temporary credential was revoked. No
Sidepulse status reports were sent.

The user visually confirmed the initial completion-to-off pass and activity from another T3 session
where they asked for the weather, reporting the expected hook-like behavior. This validates local
T3-driven animation transitions across separate sessions, including final idle. It does not
establish remote-environment connectivity or simultaneous multi-task completion behavior. Hooks and
sleep prevention remain unchanged; their migration/integration is the next planned phase.

## Current implementation

- TypeScript with Effect 4.1.4, Bun, a lockfile, and strict type checking. The README documents
  execution and credentials.
- `src/protocol.ts` validates protocol-2 shell data and discards unrelated fields, including
  conversation previews.
- `src/connection.ts` authenticates, checks read-only permissions and synchronization capability,
  obtains a WebSocket ticket, subscribes to config/shell streams, acknowledges chunks, handles
  heartbeat/timeouts, resumes sequences, and retries with capped backoff.
- `src/state.ts` retains only activity summaries, suppresses historical/replayed and internal-child
  completion notifications, handles metadata enrichment, and derives independent display/power
  intents.
- `src/output.ts` prints JSON plans. `src/animations.ts` optionally writes LEDs during explicitly
  enabled bounded checks; it never sends power/status reports. `src/credentials.ts` optionally
  issues a ten-minute local session and revokes it on exit; external environment credentials are
  also supported.
- `src/power.ts` independently delivers the minimal sleep-prevention signal when explicitly enabled,
  including refresh, thirty-second outage release, and exit cleanup.
- One environment per process for this first slice. Waiting runs and background tasks count as
  active for power. Unknown/disconnected state preserves the last confirmed power intent; no idle
  report is inferred from silence. These conservative defaults need further validation before live
  output.

Validation: strict type checking passed. Direct in-memory assertions passed for concurrent/final
completion timing, new-work interruption, pending input, background work, cancellation, duplicate
replay, reconnect synchronization, repository enrichment, subagent suppression, schema rejection,
content minimization, scope rejection, and socket cleanup. The CLI connected to the current local T3
server and printed working state for this conversation. Temporary credentials were revoked. No new
test files were created. Live completion transitions, multiple environments, hardware output, and
sleep behavior remain unverified.

Final checks also passed formatting/linting, archived-active-work accounting, two-LED timing,
suppression of repeated completion when a timestamp changes, and live SIGTERM cleanup with
successful credential revocation. `rig check` executes the passing mise check but exits nonzero
solely because it requires a package `test` script (it also recommends a test runner). This is an
explicit scaffold limitation: no authorized test suite exists, and no placeholder test command was
added.

Next: observe actual global-idle power release and physical closed-lid behavior, validate
simultaneous/background-work transitions, then extend environment configuration and aggregation.
Resolve hard-crash cleanup and credential renewal before unattended operation. The local
hook/manual-display migration and bounded power integration are complete; no persistent controller
is installed.

The sections below retain earlier validation evidence and design history; the current implementation
and accepted design supersede their planning-only status statements.

## Decisions to preserve

- Sidepulse is dedicated to T3 Code activity across local and remote environments.
- Direct SSH harness sessions are intentionally unmonitored.
- No per-harness monitoring integrations, monitored launchers, or remote helper services.
- Prefer one read-only event subscription per T3 environment over polling.
- Preserve the user's partial-completion animation: done briefly, then working if another task
  remains; final done hold, then idle.
- Reuse Sidepulse hardware support if practical, with exactly one LED writer.
- Runtime/toolchain and animation choices are now selected below. Credential lifecycle, failure
  recovery, and remaining output-adapter details need implementation validation.

Read `design.md` for the full behavior and `sources.md` for upstream evidence and limitations.

## Local observations from the originating conversation

- `sidepulse` was available on PATH on the validation Mac.
- Observed version: `0.2.4.dev39+g20ca7fdd6`.
- `sidepulse doctor` reported enabled integrations for Codex, Claude, Grok, Cursor, and Junie.
- `sidepulse status` showed the originating T3 conversation as a Codex session. Adding independent
  T3 reporting without removing the old reporting path would duplicate it.
- CLI help exposes `report`, `write`, `setup ... --uninstall`, and `service` commands. Help alone
  does not establish the correct ownership arrangement for hardware output.
- No live T3 stream has been connected or validated. No mini's installed version or endpoint has
  been inspected. No Sidepulse device model has been confirmed.
- No hooks, services, credentials, or LED settings were changed. There were no application files in
  the originating scratch directory to move; this project captures the discussion as documentation.

## Original setup validation procedure (completed)

1. Confirm the current directory is this project and read `AGENTS.md`, `README.md`, and the linked
   design/source documents.
2. Inspect the rig metadata, scaffold files, Git status, and mise configuration. Preserve all
   uncommitted files; do not stage or commit them.
3. Run `rig check` after confirming declared tasks are appropriate. This is a setup check, not
   application testing.
4. Check that the docs consistently preserve the T3-only boundary, distinguish user requirements
   from proposed defaults, and identify the unresolved upstream/output interfaces.
5. Report project readiness, any small documentation corrections needed, and the next concrete
   interface-validation step. Do not claim connectivity, device output, or tests were verified.

Completion means the project is usable as the next working context and limitations are accurately
reported. Further implementation or live integration work waits for the user's next instruction.

## Validation result — 2026-11-14

The new working thread completed the setup validation in this project directory:

- Read the project instructions, README, design, sources, and scaffold configuration.
- Confirmed that `mise.toml` contains comments only, with no declared tools or tasks.
- Ran `rig check` without repair options: it reported `Profile: non-code` and
  `Project check passed.` This was a scaffold check only.
- Confirmed that `master` has no commits and `HEAD` does not resolve. All project files remain
  untracked, with nothing staged. T3 has an internal checkpoint commit under
  `refs/t3/orchestration-v2/checkpoints/`; therefore, saying that Git contains no commit objects
  would be inaccurate. No project commit was created during validation.
- Confirmed that the docs preserve the T3-only monitoring boundary, the required partial/final
  completion sequence, and the distinction between requirements, proposed defaults, and unverified
  interfaces.

The project is ready to serve as the ongoing working context. No application tests, live
connectivity, installed-version compatibility, or hardware behavior were tested. No services, hooks,
pairing, or device output were changed.

This setup-only result was followed by the separately authorized local interface validation below.
The Sidepulse output-ownership boundary and runtime choice remain unresolved.

## Local interface validation — 2026-11-14

- CLI version: `0.1.10-nightly.20261112.4564`. Running server version, reported by
  `subscribeServerConfig`: `0.1.10-nightly.20261114.4682`, orchestration protocol 2. These differ;
  the running server's served client bundles were inspected to confirm current schemas and snapshot
  handling.
- Issued a temporary ten-minute bearer session with only `orchestration:read` through
  `t3 auth session issue`. The local server confirmed that exact scope and permission. Credentials
  stayed in process memory and were not saved to project files or printed. The session was revoked
  after validation.
- Authenticated HTTP shell snapshots require `x-t3-orchestration-protocol: 2`; the request without
  it returned 400, and the request with it returned 200/schema 2.
- Acquired RPC WebSocket tickets and subscribed to `orchestration.subscribeShell`. Observed a full
  snapshot, a repository-identity enrichment snapshot, `synchronized`, and one live `thread.updated`
  event. Reconnected with `afterSequence` and received enrichment plus `synchronized`. No
  application or new test files were created; checks ran as temporary in-memory commands.
- The server advertises `shellResumeCompletionMarker` and `shellThreadFamilies`. The completion
  marker means synchronization finished, not that an agent task completed.
- Snapshot fields include run identities/timestamps, active activity state, pending requests,
  background tasks, and lineage. No pending requests or background tasks were present in the
  observed snapshot, so their live transitions remain untested. Successful task completion,
  cancellation, replay deduplication, stale-cursor fallback, sleep/restart, and cross-environment
  behavior remain untested.
- The older CLI emitted a migration-history divergence warning during session revocation. Revocation
  reported success. No repair, migration reconciliation, update, or restart was attempted. A
  matching CLI is a precaution for future credential administration, not a reason to discard direct
  server observations or block design work.

Remaining T3 checks: observe a known task's completion and pending/background-work transitions with
a read-only subscriber. Do not create synthetic agent work without user instruction. Validate one
mini afterward when its target and authorization are established.

## Sidepulse interface inspection — 2026-11-14

The user prefers using `sidepulse report` while disabling other harness hooks to minimize conflicts.
Inspection of the installed version supports retaining Sidepulse's daemon as the LED writer and
publishing one combined T3 scope. The utility must own parallel-task aggregation and completion
timers: Sidepulse hides completed entries whenever another entry is active and does not chain the
requested partial-completion animation.

No reports, LED commands, hook edits, service changes, application files, or test files were made.
The user noted that the existing Codex integration can update Sidepulse during this conversation;
such activity is not our hardware validation.

The next implementation proposal is a T3 state cache plus a timed global display state, initially
printing intended reports without sending them. Live report/device validation follows explicit
authorization. At that point, the user can disable competing hooks, remaining stale scopes must be
reconciled, and the Sidepulse service stays running. Decide how to handle a publisher crash leaving
stale working state and confirm power-policy effects. See `design.md` and `sources.md` for details.

## Accepted design and animation choices — 2026-11-14

The user approved the design and selected TypeScript with Effect and Bun. They supplied
`sidepulse-current-profile.json` and specified looping `cyan-roll` while work remains, one
`lid-open` playback on completion, then resumed working or off. This supersedes the earlier
3/10-second timing suggestions. Other animation choices follow the export, except its idle
`lid-open` mapping is superseded by the explicit idle-off requirement.

Stock `.LED` files were found in the installed Sidepulse package's `resources/animations` directory.
Both two-LED and eight-LED variants exist. `lid-open` is finite and ends off; `cyan-roll` repeats.
No assets or settings were modified and no device output was sent. The supplied custom-animation
directory was listed only; stock assets do not need to be reconstructed from those files.

Development must account for the daemon's one-second output polling, identical-program
deduplication, and lack of an `unknown` report state. These affect precise playback/retriggering and
the disconnected-state animation. Device model and physical timing remain unverified. No application
code, tests, dependencies, or commits were added in this inspection.

## Current output and power decision

This supersedes the earlier report-driven animation proposal. The user selected control from our
combined T3 state: direct `sidepulse write` animation output with the dedicated device in custom
display mode, plus one minimal aggregate activity report to Sidepulse's retained sleep-management
service. No per-thread data is copied to Sidepulse. Local or remote running work keeps the MacBook
awake; a local-only sleep policy is deferred. Completion flashes do not release sleep prevention
while other work remains active.

No device, hook, service, or power settings have been changed. At rollout, disable competing
reports, reconcile obsolete scopes, use custom display mode, and set activity-based sleep
prevention. Validate transport/playback timing, sleep release and closed-lid behavior, pending-input
mapping, disconnects, and publisher-crash recovery. Custom mode also skips Sidepulse's physical lid
animations; handling those events remains separate from the completion animation. The next
development slice should print both intended animation commands and power reports before enabling
live output.

## Markdown formatting — 2026-11-16

Added a 100-column prose target with Prettier, Markdown-only Zed save formatting, and a
staged-content pre-commit check. Tables, code, and unbreakable links may exceed the target. Run
`bun run hooks:install` after cloning to enable the tracked hook. Existing README edits are
preserved.
