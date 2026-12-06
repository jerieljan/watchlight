import { resolve } from "node:path";
import { Effect } from "effect";
import { options } from "./config";
import { loadPrograms } from "./animations";
import { resolveDisplays } from "./devices";
import { signals } from "./modules/t3/manifest";
import { signals as openclawSignals } from "./modules/openclaw/manifest";

import { hasPrivateIdentity } from "./modules/openclaw/identity";

export function doctor(args: string[]) {
  return Effect.gen(function* () {
    const config = yield* Effect.try({
      try: () =>
        options(args, (path) => console.log(`Checking ${resolve(path)}`)),
      catch: (error) =>
        error instanceof Error ? error : new Error("Invalid configuration"),
    });
    console.log(
      "Configuration valid. Enabled modules: " +
        (Object.keys(config.modules).join(", ") || "none"),
    );
    if (config.modules.t3) {
      console.log(
        `T3 private file permissions passed for ${config.modules.t3.length} environment(s).`,
      );
      if (config.modules.t3.some((env) => env.localSession) && !Bun.which("t3"))
        return yield* Effect.fail(
          new Error("The t3 CLI is required for temporary credentials."),
        );
    }
    const openclaw = config.modules.openclaw;
    if (openclaw)
      yield* Effect.try({
        try: () =>
          console.log(
            hasPrivateIdentity(openclaw.directory, openclaw.legacyDirectory)
              ? "OpenClaw identity files present with private permissions."
              : "OpenClaw identity or token missing. First launch may require pairing.",
          ),
        catch: (error) =>
          error instanceof Error
            ? error
            : new Error("Cannot inspect OpenClaw identity files"),
      });
    if ((config.livePower || config.liveAnimations) && !Bun.which("sidepulse"))
      return yield* Effect.fail(
        new Error(
          "Install the Sidepulse CLI or add it to PATH for live output.",
        ),
      );
    if (config.livePower)
      console.log("Power reporting enabled. Sidepulse CLI found.");
    if (!config.liveAnimations) {
      console.log("LED output disabled. Device and animation checks skipped.");
      return;
    }
    const displays = yield* resolveDisplays(config);
    const manifest = [
      ...(config.modules.t3 ? Object.values(signals) : []),
      ...(config.modules.openclaw ? Object.values(openclawSignals) : []),
    ];
    for (const display of displays) {
      console.log(
        `Selected ${display.ledCount}-LED display: ${display.device}`,
      );
      const programs = yield* loadPrograms(
        config.animationDir,
        display.ledCount,
        manifest,
      );
      console.log(
        `${programs.size} animation files readable${config.animationDir ? ` in ${config.animationDir}` : ""}`,
      );
    }
  });
}
