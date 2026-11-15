import { Effect, Schema } from "effect";
import { sidepulseCommand } from "./sidepulse";
import type { Intent } from "./state";

const acknowledgement = Schema.decodeUnknownSync(
  Schema.Struct({ ok: Schema.Literal(true) }),
);
export const powerScope = "sidepulse-t3code";
export class PowerOutput {
  private previous: "working" | "idle" | "clear" | undefined;
  private lastSent = -Infinity;

  private send(state: "working" | "idle" | "clear", now: number) {
    const self = this;
    return Effect.gen(function* () {
      const response = yield* sidepulseCommand(
        ["report", "--json"],
        JSON.stringify({
          v: 1,
          type: "program_status",
          scope: powerScope,
          status: { state },
        }),
      ).pipe(Effect.uninterruptible);
      yield* Effect.try({
        try: () => acknowledgement(JSON.parse(response)),
        catch: () =>
          new Error("Sidepulse did not acknowledge the power report"),
      });
      self.previous = state;
      self.lastSent = now;
      console.log(
        JSON.stringify({
          type: "power-report",
          timestamp: new Date().toISOString(),
          state,
          acknowledged: true,
        }),
      );
    });
  }

  update(intent: Intent, now: number) {
    if (intent.power === "unknown") {
      // Release our claim, without asserting that disconnected work completed.
      if (this.previous === "clear" || this.previous === undefined)
        return Effect.void;
      return this.send("clear", now);
    }
    const state = intent.power === "working" ? "working" : "idle";
    // Refresh the single scope so daemon restarts recover without a T3 transition.
    if (state === this.previous && now - this.lastSent < 10_000)
      return Effect.void;
    return this.send(state, now);
  }

  close() {
    return this.send("clear", performance.now()).pipe(
      Effect.retry({ times: 2 }),
    );
  }
}
