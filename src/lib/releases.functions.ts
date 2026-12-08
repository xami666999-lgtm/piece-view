import { createServerFn } from "@tanstack/react-start";
import { knownReleases, type SiteRelease } from "./releases";

let cached: { at: number; rows: SiteRelease[] } | null = null;

function versionRank(tag: string) {
  const parts = tag.replace(/^v/i, "").split(".");
  return parts.reduce((total, part) => total * 1000 + (Number.parseInt(part, 10) || 0), 0);
}

export const loadReleases = createServerFn({ method: "GET" }).handler(async (): Promise<SiteRelease[]> => {
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.rows;
  try {
    const res = await fetch("https://api.github.com/repos/xami666999-lgtm/piece-view/releases?per_page=30", {
      headers: { accept: "application/vnd.github+json", "user-agent": "PieceView" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return knownReleases;
    const json = (await res.json()) as {
      tag_name?: string;
      name?: string;
      published_at?: string;
      draft?: boolean;
      assets?: { name?: string; browser_download_url?: string }[];
    }[];
    const rows: SiteRelease[] = [];
    for (const release of json) {
      if (release.draft || !release.tag_name) continue;
      const assets = release.assets || [];
      const exe = assets.find((asset) => asset.name?.endsWith(".exe") && asset.browser_download_url);
      const ipa = assets.find((asset) => asset.name?.endsWith(".ipa") && asset.browser_download_url);
      if (!exe && !ipa) continue;
      rows.push({
        tag: release.tag_name,
        name: release.name || release.tag_name,
        published: release.published_at || "",
        windows: exe?.name && exe.browser_download_url ? { name: exe.name, url: exe.browser_download_url } : undefined,
        iphone: ipa?.name && ipa.browser_download_url ? { name: ipa.name, url: ipa.browser_download_url } : undefined,
      });
    }
    const seen = new Set(rows.map((row) => row.tag));
    const merged = [...rows, ...knownReleases.filter((row) => !seen.has(row.tag))].sort(
      (a, b) => versionRank(b.tag) - versionRank(a.tag),
    );
    cached = { at: Date.now(), rows: merged };
    return merged;
  } catch {
    return knownReleases;
  }
});
