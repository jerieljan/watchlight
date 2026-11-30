import type { Signal } from "../../hub";

export const signals = {
  unknown: { id: "t3.unknown", priority: 60, animation: "purple-idle" },
  input: {
    id: "t3.input",
    priority: 50,
    sharedAsset: true,
    animation: "amber-pulse",
  },
  failed: { id: "t3.failed", priority: 40, animation: "ember-idle" },
  completed: {
    id: "t3.completed",
    priority: 30,
    animation: "lid-open",
    durationMs: { 2: 4350, 8: 5030 },
  },
  remote: { id: "t3.remote", priority: 20, animation: "cyan-scanner" },
  local: { id: "t3.local", priority: 20, animation: "cyan-roll" },
} as const satisfies Record<string, Signal>;
