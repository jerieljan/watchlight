import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, type ParseError } from "jsonc-parser";

export const configDirectory = join(
  process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
  "sidepulse-t3code",
);
export const bundledAnimations = fileURLToPath(
  new URL("../assets/animations/", import.meta.url),
);
export interface Options {
  url: URL;
  ledCount: 2 | 8;
  duration: number | undefined;
  localSession: boolean;
  token: string | undefined;
  liveAnimations: boolean;
  livePower: boolean;
  device: string;
  animationDir: string;
}
export function options(args: string[]): Options {
  let path = join(configDirectory, "config.jsonc");
  let explicitPath = false;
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
      explicitPath = true;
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
    if (saved.token && statSync(path).mode & 0o077)
      throw new Error(
        "Config containing a token must have permissions 600 (chmod 600)",
      );
  } catch (error) {
    if (
      !(
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ENOENT" &&
        !explicitPath
      )
    )
      throw new Error(
        error instanceof Error && !("code" in error)
          ? error.message
          : "Cannot read configuration file",
      );
  }
  const allowed = new Set([
    "url",
    "token",
    "ledCount",
    "duration",
    "localSession",
    "liveAnimations",
    "livePower",
    "device",
    "animationDir",
  ]);
  for (const key of Object.keys(saved))
    if (!allowed.has(key))
      throw new Error("Unknown configuration key; see config.example.jsonc");
  const config: Record<string, unknown> = {
    ...saved,
    ...(process.env.T3_URL ? { url: process.env.T3_URL } : {}),
    ...(process.env.T3_TOKEN ? { token: process.env.T3_TOKEN } : {}),
    ...flags,
    ...(consoleOnly ? { livePower: false, liveAnimations: false } : {}),
  };
  const string = (key: string, fallback?: string): string | undefined => {
    const value = config[key] ?? fallback;
    if (value !== undefined && (typeof value !== "string" || !value.trim()))
      throw new Error(`Invalid ${key}`);
    return value as string | undefined;
  };
  const boolean = (key: string): boolean => {
    const value = config[key] ?? false;
    if (typeof value !== "boolean") throw new Error(`Invalid ${key}`);
    return value;
  };
  const ledCount = config.ledCount ?? 8;
  if (ledCount !== 2 && ledCount !== 8)
    throw new Error("LED count must be 2 or 8");
  const duration = config.duration;
  if (
    duration !== undefined &&
    (typeof duration !== "number" ||
      !Number.isFinite(duration) ||
      duration < 1 ||
      duration > 86400)
  )
    throw new Error("Duration must be 1–86400 seconds");
  let url: URL;
  try {
    url = new URL(string("url") ?? "");
  } catch {
    throw new Error("Supply a valid T3 URL in config, T3_URL, or --url");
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
  const localSession = boolean("localSession");
  const token = string("token");
  if (localSession && (!loopback || token))
    throw new Error(
      "Local sessions require loopback and no saved or environment token",
    );
  if (!localSession && !token)
    throw new Error(
      "Supply a token in config or T3_TOKEN, or use --local-session",
    );
  if (localSession && (duration === undefined || duration > 300))
    throw new Error(
      "Temporary local sessions require --duration up to 300 seconds; use your own token for continuous operation",
    );
  const animationDir = string("animationDir") ?? bundledAnimations;
  return {
    url,
    ledCount,
    duration,
    localSession,
    token,
    liveAnimations: boolean("liveAnimations"),
    livePower: boolean("livePower"),
    device: string("device") ?? "/Volumes/SidePulse",
    animationDir: isAbsolute(animationDir)
      ? animationDir
      : join(dirname(path), animationDir),
  };
}
