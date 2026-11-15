import { networkInterfaces } from "node:os";
import { Effect } from "effect";

export type RecoveryReason = "network changed" | "execution resumed";

function networkSignature() {
  return Object.entries(networkInterfaces())
    .flatMap(([name, addresses]) =>
      (addresses ?? []).map(
        (address) =>
          `${name}/${address.family}/${address.address}/${address.netmask}/${address.scopeid ?? ""}`,
      ),
    )
    .sort()
    .join("\n");
}

/** One shared, lightweight check for interface changes and suspension gaps. */
export class RecoverySignals {
  private listeners = new Set<(reason: RecoveryReason) => void>();
  private previousTime = Date.now();
  private previousNetwork: string | undefined;

  constructor(private readonly readNetwork = networkSignature) {}

  check() {
    const now = Date.now();
    let reason: RecoveryReason | undefined;
    if (now - this.previousTime > 15_000) reason = "execution resumed";
    this.previousTime = now;
    try {
      const network = this.readNetwork();
      if (
        this.previousNetwork !== undefined &&
        network !== this.previousNetwork
      )
        reason = "network changed";
      this.previousNetwork = network;
    } catch {
      // An unavailable interface snapshot must not stop healthy subscriptions.
    }
    if (reason) for (const listener of [...this.listeners]) listener(reason);
  }

  start() {
    this.check();
    const timer = setInterval(() => this.check(), 5_000);
    return () => {
      clearInterval(timer);
      this.listeners.clear();
    };
  }

  subscribe(listener: (reason: RecoveryReason) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  wait() {
    return Effect.callback<RecoveryReason>((resume) => {
      const unsubscribe = this.subscribe((reason) => {
        unsubscribe();
        resume(Effect.succeed(reason));
      });
      return Effect.sync(unsubscribe);
    });
  }
}

export function reconnectDelay(attempt: number, random = Math.random()) {
  const ceiling = Math.min(300_000, 1_000 * 2 ** Math.min(attempt, 9));
  return Math.round(ceiling * (0.5 + random / 2));
}
