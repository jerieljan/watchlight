import type { Power } from "./hub";

export interface DisplayIntent {
  device: string | undefined;
  ledCount: 2 | 8;
  animation: string;
  brightness: number;
  animationFile: string;
  signal?: string | undefined;
}

const activity: Record<string, string> = {
  "t3.unknown": "T3 status unavailable",
  "t3.input": "T3 needs input",
  "t3.failed": "T3 task failed",
  "t3.completed": "T3 task completed",
  "t3.unread": "Unread T3 completion",
  "t3.unread-fade": "Fading to off",
  "t3.remote": "T3 working remotely",
  "t3.local": "T3 working locally",
  "openclaw.working": "OpenClaw active",
  "openclaw.completed": "OpenClaw run completed",
  "openclaw.failed": "OpenClaw run failed",
  "openclaw.attention": "OpenClaw needs attention",
};

export const animationFile = (
  animation: string,
  ledCount: 2 | 8,
  shared = false,
) => `${animation}${shared ? "" : `-${ledCount}`}.LED`;
export class ConsoleOutput {
  private previous = "";
  private summaries = new Map<string, string>();
  constructor(
    readonly liveAnimations = false,
    readonly livePower = false,
    readonly json = false,
    private readonly record?: (line: string) => void,
  ) {}
  private change(key: string, summary: string) {
    if (this.summaries.get(key) === summary) return;
    this.summaries.set(key, summary);
    this.record?.(summary);
    if (!this.json) console.log(new Date().toISOString(), summary);
  }
  write(
    intent: {
      power: Power;
      animation: string | undefined;
      sources: Record<string, unknown>;
    },
    displays: DisplayIntent[],
    sources: readonly string[] = [],
  ) {
    const signature = JSON.stringify({ intent, displays });
    if (signature === this.previous) return;
    this.previous = signature;
    sources.forEach((summary, index) => {
      this.change(`source-${index}`, summary);
    });
    displays.forEach((display, index) => {
      const model = display.ledCount === 2 ? "Dot" : "Pro";
      const sameModel = displays.filter(
        (other) => other.ledCount === display.ledCount,
      );
      const label = !this.liveAnimations
        ? `${model} preview`
        : sameModel.length > 1
          ? `${model} (${display.device})`
          : model;
      const state = display.signal
        ? (activity[display.signal] ?? display.signal)
        : "Off";
      this.change(
        `display-${index}`,
        `${label} → ${state} (${display.animation}, ${display.brightness}%)`,
      );
    });
    this.change(
      "power",
      (this.livePower ? "Power request: " : "Power preview: ") + intent.power,
    );
    if (!this.json) return;
    console.log(
      JSON.stringify({
        type: "intent",
        timestamp: new Date().toISOString(),
        mode: this.livePower
          ? "live-power"
          : this.liveAnimations
            ? "animations-only"
            : "console-only",
        powerReportSent: false, // Intent only; delivery is logged separately.
        ...intent,
        // Unresolved console previews show both model variants, without discovery.
        displays: displays.map((display) => ({
          ...display,
          animationCommand: [
            "sidepulse",
            "write",
            "--device",
            display.device ?? "<device>",
            "-",
          ],
        })),
        powerReport:
          intent.power === "unknown"
            ? null
            : {
                v: 1,
                type: "program_status",
                scope: "sidepulse-t3code",
                status: { state: intent.power },
              },
      }),
    );
  }
  close() {
    if (!this.json) {
      console.log(new Date().toISOString(), "Controller stopped.");
      return;
    }
    console.log(
      JSON.stringify({
        type: "shutdown",
        timestamp: new Date().toISOString(),
        mode: this.livePower
          ? "live-power"
          : this.liveAnimations
            ? "animations-only"
            : "console-only",
        powerReportSent: false,
        animationFile: "immediate-off.LED",
        powerReport: {
          v: 1,
          type: "program_status",
          scope: "sidepulse-t3code",
          status: { state: "clear" },
        },
      }),
    );
  }
}
