import type { Intent } from "./state";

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
    readonly ledCount: 2 | 8,
    readonly liveAnimations = false,
    readonly livePower = false,
  ) {}
  write(intent: Intent) {
    const signature = JSON.stringify(intent);
    if (signature === this.previous) return;
    this.previous = signature;
    const file = animationFile(intent.animation, this.ledCount);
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
        animationFile: file,
        // Plans only: this module never spawns Sidepulse or opens a device.
        animationCommand: ["sidepulse", "write", "--device", "<device>", "-"],
        animationInput: file,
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
