import type { EnvironmentOptions } from "./config";
import type { ResolvedOptions } from "./devices";
import { runController } from "./controller";

// A private IPC entry point. The launcher owns credentials and recovery.
type WorkerOptions = Omit<ResolvedOptions, "environments"> & {
  environments: (Omit<EnvironmentOptions, "url"> & { url: string })[];
};
process.once("message", async (message: WorkerOptions) => {
  await runController({
    ...message,
    environments: message.environments.map((environment) => ({
      ...environment,
      url: new URL(environment.url),
    })),
  });
  process.disconnect?.();
});
