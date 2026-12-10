import { Effect } from "effect";
import { SidepulseCommandError } from "./errors";

function excerpt(text: string): string | undefined {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return undefined;
  return cleaned.length > 200 ? `${cleaned.slice(0, 197)}...` : cleaned;
}

export function sidepulseCommand(args: string[], input?: string) {
  const subcommand = args[0] ?? "command";
  return Effect.tryPromise({
    try: async (signal) => {
      const child = Bun.spawn(["sidepulse", ...args], {
        stdin: input === undefined ? "ignore" : new Blob([input]),
        stdout: "pipe",
        stderr: "pipe",
      });
      let timedOut = false;
      const kill = () => child.kill("SIGKILL");
      signal.addEventListener("abort", kill, { once: true });
      const timeout = setTimeout(() => {
        timedOut = true;
        kill();
      }, 5000);
      try {
        const [out, err, code] = await Promise.all([
          new Response(child.stdout).text(),
          new Response(child.stderr).text(),
          child.exited,
        ]);
        if (code !== 0) {
          const detail = excerpt(err);
          const suffix = detail ? `: ${detail}` : "";
          throw new SidepulseCommandError({
            command: subcommand,
            exitCode: timedOut ? undefined : code,
            timedOut,
            stderr: detail,
            message: timedOut
              ? `Sidepulse ${subcommand} command timed out`
              : `Sidepulse ${subcommand} command failed with exit code ${code}${suffix}`,
          });
        }
        return out;
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener("abort", kill);
      }
    },
    catch: (error) =>
      error instanceof SidepulseCommandError
        ? error
        : new SidepulseCommandError({
            command: subcommand,
            message: `Sidepulse ${subcommand} command failed or timed out`,
          }),
  });
}
