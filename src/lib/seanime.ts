import { desktop } from "./desktop";
import type { StreamHit } from "./types";

export type SeanimeExtension = { id: string; name: string; version?: string; manifestUrl?: string };

async function call(url: string, token: string, path: string, body?: unknown) {
  const bridge = desktop();
  if (!bridge?.seanime) throw new Error("Seanime extensions install from the Windows app, because Seanime runs on this computer.");
  return bridge.seanime({ url, token, method: body === undefined ? "GET" : "POST", path, body });
}

function listOf(value: unknown) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  const row = value as Record<string, unknown>;
  for (const key of ["extensions", "providers", "items", "results"]) {
    if (Array.isArray(row[key])) return row[key] as unknown[];
  }
  return [];
}

export async function seanimeExtensions(url: string, token: string): Promise<SeanimeExtension[]> {
  const data = await call(url, token, "/api/v1/extensions/list/onlinestream-provider").catch(() =>
    call(url, token, "/api/v1/extensions/list"),
  );
  const rows: SeanimeExtension[] = [];
  for (const item of listOf(data)) {
    const row = item as { id?: string; ID?: string; name?: string; Name?: string; version?: string; manifestURI?: string };
    const id = String(row.id || row.ID || "");
    const name = String(row.name || row.Name || id);
    if (!id && !name) continue;
    rows.push({ id: id || name, name, version: row.version, manifestUrl: row.manifestURI });
  }
  return rows.slice(0, 40);
}

export async function installSeanimeExtension(url: string, token: string, manifestUri: string) {
  if (!manifestUri.startsWith("https://") || !manifestUri.includes("manifest")) {
    throw new Error("Paste the https link to a Seanime manifest.json file.");
  }
  await call(url, token, "/api/v1/extensions/external/install", { manifestUri });
  return seanimeExtensions(url, token);
}

function videoHits(value: unknown, addon: string, into: StreamHit[], depth = 0) {
  if (!value || depth > 6) return;
  if (Array.isArray(value)) {
    for (const item of value) videoHits(item, addon, into, depth + 1);
    return;
  }
  if (typeof value !== "object") return;
  const row = value as Record<string, unknown>;
  const server = typeof row.server === "string" ? row.server : addon;
  if (Array.isArray(row.videoSources)) {
    for (const source of row.videoSources) {
      if (!source || typeof source !== "object") continue;
      const video = source as { url?: string; quality?: string };
      if (typeof video.url === "string" && video.url.startsWith("http")) {
        into.push({ addon: "Seanime", name: server, title: video.quality || "Seanime", url: video.url });
      }
    }
  }
  for (const child of Object.values(row)) {
    if (child && typeof child === "object") videoHits(child, server, into, depth + 1);
  }
}

export async function seanimeEpisodeSources(input: {
  url: string;
  token: string;
  mediaId: number;
  episode: number;
  query: string;
}): Promise<StreamHit[]> {
  const providers = (await seanimeExtensions(input.url, input.token)).slice(0, 4);
  const hits: StreamHit[] = [];
  for (const provider of providers) {
    try {
      const found = listOf(await call(input.url, input.token, "/api/v1/onlinestream/search", {
        provider: provider.id,
        query: input.query,
        dubbed: false,
      }));
      const animeId = String((found[0] as { id?: string } | undefined)?.id || "");
      if (animeId) {
        await call(input.url, input.token, "/api/v1/onlinestream/manual-mapping", {
          provider: provider.id,
          mediaId: input.mediaId,
          animeId,
        }).catch(() => null);
      }
      const source = await call(input.url, input.token, "/api/v1/onlinestream/episode-source", {
        episodeNumber: input.episode,
        mediaId: input.mediaId,
        provider: provider.id,
        dubbed: false,
      });
      videoHits(source, provider.name, hits);
    } catch {
      continue;
    }
  }
  const seen = new Set<string>();
  return hits.filter((hit) => (seen.has(hit.url) ? false : seen.add(hit.url))).slice(0, 8);
}
