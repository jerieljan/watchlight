# sidepulse-t3code

Reads explicitly configured T3 Code environments and controls a dedicated Sidepulse display and one aggregate sleep-prevention report. Built with TypeScript, Effect, and Bun. Keep the device in Manual mode and the existing Sidepulse service running.

## Configure once

Install dependencies with `bun install --frozen-lockfile`. Copy [config.example.jsonc](config.example.jsonc) to `~/.config/sidepulse-t3code/config.jsonc` (or `$XDG_CONFIG_HOME/sidepulse-t3code/config.jsonc`):

```sh
mkdir -p ~/.config/sidepulse-t3code
chmod 700 ~/.config/sidepulse-t3code
cp config.example.jsonc ~/.config/sidepulse-t3code/config.jsonc
chmod 600 ~/.config/sidepulse-t3code/config.jsonc
```

Edit the copied file's `environments` array with a unique ID, server URL, and server-specific token for each environment. IDs accept 1–64 letters, digits, underscores, or hyphens and must begin with a letter or digit. Use credentials with only `orchestration:read`. You manage expiry and replacement; restart after editing. Files containing a token, including inside an environment entry, must exclude group/other access. Never put credentials in tracked files or command arguments.

Tag every server that runs on this Mac with `"local": true` inside its environment entry. Omitted `local` or `"local": false` means remote. The flag must be a boolean; locality is never inferred from the ID, URL, or credential type. **When updating an existing config, add `"local": true` to your local entries before restarting** to retain their rolling animation.

The previous top-level `url`, `token`, and `localSession` settings remain supported as one environment named `local`; that format also accepts top-level `"local": true`. The name alone does not mark it local. Use either that format or `environments`. Duplicate IDs and normalized server origins are rejected. Different aliases for the same server cannot be detected; configure each server once.

Then run from this project:

```sh
bun run start
```

The example enables both live LEDs and sleep prevention. Without those settings, output is console-only. Defaults are `/Volumes/SidePulse`, eight LEDs, and this project's `assets/animations` directory. The bundled Sidepulse programs include their original MIT license. A custom `animationDir` must also include `cyan-scanner-2.LED` or `cyan-scanner-8.LED` for the selected LED count; copy the matching new asset from this project's bundle when updating an existing custom directory.

Omit `duration` for continuous operation. Ctrl-C or SIGTERM stops it. This is a foreground launcher; it installs no service and changes no hooks or system settings.

## Overrides and short checks

Flags override environment variables, which override saved settings. `T3_URL`, `T3_TOKEN`, `--url`, and `--local-session` apply when exactly one environment is configured; connection overrides are rejected for multiple environments. Output and duration overrides apply to the whole controller. `--config <path>` selects another configuration file. Relative `animationDir` values resolve beside that file. Unknown keys and invalid values fail before outputs start.

- `--console-only` disables both live outputs, including saved settings.
- `--live-animations` and `--live-power` enable outputs independently.
- `--device <selector>`, `--led-count 2|8`, and `--animation-dir <directory>` override defaults. The connected device model must match the LED count.
- `--duration <seconds>` stops automatically (1–86400).
- `--url <origin>` selects the server for a single-environment configuration. Remote origins require HTTPS.
- `--help` displays usage.

`--local-session` creates a temporary ten-minute local read-only credential through the installed `t3` CLI. An environment entry can also set `localSession: true`; at most one entry may do so. It requires a duration of at most 300 seconds and cannot be combined with a token for that entry. The CLI's local data directory must correspond to the server. The launcher revokes the credential on normal exit or controller failure. If the launcher is forcibly killed, the credential expires naturally; it is not saved for recovery.

## Startup, failure, and shutdown

One launcher is allowed per user's configuration directory, including with different `--config` paths. It records launcher and worker PIDs in `controller.lock`. An active or ambiguous lock blocks another launch. A stale lock is recovered only when both recorded processes have exited. Inspect running processes before manually removing an incomplete lock. Do not run other writers against this device or scope.

Before connecting, the launcher clears our power report and turns LEDs off for enabled live outputs. Failed startup cleanup prevents the controller from starting. It then restores current T3 state, suppressing historical completion flashes.

The launcher supervises a worker. Normal shutdown closes subscriptions, turns off LEDs, clears the report, and revokes temporary credentials. Worker failure triggers a second cleanup attempt by the launcher. Loss of the launcher closes IPC, asking the worker to stop and clean up. Sidepulse commands have a five-second forced termination limit; shutdown bounds the worker wait. A crash exits rather than restarting automatically; rerun the launcher after resolving the cause.

Cleanup is best effort. Simultaneous process loss, machine failure, or unavailable Sidepulse can prevent immediate cleanup. The next live launch reconciles enabled outputs. Reconnect an unplugged device before an off write. PID reuse can conservatively block stale-lock recovery. To release only our power claim manually:

```sh
sidepulse report --scope sidepulse-t3code --state clear
```

## Activity behavior

Local-only work loops `cyan-roll`. Any busy remote environment selects `cyan-scanner`, a cyan KITT-style back-and-forth sweep, even while local work also runs. Idle remote environments do not affect the working animation. Background work uses the same locality rule. The two-LED version alternates cyan pulses between its LEDs. Both versions repeat on the device without host frame updates.

Completion plays `lid-open` once, then recomputes whether to resume rolling, scanning, or off. Pending input uses `amber-pulse`; errors use `ember-idle`; unknown/disconnected status uses `purple-idle`. These states and completion retain priority over either working animation. Playback timing starts after a successful device write. The locality flag changes only the working animation; power and reconnect policies remain the same.

Each environment has an independent subscription, sequence cursor, synchronization state, and reconnect backoff. One environment's authentication rejection or incompatible protocol leaves it unavailable while others continue; fix that environment's credentials or compatibility and restart. Diagnostics identify the configured environment ID. An unavailable environment makes the display purple and suppresses completion flashes until all streams confirm current state. Otherwise attention, errors, and completion are evaluated across all environments with one shared completion deadline. Internal delegated/subagent completions remain suppressed; their active work still counts.

Transient reconnect delays grow with random variation to a ten-second ceiling (5–10 seconds between attempts during prolonged outages). Thirty seconds of synchronized connectivity resets the delay. One shared five-second check detects interface/address changes and execution gaps longer than fifteen seconds, then wakes pending retries or probes connected sockets. A connected socket is retained if any decoded frame arrives within fifteen seconds; otherwise it reconnects. This samples interface metadata and elapsed time rather than native wake events, so route/DNS-only changes may rely on normal heartbeat recovery. Heartbeats remain every five seconds. Window focus does not control subscriptions.

Power is independent of display health and completion animations. Any synchronized environment reporting running/waiting work or background tasks retains the working request, even for hours and even if another server is unavailable. An uncertain environment retains its last confirmed working request for thirty seconds. Reconnect attempts do not restart that allowance. After it expires, that environment no longer holds power; if no other environment contributes working, clear our claim without declaring idle or completion. Only synchronized, recognized idle state across every environment sends idle. Initial synchronization never assumes idle. Reports refresh every ten seconds, including during the outage allowance. Recovery republishes synchronized state. Staleness follows connection/synchronization/heartbeat failures rather than time since a task last changed.

Output uses JSON lines for combined plans, per-environment health/activity summaries, and acknowledged power reports. Intent, shutdown, and power records include UTC timestamps; accepted LED writes also include UTC timestamps for matching observations to commands. Counts in an unavailable environment reflect its last cache, not confirmed current activity. Diagnostics go to standard error. Titles, conversation content, tokens, and connection URLs are not logged. The client reads shell summaries, resumes streams, and suppresses historical/replayed and internal-child completion notifications.

## Validation and remaining work

`bun run check` runs formatting, linting, and TypeScript checks. There is no test suite; new test files require approval. `rig check` additionally requires a test script, so its scaffold check remains incompatible with that choice.

Earlier supervised hardware checks verified local cross-session activity, completion-to-off output, and power activation/release. Reliability changes were checked with console-only subprocesses and simulated Sidepulse commands: duplicate launch, worker SIGKILL, launcher SIGKILL followed by stale-lock recovery, timed exit, SIGTERM, configuration precedence and permissions, and cleanup delivery. The saved-configuration launcher subsequently drove live LEDs and power reports during a successful 60-second closed-lid task on battery. The user observed working and completion output and heard T3's notification before reopening the lid. Logs confirmed final idle/off delivery. Live failure cleanup and post-completion closed-lid sleep remain unverified; see [the handoff](docs/handoff.md) for evidence and limits.

Live checks also confirmed three concurrent top-level threads: partial completions resumed rolling while power stayed working; the final completion sent idle and off. A parent awaiting three native subagents produced one parent completion without separate child flashes. Multi-environment support is implemented; direct runtime checks cover combined completion/power, separate outage deadlines, configuration compatibility, and simulated multi-server streams with authentication/protocol failures and reconnect. Live simultaneous local/remote work confirmed remote completion returning to local rolling while power stayed working; the user confirmed the physical partial/final completion behavior. The user also reported a successful remote parent with three overlapping native subagents. Cross-environment delegation is deferred while Labs Linked environments remains disabled. Remote-only power, live outage/recovery, mixed installed versions, detached background tasks, longer/post-completion closed-lid checks, physical lid animations, service installation, and unattended deployment remain unvalidated or deferred.

See [design](docs/design.md), [handoff](docs/handoff.md), and [source evidence](docs/sources.md).

With live animations enabled, each utility start plays the purple/orange Ball Bounce once for about
4.72 seconds, clears the LEDs, and then begins normal activity monitoring. This
provides a visible startup check and clears the previous display. Reconnects do
not replay it. Custom animation directories need `startup-ball-bounce-2.LED` and
`startup-ball-bounce-8.LED` for their supported LED counts.
