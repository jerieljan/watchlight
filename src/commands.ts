import { Effect } from "effect";
import { checkRecovery } from "./check-recovery";
import { doctor } from "./doctor";
import { lockController } from "./lifecycle";
import { PowerOutput } from "./power";
import { queryWorker } from "./status";

export function command(name: string, args: string[]) {
  return Effect.gen(function* () {
    if (name === "doctor") return yield* doctor(args);
    if (args.length)
      return yield* Effect.fail(
        new Error(`Unexpected arguments for ${name}; see --help`),
      );
    if (name === "status" || name === "logs") {
      console.log(
        yield* Effect.tryPromise({
          try: () => queryWorker(name),
          catch: toError,
        }),
      );
    } else if (name === "check-recovery") {
      yield* Effect.try({ try: checkRecovery, catch: toError });
    } else if (name === "recover") {
      yield* Effect.acquireUseRelease(
        Effect.try({ try: lockController, catch: toError }),
        () => new PowerOutput().close(),
        (lock) => Effect.sync(lock.release),
      );
    } else
      return yield* Effect.fail(
        new Error("Unknown command; see watchlight --help"),
      );
  });
}

function toError(error: unknown) {
  return error instanceof Error
    ? error
    : new Error("Watchlight command failed");
}
