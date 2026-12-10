#!/usr/bin/env bun
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { options } from "./config";
import { type ResolvedOptions, resolveDisplays } from "./devices";
import { ControllerError, reportExitFailure } from "./errors";
import { cleanup, lockController } from "./lifecycle";
import { prepareT3 } from "./modules/t3/credentials";
import { canResume, resumeProfile, terminalResume } from "./program-resume";

const resumeToken = process.env.OSC7577_TOKEN;
delete process.env.OSC7577_TOKEN;
const args = process.argv.slice(2);
const restoring = args[0] === "--resume-profile";
const expectedProfile = restoring ? args.splice(0, 2)[1] : undefined;
let resume: ReturnType<typeof terminalResume>;
if (args.includes("--help")) {
  console.log(`Usage: watchlight [--config path] [options]
       watchlight logs            Show recent changes from this controller run
       watchlight status          Show the running controller's display and power decisions
       watchlight doctor [options] Check configuration, devices and assets without writing outputs
       watchlight check-recovery  Simulate a T3 outage and reconnect with OpenClaw active
       watchlight recover         Clear Watchlight's power scope while the controller is stopped
Reads watchlight/config.jsonc from the XDG user and system config directories.
Built-in modules: t3 (default) and openclaw (opt-in).
T3 reads modules/t3/servers.jsonc or the existing sibling servers.jsonc.
Optional serversFile overrides the private path, relative to the config.
The private file contains environments: [{ id, url, token, local: true }].
Keep serversFile permissions 600. Inline connection settings are rejected.
Omit local (or set false) for remote streams, which use the cyan scanner.
Flags override environment variables, which override saved configuration.
--url <origin>          T3_URL also supported (single environment only)
--local-session         Temporary local credential; requires duration <= 300
--duration <seconds>    Stop automatically; otherwise Ctrl-C to stop
--live-animations       Write LEDs (automatic selection prefers Pro, then Dot)
--live-power            Send our aggregate sleep-prevention signal
--json                  Print the controller's original JSON Lines stream
--console-only          Disable both live outputs, including saved settings
--device <selector> --led-count 2|8 --animation-dir <directory>
Configure devices: ["<selector>", "<selector>"] to drive both displays.
LED count is inferred. --device overrides saved selection with one device.
Configure brightness: 0–100 percent; optional brightnessSchedule entries
use { at: "HH:MM", brightness: 5 } in this Mac's local time. Restart to reload.
Credentials: saved token or T3_TOKEN. You manage renewal. Bundled animations
are used by default. No service is installed and no settings are changed.`);
} else {
  // Install signal handlers before configuration, credentials, or device startup.
  // Keep them active during shutdown so repeat signals do not abort cleanup.
  let stopping = false;
  let receivedTerminalSignal = false;
  let finishStop: (() => void) | undefined;
  const onSignal = (signal: NodeJS.Signals) => {
    if (stopping) return;
    stopping = true;
    receivedTerminalSignal = true;
    if (signal === "SIGINT") resume?.clear();
    finishStop?.();
  };
  const onSigint = () => onSignal("SIGINT");
  const onSighup = () => onSignal("SIGHUP");
  const onSigterm = () => onSignal("SIGTERM");
  process.on("SIGINT", onSigint);
  process.on("SIGHUP", onSighup);
  process.on("SIGTERM", onSigterm);

  const stop = Effect.callback<void>((finish) => {
    finishStop = () => finish(Effect.void);
    if (stopping) {
      finishStop();
      return;
    }
    return Effect.sync(() => {
      finishStop = undefined;
    });
  });

  let cleanupFailed = false;
  const launch = Effect.scoped(
    Effect.gen(function* () {
      const files: string[] = [];
      const parsed = yield* Effect.try({
        try: () => options(args, (file) => files.push(file)),
        catch: (e) =>
          e instanceof Error
            ? e
            : new ControllerError({ message: "Invalid configuration" }),
      });
      const eligible = canResume(args, parsed.duration);
      const profile = resumeProfile(files);
      if (restoring && (!eligible || expectedProfile !== profile))
        return yield* Effect.fail(
          new ControllerError({
            message: "Resume configuration changed. Start Watchlight manually.",
          }),
        );
      const lock = yield* Effect.acquireRelease(
        Effect.try({
          try: lockController,
          catch: (e) =>
            e instanceof Error
              ? e
              : new ControllerError({ message: "Cannot lock controller" }),
        }),
        (lock) => Effect.sync(lock.release),
      );
      const config: ResolvedOptions = { ...parsed, displays: [] };
      config.displays = yield* resolveDisplays(parsed);
      // Reconcile a stale claim before attempting authentication or synchronization.
      yield* cleanup(config).pipe(
        Effect.mapError(
          () =>
            new ControllerError({
              message: "Startup cleanup failed; controller was not started",
            }),
        ),
      );
      let workerStarted = false;
      let workerExitedCleanly = false;
      yield* Effect.addFinalizer(() =>
        !workerStarted || workerExitedCleanly
          ? Effect.void
          : cleanup(config).pipe(
              Effect.catch(() =>
                Effect.sync(() => {
                  cleanupFailed = true;
                }),
              ),
            ),
      );
      const modules = config.modules.t3
        ? { ...config.modules, t3: yield* prepareT3(config.modules.t3) }
        : config.modules;
      const child = yield* Effect.acquireRelease(
        Effect.try({
          try: () => {
            const child = Bun.spawn(
              [
                process.execPath,
                fileURLToPath(new URL("./worker.ts", import.meta.url)),
              ],
              {
                stdin: "ignore",
                stdout: "inherit",
                stderr: "inherit",
                ipc: () => {},
              },
            );
            try {
              lock.update(child.pid);
              child.send({
                config: { ...config, modules },
                lockDirectory: lock.lockDirectory,
              });
              workerStarted = true;
            } catch {
              child.kill("SIGKILL");
              throw new ControllerError({
                message: "Cannot start controller worker",
              });
            }
            return child;
          },
          catch: () =>
            new ControllerError({ message: "Cannot start controller worker" }),
        }),
        (child) =>
          Effect.promise(async () => {
            let grace: ReturnType<typeof setTimeout> | undefined;
            let kill: ReturnType<typeof setTimeout> | undefined;
            try {
              if (child.exitCode === null) {
                if (receivedTerminalSignal) {
                  // Allow a worker receiving a process-group signal to exit cleanly
                  // before forwarding SIGTERM.
                  grace = setTimeout(() => {
                    if (child.exitCode === null) child.kill("SIGTERM");
                  }, 500);
                } else {
                  child.kill("SIGTERM");
                }
                kill = setTimeout(() => {
                  if (child.exitCode === null) child.kill("SIGKILL");
                }, 40_000);
              }
              const code = await child.exited;
              if (code === 0) workerExitedCleanly = true;
            } finally {
              if (grace) clearTimeout(grace);
              if (kill) clearTimeout(kill);
            }
          }),
      );
      if (eligible) {
        resume = terminalResume(resumeToken, [
          process.execPath,
          fileURLToPath(new URL("./main.ts", import.meta.url)),
          "--resume-profile",
          profile,
          ...args,
        ]);
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            resume?.close();
            resume = undefined;
          }),
        );
      }
      const code = yield* Effect.promise(() => child.exited);
      if (code === 0) {
        workerExitedCleanly = true;
      } else {
        return yield* Effect.fail(
          new ControllerError({
            message:
              "Controller stopped unexpectedly; recovery cleanup was attempted",
          }),
        );
      }
    }),
  );
  const name = args[0];
  const program =
    name && !name.startsWith("-")
      ? (await import("./commands")).command(name, args.slice(1))
      : launch;
  try {
    const result = await Effect.runPromiseExit(Effect.raceFirst(stop, program));
    if (reportExitFailure(result) || cleanupFailed) process.exitCode = 1;
  } finally {
    process.off("SIGINT", onSigint);
    process.off("SIGHUP", onSighup);
    process.off("SIGTERM", onSigterm);
  }
}
