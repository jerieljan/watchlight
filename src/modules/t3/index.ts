import { Effect } from "effect";
import type { Hub, Source } from "../../hub";
import type { EnvironmentOptions } from "./config";
import { AggregateState } from "./state";
import { follow } from "./connection";
import { RecoverySignals } from "./recovery";
import { signals } from "./manifest";

export function t3Source(environments: EnvironmentOptions[], hub: Hub): Source {
  const state = new AggregateState(environments, hub);
  return {
    id: "t3",
    manifest: signals,
    observe: (now) => state.observe(now),
    run: (changed) =>
      Effect.scoped(
        Effect.gen(function* () {
          const recovery = new RecoverySignals();
          yield* Effect.acquireRelease(
            Effect.sync(() => recovery.start()),
            (close) => Effect.sync(close),
          );
          const subscriptions = environments.map((environment) => {
            const activity = state.environments.get(environment.id);
            if (!activity || !environment.token)
              throw new Error("Missing environment state or credential");
            return follow(
              new URL(environment.url),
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
          yield* Effect.all(subscriptions, { concurrency: "unbounded" });
        }),
      ),
  };
}
