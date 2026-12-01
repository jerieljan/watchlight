# Keep activity history in memory

The foreground controller shows timestamped changes by default. The `--json` flag preserves the
existing JSON Lines records, including repeated power acknowledgements. The worker retains up to 100
short human-readable entries in either mode. Restarting clears the history.

`watchlight logs` and `watchlight status` query the worker on a loopback-only port. The launcher
lock directory holds the port, worker PID, and a per-run access token in a private file written once
at startup. Readers use the existing owner check and a bounded request. Snapshot updates, pings, log
entries, and reads require no disk writes. This replaces the periodic status-file refresh in
ADR-0016. A reader startup failure leaves foreground monitoring and output running.
