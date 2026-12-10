# Keep monitoring active across transient power-report failures

Accepted 2026-12-11. Live power reporting runs inside the 250 ms render loop through
`sidepulse report --json`. A brief Sidepulse daemon restart or socket hiccup should not stop LED
monitoring or crash the foreground controller.

When a periodic or state-change power report fails, log a single degraded warning, back off for five
seconds before retrying, and keep reading sources and driving LEDs. When a subsequent report
succeeds, clear the degraded state and log the accepted report.

On shutdown, clear the `sidepulse-t3code` power scope with two spaced 500 ms retries instead of
immediate back-to-back retries. If the final clear still fails, exit nonzero and instruct the
operator to run `watchlight recover`.

See [design](../design.md#sleep-prevention) and [handoff](../handoff.md).
