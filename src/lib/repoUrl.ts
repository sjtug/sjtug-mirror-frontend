import { SITES, type SiteName } from "@/config";

export const encodeRepoPath = (repo: string): string =>
  repo
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

export const getRepoHref = (repo: string, server: SiteName): string =>
  `${SITES[server].origin}/${encodeRepoPath(repo)}`;
