import { stat } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { applyBrightness } from "./brightness";
import { selectDisplays } from "./devices";
import { animationFile } from "./output";
import { sidepulseCommand as command } from "./sidepulse";
import type { Animation } from "./state";

type Program = Animation | "startup-ball-bounce";
export const startupDurationMs = (ledCount: 2 | 8) =>
  ledCount === 2 ? 1800 : 4720;
export const completionDurationMs = (ledCount: 2 | 8) =>
  ledCount === 2 ? 4350 : 5030;

const presets: Program[] = [
  "startup-ball-bounce",
  "cyan-roll",
  "cyan-scanner",
  "lid-open",
  "immediate-off",
  "amber-pulse",
  "ember-idle",
  "purple-idle",
];

export class AnimationOutput {
  private previous: Program | undefined;
  private previousBrightness: number | undefined;
  private constructor(
    readonly device: string,
    readonly programs: Map<Program, string>,
  ) {}

  static open(device: string, directory: string, ledCount: 2 | 8) {
    return Effect.gen(function* () {
      const listing = yield* command(["list", "--json"]);
      yield* Effect.try({
        try: () => {
          selectDisplays(
            { device, devices: undefined, ledCount },
            JSON.parse(listing),
          );
        },
        catch: (error) =>
          error instanceof Error
            ? error
            : new Error("Cannot validate Sidepulse device"),
      });
      const programs = yield* Effect.tryPromise({
        try: async () =>
          new Map(
            await Promise.all(
              presets.map(async (preset) => {
                const text = await Bun.file(
                  join(directory, animationFile(preset, ledCount)),
                ).text();
                if (!text.trim() || text.length > 65536)
                  throw new Error("asset");
                return [preset, text] as const;
              }),
            ),
          ),
        catch: () => new Error("Cannot load the stock animation files"),
      });
      return new AnimationOutput(device, programs);
    });
  }

  write(animation: Program, brightness = 100) {
    const self = this;
    return Effect.gen(function* () {
      if (
        self.previous === animation &&
        (self.previousBrightness === brightness ||
          animation === "immediate-off" ||
          animation === "lid-open" ||
          animation === "startup-ball-bounce")
      )
        return false;
      // Sidepulse resolves logical USB selectors. Check only mounted drives here.
      if (!/^\/dev\/sidepulse-usb\/Dot-\d{3}-\d{3}$/.test(self.device))
        yield* Effect.tryPromise({
          try: async () => {
            if (!(await stat(self.device)).isDirectory())
              throw new Error("device");
          },
          catch: () =>
            new Error("Device mount is unavailable; live output stopped"),
        });
      const program = self.programs.get(animation);
      if (!program) return yield* Effect.fail(new Error("Missing animation"));
      // Finish (or time out) the current write before cleanup can write off.
      yield* command(
        ["write", "--device", self.device, "-"],
        animation === "immediate-off"
          ? program
          : applyBrightness(program, brightness),
      ).pipe(Effect.uninterruptible);
      self.previous = animation;
      self.previousBrightness = brightness;
      console.error(
        `${new Date().toISOString()} LED write accepted: ${animation} (${self.device}, ${brightness}%)`,
      );
      return true;
    });
  }
}
