import { openclawSource } from "./modules/openclaw";
import { Effect } from "effect";
import { brightnessAt } from "./brightness";
import { AnimationOutput, startupDurationMs } from "./animations";
import type { ResolvedOptions } from "./devices";
import { Hub, powerIntent } from "./hub";
import { t3Source } from "./modules/t3";
import { animationFile, ConsoleOutput } from "./output";
import { logStartup } from "./startup";
import { PowerOutput } from "./power";
import { LiveReports, explainSelection } from "./status";

export async function runController(
  config: ResolvedOptions,
  lockDirectory: string,
) {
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
      const status = new LiveReports();
      const record = (message: string) => status.record(message);
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          try {
            return status.listen(lockDirectory);
          } catch {
            console.error("Cannot open the local reader for status and logs.");
            return undefined;
          }
        }),
        (stopReader) =>
          Effect.promise(async () => {
            await stopReader?.();
          }),
      );
      record("Controller started.");
      const output = yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new ConsoleOutput(
              config.liveAnimations,
              config.livePower,
              config.json,
              record,
            ),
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
      const hub = new Hub(outputs, !config.liveAnimations);
      const sources = config.modules.t3
        ? [t3Source(config.modules.t3, hub)]
        : [];
      if (config.modules.openclaw)
        sources.push(openclawSource(config.modules.openclaw, hub));
      logStartup(
        config,
        sources.map((source) => source.id),
      );
      const power = config.livePower
        ? yield* Effect.acquireRelease(
            Effect.sync(() => new PowerOutput(config.json, record)),
            (writer) =>
              writer.close().pipe(
                Effect.match({
                  onSuccess: () => {},
                  onFailure: () => {
                    process.exitCode = 1;
                    console.error(
                      "Could not clear the sidepulse-t3code power scope; run watchlight recover after shutdown",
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
              sources.flatMap((source) => Object.values(source.manifest)),
              record,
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
      yield* Effect.acquireRelease(Effect.void, () =>
        Effect.sync(() =>
          status.publish(
            "Stopping the worker and cleaning up enabled outputs.",
          ),
        ),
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
        const observations = sources.map((source) => source.observe(now));
        const intent = powerIntent(observations);
        const lines: string[] = [];
        const displays = outputs.map((display, index) => {
          const candidates = hub.rank(display.id, observations, now);
          const signal = candidates[0];
          const model = display.ledCount === 2 ? "Dot" : "Pro";
          const animation = signal?.animation ?? "immediate-off";
          const label = config.liveAnimations
            ? `${model} (${display.device})`
            : `${model} preview`;
          lines.push(
            `${label}: ${animation}, requested brightness ${brightness}%. ${explainSelection(candidates)}.`,
          );
          if (config.liveAnimations)
            lines.push(
              `  Last accepted: ${animations[index]?.writer.lastAccepted ?? "pending"}`,
            );
          return {
            device: display.device,
            ledCount: display.ledCount,
            animation,
            signal: signal?.id,
            priority: signal?.priority,
            animationFile: animationFile(
              animation,
              display.ledCount,
              signal ? signal.sharedAsset : true,
            ),
            brightness,
          };
        });
        output.write(
          {
            ...(sources.length === 1 ? observations[0]?.details : {}),
            sources: Object.fromEntries(
              sources.map((source, index) => [
                source.id,
                observations[index]?.details,
              ]),
            ),
            power: intent,
            animation: displays[0]?.animation,
          },
          displays,
          sources.map(
            (source, index) =>
              `${source.id}: ${(observations[index]?.summary ?? "unavailable").replace(/\s*\n\s*/g, ", ")}`,
          ),
        );
        sources.forEach((source, index) => {
          const observation = observations[index];
          lines.push(
            `${source.id}: ${observation?.summary ?? "unavailable"}; power claim: ${observation?.power ?? "none"}`,
          );
        });
        const lastReport = power
          ? (power.lastAccepted ?? "clear during launcher startup")
          : "disabled";
        lines.push(
          `Power intent: ${intent}. Last acknowledged Sidepulse report: ${lastReport}.`,
        );
        status.publish(lines.join("\n"));
      };
      changed();
      const render = Effect.forever(
        Effect.gen(function* () {
          changed();
          if (power)
            yield* power.update(
              powerIntent(
                sources.map((source) => source.observe(performance.now())),
              ),
              performance.now(),
            );
          yield* Effect.forEach(
            animations,
            (display) =>
              Effect.gen(function* () {
                const now = performance.now();
                const signal = hub.select(
                  display.id,
                  sources.map((source) => source.observe(now)),
                  now,
                );
                const animation = signal?.animation ?? "immediate-off";
                const written = yield* display.writer.write(
                  animation,
                  brightnessAt(config),
                  Boolean(signal?.durationMs),
                );
                if (written) hub.written(display.id, signal, performance.now());
              }),
            { concurrency: "unbounded" },
          );
          yield* Effect.sleep(250);
        }),
      );
      const subscriptions = sources.map((source) => source.run(changed));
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
