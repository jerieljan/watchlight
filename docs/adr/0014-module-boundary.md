# Run T3 as a built-in source

Accepted 2026-11-30. T3 is the first source in the Watchlight hub. OpenClaw follows separately.

The module owns its configuration, authentication, subscriptions, recovery, and interpretation of T3
state. The launcher acquires credentials before starting the worker and revokes temporary sessions
on exit. The module exposes its current signals and separate power claim to the controller. Its
manifest declares stable signal IDs, default priorities, assets, and per-model durations for finite
playback. Idle contributes no display signal.

The hub selects the highest priority per display. An equal-priority incumbent keeps the display.
Signal IDs break an initial tie. Finite signals can wait up to their playback duration for a
display. An accepted write starts the full playback window on that device. Interrupted playback is
consumed. T3 retains its existing completion eligibility, cancellation, and local/remote rules.
Brightness, startup, and shutdown remain shared output concerns. The strongest power claim is
working. Uncertainty prevents an idle report when no source claims work. Display-only sources omit a
claim.

The general config enables built-ins through the optional modules array. T3 is enabled by default.
When enabled, T3 resolves the private file in this order:

1. The explicit serversFile path, relative to the general config or absolute.
2. The module file at modules/t3/servers.jsonc beside the general config.
3. The legacy sibling servers.jsonc if the module file is absent.

The selected file keeps the existing private format and permissions. Disabled T3 skips the private
file and credential acquisition. Users can retain existing installations and migrate at their own
pace.
