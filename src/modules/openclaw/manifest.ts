import type { Signal } from "../../hub";

export const signals = {
  working: {
    id: "openclaw.working",
    priority: 20,
    animation: "orange-roll",
    bundledFallback: true,
  },
  waiting: {
    id: "openclaw.working",
    priority: 20,
    animation: "orange-roll-slow",
    bundledFallback: true,
  },
  completed: {
    id: "openclaw.completed",
    priority: 30,
    animation: "lid-open",
    durationMs: { 2: 4350, 8: 5030 },
    bundledFallback: true,
  },
  failed: {
    id: "openclaw.failed",
    priority: 40,
    animation: "ember-idle",
    bundledFallback: true,
  },
  attention: {
    id: "openclaw.attention",
    priority: 50,
    animation: "amber-pulse",
    sharedAsset: true,
    bundledFallback: true,
  },
} as const satisfies Record<string, Signal>;
