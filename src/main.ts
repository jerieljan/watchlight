import { fileURLToPath } from "node:url";
import { Cause, Effect } from "effect";
import { options } from "./config";
import { credentials } from "./credentials";
import { resolveDisplays, type ResolvedOptions } from "./devices";
import { cleanup, lockController } from "./lifecycle";

if (process.argv.includes("--help")) {
  console.log(`Usage: bun run start [--config path] [options]
Reads ~/.config/sidepulse-t3code/config.jsonc (or XDG_CONFIG_HOME).
Both config.jsonc and its sibling servers.jsonc are required.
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
  const stop = Effect.callback<void>((resume) => {
    const cleanup = () => {
      process.off("SIGINT", end);
      process.off("SIGTERM", end);
    };
    const end = () => {
      cleanup();
      resume(Effect.void);
    };
    process.once("SIGINT", end);
    process.once("SIGTERM", end);
    return Effect.sync(cleanup);
  });
  const program = Effect.scoped(
    Effect.gen(function* () {
      const parsed = yield* Effect.try({
        try: () => options(process.argv.slice(2)),
        catch: (e) =>
          e instanceof Error ? e : new Error("Invalid configuration"),
      });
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
      const environments = yield* Effect.forEach(
        config.environments,
        (environment) =>
          credentials(environment).pipe(
            Effect.map((token) => ({
              ...environment,
              url: environment.url.href,
              token,
              localSession: false,
            })),
          ),
      );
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
                ...config,
                environments,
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
      const code = yield* Effect.promise(() => child.exited);
      if (code !== 0)
        return yield* Effect.fail(
          new Error(
            "Controller stopped unexpectedly; recovery cleanup was attempted",
          ),
        );
    }),
  );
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
