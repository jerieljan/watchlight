type Request = <T>(
  method: string,
  params: Record<string, unknown>,
) => Promise<T>;

export async function readJobs(request: Request, jobs: readonly string[]) {
  const results = await Promise.allSettled(
    jobs.map(async (id) => {
      const job = await request<{
        enabled?: boolean;
        state?: { lastMeaningfulResult?: { outcome?: string } };
      }>("cron.get", { id });
      const outcome = job?.state?.lastMeaningfulResult?.outcome;
      return Boolean(
        job?.enabled &&
          (outcome === "needs_attention" || outcome === "blocked"),
      );
    }),
  );
  return {
    count: results.filter(
      (result) => result.status === "fulfilled" && result.value,
    ).length,
    unavailable: results.filter((result) => result.status === "rejected")
      .length,
  };
}

export async function readApprovals(request: Request) {
  const results = await Promise.allSettled(
    ["exec", "plugin"].map(async (kind) => {
      const rows = await request<{ expiresAtMs: number }[]>(
        `${kind}.approval.list`,
        {},
      );
      return rows.map((row) => row.expiresAtMs).filter(Number.isFinite);
    }),
  );
  return {
    expires: results.flatMap((result) =>
      result.status === "fulfilled" ? result.value : [],
    ),
    unavailable: results.filter((result) => result.status === "rejected")
      .length,
  };
}
