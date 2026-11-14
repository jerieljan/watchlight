# sidepulse-t3code

Reads one T3 Code environment and controls a dedicated Sidepulse display and one aggregate sleep-prevention report. Built with TypeScript, Effect, and Bun. Keep the device in Manual mode and the existing Sidepulse service running.

## Configure once

Install dependencies with `bun install --frozen-lockfile`. Copy [config.example.jsonc](config.example.jsonc) to `~/.config/sidepulse-t3code/config.jsonc` (or `$XDG_CONFIG_HOME/sidepulse-t3code/config.jsonc`):

```sh
mkdir -p ~/.config/sidepulse-t3code
chmod 700 ~/.config/sidepulse-t3code
cp config.example.jsonc ~/.config/sidepulse-t3code/config.jsonc
chmod 600 ~/.config/sidepulse-t3code/config.jsonc
```

Edit the copied file with your server URL and token. Use a credential with only `orchestration:read`. You manage expiry and replacement; restart after editing. Files containing a token must exclude group/other access. Never put credentials in tracked files or command arguments.

Then run from this project:

```sh
bun run start
```

The example enables both live LEDs and sleep prevention. Without those settings, output is console-only. Defaults are `/Volumes/SidePulse`, eight LEDs, and this project's `assets/animations` directory. The bundled Sidepulse programs include their original MIT license.

Omit `duration` for continuous operation. Ctrl-C or SIGTERM stops it. This is a foreground launcher; it installs no service and changes no hooks or system settings.

## Overrides and short checks

Flags override environment variables, which override saved settings. `T3_URL` and `T3_TOKEN` remain supported. `--config <path>` selects another configuration file. Relative `animationDir` values resolve beside that file. Unknown keys and invalid values fail before outputs start.

- `--console-only` disables both live outputs, including saved settings.
- `--live-animations` and `--live-power` enable outputs independently.
- `--device <selector>`, `--led-count 2|8`, and `--animation-dir <directory>` override defaults. The connected device model must match the LED count.
- `--duration <seconds>` stops automatically (1–86400).
- `--url <origin>` selects the server. Remote origins require HTTPS; remote environments remain unvalidated.
- `--help` displays usage.

`--local-session` creates a temporary ten-minute local read-only credential through the installed `t3` CLI. It requires a duration of at most 300 seconds and cannot be combined with a saved or environment token. The CLI's local data directory must correspond to the server. The launcher revokes the credential on normal exit or controller failure. If the launcher is forcibly killed, the credential expires naturally; it is not saved for recovery.

## Startup, failure, and shutdown

One launcher is allowed per user's configuration directory, including with different `--config` paths. It records launcher and worker PIDs in `controller.lock`. An active or ambiguous lock blocks another launch. A stale lock is recovered only when both recorded processes have exited. Inspect running processes before manually removing an incomplete lock. Do not run other writers against this device or scope.

Before connecting, the launcher clears our power report and turns LEDs off for enabled live outputs. Failed startup cleanup prevents the controller from starting. It then restores current T3 state, suppressing historical completion flashes.

The launcher supervises a worker. Normal shutdown closes subscriptions, turns off LEDs, clears the report, and revokes temporary credentials. Worker failure triggers a second cleanup attempt by the launcher. Loss of the launcher closes IPC, asking the worker to stop and clean up. Sidepulse commands have a five-second forced termination limit; shutdown bounds the worker wait. A crash exits rather than restarting automatically; rerun the launcher after resolving the cause.

Cleanup is best effort. Simultaneous process loss, machine failure, or unavailable Sidepulse can prevent immediate cleanup. The next live launch reconciles enabled outputs. Reconnect an unplugged device before an off write. PID reuse can conservatively block stale-lock recovery. To release only our power claim manually:

```sh
sidepulse report --scope sidepulse-t3code --state clear
```

## Activity behavior

Working loops `cyan-roll`. Completion plays `lid-open` once, then resumes working or turns off. Pending input uses `amber-pulse`; errors use `ember-idle`; unknown/disconnected status uses `purple-idle`. Playback timing starts after a successful device write.

Power is independent of completion animations. Running/waiting work and background tasks retain the working request. Confirmed idle sends idle. Reports refresh every ten seconds. Unknown status retains the last request for up to thirty seconds, then clears our claim without declaring completion. Recovery republishes synchronized state. Authentication rejection stops the controller and runs cleanup; replace your credential and restart.

Output uses JSON lines for plans and acknowledged power reports. Diagnostics go to standard error. Titles, conversation content, tokens, and connection URLs are not logged. The client reads shell summaries, resumes streams, and suppresses historical/replayed and internal-child completion notifications.

## Validation and remaining work

`bun run check` runs formatting, linting, and TypeScript checks. There is no test suite; new test files require approval. `rig check` additionally requires a test script, so its scaffold check remains incompatible with that choice.

Earlier supervised hardware checks verified local cross-session activity, completion-to-off output, and power activation/release. Reliability changes were checked with console-only subprocesses and simulated Sidepulse commands: duplicate launch, worker SIGKILL, launcher SIGKILL followed by stale-lock recovery, timed exit, SIGTERM, configuration precedence and permissions, and cleanup delivery. They have not been validated against live hardware.

Closed-lid operation, real simultaneous-work checks, remote environments, physical lid animations, service installation, and unattended deployment remain deferred. Only one T3 environment is supported.

See [design](docs/design.md), [handoff](docs/handoff.md), and [source evidence](docs/sources.md).
