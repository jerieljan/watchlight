import { Effect, Schema } from "effect";
import type { EnvironmentOptions } from "./config";

const decodeIssued = Schema.decodeUnknownSync(
  Schema.Struct({ sessionId: Schema.String, token: Schema.String }),
);
// Never invoke a shell, persist credentials, or print the CLI's secret-bearing output.
function cli(args: string[]) {
  return Effect.tryPromise({
    try: async (signal) => {
      const child = Bun.spawn(["t3", ...args], {
        stdout: "pipe",
        stderr: "pipe",
        stdin: "ignore",
      });
      const kill = () => child.kill("SIGKILL");
      signal.addEventListener("abort", kill, { once: true });
      const timeout = setTimeout(kill, 15_000);
      try {
        const [stdout, stderr, code] = await Promise.all([
          new Response(child.stdout).text(),
          new Response(child.stderr).text(),
          child.exited,
        ]);
        if (code !== 0) throw new Error("T3 credential command failed");
        if (stderr.trim())
          console.error(
            "T3 credential command emitted diagnostics (suppressed to protect credentials)",
          );
        return stdout;
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener("abort", kill);
      }
    },
    catch: () =>
      new Error("T3 credential command failed; inspect the CLI separately"),
  });
}
function credentials(config: EnvironmentOptions) {
  if (!config.localSession)
    return config.token
      ? Effect.succeed(config.token)
      : Effect.fail(new Error("Missing T3 credential"));
  return Effect.acquireRelease(
    Effect.gen(function* () {
      const output = yield* cli([
        "auth",
        "session",
        "issue",
        "--scope",
        "orchestration:read",
        "--ttl",
        "10m",
        "--label",
        "watchlight-local-session",
        "--json",
      ]);
      return yield* Effect.try({
        try: () => decodeIssued(JSON.parse(output)),
        catch: () =>
          new Error(
            "Cannot decode issued credential; it expires in ten minutes",
          ),
      });
    }),
    (session) =>
      cli(["auth", "session", "revoke", session.sessionId]).pipe(
        Effect.match({
          onSuccess: () => {
            console.error("Temporary T3 credential revoked");
          },
          onFailure: () => {
            console.error(
              "Could not revoke temporary T3 credential; it expires within ten minutes",
            );
          },
        }),
      ),
  ).pipe(Effect.map((session) => session.token));
}

export function prepareT3(environments: EnvironmentOptions[]) {
  return Effect.forEach(environments, (environment) =>
    credentials(environment).pipe(
      Effect.map((token) => ({ ...environment, token, localSession: false })),
    ),
  );
}
