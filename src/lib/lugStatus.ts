import { readFileSync } from "node:fs";
import { CURRENT_SITE, HIDDEN, SITE_NAMES, SITES, type SiteName } from "@/config";
import { jsonFetcher } from "@/lib/fetch";
import type { LugReport, Repo } from "@/types";

type RepoEntry = [string, Repo];
type Owners = Record<string, SiteName>;

// Generated alongside this site's Caddyfile from the same KDL catalogs. Never
// let a failed status request or a peer's newer timestamp change ownership.
const readOwners = (): Owners | undefined => {
  const path = process.env.MIRROR_REPO_OWNERS_FILE;
  if (!path) return undefined;
  const data: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Expected a repository-to-site map");
  }
  return Object.fromEntries(
    Object.entries(data).map(([name, id]) => {
      const owner = SITE_NAMES.find((site) => site.toLowerCase() === id);
      if (!owner) throw new Error(`Unknown mirror site for ${name}: ${id}`);
      return [name, owner];
    }),
  );
};

const configuredOwners = readOwners();
const cache = { expiresAt: 0, repos: [] as RepoEntry[] };

const loadRepos = async (): Promise<RepoEntry[]> => {
  const reports = new Map<SiteName, LugReport["WorkerStatus"]>();
  const settled = await Promise.allSettled(
    SITE_NAMES.map(async (site) => {
      const report = await jsonFetcher<LugReport>(
        `${SITES[site].origin}/sisyphus/v1/manager/summary`,
        { signal: AbortSignal.timeout(5000) },
      );
      reports.set(site, report.WorkerStatus);
    }),
  );

  // Standalone development has no generated file. Use real workers in stable
  // local-first order, not the synthetic successes of old redirect entries.
  const owners: Owners = configuredOwners ?? Object.create(null);
  if (!configuredOwners) {
    for (const site of new Set([CURRENT_SITE, ...SITE_NAMES])) {
      for (const [name, worker] of Object.entries(reports.get(site) ?? {})) {
        if (!worker.RedirectTarget && !name.startsWith(".") && !HIDDEN.includes(name)) {
          owners[name] ??= site;
        }
      }
    }
    if (!Object.keys(owners).length) {
      const failure = settled.find((item) => item.status === "rejected");
      throw failure?.reason ?? new Error("Unable to fetch worker summaries");
    }
  }

  return Object.entries(owners).map(([name, server]): RepoEntry => {
    const item = reports.get(server)?.[name];
    if (!item || item.RedirectTarget) {
      return [name, { server, State: "unavailable", Result: false, Idle: true }];
    }
    return [
      name,
      {
        server,
        Result: item.Result,
        LastFinished: item.LastFinished,
        Idle: item.Idle,
        State: item.State,
        LastOutcome: item.LastOutcome,
        CurrentStartTime: item.CurrentStartTime,
        LastAttemptFinished: item.LastAttemptFinished,
        NextRetryAt: item.NextRetryAt,
      },
    ];
  });
};

export const getMergedLugRepos = async (): Promise<RepoEntry[]> => {
  if (cache.expiresAt <= Date.now()) {
    cache.repos = (await loadRepos()).sort(([a], [b]) => a.localeCompare(b));
    cache.expiresAt = Date.now() + 30_000;
  }
  return cache.repos;
};

export const getRepoOwners = async (): Promise<Owners> =>
  configuredOwners ?? Object.fromEntries(
    (await getMergedLugRepos()).map(([name, repo]) => [name, repo.server]),
  );
