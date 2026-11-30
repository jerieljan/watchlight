import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { ResolvedOptions } from "./devices";

export function logStartup(
  config: ResolvedOptions,
  modules: readonly string[],
) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const revision = spawnSync(
    "git",
    [
      "--git-dir=.git",
      "--work-tree=.",
      "describe",
      "--always",
      "--exclude=*",
      "--dirty",
    ],
    {
      cwd: root,
      encoding: "utf8",
      timeout: 1000,
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  const build =
    revision.status === 0
      ? `commit ${revision.stdout.trim()}`
      : "commit unavailable";
  const outputs = [
    ...(config.liveAnimations
      ? [`LEDs on ${config.displays.length} display(s)`]
      : []),
    ...(config.livePower ? ["sleep prevention"] : []),
  ];
  console.error(
    [
      `Watchlight (${build}) starting`,
      `modules: ${modules.join(", ") || "none"}`,
      `output: ${outputs.join(" + ") || "console only"}`,
      config.duration === undefined
        ? "until stopped"
        : `duration: ${config.duration}s`,
    ].join(" | "),
  );
}
