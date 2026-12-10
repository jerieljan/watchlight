import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, realpathSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import {
  basename,
  delimiter,
  dirname,
  isAbsolute,
  join,
  resolve,
} from "node:path";

const app = "watchlight";

function userBase(value: string | undefined, ...fallback: string[]) {
  return value && isAbsolute(value) ? value : join(homedir(), ...fallback);
}

function systemBases(value: string | undefined, defaults: string[]) {
  const paths = value?.split(delimiter).filter(isAbsolute) ?? [];
  return paths.length ? paths : defaults;
}

export const configDirectory = join(
  userBase(process.env.XDG_CONFIG_HOME, ".config"),
  app,
);
export const systemConfigDirectories = systemBases(
  process.env.XDG_CONFIG_DIRS,
  ["/etc/xdg"],
).map((base) => join(base, app));
export const animationDirectories = [
  userBase(process.env.XDG_DATA_HOME, ".local", "share"),
  ...systemBases(process.env.XDG_DATA_DIRS, ["/usr/local/share", "/usr/share"]),
].map((base) => join(base, app, "animations"));
export const stateDirectory = join(
  userBase(process.env.XDG_STATE_HOME, ".local", "state"),
  app,
);

function canonicalDirectory(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    const parent = dirname(path);
    // Resolve existing ancestors so creating a missing profile later keeps its key.
    return parent === path
      ? path
      : join(canonicalDirectory(parent), basename(path));
  }
}

export function directoryKey(directory: string) {
  return createHash("sha256")
    .update(canonicalDirectory(resolve(directory)))
    .digest("hex");
}

function privateDirectory(path: string, uid: number, create: boolean) {
  if (create && !lstatSync(path, { throwIfNoEntry: false })) {
    try {
      mkdirSync(path, { mode: 0o700 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  const entry = lstatSync(path, { throwIfNoEntry: false });
  if (
    entry &&
    (!entry.isDirectory() ||
      entry.uid !== uid ||
      (entry.mode & 0o7777) !== 0o700)
  )
    throw new Error(
      `Watchlight runtime directory must be owned by you with permissions 700: ${path}`,
    );
  return Boolean(entry);
}

function usableTempDirectory(path: string, uid: number) {
  if (!isAbsolute(path)) return false;
  try {
    const entry = statSync(path);
    return (
      entry.isDirectory() &&
      ((entry.uid === uid && !(entry.mode & 0o022)) ||
        ((entry.uid === 0 || entry.uid === uid) &&
          Boolean(entry.mode & 0o1000)))
    );
  } catch {
    return false;
  }
}

let warnedRuntimeFallback = false;

export function runtimeProfile(create: boolean) {
  const uid = process.geteuid?.();
  if (uid === undefined) throw new Error("Watchlight requires a Unix user ID");
  const xdg = process.env.XDG_RUNTIME_DIR;
  let base: string | undefined;
  if (xdg && isAbsolute(xdg)) {
    try {
      const entry = statSync(xdg);
      if (
        entry.isDirectory() &&
        entry.uid === uid &&
        (entry.mode & 0o7777) === 0o700
      )
        base = join(xdg, app);
    } catch {
      // Use the private temporary fallback if the session directory is unavailable.
    }
  }
  if (!base) {
    const temp = tmpdir();
    const parent = usableTempDirectory(temp, uid) ? temp : "/tmp";
    if (!usableTempDirectory(parent, uid))
      throw new Error("Cannot find a safe temporary directory for Watchlight");
    base = join(parent, `${app}-${uid}`);
    if (create && !warnedRuntimeFallback) {
      warnedRuntimeFallback = true;
      console.error(
        `Warning: XDG_RUNTIME_DIR is unset or unusable. Using ${base}.`,
      );
    }
  }
  const profile = join(base, directoryKey(configDirectory));
  if (privateDirectory(base, uid, create))
    privateDirectory(profile, uid, create);
  return profile;
}
