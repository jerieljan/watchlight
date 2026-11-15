import type { EnvironmentOptions, Options } from "./config";
import { runController } from "./controller";

// A private IPC entry point. The launcher owns credentials and recovery.
type WorkerOptions = Omit<Options, "environments"> & {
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
