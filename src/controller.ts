import { Effect } from "effect";
import { brightnessAt } from "./brightness";
import {
  AnimationOutput,
  startupDurationMs,
  completionDurationMs,
} from "./animations";
import type { ResolvedOptions } from "./devices";
import { follow } from "./connection";
import { ConsoleOutput } from "./output";
import { PowerOutput } from "./power";
import { RecoverySignals } from "./recovery";
import { AggregateState } from "./state";

export async function runController(config: ResolvedOptions) {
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
          () => new ConsoleOutput(config.liveAnimations, config.livePower),
        ),
        (writer) => Effect.sync(() => writer.close()),
      );
      // Console previews show both model variants when the count is unknown.
      // They never discover hardware or claim a device is connected.
      const displays = config.liveAnimations
        ? config.displays
        : (config.ledCount ? [config.ledCount] : ([2, 8] as const)).map(
            (ledCount) => ({ device: undefined, ledCount }),
          );
      const outputs = displays.map((display, index) => ({
        ...display,
        id: String(index),
      }));
      const state = new AggregateState(
        config.environments,
        new Map(
          outputs.map((display) => [
            display.id,
            completionDurationMs(display.ledCount),
          ]),
        ),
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
      const animations = yield* Effect.forEach(
        config.liveAnimations ? outputs : [],
        (display) =>
          Effect.acquireRelease(
            AnimationOutput.open(
              display.device as string,
              config.animationDir,
              display.ledCount,
            ),
            (writer) =>
              writer.write("immediate-off").pipe(
                Effect.match({
                  onSuccess: () => {},
                  onFailure: () => {
                    process.exitCode = 1;
                    console.error(
                      `Could not turn LEDs off during cleanup; check ${display.device}`,
                    );
                  },
                }),
              ),
          ).pipe(Effect.map((writer) => ({ ...display, writer }))),
      );
      yield* Effect.forEach(
        animations,
        (display) =>
          Effect.gen(function* () {
            yield* display.writer.write(
              "startup-ball-bounce",
              brightnessAt(config),
            );
            yield* Effect.sleep(startupDurationMs(display.ledCount));
            yield* display.writer.write("immediate-off");
          }),
        { concurrency: "unbounded" },
      );
      const changed = () => {
        const now = performance.now();
        const brightness = brightnessAt(config);
        output.write(
          state.intent(now, outputs[0]?.id),
          outputs.map((display) => ({
            device: display.device,
            ledCount: display.ledCount,
            animation: state.intent(now, display.id).animation,
            brightness,
          })),
        );
      };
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
          yield* Effect.forEach(
            animations,
            (display) =>
              Effect.gen(function* () {
                const animation = state.intent(
                  performance.now(),
                  display.id,
                ).animation;
                const written = yield* display.writer.write(
                  animation,
                  brightnessAt(config),
                );
                if (written && animation === "lid-open")
                  state.completionWritten(performance.now(), display.id);
              }),
            { concurrency: "unbounded" },
          );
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
