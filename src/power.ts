import { Effect, Schedule, Schema } from "effect";
import { PowerReportError } from "./errors";
import { sidepulseCommand } from "./sidepulse";
import type { Power } from "./hub";

const acknowledgement = Schema.decodeUnknownSync(
  Schema.Struct({ ok: Schema.Literal(true) }),
);
export const powerScope = "sidepulse-t3code";
type ReportState = "working" | "idle" | "clear";
const retryDelayMs = 5_000;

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
  private retryAfter = -Infinity;
  private degraded = false;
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
          new PowerReportError({
            message: "Sidepulse did not acknowledge the power report",
          }),
      });
      const changed = self.previous !== state;
      const recovered = self.degraded;
      self.previous = state;
      self.lastSent = now;
      self.retryAfter = -Infinity;
      self.degraded = false;
      self.acceptedAt = new Date().toISOString();
      if (changed || recovered) {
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
    if (!report || now < this.retryAfter) return Effect.void;
    return this.send(report, now).pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          this.retryAfter = performance.now() + retryDelayMs;
          if (!this.degraded) {
            this.degraded = true;
            const message = `Power report degraded (${error.message}); retrying while monitoring continues`;
            this.record?.(message);
            console.error(`${new Date().toISOString()} ${message}`);
          }
        }),
      ),
    );
  }

  close() {
    return this.send("clear", performance.now()).pipe(
      Effect.retry({ times: 2, schedule: Schedule.spaced("500 millis") }),
    );
  }
}
