import type { Animation, Intent } from "./state";

export interface DisplayIntent {
  device: string | undefined;
  ledCount: 2 | 8;
  animation: Animation;
  brightness: number;
}

const countSpecific = new Set([
  "startup-ball-bounce",
  "cyan-roll",
  "cyan-scanner",
  "lid-open",
  "ember-idle",
  "purple-idle",
]);
export const animationFile = (animation: string, ledCount: 2 | 8) =>
  `${animation}${countSpecific.has(animation) ? `-${ledCount}` : ""}.LED`;
export class ConsoleOutput {
  private previous = "";
  constructor(
    readonly liveAnimations = false,
    readonly livePower = false,
  ) {}
  write(intent: Intent, displays: DisplayIntent[]) {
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
          animationFile: animationFile(display.animation, display.ledCount),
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
