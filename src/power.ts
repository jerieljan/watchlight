import { Effect, Schema } from "effect";
import { sidepulseCommand } from "./sidepulse";
import type { Power } from "./hub";

const acknowledgement = Schema.decodeUnknownSync(
  Schema.Struct({ ok: Schema.Literal(true) }),
);
export const powerScope = "sidepulse-t3code";
type ReportState = "working" | "idle" | "clear";

export function nextPowerReport(
  intent: Power,
  previous: ReportState | undefined,
  elapsedMs: number,
): ReportState | undefined {
  if (intent === "unknown")
    return previous === "working" || previous === "idle" ? "clear" : undefined;
  return intent !== previous || elapsedMs >= 10_000 ? intent : undefined;
}

export class PowerOutput {
  constructor(
    private readonly json = false,
    private readonly record?: (message: string) => void,
  ) {}
  private previous: ReportState | undefined;
  private lastSent = -Infinity;
  private acceptedAt: string | undefined;
  get lastAccepted() {
    return this.previous ? `${this.previous} at ${this.acceptedAt}` : undefined;
  }

  private send(state: ReportState, now: number) {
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
      const changed = self.previous !== state;
      self.previous = state;
      self.lastSent = now;
      self.acceptedAt = new Date().toISOString();
      if (changed) {
        const message =
          state === "clear"
            ? `Sidepulse cleared Watchlight's ${powerScope} power claim.`
            : `Sidepulse acknowledged power: ${state}`;
        self.record?.(message);
        if (!self.json) console.log(self.acceptedAt, message);
      }
      if (self.json)
        console.log(
          JSON.stringify({
            type: "power-report",
            timestamp: self.acceptedAt,
            state,
            acknowledged: true,
          }),
        );
    });
  }

  update(power: Power, now: number) {
    const report = nextPowerReport(power, this.previous, now - this.lastSent);
    return report ? this.send(report, now) : Effect.void;
  }

  close() {
    return this.send("clear", performance.now()).pipe(
      Effect.retry({ times: 2 }),
    );
  }
}
