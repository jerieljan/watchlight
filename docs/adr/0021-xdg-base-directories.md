# Use XDG base directories

Keep user and system configuration in the XDG config search path. Use the first readable file and
report invalid settings from that file. Keep private T3 settings in the user config directory when
using system defaults. Explicit paths still take precedence and resolve as before.

Search the XDG data directories in order for each animation, then use the bundled copy. Preserve the
requirements for an explicit custom animation directory.

Keep each OpenClaw profile's generated key and token in the user's XDG state directory, with
separate identities for observation and approval access. Import old pairing files once per identity
and keep the originals for rollback. Install the copied files together so an interrupted import can
be retried. Existing state takes precedence, including after a saved token is cleared.

Keep the controller lock, process IDs, and status reader details in the XDG runtime directory. Use a
private directory in the system temporary location with a warning when the session runtime directory
is unavailable. Scope the lock to the user config directory, including when the launcher uses
`--config`. Status and logs skip confirmed stale locks in the old location. The CLI can read a
running older controller's files and refuses to start or clear power while that controller owns the
old lock. Stop the old controller before upgrading and use the same CLI version for further
controller operations.

See [design](../design.md#xdg-base-directories), [handoff](../handoff.md#xdg-base-directories), and
the [specification notes](../sources.md#xdg-base-directory-specification).
