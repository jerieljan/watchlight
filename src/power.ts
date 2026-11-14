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
  private uncertainSince: number | undefined;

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
        JSON.stringify({ type: "power-report", state, acknowledged: true }),
      );
    });
  }

  update(intent: Intent, now: number) {
    const uncertain =
      intent.health !== "live" ||
      intent.power === "unknown" ||
      intent.animation === "purple-idle";
    if (uncertain) {
      this.uncertainSince ??= now;
      if (now - this.uncertainSince < 30_000) return Effect.void;
      // Release our claim, without asserting that disconnected work completed.
      if (this.previous === "clear" || this.previous === undefined)
        return Effect.void;
      return this.send("clear", now);
    }
    this.uncertainSince = undefined;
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
