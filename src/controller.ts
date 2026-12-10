import { Effect } from "effect";
import { AnimationOutput, startupDurationMs } from "./animations";
import { brightnessAt } from "./brightness";
import type { ResolvedOptions } from "./devices";
import { reportExitFailure } from "./errors";
import { Hub, type Observation, powerIntent } from "./hub";
import { openclawSource } from "./modules/openclaw";
import { t3Source } from "./modules/t3";
import { animationFile, ConsoleOutput } from "./output";
import { PowerOutput } from "./power";
import { logStartup } from "./startup";
import { explainSelection, LiveReports } from "./status";

export async function runController(
  config: ResolvedOptions,
  lockDirectory: string,
) {
  let stopping = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finishStop: (() => void) | undefined;
  const onStop = () => {
    if (stopping) return;
    stopping = true;
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
    }
    finishStop?.();
  };
  process.on("SIGINT", onStop);
  process.on("SIGHUP", onStop);
  process.on("SIGTERM", onStop);
  process.on("disconnect", onStop);

  const stop = Effect.callback<void>((resume) => {
    finishStop = () => resume(Effect.void);
    if (stopping || !process.connected) {
      onStop();
      return;
    }
    if (config.duration !== undefined)
      timer = setTimeout(onStop, config.duration * 1000);
    return Effect.sync(() => {
      finishStop = undefined;
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    });
  });

  let cleanupFailed = false;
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
                    cleanupFailed = true;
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
                    cleanupFailed = true;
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
      const publish = (
        observations: readonly Observation[],
        now: number,
        brightness: number,
      ) => {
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
      const changed = () => {
        const now = performance.now();
        const observations = sources.map((source) => source.observe(now));
        publish(observations, now, brightnessAt(config));
      };
      changed();
      const render = Effect.forever(
        Effect.gen(function* () {
          const now = performance.now();
          const brightness = brightnessAt(config);
          const observations = sources.map((source) => source.observe(now));
          if (power) yield* power.update(powerIntent(observations), now);
          if (config.liveAnimations) {
            yield* Effect.forEach(
              animations,
              (display) =>
                Effect.gen(function* () {
                  const { signal, finiteInstance } = hub.commit(
                    display.id,
                    observations,
                    now,
                  );
                  const animation = signal?.animation ?? "immediate-off";
                  const written = yield* display.writer.write(
                    animation,
                    brightness,
                    finiteInstance,
                  );
                  if (written)
                    hub.written(
                      display.id,
                      signal,
                      performance.now(),
                      finiteInstance,
                    );
                }),
              { concurrency: "unbounded" },
            );
          } else {
            for (const display of outputs)
              hub.commit(display.id, observations, now);
          }
          publish(observations, now, brightness);
          yield* Effect.sleep(250);
        }),
      );
      const subscriptions = sources.map((source) => source.run(changed));
      yield* Effect.all([...subscriptions, render], {
        concurrency: "unbounded",
      });
    }),
  );
  try {
    const result = await Effect.runPromiseExit(Effect.raceFirst(stop, program));
    if (reportExitFailure(result) || cleanupFailed) process.exitCode = 1;
  } finally {
    if (timer) clearTimeout(timer);
    process.off("SIGINT", onStop);
    process.off("SIGHUP", onStop);
    process.off("SIGTERM", onStop);
    process.off("disconnect", onStop);
  }
}
