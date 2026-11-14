# sidepulse-t3code

A utility that reads a T3 Code environment, previews Sidepulse actions, and supports supervised live LED and sleep-prevention checks. Built with TypeScript, Effect, and Bun.

By default it prints plans only. Explicit, bounded live modes can write LEDs on a device set to Manual and send one activity report for sleep prevention. The CLI does not change settings or install services.

## Run

Install dependencies with `bun install --frozen-lockfile`. Set `T3_URL` to your server origin outside tracked files, then run:

```sh
bun run start --local-session --duration 30
```

`--local-session` explicitly creates an `orchestration:read` bearer session through the installed `t3` CLI. It is limited to loopback servers, expires after ten minutes, and is revoked on normal exit, SIGINT, or SIGTERM. It uses the CLI's configured local data directory; the target server must accept that credential. No tokens are written to the project or logged. There is no automatic renewal yet.

Alternatively, supply an existing read-only credential through `T3_TOKEN` and omit `--local-session`. Externally supplied credentials remain yours to manage. The client rejects credentials whose effective permissions include anything beyond `orchestration:read`.

Options:

- `--url <origin>` overrides `T3_URL`. Remote origins require HTTPS; remote environments have not been validated.
- `--led-count 2|8` selects stock animation filenames and completion timing. The preview defaults to eight LEDs; this does not detect your hardware.
- `--duration <seconds>` stops automatically. Without it, press Ctrl-C to stop.
- `--help` shows usage.

Avoid putting credentials in command arguments or tracked files. Local `.env` files are ignored by Git but are not a secure credential store.

## Animation-only check

With the dedicated device already in Manual mode, set machine-specific values outside tracked files and run:

```sh
bun run start --local-session --live-animations \
  --device "$SIDEPULSE_DEVICE" --animation-dir "$SIDEPULSE_ANIMATIONS" \
  --led-count 8 --duration 20
```

`SIDEPULSE_DEVICE` must exactly match a connected device selector from `sidepulse list`. `SIDEPULSE_ANIMATIONS` points to the installed stock animation directory. LED count must match the supported Pro/Dot model. All device options and a duration of at most 300 seconds are required. The check uses only `sidepulse list` and `sidepulse write`; hooks and sleep prevention remain untouched. Console power reports remain plans (`powerReportSent: false`).

Writes are serialized and unchanged animations are skipped. Completion playback time is counted again after the write succeeds. Exit attempts an immediate-off write and revokes any temporary T3 credential. A forced process kill or device failure can still prevent cleanup; this mode is for supervised checks, not unattended use.

## Sleep-prevention check

With Sidepulse's sleep policy set to follow activity, add `--live-power` to the animation command, or run a power-only check:

```sh
bun run start --local-session --live-power --duration 30
```

The client sends only `working`/`idle` under the stable `sidepulse-t3code` scope. It refreshes the report every ten seconds and clears it on exit. Completion animations do not interrupt a working power request. If T3 state becomes unconfirmed, the request is held for at most thirty seconds before being cleared; that is not a claim that work completed. Successful delivery appears as a separate `power-report` JSON record. Intent records remain plans, even when live modes are enabled.

Run only one live power publisher at a time. Live power checks require a duration no longer than 300 seconds. SIGKILL or a crash can bypass cleanup and leave a stale report; if needed, clear only our scope with `sidepulse report --scope sidepulse-t3code --state clear`. This is not an unattended service.

On the validation machine, the user-authorized migration removed Sidepulse's harness hooks while preserving unrelated hooks, kept the device in Manual mode, and retained the existing activity-based sleep policy and service. Local live validation confirmed that a T3 working report activates Sidepulse sleep prevention and cleanup releases it. Physical closed-lid behavior has not been tested.

## Output and behavior

Standard output contains JSON lines with connection health, active-thread count, an animation filename, a planned write command, and a minimal power report. The command includes a device placeholder and is not executed. Diagnostics go to standard error. Thread titles, conversation text, tokens, and connection URLs are not logged.

- Working: loop `cyan-roll` and request `working` power state.
- Successful completion: play `lid-open` once, then resume working or turn off. Other active work keeps the power request active throughout the flash.
- Pending input: `amber-pulse`. Waiting runs and background work retain power intent in this MVP.
- Unsettled failure: `ember-idle`; settled/archived failures do not hold the error display.
- Disconnection or unknown status: `purple-idle`, retaining the last confirmed power intent. Before initial synchronization, the power report is absent.
- Shutdown: print an off/clear cleanup plan. Nothing is sent to Sidepulse.

The client uses one shell subscription, handles sequence resume and fresh-snapshot requests, acknowledges stream chunks, and checks heartbeats. Historical completions are suppressed during synchronization. Repository-metadata enrichment does not clear thread state. Subagent/delegated-thread completions do not produce independent flashes; their active work still counts.

## Validation and limits

Run `bun run check` for formatting, linting, and strict TypeScript checking. All three pass. `rig check` invokes this through the declared mise task but currently fails its separate requirement for a `test` script. No test suite, test files, or placeholder test script have been created; new test files require user approval.

The MVP has connected to the local server and observed synchronized activity. In-memory runtime assertions exercised animation timing, concurrent completion, cancellation, pending input, background work, replay handling, reconnect requests, and scope checks. A live SIGTERM check confirmed cleanup and temporary-credential revocation. These do not establish live completion semantics, remote compatibility, hardware timing, or closed-lid behavior.

Only one environment is configured per process. Multiple-environment aggregation, secure long-lived credentials, physical lid events, and crash recovery remain future work. Device selection is explicit, with a connected-device check. Do not pipe the printed power plans into a report runner: use the bounded `--live-power` adapter, which applies its own outage-release policy.

## Project context

- [Design](docs/design.md): accepted behavior and output ownership.
- [Handoff](docs/handoff.md): current implementation and remaining validation.
- [Sources](docs/sources.md): installed-interface evidence and compatibility limits.
