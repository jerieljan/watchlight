import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, type ParseError } from "jsonc-parser";
import { parseBrightness, type BrightnessOptions } from "./brightness";

export const configDirectory = join(
  process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
  "sidepulse-t3code",
);
export const bundledAnimations = fileURLToPath(
  new URL("../assets/animations/", import.meta.url),
);
export interface EnvironmentOptions {
  id: string;
  local: boolean;
  url: URL;
  localSession: boolean;
  token: string | undefined;
}
export interface Options extends BrightnessOptions {
  environments: EnvironmentOptions[];
  ledCount: 2 | 8 | undefined;
  duration: number | undefined;
  liveAnimations: boolean;
  livePower: boolean;
  device: string | undefined;
  devices: string[] | undefined;
  animationDir: string;
}
export function options(args: string[]): Options {
  let path = join(configDirectory, "config.jsonc");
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
      path = value;
    } else if (valueKey)
      flags[valueKey] =
        key === "--duration" || key === "--led-count" ? Number(value) : value;
  }
  let saved: Record<string, unknown> = {};
  try {
    const errors: ParseError[] = [];
    const parsed: unknown = parse(readFileSync(path, "utf8"), errors, {
      allowTrailingComma: true,
    });
    if (
      errors.length ||
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    )
      throw new Error("Invalid config.jsonc object");
    saved = parsed as Record<string, unknown>;
  } catch (error) {
    throw new Error(
      error instanceof Error && !("code" in error)
        ? error.message
        : "Cannot read required config.jsonc; check its path and permissions",
    );
  }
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
  ]);
  for (const key of Object.keys(saved))
    if (!allowed.has(key))
      throw new Error("Unknown configuration key; see config.example.jsonc");
  if ("devices" in saved && ("device" in saved || "ledCount" in saved))
    throw new Error("Use devices or legacy device/ledCount settings, not both");
  let serverSettings: Record<string, unknown> = {};
  {
    const serversFile =
      saved.serversFile === undefined ? "servers.jsonc" : saved.serversFile;
    if (typeof serversFile !== "string" || !serversFile.trim())
      throw new Error("serversFile must be a nonempty path");
    const serversPath = isAbsolute(serversFile)
      ? serversFile
      : join(dirname(path), serversFile);
    try {
      // URLs are private too. Check permissions before reading any contents.
      if (statSync(serversPath).mode & 0o077)
        throw new Error("serversFile must have permissions 600 (chmod 600)");
      const errors: ParseError[] = [];
      const parsed: unknown = parse(readFileSync(serversPath, "utf8"), errors, {
        allowTrailingComma: true,
      });
      if (
        errors.length ||
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      )
        throw new Error("Invalid serversFile JSONC object");
      serverSettings = parsed as Record<string, unknown>;
      if (Object.keys(serverSettings).some((key) => key !== "environments"))
        throw new Error("serversFile accepts only an environments array");
      if (
        !Array.isArray(serverSettings.environments) ||
        !serverSettings.environments.length
      )
        throw new Error("serversFile requires a nonempty environments array");
    } catch (error) {
      throw new Error(
        error instanceof Error && !("code" in error)
          ? error.message
          : "Cannot read serversFile; check its path and permissions",
      );
    }
  }
  const config: Record<string, unknown> = {
    ...saved,
    ...serverSettings,
    ...flags,
    ...("device" in flags
      ? { devices: undefined, ledCount: flags.ledCount }
      : {}),
    ...(consoleOnly ? { livePower: false, liveAnimations: false } : {}),
  };
  const string = (key: string, source = config): string | undefined => {
    const value = source[key];
    if (value !== undefined && (typeof value !== "string" || !value.trim()))
      throw new Error(`Invalid ${key}`);
    return value as string | undefined;
  };
  const boolean = (key: string, source = config): boolean => {
    const value = source[key] ?? false;
    if (typeof value !== "boolean") throw new Error(`Invalid ${key}`);
    return value;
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
  const entries = serverSettings.environments as unknown[];
  if (
    entries.length > 1 &&
    (process.env.T3_URL ||
      process.env.T3_TOKEN ||
      "url" in flags ||
      "localSession" in flags)
  )
    throw new Error("Connection overrides require a single environment");
  const ids = new Set<string>();
  const origins = new Set<string>();
  const environments = entries.map((entry: unknown): EnvironmentOptions => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry))
      throw new Error("Invalid environment entry");
    const source = entry as Record<string, unknown>;
    if (
      Object.keys(source).some(
        (key) => !["id", "url", "token", "localSession", "local"].includes(key),
      )
    )
      throw new Error("Unknown environment key");
    const connection =
      entries.length === 1
        ? {
            ...source,
            ...(process.env.T3_URL ? { url: process.env.T3_URL } : {}),
            ...(process.env.T3_TOKEN ? { token: process.env.T3_TOKEN } : {}),
            ...flags,
          }
        : source;
    const local = source.local === undefined ? false : source.local;
    if (typeof local !== "boolean") throw new Error("Invalid local");
    const id = string("id", source);
    if (!id || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(id) || ids.has(id))
      throw new Error(
        "Environment IDs must be unique, 1–64 letters, digits, underscores or hyphens",
      );
    ids.add(id);
    let url: URL;
    try {
      url = new URL(string("url", connection) ?? "");
    } catch {
      throw new Error(
        "Supply a valid T3 URL in servers.jsonc, T3_URL, or --url",
      );
    }
    const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (
      !(url.protocol === "https:" || (url.protocol === "http:" && loopback)) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/"
    )
      throw new Error(
        "Use an HTTPS server origin, or HTTP on loopback, without credentials or query parameters",
      );
    if (origins.has(url.origin))
      throw new Error("Duplicate environment origin");
    origins.add(url.origin);
    const localSession = boolean("localSession", connection);
    const token = string("token", connection);
    if (localSession && (!loopback || token))
      throw new Error(
        "Local sessions require loopback and no saved or environment token",
      );
    if (!localSession && !token)
      throw new Error(
        "Supply a token in servers.jsonc or T3_TOKEN, or use --local-session",
      );
    if (localSession && (duration === undefined || duration > 300))
      throw new Error(
        "Temporary local sessions require --duration up to 300 seconds; use your own token for continuous operation",
      );
    return { id, local, url, localSession, token };
  });
  if (environments.filter((environment) => environment.localSession).length > 1)
    throw new Error("Only one temporary local session is supported");
  const animationDir = string("animationDir") ?? bundledAnimations;
  return {
    ...parseBrightness(config),
    environments,
    ledCount,
    duration,
    liveAnimations: boolean("liveAnimations"),
    livePower: boolean("livePower"),
    device: string("device"),
    devices: devices as string[] | undefined,
    animationDir: isAbsolute(animationDir)
      ? animationDir
      : join(dirname(path), animationDir),
  };
}
