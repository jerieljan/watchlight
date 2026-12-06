import { readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { parse, type ParseError } from "jsonc-parser";
import { parseBrightness, type BrightnessOptions } from "./brightness";

import { loadEnvironments, type EnvironmentOptions } from "./modules/t3/config";
import { string, boolean } from "./config-values";
import {
  configDirectory,
  directoryKey,
  stateDirectory,
  systemConfigDirectories,
} from "./paths";

export interface Options extends BrightnessOptions {
  modules: {
    t3?: EnvironmentOptions[];
    openclaw?: {
      directory: string;
      legacyDirectory?: string;
      approvals: boolean;
      jobs: string[];
    };
  };
  ledCount: 2 | 8 | undefined;
  duration: number | undefined;
  liveAnimations: boolean;
  livePower: boolean;
  json: boolean;
  device: string | undefined;
  devices: string[] | undefined;
  animationDir: string | undefined;
}

function readConfig(paths: string[]) {
  for (const path of paths) {
    try {
      return { path, text: readFileSync(path, "utf8") };
    } catch {
      // Continue through the configured base directories when a file cannot be read.
    }
  }
  throw new Error(
    "Cannot read required config.jsonc; check its path and permissions",
  );
}

export function options(
  args: string[],
  selectedFile?: (path: string) => void,
): Options {
  let explicitConfig: string | undefined;
  let consoleOnly = false;
  const flags: Record<string, unknown> = {};
  const values: Record<string, string> = {
    "--url": "url",
    "--led-count": "ledCount",
    "--duration": "duration",
    "--device": "device",
    "--animation-dir": "animationDir",
  };
  const switches: Record<string, string> = {
    "--json": "json",
    "--local-session": "localSession",
    "--live-power": "livePower",
    "--live-animations": "liveAnimations",
  };
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!key) continue;
    if (key === "--console-only") {
      consoleOnly = true;
      continue;
    }
    const toggle = switches[key];
    const valueKey = values[key];
    if (toggle) {
      flags[toggle] = true;
      continue;
    }
    if (key !== "--config" && !values[key])
      throw new Error("Unknown argument; use --help");
    const value = args[++i];
    if (!value || value.startsWith("--"))
      throw new Error(`Missing value for ${key}`);
    if (key === "--config") {
      explicitConfig = value;
    } else if (valueKey)
      flags[valueKey] =
        key === "--duration" || key === "--led-count" ? Number(value) : value;
  }
  const userConfig = join(configDirectory, "config.jsonc");
  const { path, text } = readConfig(
    explicitConfig
      ? [explicitConfig]
      : [
          userConfig,
          ...systemConfigDirectories.map((dir) => join(dir, "config.jsonc")),
        ],
  );
  selectedFile?.(path);
  const errors: ParseError[] = [];
  const parsed: unknown = parse(text, errors, { allowTrailingComma: true });
  if (
    errors.length ||
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed)
  )
    throw new Error("Invalid config.jsonc object");
  const saved = parsed as Record<string, unknown>;
  const profileDirectory = explicitConfig
    ? resolve(dirname(path))
    : configDirectory;
  if (
    ["environments", "url", "token", "localSession", "local"].some(
      (key) => key in saved,
    )
  )
    throw new Error(
      "Connection settings belong in servers.jsonc, not config.jsonc",
    );
  const allowed = new Set([
    "ledCount",
    "duration",
    "liveAnimations",
    "livePower",
    "device",
    "devices",
    "animationDir",
    "brightness",
    "brightnessSchedule",
    "serversFile",
    "modules",
    "openclawApprovals",
    "openclawJobs",
  ]);
  for (const key of Object.keys(saved))
    if (!allowed.has(key))
      throw new Error("Unknown configuration key; see config.example.jsonc");
  if ("devices" in saved && ("device" in saved || "ledCount" in saved))
    throw new Error("Use devices or legacy device/ledCount settings, not both");
  const config: Record<string, unknown> = {
    ...saved,

    ...flags,
    ...("device" in flags
      ? { devices: undefined, ledCount: flags.ledCount }
      : {}),
    ...(consoleOnly ? { livePower: false, liveAnimations: false } : {}),
  };
  const ledCount = config.ledCount;
  if (ledCount !== undefined && ledCount !== 2 && ledCount !== 8)
    throw new Error("LED count must be 2 or 8");
  const devices = config.devices;
  if (devices !== undefined) {
    if (
      !Array.isArray(devices) ||
      !devices.length ||
      devices.some((device) => typeof device !== "string" || !device.trim()) ||
      new Set(devices).size !== devices.length
    )
      throw new Error(
        "devices must be a nonempty array of unique device selectors",
      );
    if (ledCount !== undefined)
      throw new Error("LED count is inferred for devices; omit --led-count");
  }
  const duration = config.duration;
  if (
    duration !== undefined &&
    (typeof duration !== "number" ||
      !Number.isFinite(duration) ||
      duration < 1 ||
      duration > 86400)
  )
    throw new Error("Duration must be 1–86400 seconds");
  const modules = saved.modules === undefined ? ["t3"] : saved.modules;
  if (
    !Array.isArray(modules) ||
    modules.some((id) => id !== "t3" && id !== "openclaw") ||
    new Set(modules).size !== modules.length
  )
    throw new Error(
      "modules must list unique built-in module IDs (t3, openclaw)",
    );
  const approvals = boolean("openclawApprovals", saved);
  const jobs: unknown = saved.openclawJobs ?? [];
  if (
    !Array.isArray(jobs) ||
    jobs.some((id) => typeof id !== "string" || !id.trim()) ||
    new Set(jobs).size !== jobs.length
  )
    throw new Error("openclawJobs must list unique job IDs");
  const enabledModules = modules.includes("t3")
    ? {
        t3: loadEnvironments(
          path,
          profileDirectory,
          saved.serversFile,
          flags,
          duration,
          selectedFile,
        ),
      }
    : {};
  const animationDir = string("animationDir", config);
  return {
    ...parseBrightness(config),
    modules: {
      ...enabledModules,
      ...(modules.includes("openclaw")
        ? {
            openclaw: {
              directory: join(
                stateDirectory,
                "openclaw",
                directoryKey(profileDirectory),
                approvals ? "approvals" : "observer",
              ),
              legacyDirectory: join(
                profileDirectory,
                "modules/openclaw",
                approvals ? "approvals" : "",
              ),
              approvals,
              jobs,
            },
          }
        : {}),
    },
    ledCount,
    duration,
    liveAnimations: boolean("liveAnimations", config),
    json: flags.json === true,
    livePower: boolean("livePower", config),
    device: string("device", config),
    devices: devices as string[] | undefined,
    animationDir:
      animationDir === undefined || isAbsolute(animationDir)
        ? animationDir
        : join(dirname(path), animationDir),
  };
}
