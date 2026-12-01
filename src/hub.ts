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
          pending: new Map<Signal, number>(),
        },
      ]),
    );
  }
  trigger(signal: Signal, now: number) {
    if (!signal.durationMs) throw new Error("Finite signal needs a duration");
    for (const display of this.displays.values())
      if (now >= (display.pending.get(signal) ?? 0))
        display.pending.set(signal, now + signal.durationMs[display.ledCount]);
  }
  cancel(signal: Signal) {
    for (const display of this.displays.values())
      display.pending.delete(signal);
  }
  written(id: string, signal: Signal | undefined, now: number) {
    const display = this.displays.get(id);
    if (!display) return;
    const idleFade = display.playing?.fadeWhenIdle;
    display.playing = signal;
    if (
      signal?.durationMs &&
      (display.pending.has(signal) || signal === idleFade)
    )
      display.pending.set(signal, now + signal.durationMs[display.ledCount]);
  }
  select(id: string, observations: readonly Observation[], now: number) {
    return this.rank(id, observations, now)[0];
  }
  rank(id: string, observations: readonly Observation[], now: number) {
    const display = this.displays.get(id);
    if (!display) throw new Error("Unknown display");
    for (const [signal, until] of display.pending)
      if (now >= until) display.pending.delete(signal);
    const candidates = [
      ...observations.flatMap((o) => o.signals),
      ...display.pending.keys(),
    ];
    candidates.sort(
      (a, b) =>
        b.priority - a.priority ||
        Number(b.id === display.winner) - Number(a.id === display.winner) ||
        a.id.localeCompare(b.id),
    );
    if (!candidates.length && display.playing?.fadeWhenIdle)
      candidates.push(display.playing.fadeWhenIdle);
    const winner = candidates[0];
    // A finite event interrupted after playback started is consumed.
    if (display.playing && display.playing !== winner) {
      display.pending.delete(display.playing);
    }
    if (this.preview && display.playing !== winner)
      this.written(id, winner, now);
    display.winner = winner?.id ?? "";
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
