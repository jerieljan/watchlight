import type { Power } from "./hub";

export interface DisplayIntent {
  device: string | undefined;
  ledCount: 2 | 8;
  animation: string;
  brightness: number;
  animationFile: string;
}

export const animationFile = (
  animation: string,
  ledCount: 2 | 8,
  shared = false,
) => `${animation}${shared ? "" : `-${ledCount}`}.LED`;
export class ConsoleOutput {
  private previous = "";
  constructor(
    readonly liveAnimations = false,
    readonly livePower = false,
  ) {}
  write(
    intent: {
      power: Power;
      animation: string | undefined;
      sources: Record<string, unknown>;
    },
    displays: DisplayIntent[],
  ) {
    const signature = JSON.stringify({ intent, displays });
    if (signature === this.previous) return;
    this.previous = signature;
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
