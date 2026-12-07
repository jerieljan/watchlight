#!/usr/bin/env bun
import { fileURLToPath } from "node:url";
import { Cause, Effect } from "effect";
import { options } from "./config";
import { prepareT3 } from "./modules/t3/credentials";
import { resolveDisplays, type ResolvedOptions } from "./devices";
import { cleanup, lockController } from "./lifecycle";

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
  const stop = Effect.callback<void>((finish) => {
    const cleanup = () => {
      process.off("SIGINT", interrupt);
      process.off("SIGHUP", end);
      process.off("SIGTERM", end);
    };
    const end = () => {
      cleanup();
      finish(Effect.void);
    };
    const interrupt = () => {
      resume?.clear();
      end();
    };
    process.once("SIGINT", interrupt);
    process.once("SIGHUP", end);
    process.once("SIGTERM", end);
    return Effect.sync(cleanup);
  });
  const launch = Effect.scoped(
    Effect.gen(function* () {
      const files: string[] = [];
      const parsed = yield* Effect.try({
        try: () => options(args, (file) => files.push(file)),
        catch: (e) =>
          e instanceof Error ? e : new Error("Invalid configuration"),
      });
      const eligible = canResume(args, parsed.duration);
      const profile = resumeProfile(files);
      if (restoring && (!eligible || expectedProfile !== profile))
        return yield* Effect.fail(
          new Error("Resume configuration changed. Start Watchlight manually."),
        );
      const lock = yield* Effect.acquireRelease(
        Effect.try({
          try: lockController,
          catch: (e) =>
            e instanceof Error ? e : new Error("Cannot lock controller"),
        }),
        (lock) => Effect.sync(lock.release),
      );
      const config: ResolvedOptions = { ...parsed, displays: [] };
      yield* Effect.acquireRelease(Effect.void, () => cleanup(config));
      config.displays = yield* resolveDisplays(parsed);
      // Reconcile a stale claim before attempting authentication or synchronization.
      yield* cleanup(config);
      if (process.exitCode)
        return yield* Effect.fail(
          new Error("Startup cleanup failed; controller was not started"),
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
            } catch {
              child.kill("SIGKILL");
              throw new Error("Cannot start controller worker");
            }
            return child;
          },
          catch: () => new Error("Cannot start controller worker"),
        }),
        (child) =>
          Effect.promise(async () => {
            if (child.exitCode === null) child.kill("SIGTERM");
            const timer = setTimeout(() => child.kill("SIGKILL"), 40_000);
            try {
              await child.exited;
            } finally {
              clearTimeout(timer);
            }
          }),
      );
      if (eligible) {
        resume = terminalResume(resumeToken, [
          process.execPath,
          fileURLToPath(import.meta.url),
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
      if (code !== 0)
        return yield* Effect.fail(
          new Error(
            "Controller stopped unexpectedly; recovery cleanup was attempted",
          ),
        );
    }),
  );
  const name = args[0];
  const program =
    name && !name.startsWith("-")
      ? (await import("./commands")).command(name, args.slice(1))
      : launch;
  const result = await Effect.runPromiseExit(Effect.raceFirst(stop, program));
  if (result._tag === "Failure") {
    const failure = Cause.findErrorOption(result.cause);
    console.error(
      failure._tag === "Some" && failure.value instanceof Error
        ? failure.value.message
        : "Controller stopped unexpectedly",
    );
    process.exitCode = 1;
  }
}
