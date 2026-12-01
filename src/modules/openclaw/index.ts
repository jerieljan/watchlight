import {
  GatewayProtocolClient,
  GatewayProtocolRequestError,
  type GatewayBrowserDeviceAuthPlan,
} from "@openclaw/gateway-client/browser";
import { Effect } from "effect";
import type { Observation, Source } from "../../hub";
import { deviceCredentials, scope } from "./identity";

import { working } from "./manifest";

const listParams = {
  activeOnly: true,
  limit: 1,
  includeLastMessage: false,
  includeDerivedTitles: false,
};

const identity = {
  id: "gateway-client",
  mode: "cli",
  displayName: "Watchlight",
  platform: process.platform,
  version: "1",
} as const;
export function openclawObservation(
  health: string,
  active: number | undefined,
): Observation {
  return {
    signals: active ? [working] : [],
    summary:
      active === undefined ? health : `${health}, ${active} active session(s)`,
    details: { health, activeSessions: active },
  };
}

export function openclawSource(directory: string, port = 18789): Source {
  let health = "connecting";
  let active: number | undefined;
  return {
    id: "openclaw",
    manifest: { working },
    observe: () => openclawObservation(health, active),
    run: (changed) =>
      Effect.callback<void>((_resume) => {
        const set = (status: string, count?: number) => {
          if (health === status && active === count) return;
          health = status;
          active = count;
          changed();
        };
        let credentials: ReturnType<typeof deviceCredentials>;
        try {
          credentials = deviceCredentials(directory);
        } catch {
          set("credential-error");
          console.error(
            "[openclaw] Cannot open private device credentials; check the module directory and permissions",
          );
          return;
        }
        let generation = 0,
          ready = false,
          busy = false,
          dirty = false;
        let retry: ReturnType<typeof setTimeout> | undefined;
        let subscribed = false;
        const reset = () => {
          generation++;
          ready = false;
          busy = false;
          dirty = false;
          subscribed = false;
          clearTimeout(retry);
        };
        const refresh = async () => {
          dirty = true;
          if (!ready || busy) return;
          busy = true;
          const stamp = generation;
          try {
            while (dirty && stamp === generation) {
              dirty = false;
              let list: { totalCount: number };
              if (!subscribed) {
                const reply = await client.request<{
                  subscribed: boolean;
                  list: { totalCount: number };
                }>("sessions.subscribe", {
                  ...listParams,
                  includeMessageBodies: false,
                });
                if (stamp !== generation) return;
                if (!reply.subscribed)
                  throw new Error("Subscription unavailable");
                subscribed = true;
                list = reply.list;
              } else {
                list = await client.request("sessions.list", listParams);
              }
              if (stamp !== generation) return;
              if (
                !Number.isSafeInteger(list?.totalCount) ||
                list.totalCount < 0
              )
                throw new Error("Invalid active count");
              set("live", list.totalCount);
            }
          } catch (error) {
            if (stamp === generation) {
              if (
                error instanceof GatewayProtocolRequestError &&
                error.code === "FORBIDDEN"
              ) {
                const needsProfile = error.message.includes(
                  "verified user profile",
                );
                set(needsProfile ? "profile-required" : "permission-error");
                console.error(
                  needsProfile
                    ? "[openclaw] Session reads require a verified user profile"
                    : "[openclaw] Gateway denied session reads",
                );
                client.stop();
                return;
              }
              set("unavailable");
              clearTimeout(retry);
              retry = setTimeout(() => void refresh(), 5000);
            }
          } finally {
            if (stamp === generation) busy = false;
          }
        };
        let bootstrapToken = process.env.WATCHLIGHT_OPENCLAW_BOOTSTRAP_TOKEN;
        const client = new GatewayProtocolClient<GatewayBrowserDeviceAuthPlan>({
          createSocket: (handlers) => {
            const ws = new WebSocket(`ws://127.0.0.1:${port}`);
            ws.onopen = handlers.open;
            ws.onmessage = (e) => {
              if (typeof e.data === "string") handlers.message(e.data);
            };
            ws.onerror = () =>
              handlers.error(new Error("Local gateway unavailable"));
            ws.onclose = (e) => handlers.close(e.code, e.reason);
            return {
              isOpen: () => ws.readyState === WebSocket.OPEN,
              send: (data) => ws.send(data),
              close: (code, reason) => ws.close(code, reason),
            };
          },
          createRequestId: () => crypto.randomUUID(),
          handshake: { mode: "require-challenge", timeoutMs: 10000 },
          reconnect: { initialMs: 1000, multiplier: 2, maxMs: 10000 },
          requestTimeoutMs: 10000,
          buildConnectPlan: ({ nonce, challengeTs }) =>
            credentials.auth.buildPlan({
              client: identity,
              role: "operator",
              defaultScopes: [scope],
              nonce,
              challengeTs: challengeTs ?? null,
              ...(bootstrapToken ? { token: bootstrapToken } : {}),
            }),
          buildConnectParams: (plan) => ({
            minProtocol: 4,
            maxProtocol: 4,
            client: identity,
            role: plan.role,
            scopes: plan.scopes,
            auth: plan.auth,
            device: plan.device,
            caps: [],
          }),
          resolveClose: () => ({ retry: true, notify: true }),
          onConnectFailure: (error) => {
            reportError(error);
            return {
              closeCode: 1008,
              closeReason: "gateway rejected connection",
            };
          },
          onConnectHello: async (hello, context) => {
            context.assertCurrent();
            reset();
            if (
              hello.auth?.scopes?.length !== 1 ||
              hello.auth.scopes[0] !== scope
            ) {
              set("permission-error");
              client.stop();
              return;
            }
            await credentials.auth.acceptHello(hello, context.plan);
            bootstrapToken = undefined;
            context.assertCurrent();
          },
          onHello: () => {
            ready = true;
            void refresh();
          },
          onClose: () => {
            reset();
            if (
              health !== "profile-required" &&
              health !== "pairing-required" &&
              health !== "authentication-error" &&
              health !== "permission-error"
            )
              set("disconnected");
          },
          onEvent: (event) => {
            if (event.event === "sessions.changed") void refresh();
          },
          onGap: () => {
            if (ready) {
              set("synchronizing");
              void refresh();
            }
          },
        });
        function reportError(error: Error) {
          if (error instanceof GatewayProtocolRequestError) {
            const details = error.details as
              | { requestId?: string; code?: string }
              | undefined;
            if (
              typeof details?.requestId === "string" &&
              /^[a-f0-9-]{36}$/i.test(details.requestId)
            ) {
              set("pairing-required");
              console.error(
                `[openclaw] Review device pairing request ${details.requestId}`,
              );
            } else {
              set("authentication-error");
              console.error(
                "[openclaw] Gateway rejected connection",
                /^[A-Z_]+$/.test(details?.code ?? "") ? details?.code : "",
              );
            }
          }
        }
        const reconcile = setInterval(() => {
          if (ready) void refresh();
        }, 30_000);
        client.start();
        return Effect.sync(() => {
          clearInterval(reconcile);
          reset();
          client.stop();
        });
      }),
  };
}
