import { runController } from "./controller";
import type { ResolvedOptions } from "./devices";

let started = false;
const abort = () => {
  if (!started) process.exit(1);
};
const startupTimeout = setTimeout(abort, 10_000);
process.once("disconnect", abort);
process.once("SIGINT", abort);
process.once("SIGTERM", abort);
process.once("SIGHUP", abort);
if (!process.connected) abort();

// Only the launcher acquires credentials.
process.once(
  "message",
  async ({
    config,
    lockDirectory,
  }: {
    config: ResolvedOptions;
    lockDirectory: string;
  }) => {
    started = true;
    clearTimeout(startupTimeout);
    process.off("disconnect", abort);
    process.off("SIGINT", abort);
    process.off("SIGTERM", abort);
    process.off("SIGHUP", abort);
    await runController(config, lockDirectory);
    process.disconnect?.();
  },
);
