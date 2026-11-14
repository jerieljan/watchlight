import { Effect } from "effect";
import { AnimationOutput } from "./animations";
import { options } from "./config";
import { credentials } from "./credentials";
import { follow } from "./connection";
import { ConsoleOutput } from "./output";
import { PowerOutput } from "./power";
import { ActivityState } from "./state";

if (process.argv.includes("--help")) {
  console.log(`Usage: bun run start --url <T3 origin> [--local-session] [--led-count 2|8] [--duration seconds]

Console-only: prints animation plans and power reports. Never writes to Sidepulse.
Opt in to a bounded LED-only check with --live-animations --device <selector>
--animation-dir <stock directory> --led-count 2|8 --duration <1–300 seconds>.
Keep the device in Manual mode. Add --live-power to send the aggregate activity
signal for sleep prevention (also requires --duration up to 300 seconds).
Credentials: T3_TOKEN environment variable, or --local-session to issue a temporary
read-only local credential and revoke it on exit. Local sessions expire in 10 minutes.
T3_URL can replace --url. Eight-LED timing is the preview default, not device detection.
SIGINT/SIGTERM stop the client and print a cleanup plan.`);
} else {
  const program = Effect.scoped(
    Effect.gen(function* () {
      const config = yield* Effect.try({
        try: () => options(process.argv.slice(2)),
        catch: (error) =>
          error instanceof Error ? error : new Error("Invalid options"),
      });
      const token = yield* credentials(config);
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
      const state = new ActivityState(config.ledCount === 2 ? 810 : 1150);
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
      const changed = () => output.write(state.intent(performance.now()));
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
          yield* Effect.sleep(25);
        }),
      );
      const stop = Effect.callback<void>((resume) => {
        const end = () => resume(Effect.void);
        process.once("SIGINT", end);
        process.once("SIGTERM", end);
        const timer =
          config.duration === undefined
            ? undefined
            : setTimeout(end, config.duration * 1000);
        return Effect.sync(() => {
          if (timer) clearTimeout(timer);
          process.off("SIGINT", end);
          process.off("SIGTERM", end);
        });
      });
      yield* Effect.raceFirst(
        Effect.all([follow(config.url, token, state, changed), render], {
          concurrency: "unbounded",
        }),
        stop,
      );
    }),
  );
  const result = await Effect.runPromiseExit(program);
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
