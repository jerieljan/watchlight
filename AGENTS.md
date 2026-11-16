# Working on sidepulse-t3code

## Current authorization

Read `docs/handoff.md` before continuing work or validating the project. Read `docs/design.md`
before changing behavior or architecture. Check `docs/adr/README.md` before changing timing, output,
recovery, or animation; do not restore a superseded choice without recording a new decision.

The user authorized the MVP, bounded local LED/power checks, removal of Sidepulse's harness hooks,
and integration of one T3 activity report with existing sleep prevention. Those hooks are now
removed; preserve unrelated hooks and settings. The device stays in Manual mode. The user has
authorized the initial repository commit, superseding the planning-stage no-commit restriction.
Preserve unrelated uncommitted work; make subsequent commits when requested. Service installation,
unattended deployment, and remote validation remain later steps. Revoke temporary validation
credentials and clear our power scope when checks finish.

## Scope

T3 Code owns task lifecycle. This project consumes its read-only environment status streams and
controls a dedicated Sidepulse display. Direct harness sessions, custom provider hooks, monitored
launchers, remote helper services, and transcript/database scraping are outside scope.

## Working conventions

- Keep exploration within this project and task-identified dependencies. Do not search home or
  Downloads for inputs.
- Write direct, focused sentences in plain language. Avoid tautological labels, tests, and UI
  components.
- Keep upstream evidence distinct from unverified assumptions and proposed defaults. Check
  installed-version compatibility before relying on upstream examples.
- New test files and test-only helpers require explicit user approval. Prefer existing checks and
  direct runtime validation once that phase is authorized.
- If TypeScript is selected, use Effect TS for backend work and Bun for package installation unless
  the project establishes another preference.
- If Python is selected, use uv and the uv-package-manager skill.
- Use Rex for development servers when available, then Herdr only when explicitly requested and
  available; otherwise launch normally.
- Keep credentials, pairing links, tokens, and machine-specific connection configuration out of
  tracked documentation.

## Verification and documentation

Inspect declared mise tasks before running `rig check`. The project now has a TypeScript check and a
console CLI; see `package.json` and `README.md`. There is no test suite. Use direct runtime checks
without adding test files unless separately authorized.

Keep scope and behavioral decisions in `docs/design.md`, source evidence in `docs/sources.md`, and
handoff status in `docs/handoff.md`. Update the handoff as work progresses rather than preserving
stale next steps.
