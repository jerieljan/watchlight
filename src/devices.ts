import { Effect, Schema } from "effect";
import type { Options } from "./config";
import { sidepulseCommand } from "./sidepulse";

export interface Display {
  device: string;
  ledCount: 2 | 8;
}
export interface ResolvedOptions extends Options {
  displays: Display[];
}

const listing = Schema.decodeUnknownSync(
  Schema.Array(Schema.Struct({ device: Schema.String, model: Schema.String })),
);

export function selectDisplays(
  config: Pick<Options, "device" | "devices" | "ledCount">,
  value: unknown,
): Display[] {
  const found = listing(value);
  let selectors =
    config.devices ?? (config.device ? [config.device] : undefined);
  if (!selectors) {
    const preferred = ["SidePulse Pro", "SidePulse Dot"]
      .map((model) => found.filter((device) => device.model === model))
      .find((devices) => devices.length > 0);
    if (!preferred) throw new Error("No SidePulse Pro or Dot is connected");
    if (preferred.length !== 1)
      throw new Error(
        "Multiple devices of the preferred model are connected; configure devices explicitly",
      );
    selectors = preferred.map((device) => device.device);
  }
  return selectors.map((selector) => {
    const matches = found.filter((device) => device.device === selector);
    const device = matches[0];
    if (!device || matches.length !== 1)
      throw new Error(
        `Selected Sidepulse device is unavailable or ambiguous: ${selector}`,
      );
    const ledCount =
      device.model === "SidePulse Pro"
        ? 8
        : device.model === "SidePulse Dot"
          ? 2
          : undefined;
    if (!ledCount)
      throw new Error(`Unsupported Sidepulse model: ${device.model}`);
    if (config.ledCount !== undefined && config.ledCount !== ledCount)
      throw new Error(
        `${device.model} requires ${ledCount} LEDs; configured ${config.ledCount}`,
      );
    return { device: selector, ledCount };
  });
}

export function resolveDisplays(config: Options) {
  return Effect.gen(function* () {
    if (!config.liveAnimations) return [];
    const json = yield* sidepulseCommand(["list", "--json"]);
    return yield* Effect.try({
      try: () => selectDisplays(config, JSON.parse(json)),
      catch: (error) =>
        error instanceof Error
          ? error
          : new Error("Cannot discover Sidepulse devices"),
    });
  });
}
