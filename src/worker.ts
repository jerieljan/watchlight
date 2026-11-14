import type { Options } from "./config";
import { runController } from "./controller";

// A private IPC entry point. The launcher owns credentials and recovery.
process.once("message", async (message: Options & { url: string }) => {
  await runController({ ...message, url: new URL(message.url) });
  process.disconnect?.();
});
