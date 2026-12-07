# Let the terminal restart a continuous controller

Use the existing launcher as the resume command. The launcher owns the lock and supervises the
worker. Once the worker starts, the launcher can advertise its absolute Bun executable and entry
point, controller arguments, and working directory. Send the record on terminal stderr and keep the
terminal token out of child processes. Re-register on continue, clear on Ctrl-C, and retain the
record when the terminal shuts down.

Limit reporting to continuous terminal sessions with reproducible arguments. Skip connection
overrides that could expose a URL or depend on temporary credentials. Include a digest of the
selected configuration paths, profile roots, and animation search directories. Check it before
taking the lock on restore. Let the normal configuration loader read current settings and the
observers rebuild current activity. A restore needs no saved activity or credential snapshot.

See [design](../design.md#terminal-resume), [handoff](../handoff.md#terminal-resume), and
[protocol notes](../sources.md#terminal-program-resume).
