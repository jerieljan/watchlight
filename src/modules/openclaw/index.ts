import {
  GatewayProtocolClient,
  GatewayProtocolRequestError,
  type GatewayBrowserDeviceAuthPlan,
} from "@openclaw/gateway-client/browser";
import { Effect } from "effect";
import type { Hub, Observation, Source } from "../../hub";
import { deviceCredentials, sameScopes, scope } from "./identity";

import { signals } from "./manifest";
import { Roster, type Page } from "./roster";
import { readJobs, readApprovals } from "./attention";
import type { Options } from "../../config";

const listParams = {
  rowMode: "compact",
  includeGlobal: true,
  includeUnknown: true,
  limit: 100,
  includeLastMessage: false,
  includeDerivedTitles: false,
};
const maxSessionPages = 50;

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
  { waiting = 0, failed = 0, jobs = 0, approvals = 0, unavailable = 0 } = {},
): Observation {
  return {
    signals: [
      ...(jobs || approvals ? [signals.attention] : []),
      ...(failed ? [signals.failed] : []),
      ...(active
        ? [active === waiting ? signals.waiting : signals.working]
        : []),
    ],
    summary: [
      health,
      ...(active === undefined ? [] : [`${active} active session(s)`]),
      ...(waiting ? [`${waiting} waiting`] : []),
      ...(failed ? [`${failed} failed`] : []),
      ...(jobs ? [`${jobs} automation alert(s)`] : []),
      ...(approvals ? [`${approvals} pending approval(s)`] : []),
      ...(unavailable ? [`${unavailable} attention checks unavailable`] : []),
    ].join(", "),
    details: {
      health,
      activeSessions: active,
      waiting,
      failed,
      jobs,
      approvals,
      unavailable,
    },
  };
}

export function openclawSource(
  config: NonNullable<Options["modules"]["openclaw"]>,
  hub: Hub,
  port = 18789,
): Source {
  let health = "connecting";
  let active: number | undefined;
  let waiting = 0,
    failed = 0;
  let jobs = { count: 0, unavailable: 0 };
  let approvals: Awaited<ReturnType<typeof readApprovals>> = {
    expires: [],
    unavailable: 0,
  };
  const scopes = config.approvals ? [scope, "operator.approvals"] : [scope];
  return {
    id: "openclaw",
    manifest: signals,
    observe: () =>
      openclawObservation(health, active, {
        waiting,
        failed,
        jobs: jobs.count,
        approvals: approvals.expires.filter((expiry) => expiry > Date.now())
          .length,
        unavailable: approvals.unavailable + jobs.unavailable,
      }),
    run: (changed) =>
      Effect.callback<void>((_resume) => {
        let roster = new Roster();
        const set = (status: string, count?: number) => {
          if (status !== "live") {
            roster = new Roster();
            waiting = failed = 0;
            hub.cancel(signals.completed);
          }
          health = status;
          active = count;
          changed();
        };
        let credentials: ReturnType<typeof deviceCredentials>;
        try {
          credentials = deviceCredentials(
            config.directory,
            scopes,
            config.legacyDirectory,
          );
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
        // Coalesce invalidations while each independent gateway read is in flight.
        function reader<T>(
          enabled: boolean,
          read: () => Promise<T>,
          publish: (value: T) => void,
        ) {
          let readingGeneration = -1;
          let pending = false;
          return async () => {
            if (!enabled || !ready) return;
            pending = true;
            const stamp = generation;
            if (readingGeneration === stamp) return;
            readingGeneration = stamp;
            try {
              while (pending && generation === stamp) {
                pending = false;
                const value = await read();
                if (generation !== stamp) return;
                publish(value);
                changed();
              }
            } finally {
              if (generation === stamp) readingGeneration = -1;
            }
          };
        }
        const request = <T>(method: string, params: Record<string, unknown>) =>
          client.request<T>(method, params);
        const refreshJobs = reader(
          !!config.jobs.length,
          () => readJobs(request, config.jobs),
          (value) => {
            jobs = value;
          },
        );
        const refreshApprovals = reader(
          config.approvals,
          () => readApprovals(request),
          (value) => {
            approvals = value;
          },
        );
        const reset = () => {
          generation++;
          jobs = { count: 0, unavailable: 0 };
          approvals = { expires: [], unavailable: 0 };
          roster = new Roster();
          hub.cancel(signals.completed);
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
              let list: Page;
              if (!subscribed) {
                const reply = await client.request<{
                  subscribed: boolean;
                  list: Page;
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
              const rows = [...list.sessions];
              let offset = 0;
              let pages = 1;
              while (list.hasMore) {
                if (pages >= maxSessionPages)
                  throw new Error("Too many session pages");
                if (
                  typeof list.nextOffset !== "number" ||
                  !Number.isSafeInteger(list.nextOffset) ||
                  list.nextOffset <= offset
                )
                  throw new Error("Invalid session page");
                offset = list.nextOffset;
                list = await client.request("sessions.list", {
                  ...listParams,
                  offset,
                });
                if (stamp !== generation) return;
                rows.push(...list.sessions);
                pages++;
              }
              const state = roster.update(rows);
              waiting = state.waiting;
              failed = state.failed;
              if (failed) hub.cancel(signals.completed);
              else if (state.completed)
                hub.trigger(signals.completed, performance.now());
              set("live", state.running + waiting);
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
                reset();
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
              defaultScopes: scopes,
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
            caps: ["roster-message-bodies-optional"],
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
            if (!sameScopes(hello.auth?.scopes ?? [], scopes)) {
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
            void refreshJobs();
            void refreshApprovals();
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
            if (
              event.event === "cron" ||
              event.event === "cron.inventory.changed"
            )
              void refreshJobs();
            if (
              /^(exec|plugin)\.approval\.(requested|resolved)$/.test(
                event.event,
              )
            )
              void refreshApprovals();
            if (event.event === "sessions.changed") void refresh();
          },
          onGap: () => {
            if (ready) {
              reset();
              ready = true;
              set("synchronizing");
              void refreshJobs();
              void refreshApprovals();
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
          } else {
            set("unavailable");
            console.error(
              `[openclaw] Connection setup failed (${error.name || "Error"}); check gateway and local credentials`,
            );
          }
        }
        const reconcile = setInterval(() => {
          if (ready) {
            void refreshJobs();
            void refreshApprovals();
            void refresh();
          }
        }, 30_000);
        // OpenClaw uses approval delivery capabilities to identify clients that can answer.
        // Poll the pending lists so a display never becomes an approval destination.
        const approvalPoll = config.approvals
          ? setInterval(() => void refreshApprovals(), 3000)
          : undefined;
        client.start();
        return Effect.sync(() => {
          clearInterval(approvalPoll);
          clearInterval(reconcile);
          reset();
          client.stop();
        });
      }),
  };
}
