import { Effect } from "effect";
import { T3ProtocolError, T3TransientError } from "../../errors";
import {
  decodeConfig,
  decodeEvent,
  decodeFrame,
  decodeSession,
  decodeTicket,
} from "./protocol";
import { type RecoverySignals, reconnectDelay } from "./recovery";
import type { ActivityState } from "./state";

export type T3ConnectionError = T3TransientError | T3ProtocolError;

const transientFailure = (message: string) => new T3TransientError({ message });
const protocolFailure = (message: string) => new T3ProtocolError({ message });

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
      if (!response.ok) {
        const message = `T3 request failed with HTTP ${response.status}`;
        throw response.status === 401 || response.status === 403
          ? protocolFailure(message)
          : transientFailure(message);
      }
      return response.json() as Promise<unknown>;
    },
    catch: (error): T3ConnectionError =>
      error instanceof T3TransientError || error instanceof T3ProtocolError
        ? error
        : transientFailure("T3 request failed"),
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
        protocolFailure("A session with only orchestration:read is required"),
    });
    const ticketValue = yield* getJson(
      base,
      "/api/auth/websocket-ticket/rpc",
      token,
      "POST",
    );
    const ticket = yield* Effect.try({
      try: () => decodeTicket(ticketValue).ticket,
      catch: () => protocolFailure("Unsupported WebSocket ticket response"),
    });
    const url = new URL("/ws", base);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("wsTicket", ticket);
    url.searchParams.set("orchestrationProtocol", "2");
    url.searchParams.set("clientCapabilities", "settingsSecretReferences");
    yield* Effect.callback<void, T3ConnectionError>((resume) => {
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
      const finish = (error: T3ConnectionError) => {
        if (ended) return;
        // Callback cleanup runs on interruption, not on a resumed failure.
        // Close failed sockets and heartbeats before retrying or isolating them.
        cleanup();
        state.disconnected();
        changed();
        resume(Effect.fail(error));
      };
      const send = (
        message: object,
        failureMessage = "T3 socket send failed",
      ) => {
        if (ended) return false;
        try {
          ws.send(JSON.stringify(message));
          return true;
        } catch {
          finish(transientFailure(failureMessage));
          return false;
        }
      };
      ws.onopen = () => {
        send({
          _tag: "Request",
          id: "1",
          tag: "subscribeServerConfig",
          payload: {},
          headers: [],
        });
      };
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
              if (!send({ _tag: "Pong" })) return;
              continue;
            }
            if (frame._tag === "Pong") continue;
            if (frame._tag === "Exit" || frame._tag === "Defect") {
              finish(transientFailure("T3 subscription ended or was rejected"));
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
                if (
                  !send({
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
                  })
                )
                  return;
                subscribed = true;
              } else if (frame.requestId === "2") {
                const update = decodeEvent(value);
                state.apply(update, performance.now());
                if (update.kind === "synchronized") synchronized();
                if (update.kind === "snapshot-required") {
                  finish(transientFailure("T3 requires a fresh snapshot"));
                  return;
                }
              }
            }
            changed();
            if (!send({ _tag: "Ack", requestId: frame.requestId })) return;
          }
        } catch {
          // Never include frames, URLs, server error bodies or tokens in diagnostics.
          finish(
            protocolFailure(
              "Unsupported T3 stream data; check server compatibility",
            ),
          );
        }
      };
      ws.onerror = () => finish(transientFailure("T3 socket error"));
      ws.onclose = () => finish(transientFailure("T3 socket closed"));
      unsubscribe = recovery.subscribe((reason) => {
        if (ended || probe) return;
        if (state.health !== "live" || ws.readyState !== WebSocket.OPEN) {
          finish(transientFailure(`T3 synchronization interrupted: ${reason}`));
          return;
        }
        console.error(`[${state.id}] ${reason}; checking T3 connection`);
        probe = setTimeout(
          () => finish(transientFailure("T3 recovery probe timed out")),
          15_000,
        );
        send({ _tag: "Ping" }, "T3 recovery probe failed");
      });
      heartbeat = setInterval(() => {
        const now = performance.now();
        if (
          state.health !== "live" &&
          (now - lastMessage > 15_000 || now - started > 60_000)
        ) {
          finish(transientFailure("T3 synchronization timed out"));
        } else if (!probe && now - lastMessage > 45_000) {
          finish(transientFailure("T3 heartbeat timed out"));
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
      if (result.failure._tag !== "T3TransientError")
        return yield* Effect.fail(result.failure);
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
