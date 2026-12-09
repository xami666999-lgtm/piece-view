import { loadStreams, resolveDebrid } from "@/lib/media.functions";
import { playAddons, usePiece } from "@/lib/store";
import type { BoardItem, Kind, StreamHit } from "@/lib/types";

const LIVE = new Set(["tv", "channel", "sport", "sports", "live"]);

function browserRank(url: string) {
  if (!url.startsWith("http")) return 0;
  if (/\.mkv(\?|$)/i.test(url)) return 1;
  if (url.includes(".m3u8")) return 4;
  if (/\.(mp4|webm|m4v)(\?|$)/i.test(url)) return 5;
  return 2;
}

async function unlock(hit: StreamHit) {
  const keys = usePiece.getState().debrid;
  const service = keys.rd ? "rd" : keys.ad ? "ad" : keys.pm ? "pm" : keys.tb ? "tb" : "";
  const token = service ? keys[service] : "";
  const direct = /\.(mp4|mkv|webm|m3u8|m4v)(\?|$)/i.test(hit.url);
  if (!service || !token || (direct && !hit.infoHash)) return hit;
  try {
    const next = await resolveDebrid({ data: { url: hit.url, infoHash: hit.infoHash, service, token } });
    return next.url ? { ...hit, url: next.url } : hit;
  } catch {
    return hit;
  }
}

export async function openBoardItem(item: BoardItem) {
  if (!/^[\w:._%-]{1,180}$/.test(item.playId)) throw new Error("That addon id cannot be opened.");
  const requested = /^[a-z0-9._-]{1,32}$/i.test(item.playType) ? item.playType.toLowerCase() : "movie";
  const types = [requested];
  if (LIVE.has(requested)) {
    for (const extra of ["tv", "channel", "series"]) {
      if (!types.includes(extra)) types.push(extra);
    }
  }
  const addons = playAddons(usePiece.getState().addons);
  const timeout = usePiece.getState().addonTimeout;
  let streams: StreamHit[] = [];
  for (const type of types) {
    try {
      const pack = await loadStreams({ data: { type, id: item.playId, timeout, addons } });
      const usable = pack.streams.filter((row) => row.url.startsWith("http") || row.infoHash);
      if (usable.length) {
        streams = usable;
        break;
      }
    } catch {
      /* the next type may be the one this addon actually serves */
    }
  }
  const ranked = streams.filter((hit) => hit.url.startsWith("http")).sort((a, b) => browserRank(b.url) - browserRank(a.url));
  let chosen: StreamHit | null = null;
  for (const hit of ranked.slice(0, 4)) {
    const unlocked = await unlock(hit);
    if (unlocked.url.startsWith("http") && browserRank(unlocked.url) > 0) {
      chosen = unlocked;
      break;
    }
  }
  if (!chosen) {
    const fallback = ranked.find((hit) => hit.url.startsWith("http"));
    if (fallback) {
      const unlocked = await unlock(fallback);
      if (unlocked.url.startsWith("http")) chosen = unlocked;
    }
  }
  if (!chosen) {
    const keys = usePiece.getState().debrid;
    if (keys.rd || keys.ad || keys.pm || keys.tb) {
      for (const hit of streams.filter((row) => row.infoHash && !row.url.startsWith("http")).slice(0, 2)) {
        const unlocked = await unlock(hit);
        if (unlocked.url.startsWith("http")) {
          chosen = unlocked;
          break;
        }
      }
    }
  }
  if (!chosen?.url.startsWith("http")) throw new Error("That addon listed it, but did not return a playable link.");
  const kind: Kind = item.playType === "series" || item.playType === "anime" ? item.playType : "movie";
  return {
    url: chosen.url,
    headers: chosen.headers,
    type: kind,
    id: item.playId,
    name: item.name,
    poster: item.poster,
    alts: streams
      .filter((row) => row.url.startsWith("http") && row.url !== chosen!.url)
      .slice(0, 8)
      .map((row) => ({ url: row.url, infoHash: row.infoHash, headers: row.headers })),
  };
}
