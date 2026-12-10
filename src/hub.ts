import type { Effect, Scope } from "effect";

export type Power = "working" | "idle" | "unknown";
export interface Signal {
  id: string;
  sharedAsset?: boolean;
  bundledFallback?: boolean;
  fadeWhenIdle?: Signal;
  priority: number;
  animation: string;
  durationMs?: Readonly<Record<2 | 8, number>>;
}
export interface Observation {
  signals: readonly Signal[];
  power?: Power;
  summary?: string;
  details?: Record<string, unknown>;
}
export interface Source {
  id: string;
  manifest: Readonly<Record<string, Signal>>;
  observe(now: number): Observation;
  run(changed: () => void): Effect.Effect<void, Error, Scope.Scope>;
}

export class Hub {
  private readonly displays;
  private nextInstance = 1;
  constructor(
    displays: readonly { id: string; ledCount: 2 | 8 }[],
    private readonly preview = false,
  ) {
    this.displays = new Map(
      displays.map(({ id, ledCount }) => [
        id,
        {
          ledCount,
          winner: "",
          playing: undefined as Signal | undefined,
          playingInstance: undefined as number | undefined,
          pending: new Map<Signal, { until: number; instance: number }>(),
          pendingFade: undefined as
            | { signal: Signal; instance: number }
            | undefined,
        },
      ]),
    );
  }
  trigger(signal: Signal, now: number) {
    if (!signal.durationMs) throw new Error("Finite signal needs a duration");
    const instance = this.nextInstance++;
    for (const display of this.displays.values()) {
      const existing = display.pending.get(signal);
      if (!existing || now >= existing.until)
        display.pending.set(signal, {
          until: now + signal.durationMs[display.ledCount],
          instance,
        });
    }
  }
  cancel(signal: Signal) {
    for (const display of this.displays.values()) {
      display.pending.delete(signal);
      if (display.pendingFade?.signal === signal)
        display.pendingFade = undefined;
    }
  }
  written(
    id: string,
    signal: Signal | undefined,
    now: number,
    finiteInstance?: number,
  ) {
    const display = this.displays.get(id);
    if (!display) return;
    const idleFade = display.playing?.fadeWhenIdle;
    display.playing = signal;
    display.playingInstance = finiteInstance;
    if (display.pendingFade?.signal === signal) display.pendingFade = undefined;
    if (
      signal?.durationMs &&
      (display.pending.has(signal) || signal === idleFade)
    ) {
      const instance =
        finiteInstance ??
        display.pending.get(signal)?.instance ??
        this.nextInstance++;
      display.playingInstance = instance;
      display.pending.set(signal, {
        until: now + signal.durationMs[display.ledCount],
        instance,
      });
    }
  }
  select(id: string, observations: readonly Observation[], now: number) {
    return this.commit(id, observations, now).signal;
  }
  commit(id: string, observations: readonly Observation[], now: number) {
    const display = this.displays.get(id);
    if (!display) throw new Error("Unknown display");
    for (const [signal, entry] of display.pending)
      if (now >= entry.until) display.pending.delete(signal);
    const candidates = this.rank(id, observations, now);
    const winner = candidates[0];
    // A finite event interrupted after playback started is consumed.
    if (display.playing && display.playing !== winner) {
      display.pending.delete(display.playing);
    }
    let finiteInstance: number | undefined;
    if (winner?.durationMs) {
      const entry = display.pending.get(winner);
      if (entry) {
        finiteInstance = entry.instance;
      } else {
        if (display.pendingFade?.signal !== winner)
          display.pendingFade = {
            signal: winner,
            instance: this.nextInstance++,
          };
        finiteInstance = display.pendingFade.instance;
      }
    } else {
      display.pendingFade = undefined;
    }
    if (
      this.preview &&
      (display.playing !== winner ||
        (finiteInstance !== undefined &&
          display.playingInstance !== finiteInstance))
    )
      this.written(id, winner, now, finiteInstance);
    display.winner = winner?.id ?? "";
    return { signal: winner, finiteInstance };
  }
  rank(id: string, observations: readonly Observation[], now: number) {
    const display = this.displays.get(id);
    if (!display) throw new Error("Unknown display");
    const activePending: Signal[] = [];
    for (const [signal, entry] of display.pending)
      if (now < entry.until) activePending.push(signal);
    const candidates = [
      ...observations.flatMap((o) => o.signals),
      ...activePending,
    ];
    candidates.sort(
      (a, b) =>
        b.priority - a.priority ||
        Number(b.id === display.winner) - Number(a.id === display.winner) ||
        a.id.localeCompare(b.id),
    );
    if (!candidates.length && display.playing?.fadeWhenIdle)
      candidates.push(display.playing.fadeWhenIdle);
    return candidates;
  }
}
export function powerIntent(observations: readonly Observation[]): Power {
  const claims = observations.flatMap((o) => (o.power ? [o.power] : []));
  return claims.includes("working")
    ? "working"
    : !claims.length || claims.includes("unknown")
      ? "unknown"
      : "idle";
}
