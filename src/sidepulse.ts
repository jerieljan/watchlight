import { Effect } from "effect";

export function sidepulseCommand(args: string[], input?: string) {
  return Effect.tryPromise({
    try: async (signal) => {
      const child = Bun.spawn(["sidepulse", ...args], {
        stdin: input === undefined ? "ignore" : new Blob([input]),
        stdout: "pipe",
        stderr: "pipe",
      });
      const kill = () => child.kill("SIGKILL");
      signal.addEventListener("abort", kill, { once: true });
      const timeout = setTimeout(kill, 5000);
      try {
        const [out, , code] = await Promise.all([
          new Response(child.stdout).text(),
          new Response(child.stderr).text(),
          child.exited,
        ]);
        if (code !== 0) throw new Error("command failed");
        return out;
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener("abort", kill);
      }
    },
    catch: () => new Error(`Sidepulse ${args[0]} command failed or timed out`),
  });
}
