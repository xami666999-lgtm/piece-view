export type QualityBias = "auto" | "2160" | "1080" | "small";

export type M3uChannel = { name: string; url: string };

export function parseM3u(text: string): M3uChannel[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: M3uChannel[] = [];
  let pending = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF")) {
      pending = line.split(",").slice(1).join(",").trim() || "Channel";
      continue;
    }
    if (line.startsWith("#")) continue;
    if (!/^https?:\/\//i.test(line)) continue;
    out.push({ name: pending || "Channel", url: line });
    pending = "";
    if (out.length >= 80) break;
  }
  return out;
}

export function qualityBonus(label: string, prefer: QualityBias) {
  const text = label.toLowerCase();
  const four = text.includes("2160") || text.includes("4k");
  const hd = text.includes("1080");
  const small = text.includes("720") || text.includes("480");
  if (prefer === "2160") return four ? 90 : hd ? 8 : 0;
  if (prefer === "1080") return hd ? 60 : four ? -12 : small ? 4 : 0;
  if (prefer === "small") return small ? 50 : four ? -40 : hd ? -8 : 0;
  return 0;
}

export function audioRole(label: string): "ad" | "commentary" | "main" {
  const text = label.toLowerCase();
  if (/description|\baudio description\b|\bad\b|\bdvs\b/.test(text)) return "ad";
  if (/commentary|director/.test(text)) return "commentary";
  return "main";
}

export function pickAudioIndex(labels: string[], preferAd: boolean, hideCommentary: boolean) {
  if (!labels.length) return -1;
  if (preferAd) {
    const ad = labels.findIndex((label) => audioRole(label) === "ad");
    if (ad >= 0) return ad;
  }
  if (hideCommentary) {
    const main = labels.findIndex((label) => audioRole(label) === "main");
    if (main >= 0) return main;
  }
  return -1;
}

export function highestRated<T extends { rating?: string }>(rows: T[]) {
  let best = 0;
  for (const row of rows) {
    const score = Number(row.rating);
    if (Number.isFinite(score) && score > best) best = score;
  }
  return best;
}

export function stillWatchingDue(pausedForMs: number, live: boolean) {
  return live && pausedForMs >= 20 * 60 * 1000;
}

export function skipSpan(row: unknown) {
  if (!row || typeof row !== "object") return null;
  const item = row as { start_ms?: unknown; end_ms?: unknown; start_sec?: unknown; end_sec?: unknown };
  const start = item.start_ms != null ? Number(item.start_ms) / 1000 : Number(item.start_sec);
  const end = item.end_ms != null ? Number(item.end_ms) / 1000 : Number(item.end_sec);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end > 60 * 60 * 8) return null;
  return { start, end };
}

export function readSkip(json: unknown) {
  const root = json && typeof json === "object" ? (json as Record<string, unknown>) : {};
  const bag = root.segments && typeof root.segments === "object" ? (root.segments as Record<string, unknown>) : root;
  return { intro: skipSpan(bag.intro), outro: skipSpan(bag.outro) };
}

export function ratingLinks(name: string) {
  const q = encodeURIComponent(name);
  return [
    ["Letterboxd", `https://letterboxd.com/search/${q}`],
    ["serializd", `https://www.serializd.com/search?q=${q}`],
    ["MovieLens", `https://movielens.org/search?q=${q}`],
    ["TasteDive", `https://tastedive.com/movies/like/${q}`],
    ["Common Sense", `https://www.commonsensemedia.org/search/${q}`],
  ] as const;
}

export function songLinks(name: string, anime: boolean) {
  const q = encodeURIComponent(name);
  const links = [["Songs in this", `https://www.tunefind.com/search/${q}`]] as [string, string][];
  if (anime) links.push(["Opening", `https://animethemes.moe/search?q=${q}`]);
  links.push(["Where to take a break", `https://runpee.com/?s=${q}`]);
  return links;
}
