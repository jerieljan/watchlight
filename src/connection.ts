import { Effect } from "effect";
import {
  decodeConfig,
  decodeEvent,
  decodeFrame,
  decodeSession,
  decodeTicket,
} from "./protocol";
import { reconnectDelay, type RecoverySignals } from "./recovery";
import type { ActivityState } from "./state";

export class ConnectionError extends Error {
  constructor(
    message: string,
    readonly retryable = true,
  ) {
    super(message);
  }
}
const safeFailure = (message: string) => new ConnectionError(message);

function getJson(base: URL, path: string, token: string, method = "GET") {
  return Effect.tryPromise({
    try: async (signal) => {
      const response = await fetch(new URL(path, base), {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "x-t3-orchestration-protocol": "2",
        },
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
        redirect: "error",
      });
      if (!response.ok)
        throw new ConnectionError(
          `T3 request failed with HTTP ${response.status}`,
          response.status !== 401 && response.status !== 403,
        );
      return response.json() as Promise<unknown>;
    },
    catch: (error) =>
      error instanceof ConnectionError
        ? error
        : safeFailure("T3 request failed"),
  });
}

export function connect(
  base: URL,
  token: string,
  state: ActivityState,
  changed: () => void,
  recovery: RecoverySignals,
  synchronized: () => void,
) {
  return Effect.gen(function* () {
    state.connecting();
    changed();
    const sessionValue = yield* getJson(base, "/api/auth/session", token);
    yield* Effect.try({
      try: () => {
        const session = decodeSession(sessionValue);
        const permissions = session.permissions ?? session.scopes;
        if (
          !permissions.includes("orchestration:read") ||
          permissions.some((p) => p !== "orchestration:read")
        ) {
          throw new Error("scope");
        }
      },
      catch: () =>
        new ConnectionError(
          "A session with only orchestration:read is required",
          false,
        ),
    });
    const ticketValue = yield* getJson(
      base,
      "/api/auth/websocket-ticket/rpc",
      token,
      "POST",
    );
    const ticket = yield* Effect.try({
      try: () => decodeTicket(ticketValue).ticket,
      catch: () =>
        new ConnectionError("Unsupported WebSocket ticket response", false),
    });
    const url = new URL("/ws", base);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("wsTicket", ticket);
    url.searchParams.set("orchestrationProtocol", "2");
    url.searchParams.set("clientCapabilities", "settingsSecretReferences");
    yield* Effect.callback<void, ConnectionError>((resume) => {
      const ws = new WebSocket(url);
      let ended = false;
      let subscribed = false;
      let lastMessage = performance.now();
      const started = lastMessage;
      let heartbeat: ReturnType<typeof setInterval> | undefined;
      let probe: ReturnType<typeof setTimeout> | undefined;
      let unsubscribe = () => {};
      const cleanup = () => {
        ended = true;
        if (heartbeat) clearInterval(heartbeat);
        if (probe) clearTimeout(probe);
        unsubscribe();
        ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
        ws.close();
      };
      const finish = (error: ConnectionError) => {
        if (ended) return;
        // Callback cleanup runs on interruption, not on a resumed failure.
        // Close failed sockets and heartbeats before retrying or isolating them.
        cleanup();
        state.disconnected();
        changed();
        resume(Effect.fail(error));
      };
      const send = (message: object) => ws.send(JSON.stringify(message));
      ws.onopen = () =>
        send({
          _tag: "Request",
          id: "1",
          tag: "subscribeServerConfig",
          payload: {},
          headers: [],
        });
      ws.onmessage = (event) => {
        if (ended) return;
        lastMessage = performance.now();
        try {
          if (typeof event.data !== "string" || event.data.length > 16_000_000)
            throw new Error("frame");
          for (const line of event.data.trim().split("\n")) {
            const frame = decodeFrame(JSON.parse(line));
            if (probe) {
              clearTimeout(probe);
              probe = undefined;
            }
            if (frame._tag === "Ping") {
              send({ _tag: "Pong" });
              continue;
            }
            if (frame._tag === "Pong") continue;
            if (frame._tag === "Exit" || frame._tag === "Defect") {
              finish(
                new ConnectionError("T3 subscription ended or was rejected"),
              );
              return;
            }
            if (frame._tag !== "Chunk" || !frame.requestId || !frame.values)
              throw new Error("frame");
            for (const value of frame.values) {
              if (frame.requestId === "1" && !subscribed) {
                const config = decodeConfig(value);
                console.error(
                  `[${state.id}] T3 ${config.config.environment.serverVersion}; protocol 2; read-only activity stream`,
                );
                send({
                  _tag: "Request",
                  id: "2",
                  tag: "orchestration.subscribeShell",
                  headers: [],
                  payload: {
                    requestCompletionMarker: true,
                    ...(state.sequence === undefined
                      ? {}
                      : { afterSequence: state.sequence }),
                  },
                });
                subscribed = true;
              } else if (frame.requestId === "2") {
                const update = decodeEvent(value);
                state.apply(update, performance.now());
                if (update.kind === "synchronized") synchronized();
                if (update.kind === "snapshot-required") {
                  finish(new ConnectionError("T3 requires a fresh snapshot"));
                  return;
                }
              }
            }
            changed();
            send({ _tag: "Ack", requestId: frame.requestId });
          }
        } catch {
          // Never include frames, URLs, server error bodies or tokens in diagnostics.
          finish(
            new ConnectionError(
              "Unsupported T3 stream data; check server compatibility",
              false,
            ),
          );
        }
      };
      ws.onerror = () => finish(safeFailure("T3 socket error"));
      ws.onclose = () => finish(safeFailure("T3 socket closed"));
      unsubscribe = recovery.subscribe((reason) => {
        if (ended || probe) return;
        if (state.health !== "live" || ws.readyState !== WebSocket.OPEN) {
          finish(safeFailure(`T3 synchronization interrupted: ${reason}`));
          return;
        }
        console.error(`[${state.id}] ${reason}; checking T3 connection`);
        probe = setTimeout(
          () => finish(safeFailure("T3 recovery probe timed out")),
          15_000,
        );
        try {
          send({ _tag: "Ping" });
        } catch {
          finish(safeFailure("T3 recovery probe failed"));
        }
      });
      heartbeat = setInterval(() => {
        const now = performance.now();
        if (state.health !== "live" && now - started > 15_000) {
          finish(safeFailure("T3 synchronization timed out"));
        } else if (!probe && now - lastMessage > 45_000) {
          finish(safeFailure("T3 heartbeat timed out"));
        } else if (ws.readyState === WebSocket.OPEN) send({ _tag: "Ping" });
      }, 5_000);
      return Effect.sync(cleanup);
    });
  });
}

export function follow(
  base: URL,
  token: string,
  state: ActivityState,
  changed: () => void,
  recovery: RecoverySignals,
) {
  return Effect.gen(function* () {
    let attempts = 0;
    while (true) {
      let liveSince: number | undefined;
      const result = yield* Effect.result(
        connect(base, token, state, changed, recovery, () => {
          liveSince ??= performance.now();
        }),
      );
      if (result._tag === "Success") return;
      state.disconnected();
      changed();
      if (!result.failure.retryable) return yield* Effect.fail(result.failure);
      if (liveSince !== undefined && performance.now() - liveSince >= 30_000)
        attempts = 0;
      const delay = reconnectDelay(attempts);
      attempts = Math.min(attempts + 1, 9);
      console.error(
        `[${state.id}] ${result.failure.message}; reconnecting in ${delay} ms`,
      );
      const reason = yield* Effect.raceFirst(
        Effect.sleep(delay).pipe(Effect.as(undefined)),
        recovery.wait(),
      );
      if (reason) {
        attempts = 0;
        console.error(`[${state.id}] ${reason}; retrying T3 connection now`);
      }
    }
  });
}
