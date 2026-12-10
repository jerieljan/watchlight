import {
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { CleanupError } from "./errors";
import { configDirectory, runtimeProfile } from "./paths";
import type { ResolvedOptions } from "./devices";
import { AnimationOutput } from "./animations";
import { PowerOutput } from "./power";

const legacyLock = join(configDirectory, "controller.lock");

function alive(pid: number) {
  try {
    process.kill(pid, 0);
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

function readOwner(lockDirectory: string) {
  if (!lstatSync(lockDirectory, { throwIfNoEntry: false })) return undefined;
  let pids: unknown;
  try {
    pids = JSON.parse(readFileSync(join(lockDirectory, "owner.json"), "utf8"));
  } catch {
    // A launcher may still be writing its initial ownership record.
  }
  if (
    !Array.isArray(pids) ||
    pids.length < 1 ||
    pids.length > 2 ||
    !pids.every(
      (pid: unknown) =>
        typeof pid === "number" && Number.isSafeInteger(pid) && pid > 0,
    )
  )
    throw new Error(
      `Controller lock is incomplete at ${lockDirectory}. Check its owner before recovery.`,
    );
  const [launcher, worker] = pids as [number, number?];
  return {
    lockDirectory,
    launcher: alive(launcher),
    worker: worker && alive(worker) ? worker : undefined,
  };
}

export function controllerOwner() {
  const owner = readOwner(join(runtimeProfile(false), "controller.lock"));
  if (owner?.launcher || owner?.worker) return owner;
  const legacy = readOwner(legacyLock);
  return legacy?.launcher || legacy?.worker ? legacy : owner;
}

function checkLegacyLock() {
  const owner = readOwner(legacyLock);
  if (owner?.launcher || owner?.worker)
    throw new Error(
      "A controller is already running with the previous lock location. Stop it before starting or recovering Watchlight.",
    );
}

export function lockController() {
  checkLegacyLock();
  const profile = runtimeProfile(true);
  const lockDirectory = join(profile, "controller.lock");
  const ownerFile = join(lockDirectory, "owner.json");
  const claim = () => mkdirSync(lockDirectory, { mode: 0o700 });
  try {
    claim();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    // Serialize stale-lock recovery. An incomplete lock fails closed.
    const recovery = join(profile, "controller.recovery");
    try {
      mkdirSync(recovery, { mode: 0o700 });
    } catch {
      throw new Error(`Cannot claim controller recovery. Inspect ${recovery}`);
    }
    try {
      const owner = readOwner(lockDirectory);
      if (owner?.launcher || owner?.worker)
        throw new Error(
          "A controller is already running (or its lock cannot be safely recovered)",
        );
      if (owner) rmSync(lockDirectory, { recursive: true });
      claim();
    } finally {
      rmSync(recovery, { recursive: true });
    }
  }
  const update = (worker?: number) => {
    writeFileSync(
      `${ownerFile}.tmp`,
      JSON.stringify(worker ? [process.pid, worker] : [process.pid]),
      { mode: 0o600 },
    );
    renameSync(`${ownerFile}.tmp`, ownerFile);
  };
  const release = () => rmSync(lockDirectory, { recursive: true });
  try {
    update();
    checkLegacyLock();
  } catch (error) {
    release();
    throw error;
  }
  return { lockDirectory, update, release };
}

export function cleanup(config: ResolvedOptions) {
  // Power release is attempted even when the device has been unplugged.
  const power = config.livePower
    ? new PowerOutput(config.json).close()
    : Effect.void;
  const attempt = <A, E>(effect: Effect.Effect<A, E>, message: string) =>
    effect.pipe(
      Effect.match({
        onSuccess: () => undefined as string | undefined,
        onFailure: () => {
          console.error(message);
          return message;
        },
      }),
    );
  return Effect.all(
    [
      attempt(
        power,
        "Could not clear our power scope; run watchlight recover after shutdown",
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
  ).pipe(
    Effect.flatMap((results) => {
      const failures = results.filter(
        (message): message is string => message !== undefined,
      );
      return failures.length
        ? Effect.fail(
            new CleanupError({
              message: failures[0] ?? "Cleanup failed",
              failures,
            }),
          )
        : Effect.void;
    }),
  );
}
