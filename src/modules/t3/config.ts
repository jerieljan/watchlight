import { lstatSync, readFileSync, statSync } from "node:fs";
import { join, dirname, isAbsolute } from "node:path";
import { parse, type ParseError } from "jsonc-parser";
import { string, boolean } from "../../config-values";
export interface EnvironmentOptions {
  id: string;
  local: boolean;
  url: string;
  localSession: boolean;
  token: string | undefined;
}
function readEntries(
  path: string,
  privateDirectory: string,
  override: unknown,
  selectedFile?: (path: string) => void,
): unknown[] {
  try {
    let serversFile = override;
    let base = dirname(path);
    if (serversFile === undefined) {
      base = privateDirectory;
      const preferred = "modules/t3/servers.jsonc";
      serversFile = lstatSync(join(base, preferred), {
        throwIfNoEntry: false,
      })
        ? preferred
        : "servers.jsonc";
    }
    if (typeof serversFile !== "string" || !serversFile.trim())
      throw new Error("serversFile must be a nonempty path");
    const serversPath = isAbsolute(serversFile)
      ? serversFile
      : join(base, serversFile);
    selectedFile?.(serversPath);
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
    const serverSettings = parsed as Record<string, unknown>;
    if (Object.keys(serverSettings).some((key) => key !== "environments"))
      throw new Error("serversFile accepts only an environments array");
    if (
      !Array.isArray(serverSettings.environments) ||
      !serverSettings.environments.length
    )
      throw new Error("serversFile requires a nonempty environments array");
    return serverSettings.environments;
  } catch (error) {
    throw new Error(
      error instanceof Error && !("code" in error)
        ? error.message
        : "Cannot read serversFile; check its path and permissions",
    );
  }
}
export function loadEnvironments(
  path: string,
  privateDirectory: string,
  override: unknown,
  flags: Record<string, unknown>,
  duration: number | undefined,
  selectedFile?: (path: string) => void,
) {
  const entries = readEntries(path, privateDirectory, override, selectedFile);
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
    return { id, local, url: url.href, localSession, token };
  });
  if (environments.filter((environment) => environment.localSession).length > 1)
    throw new Error("Only one temporary local session is supported");
  return environments;
}
