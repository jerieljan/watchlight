# sidepulse-t3code

Show [T3 Code](https://github.com/pingdotgg/t3code) activity on a dedicated [Sidepulse](https://github.com/inteliwear/sidepulse) display. Monitor local and remote T3 environments from one Mac, see when work needs attention or finishes, and keep the Mac awake while monitored work continues.

Built with TypeScript, Effect, and Bun. The controller reads T3's environment status streams and uses the installed Sidepulse CLI for LED output and one combined sleep-prevention report. Remote environments need no extra monitoring service. Work launched outside T3 is outside this project's scope.

**Experimental:** used successfully in a small macOS setup. T3's status interfaces can change between versions. Service installation and unattended operation are not validated.

## Requirements

- macOS for the tested hardware and sleep-prevention setup. Other operating systems have not been validated.
- [Bun](https://bun.sh/docs/installation). The project specifies Bun 1.3.1 in `package.json` and was validated with that version.
- A running T3 Code server for each environment, with a dedicated credential granting only `orchestration:read`. The recorded local server was `0.1.10-nightly.20261114.4682`, using orchestration protocol 2; the CLI was `0.1.10-nightly.20261112.4564`. These are tested versions, not a supported version range.
- For live output, the [Sidepulse CLI and service](https://github.com/inteliwear/sidepulse), plus a connected SidePulse Pro (eight LEDs) or Dot (two LEDs). The inspected CLI was `0.2.4.dev39+g20ca7fdd6`. Physical checks used the Pro; Dot programs have not been physically verified.

Check that `bun`, `t3`, and `sidepulse` are available in the terminal where you will run the controller. Console-only operation with a saved token does not need the Sidepulse CLI or hardware. The `t3` CLI is needed to issue credentials or use temporary local sessions.

## Set up

Clone or download this repository, open its directory, and install the locked dependencies:

```sh
bun install --frozen-lockfile
```

Copy the example configuration outside the repository:

```sh
mkdir -p ~/.config/sidepulse-t3code
chmod 700 ~/.config/sidepulse-t3code
cp config.example.jsonc ~/.config/sidepulse-t3code/config.jsonc
chmod 600 ~/.config/sidepulse-t3code/config.jsonc
```

If you use `XDG_CONFIG_HOME`, place it at `$XDG_CONFIG_HOME/sidepulse-t3code/config.jsonc` instead. JSONC accepts comments and trailing commas.

On each machine running T3, issue a dedicated read-only bearer credential using its CLI:

```sh
t3 auth session issue --scope orchestration:read --label sidepulse-t3code --ttl 30d --token-only
```

Check `t3 auth session issue --help` against your installed version. Paste the output into the corresponding environment's `token` in your private configuration. A short-lived pairing token from `t3 pair` is a different credential and cannot be used here directly. You manage expiry and replacement; restart the controller after editing credentials. Never put real credentials in tracked files or command arguments.

For each entry in `environments`, set:

- `id`: a unique name of 1–64 letters, digits, underscores, or hyphens, starting with a letter or digit.
- `url`: the T3 server origin. HTTP is accepted only on loopback; remote origins require HTTPS. Include no path beyond `/`, query, or embedded credentials.
- `token`: the server-specific bearer credential with only `orchestration:read`.
- `local`: `true` when work executes on the Mac running this controller. Omitted or `false` means remote, regardless of the entry's name or URL.

See [config.example.jsonc](config.example.jsonc) for local and remote entries. Configure each server once. Duplicate IDs and normalized origins are rejected, but different aliases for the same server cannot be detected. Token-bearing files must exclude group/other access; use permissions `600`.

### Check the connection first

The example enables live LEDs and power reporting. Override both for the first run:

```sh
bun run start --console-only --duration 30
```

This connects to T3 and prints JSON lines without writing LEDs or sending power reports. Look for synchronized environment summaries and activity changes as T3 work starts or finishes. Only one controller can run at a time, including console-only checks; stop an existing controller before starting another.

### Enable hardware output

Use Sidepulse's controls to put the dedicated device in **Manual** display mode. Keep its service running. For sleep prevention, select its activity-based (`agents`) sleep policy and complete any helper setup required by Sidepulse. Its battery and platform safeguards still apply.

Ensure other integrations are not writing to this dedicated display or publishing duplicate activity. Follow Sidepulse's setup guidance to remove competing hooks where needed; this controller does not change hooks or system settings. Manual display mode also disables Sidepulse's automatic physical-lid animations for the device.

Inspect connected devices with:

```sh
sidepulse list --json
```

Set `device` to the returned device selector and `ledCount` to `8` for Pro or `2` for Dot. Defaults are `/Volumes/SidePulse` and eight LEDs. Then run:

```sh
bun run start
```

Omit `duration` for continuous foreground operation. Ctrl-C or SIGTERM stops the controller and attempts cleanup. It installs no service and does not restart automatically after failure.

## What the lights mean

| Activity | Display |
| --- | --- |
| Local work only | Cyan rolling animation |
| Any remote work, including alongside local work | Cyan scanner sweeping back and forth |
| Pending input or approval | Amber pulse |
| Error | Ember animation |
| Unavailable or unrecognized status | Purple idle animation |
| Successful completion | Cyan/purple outward fill, purple hold, then fade |
| Confirmed idle after completion | Off |

Unknown status takes priority and suppresses completion flashes. Pending input and errors also take priority over completion and working animations. Idle remote servers do not select the scanner. Background work follows the same locality rule.

If one task completes while another continues, the completion animation plays once, then the controller recomputes whether to resume rolling or scanning. Final completion ends off. New work can interrupt final completion. Historical and replayed completions are suppressed after startup/reconnect; internal child completions are suppressed while their activity still counts.

Live animation startup plays purple/orange Ball Bounce once for about 4.72 seconds, clears the LEDs, then begins monitoring. Reconnects do not replay it. These playback windows are derived from program durations, not hardware timing measurements.

## Sleep prevention and recovery

Power intent is separate from the animation. Running/waiting work or background tasks in any synchronized environment retain the working request, even if another environment is unavailable or a completion animation is playing. Healthy long-running tasks have no fixed time limit.

An uncertain environment retains its last confirmed working contribution for thirty seconds. Retries do not extend that allowance. After expiry, the controller clears its power claim if no other environment confirms work. It sends idle only when every environment confirms recognized idle state. Reports refresh every ten seconds.

Each environment reconnects independently. Transient retry delays grow with random variation to a ten-second ceiling, yielding 5–10 seconds between attempts during prolonged outages, plus request/synchronization time. Interface/address changes and likely wake events trigger recovery checks. Heartbeats run every five seconds; route/DNS-only changes may rely on normal heartbeat recovery. Authentication rejection or incompatible protocol leaves that environment unavailable until you fix the cause and restart.

Before connecting, the launcher clears enabled live outputs. Failed startup cleanup prevents startup. A supervising launcher and worker attempt cleanup after signals or single-process failure. Cleanup remains best effort: simultaneous process loss, machine failure, or an unavailable device/service can leave stale output. Sidepulse has no general expiry for a stale working report. The next live launch reconciles enabled outputs.

To release only this controller's power claim manually after stopping it:

```sh
sidepulse report --scope sidepulse-t3code --state clear
```

A cleared claim does not override other applications' sleep requests or prove that the Mac has slept.

## Configuration and command options

Flags override environment variables, which override saved settings. Restart after changing configuration; there is no hot reload. Unknown keys and invalid values fail before outputs start.

| Option | Purpose |
| --- | --- |
| `--config <path>` | Use another configuration file |
| `--console-only` | Disable both live outputs, including saved settings |
| `--live-animations` | Enable LEDs |
| `--live-power` | Enable the combined power report |
| `--device <selector>` | Select the connected device |
| `--led-count 2\|8` | Match the device's LED count |
| `--animation-dir <directory>` | Load another animation directory |
| `--duration <seconds>` | Stop automatically after 1–86400 seconds |
| `--url <origin>` | Override one configured environment's origin |
| `--local-session` | Issue a temporary local credential; requires duration at most 300 seconds |
| `--help` | Display CLI usage |

`T3_URL`, `T3_TOKEN`, `--url`, and `--local-session` apply only when exactly one environment is configured. Ambiguous multi-environment connection overrides are rejected. Output and duration options apply to the whole controller.

The legacy top-level `url`, `token`, `localSession`, and `local` format remains supported as one environment named `local`. That name alone does not establish locality. Use either that format or `environments`, not both. When migrating an existing local configuration, add `"local": true` before restarting to retain rolling output.

An entry can use `localSession: true` instead of a saved token. At most one entry may do so; it requires loopback and a duration of at most 300 seconds. The local CLI data directory must correspond to the server. The launcher revokes its temporary ten-minute credential on normal exit or controller failure; forcible launcher loss leaves it to expire naturally.

Animations default to this repository's `assets/animations` directory. Relative custom directory paths resolve beside the configuration file. Custom directories must include every selected preset, including the matching `cyan-scanner-{2,8}.LED` and `startup-ball-bounce-{2,8}.LED` assets for the chosen LED count.

## Diagnostics and troubleshooting

Output uses JSON lines for combined plans, environment health/activity counts, and acknowledged power reports. UTC timestamps help match intent and accepted writes to observations. Diagnostics go to standard error. Tokens, connection URLs, titles, and conversation content are not logged. T3 shell responses can contain conversation previews; the decoder discards unrelated fields, so read-only access is broader than status-only access.

- **Purple display:** inspect environment health diagnostics. Check credentials, reachability, and installed-version compatibility. Counts for unavailable environments are cached, not confirmed current activity.
- **Configuration permission error:** apply `chmod 600` to the private file containing tokens.
- **Device mismatch or missing assets:** check `sidepulse list --json`, `ledCount`, the mount/selector, and custom animation directory contents.
- **Controller lock:** one launcher is allowed per user's configuration directory, even with different `--config` paths. An active or ambiguous `controller.lock` blocks startup. Stale locks recover only when both recorded processes have exited. Inspect processes before manually removing an incomplete lock; PID reuse can conservatively block recovery.
- **Unexpected lights:** confirm Manual mode and one LED writer. A successful write acknowledgement does not prove sustained physical playback.

## Development and known limits

```sh
bun run check
```

This runs formatting, linting, and TypeScript checks. There is no automated test suite. Recorded validation includes direct runtime simulations and supervised hardware checks; see [the handoff](docs/handoff.md) for evidence and limits.

Live checks covered local activity across sessions, concurrent completion, a parent awaiting native subagents, basic remote activity, simultaneous local/remote work, power activation/release, and one short closed-lid task on battery. That closed-lid check did not isolate Sidepulse as the only sleep assertion or establish post-completion sleep.

Remaining gaps include live outage/recovery, mixed T3 versions, detached background work, cross-environment delegation, remote-only power, longer/post-completion closed-lid checks, live failure cleanup, and physical verification of the newest startup/scanner and two-LED programs. An intermittent early-darkness report remains unresolved; timestamped diagnostics were added for a recurrence. Physical lid-event handling, service installation, and unattended deployment remain deferred. Focus-light and provider-color features are proposals.

See the [architecture decision registry](docs/adr/README.md) for the reasons behind the status-stream boundary, separate LED and power outputs, connection recovery, and other choices. It distinguishes accepted decisions from proposals and links to the development evidence. The [design](docs/design.md), [source evidence](docs/sources.md), and [project documentation](docs/README.md) provide more context. When reporting an issue, include relevant software versions, console diagnostics, and expected/observed behavior; remove credentials and private connection details.

## License and attribution

This project is licensed under the [MIT License](LICENSE), using the [Choose a License MIT template](https://choosealicense.com/licenses/mit/).

The bundled stock LED animations originate from [Sidepulse](https://github.com/inteliwear/sidepulse), maintained by **Peter Kuhar**, and are provided under its MIT license, copyright 2026 Peter Kuhar. Thank you to Peter and the Sidepulse project for the animations and device tooling. The upstream notice is preserved in [assets/animations/LICENSE](assets/animations/LICENSE). This repository also includes modified completion programs and project-specific scanner and startup programs; the project license applies to its original additions while the upstream notice remains intact.
