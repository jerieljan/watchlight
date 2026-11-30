import type { ResolvedOptions } from "./devices";
import { runController } from "./controller";

// Only the launcher acquires credentials.
process.once("message", async (config: ResolvedOptions) => {
  await runController(config);
  process.disconnect?.();
});
