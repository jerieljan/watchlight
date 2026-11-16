import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { configDirectory } from "./config";
import type { ResolvedOptions } from "./devices";
import { AnimationOutput } from "./animations";
import { PowerOutput } from "./power";

function alive(pid: unknown) {
  if (!Number.isInteger(pid) || Number(pid) <= 0) return true;
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch (error) {
    return !(
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ESRCH"
    );
  }
}
export function lockController() {
  mkdirSync(configDirectory, { recursive: true, mode: 0o700 });
  const path = join(configDirectory, "controller.lock");
  const owner = join(path, "owner.json");
  const claim = () => mkdirSync(path, { mode: 0o700 });
  try {
    claim();
  } catch {
    // Serialize stale-lock recovery. An incomplete lock fails closed.
    const recovery = join(configDirectory, "controller.recovery");
    try {
      mkdirSync(recovery, { mode: 0o700 });
    } catch {
      throw new Error(
        "Controller lock recovery is already in progress; inspect the config directory",
      );
    }
    try {
      let pids: unknown;
      try {
        pids = JSON.parse(readFileSync(owner, "utf8"));
      } catch {
        throw new Error(
          "Controller lock is incomplete; remove it only after confirming no controller is running",
        );
      }
      if (!Array.isArray(pids) || !pids.length || pids.some(alive))
        throw new Error(
          "A controller is already running (or its lock cannot be safely recovered)",
        );
      rmSync(path, { recursive: true });
      claim();
    } finally {
      rmSync(recovery, { recursive: true });
    }
  }
  const update = (worker?: number) =>
    writeFileSync(
      owner,
      JSON.stringify(worker ? [process.pid, worker] : [process.pid]),
      { mode: 0o600 },
    );
  update();
  return { update, release: () => rmSync(path, { recursive: true }) };
}

export function cleanup(config: ResolvedOptions) {
  // Power release is attempted even when the device has been unplugged.
  const power = config.livePower ? new PowerOutput().close() : Effect.void;
  const attempt = <A>(effect: Effect.Effect<A, Error>, message: string) =>
    effect.pipe(
      Effect.match({
        onSuccess: () => {},
        onFailure: () => {
          process.exitCode = 1;
          console.error(message);
        },
      }),
    );
  return Effect.all(
    [
      attempt(
        power,
        "Could not clear our power scope; run sidepulse report --scope sidepulse-t3code --state clear",
      ),
      ...(config.liveAnimations
        ? config.displays.map((display) =>
            attempt(
              AnimationOutput.open(
                display.device,
                config.animationDir,
                display.ledCount,
              ).pipe(Effect.flatMap((writer) => writer.write("immediate-off"))),
              `Could not turn LEDs off; check ${display.device}`,
            ),
          )
        : []),
    ],
    { concurrency: "unbounded" },
  );
}
