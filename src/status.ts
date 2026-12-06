import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import type { Signal } from "./hub";
import { controllerOwner } from "./lifecycle";

const statusRecord = Schema.Struct({
  worker: Schema.Number,
  updated: Schema.Number,
  report: Schema.String,
});
const decodeStatus = Schema.decodeUnknownSync(statusRecord);

const decodeEndpoint = Schema.decodeUnknownSync(
  Schema.Struct({
    worker: Schema.Number,
    port: Schema.Number,
    token: Schema.String,
  }),
);

export class LiveReports {
  private report = "Controller starting.";
  private updated = new Date();
  private readonly history: string[] = [];

  publish(report: string) {
    this.report = report;
    this.updated = new Date();
  }

  record(message: string) {
    const line = message.replace(/[\r\n]+/g, " ").slice(0, 2048);
    this.history.push(`${new Date().toISOString()} ${line}`);
    if (this.history.length > 100) this.history.shift();
  }

  listen(lockDirectory: string) {
    const endpointFile = join(lockDirectory, "reader.json");
    const token = crypto.randomUUID();
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      development: false,
      fetch: (request) => {
        if (
          request.method !== "GET" ||
          request.headers.get("authorization") !== `Bearer ${token}`
        )
          return new Response(null, { status: 403 });
        const path = new URL(request.url).pathname;
        const headers = { "Cache-Control": "no-store" };
        if (path === "/logs")
          return new Response(
            this.history.join("\n") || "No changes recorded yet.",
            { headers },
          );
        if (path === "/status") {
          if (Date.now() - this.updated.getTime() > 15000)
            return new Response("Worker status is stale.", { status: 503 });
          return new Response(
            `Watchlight status at ${this.updated.toISOString()}\n${this.report}`,
            { headers },
          );
        }
        return new Response(null, { status: 404 });
      },
    });
    try {
      writeFileSync(
        `${endpointFile}.tmp`,
        JSON.stringify({ worker: process.pid, port: server.port, token }),
        { mode: 0o600 },
      );
      renameSync(`${endpointFile}.tmp`, endpointFile);
    } catch (error) {
      void server.stop(true);
      throw error;
    }
    return () => server.stop(true);
  }
}

export function explainSelection(candidates: readonly Signal[]) {
  const [first, second] = candidates;
  if (!first) return "No active signal";
  if (!second) return `${first.id} is the only signal`;
  const others = candidates
    .slice(1)
    .map((s) => `${s.id} (${s.priority})`)
    .join(", ");
  if (first.priority === second.priority)
    return `${first.id} is selected at priority ${first.priority}. A tie keeps the current signal, or uses signal ID for a new tie. Other candidates: ${others}`;
  return `${first.id} has highest priority (${first.priority}). Other candidates: ${others}`;
}

export async function queryWorker(command: "status" | "logs") {
  const owner = controllerOwner();
  if (!owner) throw new Error("Watchlight is stopped.");
  if (!owner.worker && !owner.launcher)
    throw new Error("Watchlight is stopped. Its controller lock is stale.");
  if (!owner.worker)
    throw new Error(
      "The launcher is active. Worker status is unavailable during startup or shutdown.",
    );
  if (!owner.launcher) throw new Error("The controller is shutting down.");
  let endpoint: ReturnType<typeof decodeEndpoint>;
  try {
    endpoint = decodeEndpoint(
      JSON.parse(
        readFileSync(join(owner.lockDirectory, "reader.json"), "utf8"),
      ),
    );
  } catch {
    // Older workers published status snapshots. They have no log history.
    if (command === "logs")
      throw new Error(
        "Logs are unavailable. Restart an older controller once to enable in-memory logs.",
      );
    return legacyStatus(owner.lockDirectory, owner.worker);
  }
  if (
    endpoint.worker !== owner.worker ||
    !Number.isInteger(endpoint.port) ||
    endpoint.port < 1 ||
    endpoint.port > 65535
  )
    throw new Error("Controller ownership changed. Retry the command.");
  let response: Response;
  try {
    response = await fetch(`http://127.0.0.1:${endpoint.port}/${command}`, {
      headers: { Authorization: `Bearer ${endpoint.token}` },
      redirect: "error",
      signal: AbortSignal.timeout(2000),
      proxy: "",
    });
  } catch {
    throw new Error(
      "The controller did not answer. Check the foreground process.",
    );
  }
  if (response.status === 503)
    throw new Error(
      "The worker status is stale. Check the foreground controller.",
    );
  if (!response.ok)
    throw new Error("The controller rejected the read request.");
  return response.text();
}

function legacyStatus(lockDirectory: string, worker: number) {
  let data: typeof statusRecord.Type;
  try {
    data = decodeStatus(
      JSON.parse(readFileSync(join(lockDirectory, "status.json"), "utf8")),
    );
    if (data.worker !== worker) throw new Error();
  } catch {
    throw new Error(
      "The controller has no current status yet. If it predates this command, restart it once.",
    );
  }
  if (Date.now() - data.updated > 15000 || data.updated > Date.now() + 1000)
    throw new Error(
      "The worker status is stale. Check the foreground controller.",
    );
  return `Watchlight status at ${new Date(data.updated).toISOString()}\n${data.report}`;
}
