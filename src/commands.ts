import { Effect } from "effect";
import { checkRecovery } from "./check-recovery";
import { doctor } from "./doctor";
import { lockController } from "./lifecycle";
import { PowerOutput, powerScope } from "./power";
import { currentStatus } from "./status";

export function command(name: string, args: string[]) {
  return Effect.gen(function* () {
    if (name === "doctor") return yield* doctor(args);
    if (args.length)
      return yield* Effect.fail(
        new Error(`Unexpected arguments for ${name}; see --help`),
      );
    if (name === "status") {
      console.log(yield* Effect.try({ try: currentStatus, catch: toError }));
    } else if (name === "check-recovery") {
      yield* Effect.try({ try: checkRecovery, catch: toError });
    } else if (name === "recover") {
      yield* Effect.acquireUseRelease(
        Effect.try({ try: lockController, catch: toError }),
        () => new PowerOutput().close(),
        (lock) => Effect.sync(lock.release),
      );
      console.log(
        `Sidepulse acknowledged clearing Watchlight's ${powerScope} power scope.`,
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
