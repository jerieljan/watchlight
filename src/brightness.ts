export interface BrightnessEntry {
  at: string;
  brightness: number;
}

export interface BrightnessOptions {
  brightness: number;
  brightnessSchedule: BrightnessEntry[];
}

function percentage(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 100
  )
    throw new Error("Brightness must be a number from 0 to 100 percent");
  return value;
}

export function parseBrightness(
  config: Record<string, unknown>,
): BrightnessOptions {
  const brightness = percentage(
    config.brightness === undefined ? 100 : config.brightness,
  );
  const schedule =
    config.brightnessSchedule === undefined ? [] : config.brightnessSchedule;
  if (!Array.isArray(schedule))
    throw new Error(
      "brightnessSchedule must be an array of { at, brightness } entries",
    );
  const times = new Set<string>();
  const brightnessSchedule = schedule
    .map((entry: unknown): BrightnessEntry => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry))
        throw new Error("Invalid brightnessSchedule entry");
      const record = entry as Record<string, unknown>;
      if (
        Object.keys(record).some((key) => key !== "at" && key !== "brightness")
      )
        throw new Error("Unknown brightnessSchedule entry key");
      const at = record.at;
      if (
        typeof at !== "string" ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(at) ||
        times.has(at)
      )
        throw new Error(
          "Schedule times must be unique HH:MM values from 00:00 to 23:59",
        );
      times.add(at);
      return { at, brightness: percentage(record.brightness) };
    })
    .sort((a, b) => a.at.localeCompare(b.at));
  return { brightness, brightnessSchedule };
}

// Daily local wall-clock selection also handles startup, resume and clock changes.
export function brightnessAt(
  config: BrightnessOptions,
  now = new Date(),
): number {
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  let value = config.brightnessSchedule.at(-1)?.brightness ?? config.brightness;
  for (const entry of config.brightnessSchedule) {
    if (entry.at > time) break;
    value = entry.brightness;
  }
  return value;
}

// Match Sidepulse's program-level scaling, preserving authored brightness steps.
export function applyBrightness(program: string, percent: number): string {
  const value = Math.round((percentage(percent) * 255) / 100);
  if (value === 0) return "off\n";
  if (value === 255) return program;
  let found = false;
  const scaled = program.replace(
    /^[ \t]*brightness[ \t]+(\d+)[ \t]*$/gim,
    (_line, authored: string) => {
      found = true;
      return `brightness ${Math.round((Math.min(255, Number(authored)) * value) / 255)}`;
    },
  );
  return found ? scaled : `brightness ${value}\n${program}`;
}
