import { Effect } from "effect";
import { AnimationOutput, startupDurationMs } from "./animations";
import type { Options } from "./config";
import { follow } from "./connection";
import { ConsoleOutput } from "./output";
import { PowerOutput } from "./power";
import { RecoverySignals } from "./recovery";
import { AggregateState } from "./state";

export async function runController(config: Options) {
  const stop = Effect.callback<void>((resume) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      process.off("SIGINT", end);
      process.off("SIGTERM", end);
      process.off("disconnect", end);
    };
    const end = () => {
      cleanup();
      resume(Effect.void);
    };
    process.once("SIGINT", end);
    process.once("SIGTERM", end);
    process.once("disconnect", end);
    timer =
      config.duration === undefined
        ? undefined
        : setTimeout(end, config.duration * 1000);
    if (!process.connected) end();
    return Effect.sync(cleanup);
  });

  const program = Effect.scoped(
    Effect.gen(function* () {
      const output = yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new ConsoleOutput(
              config.ledCount,
              config.liveAnimations,
              config.livePower,
            ),
        ),
        (writer) => Effect.sync(() => writer.close()),
      );
      const state = new AggregateState(
        config.environments.map((environment) => environment.id),
        config.ledCount === 2 ? 4350 : 5030,
      );
      const power = config.livePower
        ? yield* Effect.acquireRelease(
            Effect.sync(() => new PowerOutput()),
            (writer) =>
              writer.close().pipe(
                Effect.match({
                  onSuccess: () => {},
                  onFailure: () => {
                    process.exitCode = 1;
                    console.error(
                      "Could not clear the sidepulse-t3code power scope; clear it manually",
                    );
                  },
                }),
              ),
          )
        : undefined;
      const animations =
        config.liveAnimations && config.device && config.animationDir
          ? yield* Effect.acquireRelease(
              AnimationOutput.open(
                config.device,
                config.animationDir,
                config.ledCount,
              ),
              (writer) =>
                writer.write("immediate-off").pipe(
                  Effect.match({
                    onSuccess: () => {},
                    onFailure: () => {
                      console.error(
                        "Could not turn LEDs off during cleanup; check the device",
                      );
                    },
                  }),
                ),
            )
          : undefined;
      if (animations) {
        yield* animations.write("startup-ball-bounce");
        yield* Effect.sleep(startupDurationMs);
        yield* animations.write("immediate-off");
      }
      const changed = () => output.write(state.intent(performance.now()));
      const recovery = new RecoverySignals();
      yield* Effect.acquireRelease(
        Effect.sync(() => recovery.start()),
        (close) => Effect.sync(close),
      );
      changed();
      const render = Effect.forever(
        Effect.gen(function* () {
          changed();
          if (power)
            yield* power.update(
              state.intent(performance.now()),
              performance.now(),
            );
          if (animations) {
            const animation = state.intent(performance.now()).animation;
            const written = yield* animations.write(animation);
            if (written && animation === "lid-open")
              state.completionWritten(performance.now());
          }
          yield* Effect.sleep(250);
        }),
      );
      const subscriptions = config.environments.map((environment) => {
        const activity = state.environments.get(environment.id);
        if (!activity || !environment.token)
          throw new Error("Missing environment state or credential");
        return follow(
          environment.url,
          environment.token,
          activity,
          changed,
          recovery,
        ).pipe(
          Effect.catch((error) =>
            Effect.sync(() => {
              activity.disconnected();
              changed();
              console.error(
                `[${environment.id}] ${error.message}; environment unavailable; fix configuration or credentials and restart`,
              );
            }),
          ),
        );
      });
      yield* Effect.all([...subscriptions, render], {
        concurrency: "unbounded",
      });
    }),
  );
  const result = await Effect.runPromiseExit(Effect.raceFirst(stop, program));
  if (result._tag === "Failure") {
    // Only our controlled error messages cross the process boundary.
    const { Cause } = await import("effect");
    const failure = Cause.findErrorOption(result.cause);
    console.error(
      failure._tag === "Some" && failure.value instanceof Error
        ? failure.value.message
        : "MVP stopped unexpectedly",
    );
    process.exitCode = 1;
  }
}
