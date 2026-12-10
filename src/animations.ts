import { stat } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { applyBrightness } from "./brightness";
import { selectDisplays } from "./devices";
import { animationFile } from "./output";
import { animationDirectories } from "./paths";
import { sidepulseCommand as command } from "./sidepulse";

import type { Signal } from "./hub";
export const startupDurationMs = (ledCount: 2 | 8) =>
  ledCount === 2 ? 1800 : 4720;
const bundledAnimations = fileURLToPath(
  new URL("../assets/animations/", import.meta.url),
);

export function loadPrograms(
  directory: string | undefined,
  ledCount: 2 | 8,
  signals: readonly Signal[],
) {
  const assets = new Map([
    ["immediate-off", true],
    ["startup-ball-bounce", false],
  ]);
  for (const signal of signals)
    assets.set(signal.animation, signal.sharedAsset ?? false);
  return Effect.forEach(
    [...assets],
    ([preset, shared]) => {
      const filename = animationFile(preset, ledCount, shared);
      const allowBundled = signals.some(
        (s) => s.animation === preset && s.bundledFallback,
      );
      let path = directory ? join(directory, filename) : filename;
      return Effect.tryPromise({
        try: async () => {
          let text: string | undefined;
          if (directory) {
            text = await Bun.file(path)
              .text()
              .catch((error: NodeJS.ErrnoException) => {
                if (error.code === "ENOENT" && allowBundled)
                  return Bun.file(join(bundledAnimations, filename)).text();
                throw error;
              });
          } else {
            for (const base of [...animationDirectories, bundledAnimations]) {
              path = join(base, filename);
              text = await Bun.file(path)
                .text()
                .catch(() => undefined);
              if (text !== undefined) break;
            }
          }
          if (!text?.trim() || text.length > 65536)
            throw new Error("Invalid asset");
          return [preset, text] as const;
        },
        catch: () =>
          new Error(
            `Cannot read animation (missing, empty or oversized): ${path}`,
          ),
      });
    },
    { concurrency: "unbounded" },
  ).pipe(Effect.map((programs) => new Map(programs)));
}

export class AnimationOutput {
  private previous: string | undefined;
  private previousBrightness: number | undefined;
  private previousFiniteInstance: number | undefined;
  get lastAccepted() {
    if (!this.previous) return undefined;
    return `${this.previous} at ${this.previousBrightness}%`;
  }
  private constructor(
    readonly device: string,
    readonly programs: Map<string, string>,
    private readonly record?: (message: string) => void,
  ) {}

  static open(
    device: string,
    directory: string | undefined,
    ledCount: 2 | 8,
    signals: readonly Signal[] = [],
    record?: (message: string) => void,
  ) {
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
      const programs = yield* loadPrograms(directory, ledCount, signals);
      return new AnimationOutput(device, programs, record);
    });
  }

  write(animation: string, brightness = 100, finiteInstance?: number) {
    const self = this;
    return Effect.gen(function* () {
      const finite = finiteInstance !== undefined;
      if (
        self.previous === animation &&
        (finite
          ? self.previousFiniteInstance === finiteInstance
          : self.previousFiniteInstance === undefined &&
            (self.previousBrightness === brightness ||
              animation === "immediate-off" ||
              animation === "startup-ball-bounce"))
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
      self.previousFiniteInstance = finiteInstance;
      const message = `LED write accepted: ${animation} (${self.device}, ${brightness}%)`;
      self.record?.(message);
      console.error(`${new Date().toISOString()} ${message}`);
      return true;
    });
  }
}
