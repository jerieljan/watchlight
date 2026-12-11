# Watchlight for Sidepulse

Watchlight shows [T3 Code](https://github.com/pingdotgg/t3code) activity on a dedicated
[Sidepulse](https://github.com/inteliwear/sidepulse) display. One Mac can observe local and remote
T3 environments, signal when work needs attention or finishes, and stay awake while work continues.
An optional OpenClaw module shows work, completion, failure and requests for attention from the
local gateway.

Built with TypeScript, Effect, and Bun. The
[editable architecture diagram](docs/Watchlight%20architecture.tldraw) shows how the core connects
both modules to Sidepulse.

The controller reads T3's environment status streams and uses the installed Sidepulse CLI for LED
output and one combined sleep-prevention report. Remote environments need no extra monitoring
service. The T3 source observes only work recorded by T3.

**Experimental:** used successfully in a small macOS setup and only on a single SidePulse Pro (SD
card slot) and a single SidePulse Dot. T3's status interfaces can change between versions. Service
installation and unattended operation are not validated.

## AI usage, development direction and other disclosures

This project is heavily written by AI models for code and docs, but has been steered strongly with
the developer's architecture and design and intent, along with hands-on testing and how the
developer prefers the way they want SidePulse to behave while T3 Code is running.

> [!IMPORTANT]
>
> Live LED output requires your SidePulse display in **Manual mode**. Keep SidePulse’s service
> running for sleep prevention. [Why this setup?](#why-this-setup)

## Requirements

- macOS for the tested hardware and sleep-prevention setup. **Other operating systems have not been
  validated.**
- [Bun](https://bun.sh/docs/installation) 1.3.1 or higher.
- For the T3 module, a running T3 Code server (nightly) for each environment, with a dedicated
  credential granting only `orchestration:read`.
  - T3 Code rapidly sees updates. It's relatively stable even on nightly, but if the protocol
    changes then expect this to break.
- For live output, the [Sidepulse CLI and service](https://github.com/inteliwear/sidepulse), plus a
  connected SidePulse Pro (eight LEDs) or Dot (two LEDs). Both can be selected together. The user
  confirmed the animations on both devices after running them together.

Check that `bun`, `t3`, and `sidepulse` are available in the terminal where you will run the
controller.

Console-only operation with a saved token does not need the Sidepulse CLI or hardware.

Use the `t3` CLI on your environments to issue credentials or use temporary local sessions.

The startup line on stderr shows the Watchlight commit, active module IDs, enabled outputs, and run
duration. A `-dirty` suffix means Git found changes to tracked files.

## Setup

From the checkout, install the locked dependencies and link the command:

```sh
npm ci
npm link
watchlight --help
```

You can now run `watchlight` from any directory. The command runs the checkout using Bun, so keep
the checkout in place and Bun on your `PATH`. If your shell cannot find `watchlight`, check that
`$(npm prefix -g)/bin` is on your `PATH`. To remove the link, run `npm unlink -g watchlight`.

For a first-time setup, copy both example files outside the repository:

```sh
case "${XDG_CONFIG_HOME:-}" in
  /*) watchlight_config="$XDG_CONFIG_HOME/watchlight" ;;
  *)  watchlight_config="$HOME/.config/watchlight" ;;
esac
(umask 077; mkdir -p "$watchlight_config/modules/t3")
cp config.example.jsonc "$watchlight_config/config.jsonc"
install -m 600 servers.example.jsonc "$watchlight_config/modules/t3/servers.jsonc"
```

T3 is the default built-in module. Set `"modules": []` in `config.jsonc` to disable it, or
`"modules": ["t3"]` to enable it explicitly. The hub reads private T3 settings only when enabled.
JSONC accepts comments and trailing commas. Restart after editing either file.

Watchlight uses the first readable `watchlight/config.jsonc` in the user directory above, then in
the directories listed in `XDG_CONFIG_DIRS` (default `/etc/xdg`). It reports an error if the
selected file is invalid. Use `--config` to select a file directly. XDG environment paths must be
absolute. Watchlight uses the default system directories when an XDG search list contains no
absolute paths. If you previously used a relative XDG path, give its absolute path instead.

T3 first uses an explicit `serversFile` if set. Otherwise it checks `modules/t3/servers.jsonc` in
the user config directory, or beside an explicit `--config` file. It uses the legacy sibling
`servers.jsonc` if the module file is absent. Relative overrides resolve beside the selected general
config. An unreadable or invalid selected file stops startup. The private file is required even with
CLI connection overrides.

On each machine running T3, issue a dedicated read-only bearer credential using its CLI:

```sh
t3 auth session issue --scope orchestration:read --label watchlight --ttl 30d --token-only
```

Check `t3 auth session issue --help` against your installed version. Paste the output into the
corresponding environment's `token` in your private `servers.jsonc`.

This is different from the `t3 pair` that you would normally use and cannot be used here directly.
It's on you to manage their expiry and auth. Restart the controller after editing credentials. Never
put real credentials in tracked files or command arguments.

For each entry in `environments`, set:

- `id`: a unique name of 1–64 letters, digits, underscores, or hyphens, starting with a letter or
  digit.
- `url`: the T3 server origin. HTTP is accepted only on loopback; remote origins require HTTPS.
  Include no path beyond `/`, query, or embedded credentials.
- `token`: the server-specific bearer credential with only `orchestration:read`.
- `local`: `true` when work executes on the Mac running this controller. Omitted or `false` means
  remote, regardless of the entry's name or URL.

**See [servers.example.jsonc](servers.example.jsonc) for local and remote entries.** Configure each
server once. Duplicate IDs and normalized origins are rejected, but different aliases for the same
server cannot be detected. The separate servers file must exclude group/other access even when it
has no saved tokens; use permissions `600`. It accepts only an `environments` array. Put brightness,
device selection, duration, and other general settings in `config.jsonc`.

### Observe the local OpenClaw gateway

Set `"modules": ["t3", "openclaw"]` in the general config to let one Watchlight controller choose
between both sources. Use `["openclaw"]` to observe OpenClaw alone. Restart the existing controller
once after changing the list. Keep Sidepulse’s built-in T3 integration disabled.

Watchlight connects to the local gateway on port 18789. On first pairing, supply the shared gateway
token in the process environment as `WATCHLIGHT_OPENCLAW_BOOTSTRAP_TOKEN`. If approval is requested,
review the Watchlight request with `openclaw devices list` and approve that request ID. The module
stores its signing key and device token under `$XDG_STATE_HOME/watchlight/openclaw/` (default
`~/.local/state/watchlight/openclaw/`). On first launch after upgrading, Watchlight copies any
existing private pairing files from `modules/openclaw/` beside the config into the state directory.
The original files remain available for rollback. Remove the bootstrap variable for subsequent
launches.

The default pairing uses `operator.read`. Watchlight reads session metadata with message bodies
disabled. Running work rolls orange. The roll slows when all watched work is queued or paused. An
observed top-level run that succeeds plays the completion cue once and fades. Other active work then
resumes. A failed or timed-out top-level run shows ember until the session starts work again or the
failure clears. An OpenClaw completion has no unread reminder. OpenClaw contributes no power claim.
Disconnects withdraw its signals, and reconnects start fresh.

Two optional settings in `config.jsonc` enable amber attention cues:

- `"openclawJobs": ["<job-id>"]` watches selected automations. An enabled job signals while its last
  meaningful result is `blocked` or `needs_attention`. A quiet check preserves that result. A later
  `progress` or `done` clears it.
- `"openclawApprovals": true` watches visible execution and plugin approvals. Pair a separate
  approval identity using the first-pairing steps above. OpenClaw requires `operator.approvals` in
  addition to `operator.read`. This permission can also resolve approvals. Watchlight only lists
  them, checks every three seconds, and drops expired requests. Turning the setting off selects the
  original read-only identity.

### Check the connection first

The example enables live LEDs and power reporting. Override both for the first run:

```sh
watchlight --console-only --duration 30
```

This connects to T3 and prints timestamped changes without writing LEDs or sending power reports.
Look for synchronized environment summaries and activity changes as T3 work starts or finishes. Only
one controller can run at a time, including console-only checks; stop an existing controller before
starting another.

With `watchlight --json`, each intent record contains a `displays` array with per-display animation
files. Console-only mode skips device discovery and shows both model variants when no LED count is
specified; these are previews, not a claim that both devices are connected. Live logs show resolved
targets.

### Enable hardware output

Use Sidepulse's controls to put the dedicated device in **Manual** display mode. Keep its service
running. For sleep prevention, select its activity-based (`agents`) sleep policy and complete any
helper setup required by Sidepulse. Its battery and platform safeguards still apply.

Ensure other integrations are not writing to this dedicated display or publishing duplicate
activity. Follow Sidepulse's setup guidance to remove competing hooks where needed; this controller
does not change hooks or system settings. Manual display mode also disables Sidepulse's automatic
physical-lid animations for the device.

If your Sidepulse version offers built-in **T3 Code** monitoring, leave it disabled when this
controller owns T3 activity. `sidepulse doctor` shows its status. Sidepulse's Dark Hours applies to
its own automatic output. Use this controller's brightness schedule for a Manual display.

Inspect connected devices with:

```sh
sidepulse list --json
```

Omit device selection to prefer a connected Pro, then Dot. To select one display, set `devices` to
an array containing its returned selector. To use both, include both selectors:

```jsonc
"devices": ["<Pro selector>", "<Dot selector>"]
```

Replace the placeholders with values from `sidepulse list --json`. Each device must be in Manual
mode. A Dot can appear as a mounted drive or as a USB selector such as
`/dev/sidepulse-usb/Dot-001-001`. Copy the selector as shown. LED counts are inferred from each
model. An explicitly selected device must be present; there is no automatic fallback. If multiple
devices of the preferred model are connected, select explicitly. An empty or duplicate selection is
rejected.

Legacy `device` and optional `ledCount` (`8` for Pro or `2` for Dot) still work, but cannot be mixed
with `devices`. Remove the legacy keys to enable automatic selection. `--device` overrides saved
selection with one device and infers its count, unless `--led-count` is also passed. A count
mismatch produces an error. Then run:

```sh
watchlight
```

Omit `duration` for continuous foreground operation. Ctrl-C or SIGTERM stops the controller and
attempts cleanup. It installs no service and does not restart automatically after failure.

Selection is resolved once at startup. A live write failure stops the controller; cleanup attempts
off on every selected display and clears the one power scope, even if one display is unavailable. It
never redirects writes to another device. Restart after reconnecting or changing selection.

### Resume after a Rex restart

Start Watchlight normally in a Rex pane. A continuous run attached to the terminal lets Rex offer to
restart the controller with the same arguments and working directory. Ctrl-C clears the offer. On
restore, Watchlight reads its configuration again and reconnects to get current activity. Rex
decides whether to restore the pane.

Timed runs, operator commands, and runs using a temporary session, a T3 URL override, or a token
from the environment do not register. Keep connection settings in the private configuration file for
a resumable run. If the restored shell selects different configuration files, state storage, or
animation search directories, Watchlight asks you to start it manually.

## Why this setup?

I built this around T3 Code because that is where I manage my coding work across local and remote
environments. I want the display to reflect the tasks T3 knows about, including concurrent work,
pending input, and subagents. T3 is the source of activity state for those tasks.

This also avoids maintaining separate hooks for each coding harness and installing reporting helpers
on every remote machine. The controller subscribes to each configured T3 environment through its
read-only status stream. Work started outside T3 is invisible to that module, and its observer
depends on T3 reporting its state correctly.

SidePulse still provides the device tooling and sleep-management service. This project uses its CLI
to write animations and sends one combined activity report for sleep prevention. SidePulse's
existing power safeguards continue to apply.

The dedicated display must be in **Manual mode** so this controller can own animation playback. For
example, when one task finishes while another continues, I want a completion animation followed by
the working animation, while sleep prevention stays active. SidePulse's aggregate activity display
keeps working activity ahead of completion, so this project handles that sequence directly.

For this setup, disable SidePulse's coding-harness hooks that would report the same work again, and
keep other LED writers away from the dedicated device. Keep the SidePulse service running. Manual
mode also disables its automatic physical-lid animations; this project does not currently replace
those events.

See [ADR-0001](docs/adr/0001-t3-status-boundary.md) and
[ADR-0002](docs/adr/0002-separate-led-and-power-output.md) for the design decisions and tradeoffs.

## What the lights mean

Light animations in this project are customized with my _preferred_ preset since I plan to extend
this with T3 Code specific states (e.g., Any remote work).

Their equivalents in the SidePulse settings is as follows:

| Activity                          | Display                      |
| --------------------------------- | ---------------------------- |
| Local work only                   | Cyan roll                    |
| Any remote work                   | Cyan scanner                 |
| OpenClaw work                     | Orange roll                  |
| OpenClaw queued or paused         | Slow orange roll             |
| Input or approval needed          | Amber pulse                  |
| T3 thread failed                  | Red pulse                    |
| OpenClaw run failed or timed out  | Ember                        |
| Unknown or unavailable            | Yellow pulse                 |
| Successful completion             | Cyan/purple fill, hold, fade |
| Unread completion, otherwise idle | Steady purple                |
| Idle with no unread completions   | Off                          |

Unknown status takes priority and suppresses completion flashes. Pending input and errors also take
priority over completion and working animations. Idle remote servers do not select the scanner. A
background command or monitor counts as work only when T3 marks it as awaited. A development server
can keep running after the thread finishes without keeping the working light or sleep prevention
active. Subagents and other background tasks still count as work.

The yellow pulse starts with two seconds of darkness, then fades up over two seconds and repeats.

When every active T3 thread is waiting for another thread or an explicitly awaited background
command or monitor, the working animation runs at half speed. Pro keeps its local roll or remote
back-and-forth sweep. Dot keeps its staggered local pulses or synchronized remote double pulse.
Ordinary foreground jobs and servers that omit wait details keep the usual tempo.

On Dot, local work uses staggered cyan pulses; remote work uses two synchronized cyan pulses and a
pause (1.2 seconds per cycle). Completion lights both LEDs cyan, then purple, holds for three
seconds. With the usual 900 ms fade, Pro completion lasts 5,030 ms and Dot completion 4,350 ms, each
measured from its own write acknowledgement. With both displays selected, each resumes current
activity independently.

Startup plays once before monitoring: Pro retains Ball Bounce (4,720 ms); Dot fades both LEDs in
purple and out together (900 ms each, 1,800 ms total), without bouncing or holding. Both end off.
When both are selected, monitoring starts after both startup programs finish. The retained asset
name `startup-ball-bounce-2.LED` now contains the Dot fade.

If one task completes while another continues, the completion animation plays once, then the
controller recomputes whether to resume rolling or scanning. After final completion, purple stays
lit while any visible top-level thread has an unread completion. Reading the last one fades purple
to off over 900 ms. Work from either source and all attention signals take priority. A synchronized
snapshot can restore steady purple without another completion flash. Servers that omit visit times
contribute no unread signal. New work can interrupt final completion. Historical and replayed
completions are suppressed after startup/reconnect; internal child completions are suppressed while
their activity still counts.

## Sleep prevention and recovery

Power intent is separate from LED controls and animation.

- **Power:** Running, waiting, or counted background work in any synchronized environment keeps the
  working request active. This is true even during completion animations or outages elsewhere with
  no time limit. Reports refresh every ten seconds.

- **Uncertainty:** An unavailable environment retains its last confirmed working contribution for
  thirty seconds; retries do not reset this deadline. With no confirmed work remaining, the
  controller clears its power claim. It reports idle only when every environment confirms a
  recognized idle state.

- **Recovery:** Environments reconnect independently, with randomized delays capped at ten seconds
  (5–10 seconds during prolonged outages, plus connection time). Five-second heartbeats,
  interface/address changes, and likely wake events trigger recovery checks. Route/DNS-only changes
  rely on heartbeats. Authentication or protocol failures require fixing the cause and restarting.

- **Cleanup:** Startup clears enabled live outputs and stops if cleanup fails. The launcher and
  worker also attempt cleanup after signals or single-process failure. Simultaneous process loss,
  machine failure, or unavailable hardware/services can leave stale output until the next live
  launch. Sidepulse does not automatically expire stale working reports.

To release Watchlight's power claim after a crash or failed shutdown, run this from the same account
with the same configuration and runtime environment as the controller:

```sh
watchlight recover
```

Recovery acquires the usual controller lock, sends a clear report for `sidepulse-t3code`, and waits
for Sidepulse to acknowledge it. You can repeat the command. A running launcher, a surviving worker,
or an incomplete ownership record blocks recovery. The command needs the Sidepulse CLI and service.
It works even if the Watchlight configuration is missing. Other applications may still keep the Mac
awake.

## Configuration and command options

Flags override environment variables, which override saved settings. Restart after changing
configuration; there is no hot reload. Unknown keys and invalid values fail before outputs start.

Set `brightness` to a percentage from 0 to 100 in your private config. Omitted means 100; the
example config uses 30. Zero keeps the LEDs dark while activity monitoring and sleep prevention
continue. The setting applies to every selected display and all animations.

For a daily schedule, add:

```jsonc
"brightnessSchedule": [
  { "at": "08:00", "brightness": 30 },
  { "at": "20:00", "brightness": 5 }
]
```

These are starting values to adjust by eye, not calibrated perceived brightness. Times use the local
clock and time zone of the Mac running this controller. The latest entry applies until the next,
including across midnight; a nonempty schedule overrides `brightness` for the entire day. Entries
may be in any order but times must be unique and use 24-hour `HH:MM`. An omitted or empty schedule
uses `brightness` all day. No weekday or separate time-zone settings are provided.

Schedules are reevaluated during the normal 250 ms output loop, including after resume or clock
changes. Looping animations restart at the new level. Startup and completion already playing finish
at their original level before the next animation uses the new level (up to about five seconds).
This avoids replaying completion or extending its deadline. Console display intents include the
requested brightness; accepted-write logs show the level sent. Restart after editing the config.

| Option                        | Purpose                                         |
| ----------------------------- | ----------------------------------------------- |
| `--config <path>`             | Use another config file                         |
| `--json`                      | Print the original JSON Lines controller output |
| `--console-only`              | Disable LEDs and power reports                  |
| `--live-animations`           | Enable LEDs                                     |
| `--live-power`                | Enable power reports                            |
| `--device <selector>`         | Select the device                               |
| `--led-count 2\|8`            | Validate a single device's count                |
| `--animation-dir <directory>` | Load custom animations                          |
| `--duration <seconds>`        | Stop after 1–86400 seconds                      |
| `--url <origin>`              | Override one environment's origin               |
| `--local-session`             | Use a temporary local credential                |
| `--help`                      | Show CLI usage                                  |

`T3_URL`, `T3_TOKEN`, `--url`, and `--local-session` apply only when exactly one environment is
configured. Ambiguous multi-environment connection overrides are rejected. Output and duration
options apply to the whole controller.

An entry can use `localSession: true` instead of a saved token. At most one entry may do so; it
requires loopback and a duration of at most 300 seconds. The local CLI data directory must
correspond to the server. The launcher revokes its temporary ten-minute credential on normal exit or
controller failure; forcible launcher loss leaves it to expire naturally.

Watchlight looks for each animation under `watchlight/animations/` in `XDG_DATA_HOME` (default
`~/.local/share`), then in `XDG_DATA_DIRS` (default `/usr/local/share:/usr/share`). It uses the
bundled `assets/animations` directory when none of those directories provides the file. An explicit
`animationDir` or `--animation-dir` selects a custom directory. Relative custom paths resolve beside
the configuration file. Custom directories must include every selected preset, including the
matching `cyan-scanner-{2,8}.LED` and `startup-ball-bounce-{2,8}.LED` assets for the chosen LED
count. Custom directories may override the bundled waiting variants with `cyan-roll-slow-{2,8}.LED`
and `cyan-scanner-slow-{2,8}.LED`.

The T3 unavailable and OpenClaw work cues use `yellow-idle-{2,8}.LED`, `orange-roll-{2,8}.LED`, and
`orange-roll-slow-{2,8}.LED`. Each uses the bundled program if the custom directory lacks the new
filename. Use the new names for custom overrides.

## Diagnostics and troubleshooting

Run these commands in a second terminal while Watchlight runs in the foreground or in tmux:

| Command                     | What it tells you                                                                                                                      |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `watchlight logs`           | The last 100 changes from this run, oldest first.                                                                                      |
| `watchlight status`         | The selected animation for each display, competing signals, requested brightness, accepted writes, source health, and power decisions. |
| `watchlight doctor`         | Which configuration files Watchlight selects, whether private permissions pass, and which configured displays and assets it can read.  |
| `watchlight check-recovery` | Whether the activity and power rules handle a simulated T3 outage and reconnect while OpenClaw stays active.                           |

`watchlight logs` reads the running worker's memory and exits. It includes source, display,
brightness, and power changes, plus accepted LED writes. Pings and identical power refreshes do not
add entries. Each worker starts with an empty history and discards it on exit.

Both `logs` and `status` use a read-only local connection. Use the same `XDG_CONFIG_HOME` and
`XDG_RUNTIME_DIR` as the controller. Watchlight stores the lock and private connection details under
`$XDG_RUNTIME_DIR/watchlight/`. If that base is unset or unusable, Watchlight warns and uses a
private directory in the system temporary location. Use the same `TMPDIR` if you rely on that
fallback. Log entries and status updates stay in memory.

When upgrading, stop the old controller before starting the new one. The new CLI can still query an
already-running older controller through its lock in the configuration directory. Use the new CLI
for controller commands after the upgrade.

`doctor` reads settings from disk, so supply the same start options to inspect a custom setup, for
example `watchlight doctor --config ./config.jsonc`. Device discovery and asset checks run when LED
output is enabled. The command can run alongside the controller without taking its lock, pairing
devices, starting sessions, writing LEDs, or sending power reports. The first failed check returns a
nonzero exit code.

`check-recovery` runs offline without configuration or hardware. It uses simulated elapsed time to
check the thirty-second deadline, the planned clear report, recovery during active work, and
recovery after a completion that happened offline. Each line shows the expected outcome after it
passes. A mismatch exits with an error.

By default, stdout shows activity changes as text. Use `watchlight --json` for the original JSON
Lines stream of intents, acknowledged power reports (including refreshes), and shutdown. UTC
timestamps help match intent and accepted writes to observations. Diagnostics go to standard error.
Tokens, connection URLs, titles, and conversation content are not logged. T3 shell responses can
contain conversation previews; the decoder discards unrelated fields, so read-only access is broader
than status-only access.

- **Pulsing yellow display:** inspect environment health diagnostics. Check credentials,
  reachability, and installed-version compatibility. Counts for unavailable environments are cached,
  not confirmed current activity.
- **Configuration permission error:** apply `chmod 600` to the private file containing tokens.
- **Device mismatch or missing assets:** check `sidepulse list --json`, `ledCount`, the
  mount/selector, and custom animation directory contents.
- **Controller lock:** one launcher is allowed per user's configuration directory, even with
  different `--config` paths. An active or ambiguous `controller.lock` blocks startup. Stale locks
  recover only when both recorded processes have exited. Inspect processes before manually removing
  an incomplete lock; PID reuse can conservatively block recovery.
- **Unexpected lights:** confirm Manual mode and one LED writer. A successful write acknowledgement
  does not prove sustained physical playback.

## Development and known limits

```sh
bun run check
```

This runs formatting, linting, TypeScript, and Markdown checks. There is no automated test suite.
Recorded validation includes direct runtime simulations and supervised hardware checks; see
[the handoff](docs/handoff.md) for evidence and limits.

Live checks covered local activity across sessions, concurrent completion, a parent awaiting native
subagents, basic remote activity, simultaneous local/remote work, power activation/release, and one
short closed-lid task on battery. That closed-lid check did not isolate Sidepulse as the only sleep
assertion or establish post-completion sleep.

Remaining gaps include live outage/recovery, mixed T3 versions, detached background work,
cross-environment delegation, remote-only power, longer/post-completion closed-lid checks, live
failure cleanup, and instrumented playback timing. The user visually accepted both displays'
animations, noting differences in brightness and color whose cause is unverified. An intermittent
early-darkness report remains unresolved; timestamped diagnostics were added for a recurrence.
Physical lid-event handling, service installation, and unattended deployment remain deferred.
Focus-light and provider-color features are proposals.

See the [architecture decision registry](docs/adr/README.md) for the reasons behind the
status-stream boundary, separate LED and power outputs, connection recovery, and other choices. It
distinguishes accepted decisions from proposals and links to the development evidence. The
[design](docs/design.md), [source evidence](docs/sources.md), and
[project documentation](docs/README.md) provide more context. When reporting an issue, include
relevant software versions, console diagnostics, and expected/observed behavior; remove credentials
and private connection details.

## License and attribution

This project is licensed under the [MIT License](LICENSE).

The bundled stock LED animations originate from
[Sidepulse](https://github.com/inteliwear/sidepulse), maintained by **Peter Kuhar**, and are
provided under its MIT license, copyright 2026 Peter Kuhar.
