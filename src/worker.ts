import type { ResolvedOptions } from "./devices";
import { runController } from "./controller";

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
    await runController(config, lockDirectory);
    process.disconnect?.();
  },
);
