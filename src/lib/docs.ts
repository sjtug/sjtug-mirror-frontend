import { CURRENT_SITE, MIRRORZ_HELP, MIRRORZ_HELP_URL, SITES } from "@/config";
import type { SiteName } from "@/config";
import { encodeRepoPath } from "@/lib/repoUrl";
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

export const getLocalDocHref = (repo: string): string =>
  `/docs/${encodeRepoPath(repo)}`;

export const buildMirrorzHelpUrl = (
  slug: string,
  server?: SiteName,
): string => {
  // Only preselect a site for the index or a known repository owner.
  // MirrorZ rejects a mirror parameter for a site that lacks the repository.
  const site = server ?? (slug ? undefined : CURRENT_SITE);
  const url = slug ? `${MIRRORZ_HELP_URL}${slug}/` : MIRRORZ_HELP_URL;
  return site ? `${url}?mirror=${SITES[site].helpId}` : url;
};

const findServerForSlug = (
  slug: string,
  repoServerMap?: Record<string, SiteName>,
  repo: string = slug,
): SiteName | undefined => {
  if (!repoServerMap) {
    return undefined;
  }
  // An alias can live on a different host from the documented repository
  // (e.g. crates.io packages vs. the crates.io-index sparse index).
  const server = repoServerMap[slug] ?? repoServerMap[repo];
  if (server) {
    return server;
  }
  for (const [key, value] of Object.entries(MIRRORZ_HELP)) {
    if (value === slug && repoServerMap[key]) {
      return repoServerMap[key];
    }
  }
  return undefined;
};

// Resolve both repository names and MirrorZ slugs using the publishing site.
export const resolveMirrorzHelpUrl = (
  repo: string,
  repoServerMap?: Record<string, SiteName>,
): string | undefined => {
  if (!repo) {
    return undefined;
  }

  const directSlug = MIRRORZ_HELP[repo];
  if (directSlug) {
    const server = findServerForSlug(directSlug, repoServerMap, repo);
    return buildMirrorzHelpUrl(directSlug, server);
  }

  const lower = repo.toLowerCase();
  for (const [key, slug] of Object.entries(MIRRORZ_HELP)) {
    if (key.toLowerCase() === lower) {
      const server = findServerForSlug(slug, repoServerMap, key);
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

// Merge local and MirrorZ docs, preferring active names over legacy aliases.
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
      const server = findServerForSlug(slug, repoServerMap, key);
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
