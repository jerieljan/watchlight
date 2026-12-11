import type { Signal } from "../../hub";

const unreadFade = {
  id: "t3.unread-fade",
  priority: 5,
  sharedAsset: true,
  bundledFallback: true,
  animation: "purple-fade",
  durationMs: { 2: 900, 8: 900 },
} as const satisfies Signal;

export const signals = {
  unknown: {
    id: "t3.unknown",
    priority: 60,
    animation: "yellow-idle",
    bundledFallback: true,
  },
  input: {
    id: "t3.input",
    priority: 50,
    sharedAsset: true,
    animation: "amber-pulse",
  },
  failed: {
    id: "t3.failed",
    priority: 40,
    animation: "red-idle",
    bundledFallback: true,
  },
  completed: {
    id: "t3.completed",
    priority: 30,
    animation: "lid-open",
    durationMs: { 2: 4350, 8: 5030 },
  },
  completedHold: {
    id: "t3.completed",
    priority: 30,
    animation: "completion-hold",
    durationMs: { 2: 3450, 8: 4130 },
    bundledFallback: true,
    fadeWhenIdle: unreadFade,
  },
  unread: {
    id: "t3.unread",
    priority: 10,
    sharedAsset: true,
    bundledFallback: true,
    animation: "unread-purple",
    fadeWhenIdle: unreadFade,
  },
  unreadFade,
  remote: { id: "t3.remote", priority: 20, animation: "cyan-scanner" },
  local: { id: "t3.local", priority: 20, animation: "cyan-roll" },
  remoteWait: {
    id: "t3.remote",
    priority: 20,
    animation: "cyan-scanner-slow",
    bundledFallback: true,
  },
  localWait: {
    id: "t3.local",
    priority: 20,
    animation: "cyan-roll-slow",
    bundledFallback: true,
  },
} as const satisfies Record<string, Signal>;
