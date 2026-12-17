import { CURRENT_SITE, MIRRORZ_HELP, MIRRORZ_HELP_URL } from "@/config";
import type { SiteName } from "@/config";
import type { Article } from "@/types";

export const normalizeRepoParam = (raw: string): string => {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  return decoded.replace(/^\/+|\/+$/g, "");
};

export const encodeRepoPath = (repo: string): string =>
  repo
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

export const getLocalDocHref = (repo: string): string =>
  `/docs/${encodeRepoPath(repo)}`;

export const buildMirrorzHelpUrl = (
  slug: string,
  server: SiteName = CURRENT_SITE,
): string => {
  // FTP-backed mirrors are published under Siyuan, not a separate MirrorZ site.
  const mirror = server === "FTP" ? "Siyuan" : server;
  return `${MIRRORZ_HELP_URL}${slug ? `${slug}/` : ""}?mirror=SJTUG-${mirror}`;
};

export const getMirrorzHelpUrl = (
  repo: string,
  server?: SiteName,
): string | undefined => {
  const slug = MIRRORZ_HELP[repo];
  if (!slug) {
    return undefined;
  }
  return buildMirrorzHelpUrl(slug, server);
};

const findServerForSlug = (
  slug: string,
  repoServerMap?: Record<string, SiteName>,
): SiteName | undefined => {
  if (!repoServerMap) {
    return undefined;
  }
  for (const [key, value] of Object.entries(MIRRORZ_HELP)) {
    if (value === slug && repoServerMap[key]) {
      return repoServerMap[key];
    }
  }
  return undefined;
};

/**
 * Resolves a repo name or MirrorZ slug (from `/docs/<repo>`) to its MirrorZ Help URL,
 * matching the publishing site for the repository whenever known.
 */
export const resolveMirrorzHelpUrl = (
  repo: string,
  repoServerMap?: Record<string, SiteName>,
): string | undefined => {
  if (!repo) {
    return undefined;
  }

  const directSlug = MIRRORZ_HELP[repo];
  if (directSlug) {
    const server =
      repoServerMap?.[repo] ?? findServerForSlug(directSlug, repoServerMap);
    return buildMirrorzHelpUrl(directSlug, server);
  }

  const lower = repo.toLowerCase();
  for (const [key, slug] of Object.entries(MIRRORZ_HELP)) {
    if (key.toLowerCase() === lower) {
      const server =
        repoServerMap?.[key] ?? findServerForSlug(slug, repoServerMap);
      return buildMirrorzHelpUrl(slug, server);
    }
  }

  for (const [, slug] of Object.entries(MIRRORZ_HELP)) {
    if (slug.toLowerCase() === lower) {
      const server = findServerForSlug(slug, repoServerMap);
      return buildMirrorzHelpUrl(slug, server);
    }
  }

  return undefined;
};

/**
 * Merges local SJTUG portal docs with MirrorZ Help docs into a single sorted list,
 * deduplicating legacy aliases that share the same MirrorZ slug as an active repo.
 */
export const buildAllDocArticles = (
  localArticles: Article[],
  repoServerMap?: Record<string, SiteName>,
): Article[] => {
  const localNames = new Set(localArticles.map((article) => article.name));
  const bySlug = new Map<string, string[]>();

  for (const [key, slug] of Object.entries(MIRRORZ_HELP)) {
    const existing = bySlug.get(slug);
    if (existing) {
      existing.push(key);
    } else {
      bySlug.set(slug, [key]);
    }
  }

  const hasServerInfo =
    repoServerMap !== undefined && Object.keys(repoServerMap).length > 0;
  const mirrorzArticles: Article[] = [];

  for (const [slug, keys] of bySlug.entries()) {
    const activeKeys = hasServerInfo
      ? keys.filter((key) => repoServerMap[key] !== undefined)
      : [];
    const chosenKeys = activeKeys.length > 0 ? activeKeys : [keys[0]];

    for (const key of chosenKeys) {
      if (localNames.has(key)) {
        continue;
      }
      const server =
        repoServerMap?.[key] ?? findServerForSlug(slug, repoServerMap);
      mirrorzArticles.push({
        name: key,
        href: buildMirrorzHelpUrl(slug, server),
        external: true,
      });
    }
  }

  return [
    ...localArticles.map((article) => ({ ...article, external: false })),
    ...mirrorzArticles,
  ].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
};
