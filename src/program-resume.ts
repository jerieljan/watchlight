import { createHash } from "node:crypto";
import { writeSync } from "node:fs";
import { resolve } from "node:path";
import {
  animationDirectories,
  configDirectory,
  runtimeProfile,
  stateDirectory,
} from "./paths";

// A restored shell can have different XDG roots or select a different private
// settings file. Check paths before acquiring the lock or touching any outputs.
export function resumeProfile(files: string[]) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        configDirectory,
        stateDirectory,
        runtimeProfile(false),
        animationDirectories,
        files.map((file) => resolve(file)),
      ]),
    )
    .digest("hex");
}

export function canResume(args: string[], duration: number | undefined) {
  return (
    duration === undefined &&
    !args.includes("--url") &&
    !args.includes("--local-session") &&
    !process.env.T3_URL &&
    !process.env.T3_TOKEN &&
    !process.env.WATCHLIGHT_OPENCLAW_BOOTSTRAP_TOKEN
  );
}

export function terminalResume(token: string | undefined, argv: string[]) {
  if (
    !token ||
    !/^[A-Za-z0-9_-]{22,64}$/.test(token) ||
    !process.stdin.isTTY ||
    !process.stdout.isTTY ||
    !process.stderr.isTTY
  )
    return;

  const cwd = process.cwd();
  if (argv.length > 64 || [cwd, ...argv].some((s) => /\p{Cc}/u.test(s))) return;
  const encode = (s: string) => Buffer.from(s).toString("base64");
  const command = `argv=${argv.map(encode).join(",")}:cwd=${encode(cwd)}`;
  function send(fields: string) {
    const body = `pid=${process.pid}:time=${Math.floor(Date.now() / 1000)}:${fields}`;
    // OSC 7577 intentionally specifies plain SHA-256 over `body:token`, not HMAC.
    const mac = createHash("sha256").update(`${body}:${token}`).digest("hex");
    const sequence = `\x1b]7577;${body}:mac=${mac}\x1b\\`;
    if (sequence.length > 2048) return false;
    try {
      return writeSync(2, sequence) === sequence.length;
    } catch {
      // A closing terminal can no longer accept a resume hint.
      return false;
    }
  }

  const report = () => send(command);
  if (!report()) return;
  process.on("SIGCONT", report);
  return {
    clear: () => send("clear=1"),
    close: () => process.off("SIGCONT", report),
  };
}
