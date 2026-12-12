import { createServerFn } from "@tanstack/react-start";
import { strFromU8, unzipSync } from "fflate";
import { assToVtt, chaptersFromBytes, introFromChapters, parseHlsChapters, pickZipEntry } from "./markers";
import { qualityBonus, readSkip, type QualityBias } from "./kit";
import { streamTaste } from "./house";
import type { AddonHealth, Board, BoardItem, CalendarItem, CastMember, Channel, Detail, HomeData, Kind, PersonProfile, SportFixture, StreamHit, StreamPack, SubtitleHit, Title, TrailerClip } from "./types";

const CINEMETA = "https://v3-cinemeta.strem.io";

function officialArt(kind: "poster" | "background" | "logo", id: string) {
  const size = kind === "logo" ? "medium" : "medium";
  return id.startsWith("tt") ? `https://images.metahub.space/${kind}/${size}/${id}/img` : undefined;
}

function sharpUrl(url: string | undefined, kind: "poster" | "background" | "logo", id: string) {
  if (kind === "logo") return officialArt(kind, id) || (url ? url.replace("/small/", "/medium/") : undefined);
  if (!url) return officialArt(kind, id);
  if (url.includes("/small/")) return url.replace("/small/", "/medium/");
  return url;
}

function pathPart(value: string) {
  return encodeURIComponent(value).replace(/%3A/gi, ":");
}

function prettyRuntime(value: unknown) {
  if (value == null || value === "") return undefined;
  const text = String(value).trim();
  const mins = /^\d+$/.test(text) ? Number(text) : /^(\d+)\s*min\b/i.test(text) ? Number(text.match(/^(\d+)/)?.[1]) : 0;
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    const rest = mins % 60;
    return rest ? `${hours}h ${rest}m` : `${hours}h`;
  }
  if (/^\d+$/.test(text)) return `${text} min`;
  return text;
}

function youtubeTrailer(raw: Record<string, unknown>) {
  const list = Array.isArray(raw.trailers) ? raw.trailers : [];
  for (const item of list) {
    const source = String((item as { source?: unknown }).source || "");
    if (/^[\w-]{6,20}$/.test(source)) return source;
  }
  return undefined;
}

function slim(raw: Record<string, unknown>, fallback: Kind, streamAs?: string): Title | null {
  const id = raw.id != null ? String(raw.id) : "";
  const name = raw.name != null ? String(raw.name) : "";
  if (!id || !name) return null;
  const declared = String(raw.type || streamAs || fallback).toLowerCase();
  const parsed = /^[a-z0-9._-]{1,32}$/.test(declared) ? declared : fallback;
  const streamType = streamAs === "tv" || streamAs === "channel" ? streamAs : parsed;
  const type: Kind = streamType === "series" ? "series" : streamType === "anime" ? "anime" : "movie";
  const genres = Array.isArray(raw.genres) ? raw.genres.map(String).slice(0, 6) : [];
  const imdb = String(raw.imdb_id || raw.imdbId || "").trim();
  const playId = /^tt\d{5,12}$/.test(imdb) && !id.startsWith(imdb) ? imdb : undefined;
  return {
    id,
    type,
    streamType,
    playId,
    name,
    poster: sharpUrl(raw.poster ? String(raw.poster) : undefined, "poster", id),
    background: sharpUrl(raw.background ? String(raw.background) : undefined, "background", id),
    logo: sharpUrl(raw.logo ? String(raw.logo) : undefined, "logo", id),
    description: raw.description ? strip(String(raw.description)) : undefined,
    genres,
    imdbRating: raw.imdbRating != null ? String(raw.imdbRating) : undefined,
    year: raw.year != null ? String(raw.year) : raw.releaseInfo != null ? String(raw.releaseInfo) : undefined,
    runtime: prettyRuntime(raw.runtime),
    status: raw.status ? String(raw.status) : undefined,
    certification: raw.certification || raw.age || raw.contentRating ? String(raw.certification || raw.age || raw.contentRating) : undefined,
    trailer: youtubeTrailer(raw),
  };
}

function strip(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/"/g, '"')
    .replace(/&#039;|&#39;|'/g, "'")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/&/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function publicFile(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("That subtitle link is not valid.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("That subtitle link is not valid.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host === "0.0.0.0") {
    throw new Error("That host is blocked.");
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split(".").map(Number);
    const priv = a === 10 || a === 127 || a === 0 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
    if (priv) throw new Error("That host is blocked.");
  }
  return url.toString();
}

function assertSafe(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("That addon URL is not valid.");
  }
  if (url.protocol !== "https:") throw new Error("Addons have to use HTTPS.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host === "0.0.0.0") {
    throw new Error("That host is blocked.");
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split(".").map(Number);
    const priv =
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 169 && b === 254);
    if (priv) throw new Error("That host is blocked.");
  }
  return url.toString();
}

async function getJson(url: string, timeoutMs = 12000, label = "Addon"): Promise<Record<string, unknown>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(assertSafe(url), {
      signal: ctrl.signal,
      headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" },
    });
    if (!res.ok) {
      const error = new Error(`${label} did not answer (${res.status}).`) as Error & { status?: number };
      error.status = res.status;
      throw error;
    }
    const text = await res.text();
    if (text.length > 4_000_000) throw new Error("Addon response was too large.");
    try {
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not-object");
      return parsed as Record<string, unknown>;
    } catch {
      throw new Error(`${label} did not return JSON.`);
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw new Error(`${label} took too long.`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function manifestAddress(input: string) {
  let url = String(input || "").trim().replace(/^['"]+|['"]+$/g, "");
  url = url.replace(/^stremio:\/\//i, "");
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  url = url.replace(/^http:\/\//i, "https://");
  const parsed = new URL(url);
  if (!/manifest\.json$/i.test(parsed.pathname)) {
    parsed.pathname = `${parsed.pathname.replace(/\/+$/, "")}/manifest.json`;
  }
  const safe = assertSafe(parsed.toString());
  if (safe.length > 4000) throw new Error("That addon link is too long.");
  return safe;
}

function addonBase(manifestUrl: string) {
  const hash = manifestUrl.indexOf("#");
  const noHash = hash >= 0 ? manifestUrl.slice(0, hash) : manifestUrl;
  const q = noHash.indexOf("?");
  const path = q >= 0 ? noHash.slice(0, q) : noHash;
  const query = q >= 0 ? noHash.slice(q) : "";
  return `${path.replace(/\/manifest\.json$/i, "").replace(/\/+$/, "")}${query}`;
}

function streamUrls(base: string, resource: "stream" | "subtitles", type: string, id: string) {
  const encoded = encodeURIComponent(id);
  const colon = encoded.replace(/%3A/gi, ":");
  const ids = colon === encoded ? [encoded] : [colon, encoded];
  const types = [type];
  if (type !== "series" && type !== "movie") types.push("series");
  if (type !== "movie") types.push("movie");
  const urls: string[] = [];
  for (const kind of types) {
    if (!/^[a-z0-9._-]{1,32}$/.test(kind)) continue;
    for (const token of ids) urls.push(addonJoin(base, `${resource}/${encodeURIComponent(kind)}/${token}.json`));
  }
  return [...new Set(urls)];
}

async function mapPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await worker(items[index] as T);
    }
  }
  const lanes = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: lanes }, () => run()));
  return out;
}

async function firstStreamJson(base: string, type: string, id: string, timeoutSec: number) {
  const urls = streamUrls(base, "stream", type, id);
  for (let index = 0; index < urls.length; index += 1) {
    try {
      const json = await getJson(urls[index] || "", (index === 0 ? timeoutSec : 8) * 1000);
      const streams = Array.isArray(json.streams) ? json.streams : [];
      if (streams.length) return json;
    } catch {
      /* the next id shape may be the one this addon serves */
    }
  }
  return null;
}

function addonJoin(base: string, suffix: string) {
  const hash = base.indexOf("#");
  const noHash = hash >= 0 ? base.slice(0, hash) : base;
  const q = noHash.indexOf("?");
  const path = (q >= 0 ? noHash.slice(0, q) : noHash).replace(/\/+$/, "");
  const query = q >= 0 ? noHash.slice(q) : "";
  return `${path}/${suffix.replace(/^\/+/, "")}${query}`;
}

async function catalogJson(base: string, type: string, id: string, extra?: string, timeoutMs = 4000) {
  const tail = extra ? `/${extra}` : "";
  const plain = addonJoin(base, `catalog/${pathPart(type)}/${pathPart(id)}${tail}.json`);
  try {
    return await getJson(plain, timeoutMs, "Catalog");
  } catch (err) {
    const status = (err as { status?: number }).status;
    if (extra || status === 400 || status === 404 || status === 401) throw err;
    return await getJson(addonJoin(base, `catalog/${pathPart(type)}/${pathPart(id)}/skip=0.json`), timeoutMs, "Catalog");
  }
}

function take(data: Record<string, unknown>, kind: Kind, streamAs?: string) {
  const metas = Array.isArray(data.metas) ? data.metas : [];
  return metas
    .map((m) => slim(m as Record<string, unknown>, kind, streamAs))
    .filter((m): m is Title => Boolean(m))
    .slice(0, 24);
}

async function anilistTrending(): Promise<Title[]> {
  const query = `query { Page(page: 1, perPage: 18) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { id title { english romaji } description(asHtml: false) coverImage { large } bannerImage genres averageScore seasonYear episodes duration } } }`;
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { data?: { Page?: { media?: Record<string, unknown>[] } } };
  const media = json.data?.Page?.media ?? [];
  return media
    .map((m) => {
      const title = (m.title || {}) as { english?: string; romaji?: string };
      const cover = (m.coverImage || {}) as { large?: string };
      const name = title.english || title.romaji || "";
      if (!name || m.id == null) return null;
      const row: Title = {
        id: String(m.id),
        type: "anime",
        name,
        poster: cover.large,
        background: m.bannerImage ? String(m.bannerImage) : cover.large,
        description: m.description ? strip(String(m.description)) : undefined,
        genres: Array.isArray(m.genres) ? m.genres.map(String).slice(0, 4) : [],
        imdbRating: m.averageScore != null ? (Number(m.averageScore) / 10).toFixed(1) : undefined,
        year: m.seasonYear != null ? String(m.seasonYear) : undefined,
        runtime: m.episodes ? `${m.episodes} eps` : undefined,
        episodes: m.episodes != null ? Number(m.episodes) : undefined,
      };
      return row;
    })
    .filter((m): m is Title => Boolean(m));
}

export const loadHome = createServerFn({ method: "GET" }).handler(async (): Promise<HomeData> => {
  const [movies, series, topM, topS, anime, anim] = await Promise.all([
    getJson(`${CINEMETA}/catalog/movie/top.json`).catch(() => ({})),
    getJson(`${CINEMETA}/catalog/series/top.json`).catch(() => ({})),
    getJson(`${CINEMETA}/catalog/movie/imdbRating.json`).catch(() => ({})),
    getJson(`${CINEMETA}/catalog/series/imdbRating.json`).catch(() => ({})),
    anilistTrending().catch(() => [] as Title[]),
    getJson(`${CINEMETA}/catalog/series/top/genre=Animation.json`).catch(() => ({})),
  ]);
  const drawn = take(anim, "anime");
  const animeRows = anime.length >= 12 ? anime : [...anime, ...drawn].slice(0, 24);
  return {
    popularMovies: take(movies, "movie"),
    popularSeries: take(series, "series"),
    topMovies: take(topM, "movie"),
    topSeries: take(topS, "series"),
    anime: animeRows,
  };
});

const photoCache = new Map<string, string | undefined>();

async function personPhoto(name: string) {
  const key = name.trim().toLowerCase();
  if (!key || photoCache.has(key)) return photoCache.get(key);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 800);
  let photo: string | undefined;
  try {
    const slug = encodeURIComponent(name.trim().replace(/\s+/g, "_"));
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
      signal: ctrl.signal,
      headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" },
    });
    if (res.ok) {
      const json = (await res.json()) as { thumbnail?: { source?: string }; type?: string };
      const src = json.thumbnail?.source;
      if (json.type !== "disambiguation" && typeof src === "string" && src.startsWith("https://")) photo = src;
    }
  } catch {
    photo = undefined;
  } finally {
    clearTimeout(timer);
  }
  photoCache.set(key, photo);
  return photo;
}

async function withPhotos(names: string[]): Promise<CastMember[]> {
  const picked = names.map((name) => name.trim()).filter(Boolean).slice(0, 6);
  return Promise.all(picked.map(async (name) => ({ name, photo: await personPhoto(name) })));
}

function asNames(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object" && "name" in item) return String((item as { name?: unknown }).name || "");
      return "";
    })
    .map((name) => name.trim())
    .filter(Boolean);
}

async function cinemetaSearch(q: string) {
  const query = encodeURIComponent(q);
  const [movies, series] = await Promise.all([
    getJson(`${CINEMETA}/catalog/movie/top/search=${query}.json`, 6000, "Search").catch(() => ({})),
    getJson(`${CINEMETA}/catalog/series/top/search=${query}.json`, 6000, "Search").catch(() => ({})),
  ]);
  return [...take(movies, "movie"), ...take(series, "series")];
}

async function gatherSearch(q: string, addons: { name: string; base: string }[]) {
  const own = await Promise.all(
    addons.map(async (addon) => {
      try {
        const manifest = await getJson(addonJoin(addon.base, "manifest.json"), 3000, "Addon");
        const catalogs = Array.isArray(manifest.catalogs) ? manifest.catalogs : [];
        const picked = (catalogs as { type?: string; id?: string; extra?: { name?: string }[] }[])
          .filter((catalog) => catalog.id && (catalog.type === "movie" || catalog.type === "series" || catalog.type === "anime"))
          .filter((catalog) => (catalog.extra || []).some((extra) => extra.name === "search"))
          .slice(0, 3);
        const found = await Promise.all(
          picked.map(async (catalog) => {
            try {
              const json = await catalogJson(addon.base, catalog.type || "movie", catalog.id || "", `search=${encodeURIComponent(q)}`);
              const catalogType = String(catalog.type || "movie");
              const kind: Kind = catalogType === "series" ? "series" : catalogType === "anime" ? "anime" : "movie";
              return take(json, kind, catalogType).map((item) => ({ ...item, from: addon.base }));
            } catch {
              return [];
            }
          }),
        );
        return found.flat();
      } catch {
        return [];
      }
    }),
  );
  return [...(await cinemetaSearch(q)), ...own.flat()];
}

async function searchPhrases(key: string, sentence: string) {
  const xai = key.startsWith("xai-");
  const res = await fetch(xai ? "https://api.x.ai/v1/chat/completions" : "https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: xai ? "grok-3" : "gpt-4o-mini",
      max_tokens: 80,
      messages: [
        {
          role: "system",
          content: 'Turn the request into up to 2 short title searches. Reply with JSON only: {"q":["..."]}. Do not invent a plot.',
        },
        { role: "user", content: sentence },
      ],
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const raw = json.choices?.[0]?.message?.content || "";
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return [];
  const parsed = JSON.parse(match[0]) as { q?: unknown };
  return (Array.isArray(parsed.q) ? parsed.q : []).map((item) => String(item).trim()).filter((item) => item.length > 1 && item.length < 60).slice(0, 2);
}

export const searchTitles = createServerFn({ method: "POST" })
  .validator((input: { q: string; addons?: { name: string; base: string }[]; key?: string }) => {
    const q = String(input?.q ?? "").trim();
    if (q.length < 1 || q.length > 120) throw new Error("Search must be 1–120 characters.");
    const key = String(input?.key ?? "").trim();
    return {
      q,
      key: /^[A-Za-z0-9_-]{20,200}$/.test(key) ? key : "",
      addons: (input?.addons ?? []).slice(0, 8).map((addon) => ({
        name: String(addon?.name || "Addon"),
        base: String(addon?.base || ""),
      })),
    };
  })
  .handler(async ({ data }): Promise<Title[]> => {
    const phrases = [data.q];
    if (data.key && data.q.includes(" ")) {
      const extra = await searchPhrases(data.key, data.q).catch(() => []);
      for (const phrase of extra) {
        if (!phrases.some((item) => item.toLowerCase() === phrase.toLowerCase())) phrases.push(phrase);
      }
    }
    const batches = await Promise.all(phrases.slice(0, 3).map((phrase) => gatherSearch(phrase, data.addons)));
    const seen = new Set<string>();
    const found: Title[] = [];
    for (const row of batches.flat()) {
      const key = `${row.type}:${row.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(row);
      if (found.length >= 40) break;
    }
    return found;
  });

export const loadDetail = createServerFn({ method: "GET" })
  .validator((input: { type: Kind; id: string }) => {
    const type = input?.type;
    const id = String(input?.id ?? "");
    if ((type !== "movie" && type !== "series" && type !== "anime") || !id || id.length > 180) {
      throw new Error("Unknown title.");
    }
    return { type, id };
  })
  .handler(async ({ data }): Promise<Detail> => {
    if (data.type === "anime" && !/^\d{1,12}$/.test(data.id)) {
      return {
        id: data.id,
        type: "anime",
        name: data.id,
        videos: [],
        cast: [],
        people: [],
        trailers: [],
      };
    }
    if (data.type === "anime") {
      const query = `query($id:Int){ Media(id:$id, type:ANIME){ id title { english romaji } description(asHtml:false) coverImage { extraLarge large } bannerImage genres averageScore seasonYear episodes duration } }`;
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query, variables: { id: Number(data.id) } }),
      });
      if (!res.ok) {
        return { id: data.id, type: "anime", name: data.id, videos: [], cast: [], people: [], trailers: [] };
      }
      const json = (await res.json()) as { data?: { Media?: Record<string, unknown> } };
      const m = json.data?.Media;
      if (!m) return { id: data.id, type: "anime", name: data.id, videos: [], cast: [], people: [], trailers: [] };
      const title = (m.title || {}) as { english?: string; romaji?: string };
      const cover = (m.coverImage || {}) as { extraLarge?: string; large?: string };
      const count = Number(m.episodes || 0);
      const videos = Array.from({ length: Math.min(count, 48) }, (_, i) => ({
        id: `${data.id}:${i + 1}`,
        title: `Episode ${i + 1}`,
        season: 1,
        episode: i + 1,
      }));
      return {
        id: String(m.id),
        type: "anime",
        name: title.english || title.romaji || "Untitled",
        poster: cover.extraLarge || cover.large,
        background: m.bannerImage ? String(m.bannerImage) : cover.extraLarge || cover.large,
        description: m.description ? strip(String(m.description)) : undefined,
        genres: Array.isArray(m.genres) ? m.genres.map(String) : [],
        imdbRating: m.averageScore != null ? (Number(m.averageScore) / 10).toFixed(1) : undefined,
        year: m.seasonYear != null ? String(m.seasonYear) : undefined,
        runtime: m.episodes ? `${m.episodes} eps` : undefined,
        episodes: count || undefined,
        videos,
        cast: [],
        people: [],
        trailers: [],
      };
    }
    let json: Record<string, unknown>;
    try {
      json = await getJson(`${CINEMETA}/meta/${data.type}/${encodeURIComponent(data.id)}.json`, 8000, "Details");
    } catch {
      return {
        id: data.id,
        type: data.type,
        name: data.id,
        poster: officialArt("poster", data.id),
        background: officialArt("background", data.id),
        logo: officialArt("logo", data.id),
        videos: [],
        cast: [],
        people: [],
        trailers: [],
      };
    }
    const meta = (json.meta || {}) as Record<string, unknown>;
    const base = slim(meta, data.type);
    if (!base) throw new Error("No details for this title.");
    const videosRaw = Array.isArray(meta.videos) ? meta.videos : [];
    const videos = videosRaw
      .slice(0, 2500)
      .map((v) => {
        const row = v as Record<string, unknown>;
        return {
          id: String(row.id ?? ""),
          title: String(row.title || row.name || "Episode"),
          season: Number(row.season || 1),
          episode: Number(row.episode || 0),
          thumbnail: row.thumbnail ? String(row.thumbnail) : undefined,
          overview: row.overview || row.description ? String(row.overview || row.description) : undefined,
          released: row.released ? String(row.released) : undefined,
          rating: row.rating != null ? String(row.rating) : undefined,
        };
      })
      .filter((v) => v.id);
    const cast = asNames(meta.cast).slice(0, 12);
    const people = await withPhotos(cast);
    const trailersRaw = Array.isArray(meta.trailers) ? meta.trailers : [];
    const trailers: TrailerClip[] = trailersRaw
      .slice(0, 8)
      .map((item) => {
        const row = item as { source?: unknown; type?: unknown };
        const id = String(row.source || "");
        return { id, name: String(row.type || "Trailer") };
      })
      .filter((item) => /^[\w-]{6,20}$/.test(item.id));
    const firstTrailer = trailers[0];
    const released = meta.released ? String(meta.released).slice(0, 10) : undefined;
    return {
      ...base,
      videos,
      cast,
      people,
      trailers,
      director: asNames(meta.director).slice(0, 3).join(", ") || undefined,
      country: meta.country ? String(meta.country) : undefined,
      awards: meta.awards ? String(meta.awards) : undefined,
      released,
      trailer: firstTrailer?.id,
      guide: meta.certification || meta.age || meta.contentRating ? String(meta.certification || meta.age || meta.contentRating) : undefined,
    };
  });

export const readManifest = createServerFn({ method: "POST" })
  .validator((input: { url: string }) => ({ url: manifestAddress(String(input?.url ?? "")) }))
  .handler(async ({ data }) => {
    const json = await getJson(data.url, 15000, "Addon");
    const name = String(json.name || "").trim();
    const id = String(json.id || "").trim();
    if (!name || !id) throw new Error("That link is not a Stremio manifest. Paste the manifest address, including /manifest.json.");
    const resources = Array.isArray(json.resources)
      ? json.resources.map((r) => (typeof r === "string" ? r : String((r as { name?: string }).name || ""))).filter(Boolean)
      : [];
    const catalogs = Array.isArray(json.catalogs);
    if (!resources.length && !catalogs) throw new Error("That page is not a Stremio addon. It needs a resources or catalogs list.");
    const logo = typeof json.logo === "string" && /^https:\/\//.test(json.logo) ? String(json.logo).slice(0, 500) : "";
    const hints = json.behaviorHints && typeof json.behaviorHints === "object" ? (json.behaviorHints as { configurable?: boolean }) : {};
    return { id: id.slice(0, 200), name: name.slice(0, 120), base: addonBase(data.url), manifestUrl: data.url, resources, logo, configurable: Boolean(hints.configurable) };
  });

export type ScoreCard = {
  imdb?: string;
  tomatoes?: string;
  metacritic?: string;
  trakt?: string;
};

export const loadScores = createServerFn({ method: "POST" })
  .validator((input: { imdb?: string; type?: string; omdbKey?: string; trakt?: { clientId?: string; token?: string } | null }) => ({
    imdb: /^tt\d{5,12}$/.test(String(input?.imdb || "")) ? String(input?.imdb) : "",
    type: input?.type === "series" || input?.type === "anime" ? "show" : "movie",
    omdbKey: String(input?.omdbKey || "").trim().slice(0, 40),
    traktClientId: String(input?.trakt?.clientId || "").trim().slice(0, 80),
    traktToken: String(input?.trakt?.token || "").trim().slice(0, 200),
  }))
  .handler(async ({ data }): Promise<ScoreCard> => {
    const scores: ScoreCard = {};
    if (!data.imdb) return scores;
    if (/^[A-Za-z0-9]{4,40}$/.test(data.omdbKey)) {
      try {
        const res = await fetch(`https://www.omdbapi.com/?apikey=${encodeURIComponent(data.omdbKey)}&i=${data.imdb}`, {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(8000),
        });
        const json = (await res.json()) as { Ratings?: { Source?: string; Value?: string }[]; imdbRating?: string; Error?: string };
        if (!json.Error) {
          const rows = Array.isArray(json.Ratings) ? json.Ratings : [];
          const pick = (source: string) => rows.find((row) => row.Source === source)?.Value;
          if (json.imdbRating && json.imdbRating !== "N/A") scores.imdb = `${json.imdbRating} / 10`;
          const tomatoes = pick("Rotten Tomatoes");
          const meta = pick("Metacritic");
          if (tomatoes && tomatoes !== "N/A") scores.tomatoes = tomatoes;
          if (meta && meta !== "N/A") scores.metacritic = meta.includes("/") ? meta : `${meta} / 100`;
        }
      } catch {
        /* the key is optional */
      }
    }
    if (data.traktClientId && data.traktToken) {
      try {
        const path = data.type === "show" ? "shows" : "movies";
        const res = await fetch(`https://api.trakt.tv/${path}/${data.imdb}/ratings`, {
          headers: {
            accept: "application/json",
            "trakt-api-version": "2",
            "trakt-api-key": data.traktClientId,
            Authorization: `Bearer ${data.traktToken}`,
          },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const json = (await res.json()) as { rating?: number };
          if (typeof json.rating === "number" && json.rating > 0) scores.trakt = `${json.rating.toFixed(1)} / 10`;
        }
      } catch {
        /* trakt is optional */
      }
    }
    return scores;
  });

export const loadCard = createServerFn({ method: "GET" })
  .validator((input: { type: Kind; id: string }) => {
    const type = input?.type;
    const id = String(input?.id ?? "");
    if ((type !== "movie" && type !== "series" && type !== "anime") || !id || id.length > 180) {
      throw new Error("Unknown title.");
    }
    return { type, id };
  })
  .handler(async ({ data }): Promise<Title | null> => {
    if (data.type === "anime") return null;
    try {
      const json = await getJson(`${CINEMETA}/meta/${data.type}/${encodeURIComponent(data.id)}.json`, 5000, "Details");
      const meta = (json.meta || {}) as Record<string, unknown>;
      return slim(meta, data.type);
    } catch {
      return null;
    }
  });

export const loadAddonMeta = createServerFn({ method: "POST" })
  .validator((input: { base: string; type: string; id: string }) => {
    const base = String(input?.base || "");
    const type = String(input?.type || "movie").toLowerCase();
    const id = String(input?.id || "");
    if (!base.startsWith("https://") || !/^[a-z0-9._-]{1,32}$/.test(type) || !id || id.length > 180) {
      throw new Error("Unknown title.");
    }
    return { base, type, id };
  })
  .handler(async ({ data }): Promise<Detail | null> => {
    try {
      const json = await getJson(addonJoin(data.base, `meta/${pathPart(data.type)}/${pathPart(data.id)}.json`), 8000, "Details");
      const meta = (json.meta || {}) as Record<string, unknown>;
      const kind: Kind = data.type === "series" || data.type === "tv" ? "series" : data.type === "anime" ? "anime" : "movie";
      const base = slim(meta, kind, data.type);
      if (!base) return null;
      const videosRaw = Array.isArray(meta.videos) ? meta.videos : [];
      const videos = videosRaw
        .slice(0, 2500)
        .map((v) => {
          const row = v as Record<string, unknown>;
          const season = row.season == null || row.season === "" ? 1 : Number(row.season);
          return {
            id: String(row.id ?? ""),
            title: String(row.title || row.name || "Episode"),
            season: Number.isFinite(season) ? season : 1,
            episode: Number(row.episode || 0),
            thumbnail: row.thumbnail ? String(row.thumbnail) : undefined,
            overview: row.overview || row.description ? String(row.overview || row.description) : undefined,
            released: row.released ? String(row.released) : undefined,
            rating: row.rating != null ? String(row.rating) : undefined,
          };
        })
        .filter((v) => v.id);
      return { ...base, videos, cast: [], people: [], trailers: base.trailer ? [{ id: base.trailer, name: "Trailer" }] : [] };
    } catch {
      return null;
    }
  });

export const loadBestMeta = createServerFn({ method: "POST" })
  .validator((input: { id?: string; type?: string; bases?: string[] }) => {
    const id = String(input?.id || "");
    const type = String(input?.type || "series").toLowerCase();
    const bases = (Array.isArray(input?.bases) ? input.bases : [])
      .map((base) => String(base || ""))
      .filter((base, index, all) => base.startsWith("https://") && all.indexOf(base) === index)
      .slice(0, 16);
    if (!id || id.length > 180 || !/^[a-z0-9._-]{1,32}$/.test(type)) throw new Error("Unknown title.");
    return { id, type, bases };
  })
  .handler(async ({ data }): Promise<Detail | null> => {
    const types = [data.type, "series", "anime", "movie"].filter((type, index, all) => /^[a-z0-9._-]{1,32}$/.test(type) && all.indexOf(type) === index);
    const read = async (base: string, type: string) => {
      const json = await getJson(addonJoin(base, `meta/${pathPart(type)}/${pathPart(data.id)}.json`), 7000, "Details");
      const meta = (json.meta || {}) as Record<string, unknown>;
      const kind: Kind = type === "series" || type === "tv" ? "series" : type === "anime" ? "anime" : "movie";
      const card = slim(meta, kind, type);
      if (!card) return null;
      const videosRaw = Array.isArray(meta.videos) ? meta.videos : [];
      const videos = videosRaw
        .slice(0, 2500)
        .map((v) => {
          const row = v as Record<string, unknown>;
          const season = row.season == null || row.season === "" ? 1 : Number(row.season);
          return {
            id: String(row.id ?? ""),
            title: String(row.title || row.name || "Episode"),
            season: Number.isFinite(season) ? season : 1,
            episode: Number(row.episode || 0),
            thumbnail: row.thumbnail ? String(row.thumbnail) : undefined,
            overview: row.overview || row.description ? String(row.overview || row.description) : undefined,
            released: row.released ? String(row.released) : undefined,
            rating: row.rating != null ? String(row.rating) : undefined,
          };
        })
        .filter((v) => v.id);
      return { ...card, from: base, videos, cast: [], people: [], trailers: card.trailer ? [{ id: card.trailer, name: "Trailer" }] : [] };
    };
    const ask = async (type: string) => {
      const found = await mapPool(data.bases, 6, async (base) => {
        try {
          return await read(base, type);
        } catch {
          return null;
        }
      });
      return found.filter((row): row is NonNullable<typeof row> => Boolean(row)).sort((a, b) => b.videos.length - a.videos.length)[0] || null;
    };
    let named: Detail | null = null;
    for (const type of types) {
      const detail = await ask(type);
      if (detail?.videos.length) return detail;
      if (detail && detail.name && detail.name !== detail.id && !named) named = detail;
    }
    return named;
  });

function catalogExtra(extra: { name?: string; isRequired?: boolean; options?: string[] }[] | undefined) {
  const required = (extra || []).filter((row) => row.isRequired && row.name && row.name !== "skip");
  if (!required.length) return "";
  const parts: string[] = [];
  for (const row of required) {
    const option = (row.options || []).find((value) => value && !/^all$|^none$/i.test(value));
    if (!option || !row.name) return null;
    parts.push(`${encodeURIComponent(row.name)}=${encodeURIComponent(option)}`);
  }
  return parts.join("&");
}

export const loadHomeCatalogs = createServerFn({ method: "POST" })
  .validator((input: { addons: { name: string; base: string }[] }) => ({
    addons: (input?.addons ?? []).slice(0, 18).map((a) => ({
      name: String(a.name || "Addon"),
      base: String(a.base || ""),
    })),
  }))
  .handler(async ({ data }): Promise<{ title: string; addon: string; items: Title[] }[]> => {
    const jobs = data.addons.map(async (addon) => {
      const rows: { title: string; addon: string; items: Title[] }[] = [];
      const xp = addon.base.includes("xperience-app.com");
      try {
        const manifest = await getJson(addonJoin(addon.base, "manifest.json"), xp ? 12000 : 7000, "Addon");
        const catalogs = Array.isArray(manifest.catalogs) ? manifest.catalogs : [];
        const allowed = (value: string) => /^[a-z0-9._-]{1,32}$/.test(value);
        const picked = (catalogs as { type?: string; id?: string; name?: string; extra?: { name?: string; isRequired?: boolean; options?: string[] }[] }[])
          .map((catalog) => ({ catalog, extra: catalogExtra(catalog.extra) }))
          .filter((row) => row.extra !== null && row.catalog.id && row.catalog.type && allowed(String(row.catalog.type)))
          .slice(0, xp ? 8 : 4);
        const found = await Promise.all(
          picked.map(async ({ catalog, extra }) => {
            try {
              const catalogType = String(catalog.type || "movie");
              const json = await catalogJson(addon.base, catalogType, catalog.id || "", extra || undefined, xp ? 8000 : 7000);
              const kind: Kind = catalogType === "series" ? "series" : catalogType === "anime" ? "anime" : "movie";
              const items = take(json, kind, catalogType).map((item) => ({ ...item, from: addon.base }));
              if (!items.length) return null;
              return { title: String(catalog.name || catalog.id || "Catalog"), addon: addon.name, items };
            } catch {
              return null;
            }
          }),
        );
        for (const row of found) if (row) rows.push(row);
      } catch {
        return rows;
      }
      return rows;
    });
    const grouped = await Promise.all(jobs);
    const rows: { title: string; addon: string; items: Title[] }[] = [];
    const longest = grouped.reduce((max, group) => Math.max(max, group.length), 0);
    for (let index = 0; index < longest && rows.length < 24; index += 1) {
      for (const group of grouped) {
        const row = group[index];
        if (!row) continue;
        rows.push(row);
        if (rows.length >= 24) break;
      }
    }
    return rows;
  });

export const animeIds = createServerFn({ method: "GET" })
  .validator((input: { id?: string }) => ({ id: String(input?.id || "").replace(/\D/g, "").slice(0, 12) }))
  .handler(async ({ data }): Promise<{ imdb: string; kitsu: string }> => {
    const empty = { imdb: "", kitsu: "" };
    if (!data.id) return empty;
    try {
      const res = await fetch(`https://arm.haglund.dev/api/v2/ids?source=anilist&id=${data.id}`, {
        headers: { accept: "application/json", "user-agent": "PieceView" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return empty;
      const json = (await res.json()) as { imdb?: unknown; kitsu?: unknown };
      const imdb = typeof json.imdb === "string" && /^tt\d{5,12}$/.test(json.imdb) ? json.imdb : "";
      const kitsu = json.kitsu != null ? String(json.kitsu).replace(/\D/g, "").slice(0, 12) : "";
      return { imdb, kitsu };
    } catch {
      return empty;
    }
  });

export const loadStreams = createServerFn({ method: "POST" })
  .validator((input: { type: string; id: string; altId?: string; addons: { name: string; base: string }[]; timeout?: number; slow?: string[]; prefer?: QualityBias; boost?: string }) => {
    const type = String(input?.type ?? "");
    const id = String(input?.id ?? "");
    const addons = Array.isArray(input?.addons) ? input.addons.slice(0, 40) : [];
    if (!type || !id) throw new Error("Missing title.");
    const timeout = Math.min(24, Math.max(6, Number(input?.timeout) || 16));
    const slow = Array.isArray(input?.slow) ? input.slow.map((name) => String(name)).slice(0, 12) : [];
    const altId = String(input?.altId || "");
    const prefer = input?.prefer === "2160" || input?.prefer === "1080" || input?.prefer === "small" ? input.prefer : "auto";
    const boost = String(input?.boost || "").replace(/[^a-z,]/g, "").slice(0, 12);
    return {
      type,
      id,
      altId: altId && altId !== id ? altId.slice(0, 180) : "",
      timeout,
      slow,
      prefer,
      boost,
      addons: addons.map((a) => ({ name: String(a.name || "Addon"), base: String(a.base || "") })),
    };
  })
  .handler(async ({ data }): Promise<StreamPack> => {
    const fallback = data.type === "movie" ? "series" : "movie";
    async function pull(addon: { name: string; base: string }, type: string, id: string, timeout: number) {
      const started = Date.now();
      try {
        const json = await firstStreamJson(addon.base, type, id, timeout);
        const ms = Date.now() - started;
        if (!json) return { hits: [] as StreamHit[], health: { name: addon.name, ms, status: "down" as const } };
        const streams = Array.isArray(json.streams) ? json.streams : [];
        const hits = streams
          .map((s) => mapStream(s as Record<string, unknown>, addon.name, addon.base))
          .filter((s): s is StreamHit => Boolean(s))
          .slice(0, 24);
        const health: AddonHealth = { name: addon.name, ms, status: ms > 4000 ? "slow" : "ok" };
        return { hits, health };
      } catch {
        return { hits: [] as StreamHit[], health: { name: addon.name, ms: Date.now() - started, status: "down" as const } };
      }
    }
    const rows = await mapPool(data.addons, 6, async (addon) => {
        const timeout = data.slow.includes(addon.name) ? Math.min(45, data.timeout * 2) : data.timeout;
        let result = await pull(addon, data.type, data.id, timeout);
        const playable = (hits: StreamHit[]) => hits.some((hit) => hit.url.startsWith("http"));
        if (!playable(result.hits) && data.altId) {
          const again = await pull(addon, data.type, data.altId, timeout);
          if (again.hits.length) result = again;
        }
        if (!playable(result.hits) && fallback !== data.type) {
          const again = await pull(addon, data.type === "anime" ? "series" : fallback, data.altId || data.id, Math.min(timeout, 14));
          if (again.hits.length) {
            result = {
              hits: [...result.hits, ...again.hits],
              health: result.health.status === "down" ? again.health : result.health,
            };
          }
        }
        return result;
    });
    const seen = new Set<string>();
    const streams = rows
      .flatMap((row) => row.hits)
      .filter((hit) => {
        const key = `${hit.addon}|${hit.url}|${hit.infoHash || ""}|${hit.name}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => scoreStream(b, data.prefer, data.boost) - scoreStream(a, data.prefer, data.boost));
    return { streams, health: rows.map((row) => row.health) };
  });

export const loadSegments = createServerFn({ method: "GET" })
  .validator((input: { imdb?: string; season?: number; episode?: number; movie?: boolean }) => {
    const imdb = String(input?.imdb || "");
    return {
      imdb: /^tt\d{5,12}$/.test(imdb) ? imdb : "",
      season: Math.max(0, Math.min(80, Number(input?.season) || 0)),
      episode: Math.max(0, Math.min(5000, Number(input?.episode) || 0)),
      movie: Boolean(input?.movie),
    };
  })
  .handler(async ({ data }): Promise<{ intro: { start: number; end: number } | null; outro: { start: number; end: number } | null }> => {
    const empty = { intro: null, outro: null };
    if (!data.imdb) return empty;
    const query = data.movie || !data.episode
      ? `imdb_id=${data.imdb}&is_movie=true`
      : `imdb_id=${data.imdb}&season=${data.season || 1}&episode=${data.episode}`;
    try {
      const res = await fetch(`https://api.introdb.app/segments?${query}`, {
        headers: { accept: "application/json", "user-agent": "PieceView/1.12" },
        signal: AbortSignal.timeout(6000),
      });
      let intro: { start: number; end: number } | null = null;
      let outro: { start: number; end: number } | null = null;
      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>;
        const spanOf = (key: string) => {
          const row = json[key];
          if (!row || typeof row !== "object") return null;
          const start = Number((row as { start_sec?: unknown }).start_sec);
          const end = Number((row as { end_sec?: unknown }).end_sec);
          if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end > 60 * 60 * 8) return null;
          return { start, end };
        };
        intro = spanOf("intro");
        outro = spanOf("outro") || spanOf("post_credits");
      }
      if (!intro || !outro) {
        const extra = await skipDb(data.imdb, data.season, data.episode, data.movie).catch(() => empty);
        intro = intro || extra.intro;
        outro = outro || extra.outro;
      }
      return { intro, outro };
    } catch {
      return skipDb(data.imdb, data.season, data.episode, data.movie).catch(() => empty);
    }
  });

async function animeSkip(name: string, episode: number) {
  const empty = { intro: null as { start: number; end: number } | null, outro: null as { start: number; end: number } | null, filler: false };
  const query = `query($search:String!,$limit:Int){ searchShows(search:$search, limit:$limit){ name episodes { number timestamps { at type { name } } } } }`;
  const res = await fetch("https://api.anime-skip.com/graphql", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "x-client-id": "ZGfO0sMF3eCwLYf8yMSCJjlynwNGRXWE",
    },
    body: JSON.stringify({ query, variables: { search: name.replace(/\s+season\s+\d+$/i, "").slice(0, 60), limit: 2 } }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return empty;
  const json = (await res.json()) as {
    data?: { searchShows?: { episodes?: { number?: string; timestamps?: { at?: number; type?: { name?: string } }[] }[] }[] };
  };
  const shows = json.data?.searchShows || [];
  const episodes = shows.flatMap((show) => show.episodes || []);
  const hit = episodes.find((row) => String(row.number) === String(episode)) || episodes.find((row) => Number(row.number) === episode);
  if (!hit?.timestamps?.length) return empty;
  const stamps = hit.timestamps
    .map((row) => ({ at: Number(row.at), type: String(row.type?.name || "") }))
    .filter((row) => Number.isFinite(row.at) && row.type)
    .sort((a, b) => a.at - b.at);
  const span = (names: string[]) => {
    const index = stamps.findIndex((row) => names.includes(row.type));
    if (index < 0) return null;
    const start = stamps[index].at;
    const next = stamps[index + 1]?.at;
    const end = Number.isFinite(next) && next! > start + 1 ? next! : start + (names.includes("Credits") ? 70 : 90);
    if (!(end > start + 1) || end > 60 * 60 * 8) return null;
    return { start, end };
  };
  return {
    intro: span(["Recap"]) || span(["Intro", "New Intro", "Mixed Intro"]),
    outro: span(["Credits", "New Credits", "Mixed Credits"]) || span(["Preview"]),
    filler: stamps.some((row) => row.type === "Filler"),
  };
}

export const loadAniSkip = createServerFn({ method: "GET" })
  .validator((input: { name?: string; episode?: number }) => ({
    name: String(input?.name || "").replace(/\s+/g, " ").trim().slice(0, 80),
    episode: Math.max(1, Math.min(5000, Number(input?.episode) || 1)),
  }))
  .handler(async ({ data }): Promise<{ intro: { start: number; end: number } | null; outro: { start: number; end: number } | null; filler: boolean }> => {
    const empty = { intro: null as { start: number; end: number } | null, outro: null as { start: number; end: number } | null, filler: false };
    if (data.name.length < 2) return empty;
    try {
      const direct = await animeSkip(data.name, data.episode);
      if (direct.intro || direct.outro || direct.filler) return direct;
    } catch {
      /* Anime Skip did not answer. AniSkip is next. */
    }
    const query = `query($search:String){ Media(search:$search, type:ANIME){ idMal } }`;
    try {
      const lookup = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query, variables: { search: data.name.replace(/\s+season\s+\d+$/i, "").slice(0, 60) } }),
        signal: AbortSignal.timeout(5000),
      });
      if (!lookup.ok) return empty;
      const found = (await lookup.json()) as { data?: { Media?: { idMal?: number } } };
      const mal = Number(found.data?.Media?.idMal || 0);
      if (!mal) return empty;
      const res = await fetch(`https://api.aniskip.com/v2/skip-times/${mal}/${data.episode}?types=op&types=ed&episodeLength=0`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return empty;
      const json = (await res.json()) as { results?: { skipType?: string; interval?: { startTime?: number; endTime?: number } }[] };
      const spanOf = (kind: string) => {
        const row = json.results?.find((item) => item.skipType === kind);
        const start = Number(row?.interval?.startTime);
        const end = Number(row?.interval?.endTime);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
        return { start, end };
      };
      return { intro: spanOf("op"), outro: spanOf("ed"), filler: false };
    } catch {
      return empty;
    }
  });

async function skipDb(imdb: string, season: number, episode: number, movie: boolean) {
  const params = new URLSearchParams({ imdb_id: imdb });
  if (!movie && episode) {
    params.set("season", String(season || 1));
    params.set("episode", String(episode));
  }
  const res = await fetch(`https://api.skipdb.tv/api/segments?${params.toString()}`, {
    headers: { accept: "application/json", "user-agent": "PieceView" },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return { intro: null, outro: null };
  const json = (await res.json()) as Record<string, unknown>;
  return readSkip(json);
}

export const resolveBackdrop = createServerFn({ method: "GET" })
  .validator((input: { id?: string; name?: string; type?: string }) => ({
    id: String(input?.id || "").slice(0, 40),
    name: String(input?.name || "").replace(/\s+/g, " ").trim().slice(0, 80),
    type: String(input?.type || ""),
  }))
  .handler(async ({ data }): Promise<{ background: string; poster: string }> => {
    const empty = { background: "", poster: "" };
    if (data.id.startsWith("tt")) {
      return {
        background: `https://images.metahub.space/background/medium/${data.id}/img`,
        poster: `https://images.metahub.space/poster/medium/${data.id}/img`,
      };
    }
    if (data.name.length < 2) return empty;
    const query = `query($search:String){ Media(search:$search, type:ANIME, isAdult:false){ bannerImage coverImage { extraLarge large } } }`;
    try {
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query, variables: { search: data.name.replace(/\s+season\s+\d+$/i, "").slice(0, 60) } }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return empty;
      const json = (await res.json()) as { data?: { Media?: { bannerImage?: string; coverImage?: { extraLarge?: string; large?: string } } } };
      const media = json.data?.Media;
      return {
        background: media?.bannerImage || "",
        poster: media?.coverImage?.extraLarge || media?.coverImage?.large || "",
      };
    } catch {
      return empty;
    }
  });

function span(value: unknown): { start: number; end: number } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const row = value as { start?: unknown; end?: unknown; from?: unknown; to?: unknown };
  const start = Number(row.start ?? row.from);
  const end = Number(row.end ?? row.to);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return undefined;
  return { start, end };
}

function absoluteStream(url: string, base: string) {
  if (!url || url.startsWith("http")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  try {
    return new URL(url, base.endsWith("/") ? base : `${base}/`).toString();
  } catch {
    return url;
  }
}

function isDirectMedia(value: string) {
  if (!value.startsWith("http")) return false;
  const path = value.split("?")[0].split("#")[0];
  return /\.(m3u8|mp4|mkv|webm|m4v)$/i.test(path);
}

function streamHeaders(hints: Record<string, unknown>) {
  const bag = hints.proxyHeaders && typeof hints.proxyHeaders === "object" ? (hints.proxyHeaders as Record<string, unknown>) : null;
  const request = bag && bag.request && typeof bag.request === "object" ? (bag.request as Record<string, unknown>) : bag;
  if (!request) return undefined;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(request)) {
    if (typeof value !== "string" || !/^[A-Za-z0-9-]{1,40}$/.test(key)) continue;
    out[key] = value.slice(0, 400);
    if (Object.keys(out).length >= 8) break;
  }
  return Object.keys(out).length ? out : undefined;
}

function mapStream(raw: Record<string, unknown>, addon: string, base = ""): StreamHit | null {
  const hints = (raw.behaviorHints || {}) as Record<string, unknown>;
  const rawUrl = typeof raw.url === "string" ? raw.url : "";
  const external = typeof raw.externalUrl === "string" ? raw.externalUrl : "";
  const picked = rawUrl.startsWith("http") ? rawUrl : isDirectMedia(external) ? external : "";
  const url = absoluteStream(picked, base);
  const magnet = `${rawUrl} ${external}`.match(/btih:([a-f0-9]{32,40})/i);
  const infoHash = raw.infoHash ? String(raw.infoHash) : hints.infoHash ? String(hints.infoHash) : magnet?.[1];
  if (!url.startsWith("http") && !infoHash) return null;
  const chaptersRaw = Array.isArray(hints.chapters) ? hints.chapters : Array.isArray(raw.chapters) ? raw.chapters : [];
  const chapters = chaptersRaw
    .map((c) => {
      const row = c as { start?: unknown; title?: unknown; name?: unknown };
      const start = Number(row.start);
      if (!Number.isFinite(start)) return null;
      return { start, title: String(row.title || row.name || "Chapter") };
    })
    .filter((c): c is { start: number; title: string } => Boolean(c))
    .slice(0, 40);
  return {
    addon,
    name: String(raw.name || raw.title || addon),
    title: raw.title ? String(raw.title) : "",
    url,
    infoHash,
    fileIdx: Number.isFinite(Number(raw.fileIdx)) ? Number(raw.fileIdx) : undefined,
    headers: streamHeaders(hints),
    intro: span(hints.intro) || span(raw.intro),
    chapters: chapters.length ? chapters : undefined,
  };
}

function scoreStream(stream: StreamHit, prefer: string = "auto", boost = "") {
  const text = `${stream.name} ${stream.title}`.toLowerCase();
  const bias: QualityBias = prefer === "2160" || prefer === "1080" || prefer === "small" ? prefer : "auto";
  let score = qualityBonus(text, bias) + streamTaste(text, boost);
  if (!stream.url.startsWith("http")) score -= 80;
  if (/\.mkv(\?|$)/i.test(stream.url)) score -= 50;
  if (/\.(mp4|webm|m4v)(\?|$)/i.test(stream.url)) score += 35;
  if (stream.url.includes(".m3u8")) score += 20;
  if (text.includes("2160") || text.includes("4k")) score += 40;
  if (text.includes("1080")) score += 30;
  if (text.includes("720")) score += 15;
  if (/\b(?:hd)?cam\b|\bhdts\b|\btelesync\b/.test(text) || (/\bts\b/.test(text) && !/\bdts\b/.test(text))) score -= 40;
  if (stream.url.startsWith("https://")) score += 25;
  return score;
}

export const loadSubtitles = createServerFn({ method: "POST" })
  .validator((input: { type: string; id: string; addons: { name: string; base: string }[] }) => ({
    type: String(input?.type ?? ""),
    id: String(input?.id ?? ""),
    addons: (input?.addons ?? []).slice(0, 12).map((a) => ({
      name: String(a.name || "Addon"),
      base: String(a.base || ""),
    })),
  }))
  .handler(async ({ data }): Promise<SubtitleHit[]> => {
    const lists = await Promise.all(
      data.addons.map(async (addon) => {
        try {
          const urls = streamUrls(addon.base, "subtitles", data.type, data.id);
          let json: Record<string, unknown> | null = null;
          for (const url of urls) {
            try {
              const next = await getJson(url, 8000);
              if (Array.isArray(next.subtitles) && next.subtitles.length) {
                json = next;
                break;
              }
            } catch {
              /* try the next id shape */
            }
          }
          const subs = json && Array.isArray(json.subtitles) ? json.subtitles : [];
          return subs
            .map((s) => s as Record<string, unknown>)
            .filter((s) => typeof s.url === "string")
            .slice(0, 20)
            .map((s) => {
              const lang = String(s.lang || "und");
              const id = String(s.id || "");
              const name = String(s.name || s.label || "");
              const sdh = /sdh|hearing|closed|hi\b|\bcc\b/i.test(`${lang} ${id} ${name}`);
              return {
                lang,
                url: String(s.url),
                label: `${name || lang}${sdh ? " SDH" : ""}${addon.name ? ` · ${addon.name}` : ""}`,
                sdh,
              };
            });
        } catch {
          return [] as SubtitleHit[];
        }
      }),
    );
    const all = lists.flat();
    all.sort((a, b) => Number(b.lang.toLowerCase().startsWith("en")) - Number(a.lang.toLowerCase().startsWith("en")));
    return all.slice(0, 40);
  });

export const loadAnilistProfile = createServerFn({ method: "GET" })
  .validator((input: { name: string }) => {
    const name = String(input?.name ?? "").trim();
    if (!/^[a-zA-Z0-9_-]{2,32}$/.test(name)) throw new Error("Use your AniList username.");
    return { name };
  })
  .handler(async ({ data }) => {
    const query = `query($n:String){ User(name:$n){ id name avatar { large } } }`;
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ query, variables: { n: data.name } }),
    });
    if (!res.ok) throw new Error("AniList did not answer.");
    const json = (await res.json()) as { data?: { User?: { name: string; avatar?: { large?: string } } } };
    const user = json.data?.User;
    if (!user) throw new Error("No AniList user with that name.");
    return { name: user.name, avatar: user.avatar?.large || "" };
  });


export const anilistViewer = createServerFn({ method: "POST" })
  .validator((input: { token: string }) => {
    const token = String(input?.token ?? "").trim();
    if (token.length < 20) throw new Error("That AniList token is not valid.");
    return { token };
  })
  .handler(async ({ data }) => {
    const query = `query { Viewer { id name avatar { large } } }`;
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        authorization: `Bearer ${data.token}`,
      },
      body: JSON.stringify({ query }),
    });
    if (!res.ok) throw new Error("AniList rejected that token.");
    const json = (await res.json()) as { data?: { Viewer?: { id: number; name: string; avatar?: { large?: string } } } };
    const user = json.data?.Viewer;
    if (!user) throw new Error("AniList did not return the signed-in user.");
    return { id: user.id, name: user.name, avatar: user.avatar?.large || "" };
  });

export const loadChannels = createServerFn({ method: "POST" })
  .validator((input: { addons: { name: string; base: string }[] }) => ({
    addons: (input?.addons ?? []).slice(0, 8).map((a) => ({
      name: String(a.name || "Addon"),
      base: String(a.base || ""),
    })),
  }))
  .handler(async ({ data }): Promise<Channel[]> => {
    const found: Channel[] = [];
    for (const addon of data.addons) {
      try {
        const manifest = await getJson(addonJoin(addon.base, "manifest.json"), 8000);
        const catalogs = Array.isArray(manifest.catalogs) ? manifest.catalogs : [];
        const live = (catalogs as { type?: string; id?: string }[]).filter(
          (c) => (c.type === "tv" || c.type === "channel") && c.id,
        );
        for (const catalog of live.slice(0, 2)) {
          const json = await catalogJson(addon.base, catalog.type || "tv", String(catalog.id || ""));
          const metas = Array.isArray(json.metas) ? json.metas : [];
          for (const raw of metas.slice(0, 40)) {
            const row = raw as Record<string, unknown>;
            if (!row.id || !row.name) continue;
            found.push({
              id: `${addon.name}:${String(row.id)}`,
              name: String(row.name),
              poster: row.poster ? String(row.poster) : row.logo ? String(row.logo) : undefined,
              description: row.description ? String(row.description) : addon.name,
            });
          }
        }
      } catch {
        continue;
      }
    }
    return found.slice(0, 80);
  });

const SPORT = /sport|nfl|nba|nhl|mlb|ufc|f1|fixture|league|match|soccer|football|cricket|rugby|tennis|golf|wwe|nascar|fifa|mma|racing|highlight/i;
const LIVE = new Set(["tv", "channel", "sport", "sports", "live"]);

function catalogWhen(raw: Record<string, unknown>) {
  const released = raw.released ? String(raw.released) : "";
  if (released && !Number.isNaN(Date.parse(released))) return released;
  return undefined;
}

export const loadAddonBoards = createServerFn({ method: "POST" })
  .validator((input: { addons: { name: string; base: string }[] }) => ({
    addons: (input?.addons ?? []).slice(0, 12).map((a) => ({
      name: String(a.name || "Addon"),
      base: String(a.base || ""),
    })),
  }))
  .handler(async ({ data }): Promise<Board[]> => {
    const jobs = data.addons.map(async (addon) => {
      const boards: Board[] = [];
      try {
        const manifest = await getJson(addonJoin(addon.base, "manifest.json"), 8000, "Addon");
        const catalogs = Array.isArray(manifest.catalogs) ? manifest.catalogs : [];
        const addonSports = SPORT.test(addon.name);
        const rows = (catalogs as { type?: string; id?: string; name?: string }[]).filter((catalog) => catalog.id && catalog.type);
        const rank = (catalog: { type?: string; id?: string; name?: string }) => {
          const text = `${catalog.type} ${catalog.id} ${catalog.name || ""}`;
          if (addonSports || SPORT.test(text)) return 0;
          if (LIVE.has(String(catalog.type || "").toLowerCase())) return 1;
          return 2;
        };
        const picked: { type?: string; id?: string; name?: string }[] = [];
        const seen = new Set<string>();
        for (const catalog of [...rows].sort((a, b) => rank(a) - rank(b))) {
          if (rank(catalog) > 1) break;
          const key = `${catalog.type}:${catalog.id}`;
          if (seen.has(key)) continue;
          seen.add(key);
          picked.push(catalog);
          if (picked.length >= 6) break;
        }
        const found = await Promise.all(
          picked.map(async (catalog) => {
            try {
              const json = await catalogJson(addon.base, catalog.type || "movie", String(catalog.id || ""));
              const metas = Array.isArray(json.metas) ? json.metas : [];
              const items: BoardItem[] = [];
              for (const raw of metas.slice(0, 24)) {
                const row = raw as Record<string, unknown>;
                if (!row.id || !row.name) continue;
                const playId = String(row.id);
                items.push({
                  id: `${addon.name}:${catalog.id}:${playId}`,
                  name: String(row.name),
                  poster: row.poster ? String(row.poster) : row.logo ? String(row.logo) : undefined,
                  description: row.description ? String(row.description).slice(0, 180) : undefined,
                  when: catalogWhen(row),
                  addon: addon.name,
                  catalog: String(catalog.name || catalog.id),
                  playType: String(catalog.type || "movie"),
                  playId,
                });
              }
              if (!items.length) return null;
              return { addon: addon.name, catalog: String(catalog.name || catalog.id), items };
            } catch {
              return null;
            }
          }),
        );
        for (const row of found) if (row) boards.push(row);
      } catch {
        return boards;
      }
      return boards;
    });
    return (await Promise.all(jobs)).flat().slice(0, 18);
  });

export const loadSportsSchedule = createServerFn({ method: "GET" })
  .validator((input: { sport?: string }) => {
    const sport = String(input?.sport || "football").toLowerCase();
    const allowed = ["football", "basketball", "hockey", "american-football"];
    if (!allowed.includes(sport)) throw new Error("Unknown sport.");
    return { sport };
  })
  .handler(async ({ data }): Promise<SportFixture[]> => {
    const res = await fetch(`https://sportsbite.org/api/schedule?sport=${data.sport}&limit=40`, {
      headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error("The sports schedule did not load.");
    const json = (await res.json()) as { events?: unknown[] };
    const events = Array.isArray(json.events) ? json.events : [];
    return events
      .slice(0, 40)
      .map((raw) => {
        const row = raw as Record<string, unknown>;
        const tournament = (row.tournament || {}) as { name?: unknown; logo?: unknown };
        const teams = (row.teams || {}) as { home?: { name?: unknown; logo?: unknown }; away?: { name?: unknown; logo?: unknown } };
        const logo = (value: unknown) => (typeof value === "string" && value.startsWith("https://") && value.length < 500 ? value : undefined);
        return {
          id: String(row.id || row.slug || ""),
          title: String(row.title || ""),
          sport: String(row.sport || data.sport),
          tournament: String(tournament.name || ""),
          tournamentLogo: logo(tournament.logo),
          startsAt: String(row.starts_at || ""),
          kickoff: String(row.kickoff_time || ""),
          status: String(row.status || ""),
          home: String(teams.home?.name || ""),
          homeLogo: logo(teams.home?.logo),
          away: String(teams.away?.name || ""),
          awayLogo: logo(teams.away?.logo),
        };
      })
      .filter((row) => row.id && row.home && row.away);
  });

async function pullJson(url: string) {
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "PieceView/1.3" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as Record<string, unknown>;
}

function claimTime(claims: Record<string, unknown>, prop: string) {
  const rows = claims[prop] as { mainsnak?: { datavalue?: { value?: { time?: string } } } }[] | undefined;
  const time = rows?.[0]?.mainsnak?.datavalue?.value?.time || "";
  const match = time.match(/(\d{4}-\d{2}-\d{2})/);
  return match?.[1];
}

function claimIds(claims: Record<string, unknown>, prop: string) {
  const rows = claims[prop] as { mainsnak?: { datavalue?: { value?: { id?: string } } } }[] | undefined;
  return (rows || []).map((row) => row.mainsnak?.datavalue?.value?.id).filter((id): id is string => Boolean(id)).slice(0, 4);
}

export const loadPerson = createServerFn({ method: "POST" })
  .validator((input: { name: string }) => {
    const name = String(input?.name || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (name.length < 2) throw new Error("That name is too short.");
    return { name };
  })
  .handler(async ({ data }): Promise<PersonProfile> => {
    const found = await pullJson(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`${data.name} actor`)}&srlimit=1&format=json`,
    );
    const hit = ((found.query as { search?: { title?: string }[] } | undefined)?.search || [])[0]?.title;
    if (!hit) throw new Error("No public biography matched that name.");
    const summary = await pullJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit)}`);
    const page = await pullJson(
      `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(hit)}&prop=pageprops&format=json`,
    );
    const pages = (page.query as { pages?: Record<string, { pageprops?: { wikibase_item?: string } }> } | undefined)?.pages || {};
    const qid = Object.values(pages)[0]?.pageprops?.wikibase_item;
    let born = "";
    let place = "";
    let roles = String(summary.description || "Actor");
    let credits: PersonProfile["credits"] = [];
    if (qid) {
      try {
        const entity = await pullJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=claims&format=json`);
        const claims = ((entity.entities as Record<string, { claims?: Record<string, unknown> }> | undefined)?.[qid]?.claims || {}) as Record<string, unknown>;
        born = claimTime(claims, "P569") || "";
        const extra = [...claimIds(claims, "P19").slice(0, 1), ...claimIds(claims, "P106").slice(0, 2)];
        if (extra.length) {
          const labels = await pullJson(
            `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${extra.join("|")}&props=labels&languages=en&format=json`,
          );
          const entities = (labels.entities || {}) as Record<string, { labels?: { en?: { value?: string } } }>;
          const label = (id: string) => entities[id]?.labels?.en?.value || "";
          place = label(claimIds(claims, "P19")[0] || "");
          const jobs = claimIds(claims, "P106").map(label).filter(Boolean);
          if (jobs.length) roles = jobs.join(" · ");
        }
        const query = `SELECT ?itemLabel ?year WHERE { ?item wdt:P161 wd:${qid}. OPTIONAL { ?item wdt:P577 ?date. BIND(YEAR(?date) AS ?year) } SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } ORDER BY DESC(?year) LIMIT 16`;
        const sparql = await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(query)}`, {
          headers: { accept: "application/sparql-results+json", "user-agent": "PieceView/1.3" },
          signal: AbortSignal.timeout(9000),
        });
        if (sparql.ok) {
          const json = (await sparql.json()) as { results?: { bindings?: { itemLabel?: { value?: string }; year?: { value?: string } }[] } };
          const rows = json.results?.bindings || [];
          const settled = await Promise.all(
            rows.slice(0, 12).map(async (row) => {
              const name = row.itemLabel?.value || "";
              const year = row.year?.value;
              if (!name || /^\d+$/.test(name)) return null;
              try {
                const search = await getJson(`${CINEMETA}/catalog/movie/top/search=${encodeURIComponent(name)}.json`);
                const metas = Array.isArray(search.metas) ? search.metas : [];
                const match = metas.find((raw) => String((raw as { name?: string }).name || "").toLowerCase() === name.toLowerCase()) as Record<string, unknown> | undefined;
                return {
                  id: match?.id ? String(match.id) : undefined,
                  type: "movie" as const,
                  name,
                  year: match?.year ? String(match.year) : year,
                  poster: match?.poster ? String(match.poster) : undefined,
                };
              } catch {
                return { type: "movie" as const, name, year };
              }
            }),
          );
          const seen = new Set<string>();
          for (const row of settled) {
            if (!row || seen.has(row.name)) continue;
            seen.add(row.name);
            credits.push(row);
          }
        }
      } catch {
        credits = [];
      }
    }
    const age = born ? Math.floor((Date.now() - Date.parse(born)) / 31557600000) : 0;
    return {
      name: String(summary.title || data.name),
      photo: (summary.thumbnail as { source?: string } | undefined)?.source,
      roles,
      bio: String(summary.extract || ""),
      born: born ? `${new Date(born).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}${age > 0 && age < 120 ? ` (${age})` : ""}` : undefined,
      place: place || undefined,
      credits,
    };
  });

export const traktStart = createServerFn({ method: "POST" })
  .validator((input: { clientId: string }) => {
    const clientId = String(input?.clientId ?? "").trim();
    if (!/^[a-zA-Z0-9]{16,80}$/.test(clientId)) throw new Error("That Trakt client id does not look right.");
    return { clientId };
  })
  .handler(async ({ data }) => {
    const res = await fetch("https://api.trakt.tv/oauth/device/code", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "trakt-api-version": "2",
        "trakt-api-key": data.clientId,
      },
      body: JSON.stringify({ client_id: data.clientId }),
    });
    if (!res.ok) throw new Error("Trakt refused that client id.");
    const json = (await res.json()) as {
      user_code?: string;
      device_code?: string;
      interval?: number;
      verification_url?: string;
    };
    if (!json.user_code || !json.device_code) throw new Error("Trakt did not return a code.");
    return {
      userCode: json.user_code,
      deviceCode: json.device_code,
      interval: json.interval || 5,
      url: json.verification_url || "https://trakt.tv/activate",
    };
  });

export const traktPoll = createServerFn({ method: "POST" })
  .validator((input: { clientId: string; clientSecret: string; deviceCode: string }) => ({
    clientId: String(input?.clientId ?? "").trim(),
    clientSecret: String(input?.clientSecret ?? "").trim(),
    deviceCode: String(input?.deviceCode ?? "").trim(),
  }))
  .handler(async ({ data }) => {
    const res = await fetch("https://api.trakt.tv/oauth/device/token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        code: data.deviceCode,
        client_id: data.clientId,
        client_secret: data.clientSecret,
      }),
    });
    if (res.status === 400) return { pending: true as const, token: "" };
    if (!res.ok) throw new Error("Trakt has not approved that code yet.");
    const json = (await res.json()) as { access_token?: string };
    if (!json.access_token) throw new Error("Trakt did not return a token.");
    return { pending: false as const, token: json.access_token };
  });

export const traktScrobble = createServerFn({ method: "POST" })
  .validator((input: { clientId: string; token: string; imdb: string; progress: number; type: string; season?: number; episode?: number }) => ({
    clientId: String(input?.clientId ?? ""),
    token: String(input?.token ?? ""),
    imdb: String(input?.imdb ?? ""),
    progress: Number(input?.progress ?? 0),
    type: input?.type === "series" || input?.type === "anime" ? "episode" : "movie",
    season: Number(input?.season) || 0,
    episode: Number(input?.episode) || 0,
  }))
  .handler(async ({ data }) => {
    if (!data.token || !data.imdb.startsWith("tt")) return { ok: false };
    const body =
      data.type === "episode"
        ? {
            progress: Math.round(data.progress),
            show: { ids: { imdb: data.imdb } },
            episode: { season: data.season || 1, number: data.episode || 1 },
          }
        : { progress: Math.round(data.progress), movie: { ids: { imdb: data.imdb } } };
    const res = await fetch("https://api.trakt.tv/scrobble/stop", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "trakt-api-version": "2",
        "trakt-api-key": data.clientId,
        authorization: `Bearer ${data.token}`,
      },
      body: JSON.stringify(body),
    });
    return { ok: res.ok };
  });

function srtToVtt(text: string) {
  if (text.trimStart().startsWith("WEBVTT")) return text;
  const body = text
    .replace(/\r/g, "")
    .replace(/^\d+\n/gm, "")
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  return `WEBVTT\n\n${body}`;
}

export const openSubtitle = createServerFn({ method: "POST" })
  .validator((input: { url: string; episode?: number; season?: number }) => {
    const url = publicFile(String(input?.url ?? ""));
    return { url, episode: Number(input?.episode) || 0, season: Number(input?.season) || 0 };
  })
  .handler(async ({ data }) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(data.url, { signal: ctrl.signal });
      if (!res.ok) throw new Error("That subtitle file did not download.");
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength > 2_000_000) throw new Error("That subtitle file is too large.");
      const zipped = data.url.toLowerCase().includes(".zip") || (bytes[0] === 0x50 && bytes[1] === 0x4b);
      if (!zipped) return { text: srtToVtt(new TextDecoder().decode(bytes)) };
      const files = unzipSync(bytes);
      const name = pickZipEntry(Object.keys(files), data.season, data.episode);
      if (!name) throw new Error("The zip had no subtitle file.");
      const raw = strFromU8(files[name] || new Uint8Array());
      return { text: name.toLowerCase().endsWith(".ass") ? assToVtt(raw) : srtToVtt(raw) };
    } finally {
      clearTimeout(timer);
    }
  });

export const translateCues = createServerFn({ method: "POST" })
  .validator((input: { vtt: string; to: string; key: string }) => {
    const vtt = String(input?.vtt ?? "").slice(0, 12000);
    const to = String(input?.to ?? "English").slice(0, 40);
    const key = String(input?.key ?? "").trim();
    if (vtt.length < 12) throw new Error("Load an English subtitle first.");
    if (!/^[A-Za-z0-9_-]{20,200}$/.test(key)) throw new Error("Add your own translation key in Playback.");
    return { vtt, to, key };
  })
  .handler(async ({ data }) => {
    const xai = data.key.startsWith("xai-");
    const res = await fetch(xai ? "https://api.x.ai/v1/chat/completions" : "https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${data.key}` },
      body: JSON.stringify({
        model: xai ? "grok-3" : "gpt-4o-mini",
        max_tokens: 2200,
        messages: [
          {
            role: "system",
            content: `Translate the dialogue in this WebVTT to ${data.to}. Keep every timestamp. Return only WEBVTT text, no commentary.`,
          },
          { role: "user", content: data.vtt },
        ],
      }),
    });
    if (!res.ok) return { ok: false as const, error: "That translation key was refused." };
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = json.choices?.[0]?.message?.content || "";
    if (!text.includes("-->")) return { ok: false as const, error: "Translation came back without timings." };
    return { ok: true as const, text: text.replace(/^```[a-z]*\n?/i, "").replace(/```$/, "") };
  });

export type DirectoryCard = {
  slug: string;
  name: string;
  description: string;
  logo: string;
  version: string;
  stars: string;
};

const DIRECTORY = "https://stremio-addons.net";

function decodeEntities(text: string) {
  return text
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\u0026amp;/g, "\u0026")
    .replace(/\u0026quot;/g, '"')
    .replace(/\u0026lt;/g, "<")
    .replace(/\u0026gt;/g, ">");
}

function parseDirectory(html: string): DirectoryCard[] {
  const out: DirectoryCard[] = [];
  const re = /<a[^>]*href="\/addons\/([a-z0-9][a-z0-9-]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    const body = match[2] || "";
    const name = decodeEntities(body.match(/<h3[^>]*>([^<]+)<\/h3>/)?.[1]?.trim() || "");
    if (!name) continue;
    const logo = body.match(/<img[^>]+src="(https:[^"]+)"/)?.[1] || "";
    const description = decodeEntities((body.match(/<p[^>]*>([^<]*)<\/p>/)?.[1] || "").replace(/\s+/g, " ").trim());
    const stars = body.match(/<\/svg><span>([^<]+)<\/span>/)?.[1]?.trim() || "";
    const version = body.match(/<span>\s*v(?:<!-- -->)?([0-9][^<]{0,24})<\/span>/)?.[1]?.trim() || "";
    if (out.some((row) => row.slug === match?.[1])) continue;
    out.push({ slug: match[1] || "", name, description: description.slice(0, 220), logo, version, stars });
  }
  return out;
}

async function directoryHtml(path: string) {
  const res = await fetch(`${DIRECTORY}${path}`, {
    headers: {
      accept: "text/html",
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error("The addon directory did not answer.");
  return res.text();
}

export const exploreAddons = createServerFn({ method: "GET" })
  .validator((input: { category?: string; sort?: string; page?: number; q?: string }) => {
    const sort = String(input?.sort || "popular");
    const category = String(input?.category || "").toLowerCase().replace(/[^a-z0-9 +]/g, "").trim().slice(0, 40);
    return {
      category,
      sort: sort === "new" || sort === "updatedAt" ? sort : "popular",
      page: Math.min(20, Math.max(1, Number(input?.page) || 1)),
      q: String(input?.q || "").trim().slice(0, 60),
    };
  })
  .handler(async ({ data }): Promise<DirectoryCard[]> => {
    const pull = async (page: number) => {
      const params = new URLSearchParams();
      params.set("sort", data.sort);
      params.set("page", String(page));
      if (data.category) params.set("categories", data.category);
      const html = await directoryHtml(`/addons?${params.toString()}`).catch(() => "");
      return html ? parseDirectory(html) : [];
    };
    const found: DirectoryCard[] = [];
    if (!data.q) found.push(...(await pull(data.page)));
    else {
      for (let page = 1; page <= 16 && found.length < 80; page += 4) {
        const batch = await Promise.all([0, 1, 2, 3].map((offset) => pull(page + offset)));
        const cards = batch.flat();
        found.push(...cards);
        if (batch.some((rows) => rows.length < 3)) break;
      }
    }
    const q = data.q.toLowerCase();
    const rows = q ? found.filter((row) => `${row.name} ${row.description}`.toLowerCase().includes(q)) : found;
    const seen = new Set<string>();
    return rows.filter((row) => (seen.has(row.slug) ? false : Boolean(seen.add(row.slug)))).slice(0, data.q ? 80 : 30);
  });

function directorySource(html: string) {
  return html.replace(/\\"/g, '"').replace(/\\u002F/gi, "/");
}

export const resolveDirectoryAddon = createServerFn({ method: "GET" })
  .validator((input: { slug?: string }) => {
    const slug = String(input?.slug || "").toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(slug)) throw new Error("Unknown addon.");
    return { slug };
  })
  .handler(async ({ data }): Promise<{ manifestUrl: string; configureUrl: string }> => {
    const html = directorySource(await directoryHtml(`/addons/${data.slug}`));
    const manifests = [...html.matchAll(/"manifestUrl":"(https:\/\/[^"]+)"/g)]
      .map((row) => row[1] || "")
      .filter((url) => /\/manifest\.json(?:$|\?)/.test(url));
    const manifestUrl = manifests.find((url) => !url.includes("stremio.ru")) || manifests[0] || "";
    if (!manifestUrl.startsWith("https://")) throw new Error("That listing has no install link.");
    let configureUrl = html.match(/https:\/\/[^"'<\s]+\/configure/)?.[0] || "";
    if (!configureUrl && /"configurable":\s*true/.test(html)) {
      try {
        const next = new URL("configure", manifestUrl);
        configureUrl = next.protocol === "https:" ? next.toString() : "";
      } catch {
        configureUrl = "";
      }
    }
    return { manifestUrl, configureUrl };
  });

const STOP = new Set(["the", "a", "an", "and", "or", "but", "with", "without", "like", "film", "films", "movie", "movies", "show", "shows", "for", "from", "that", "this", "into", "about"]);

export const scoutAsk = createServerFn({ method: "POST" })
  .validator((input: { sentence: string; family: boolean; note?: string }) => {
    const sentence = String(input?.sentence ?? "").trim();
    if (sentence.length < 3 || sentence.length > 180) throw new Error("Ask in one sentence.");
    return { sentence, family: Boolean(input?.family), note: String(input?.note ?? "").trim().slice(0, 180) };
  })
  .handler(async ({ data }) => {
    const words = data.sentence
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3 && !STOP.has(w))
      .slice(0, 3);
    const queries = words.length ? words : [data.sentence.slice(0, 40)];
    const batches = await Promise.all(
      queries.map(async (word) => {
        const q = encodeURIComponent(word);
        const [movies, series] = await Promise.all([
          getJson(`${CINEMETA}/catalog/movie/top/search=${q}.json`).catch(() => ({})),
          getJson(`${CINEMETA}/catalog/series/top/search=${q}.json`).catch(() => ({})),
        ]);
        return [...take(movies, "movie"), ...take(series, "series")];
      }),
    );
    const seen = new Set<string>();
    let found: Title[] = [];
    for (const row of batches.flat()) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      if (data.family && (row.genres || []).some((g) => /horror|thriller/i.test(g))) continue;
      found.push(row);
    }
    found = found.slice(0, 24);
    if (!found.length) return { picks: [] as { title: Title; reason: string }[], note: "Nothing in the catalog matched that." };
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) {
      return {
        picks: found.slice(0, 12).map((title) => ({ title, reason: "Matched the words in your sentence." })),
        note: "Catalog matches. A ranked reason needs the assistant, which is off right now.",
      };
    }
    const list = found.map((t) => `${t.id} | ${t.name} | ${t.year || ""} | ${(t.genres || []).join(", ")}`).join("\n");
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "grok-4.5",
        max_tokens: 500,
        messages: [
          {
            role: "system",
            content:
              "Pick at most 8 ids from the list. Every id must be copied from the list. Reply with JSON only: {\"picks\":[{\"id\":\"...\",\"reason\":\"short\"}]}. Never invent a title.",
          },
          { role: "user", content: `Request: ${data.sentence}\nTaste: ${data.note || "none"}\n\n${list}` },
        ],
      }),
    });
    if (!res.ok) {
      return { picks: found.slice(0, 8).map((title) => ({ title, reason: "Matched the words in your sentence." })), note: "" };
    }
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = json.choices?.[0]?.message?.content || "";
    const match = raw.match(/\{[\s\S]*\}/);
    let picks: { title: Title; reason: string }[] = [];
    if (match) {
      try {
        const parsed = JSON.parse(match[0]) as { picks?: { id?: string; reason?: string }[] };
        for (const row of parsed.picks || []) {
          const title = found.find((item) => item.id === row.id);
          if (title) picks.push({ title, reason: String(row.reason || "From your sentence.").slice(0, 140) });
        }
      } catch {
        picks = [];
      }
    }
    if (!picks.length) picks = found.slice(0, 8).map((title) => ({ title, reason: "Matched the words in your sentence." }));
    return { picks: picks.slice(0, 8), note: "" };
  });

export const loadCalendar = createServerFn({ method: "GET" })
  .validator((input: { days?: number; back?: number }) => ({
    days: Math.min(42, Math.max(1, Number(input?.days) || 14)),
    back: Math.min(31, Math.max(0, Number(input?.back) || 0)),
  }))
  .handler(async ({ data }): Promise<CalendarItem[]> => {
    const start = new Date();
    start.setDate(start.getDate() - data.back);
    const stamps = Array.from({ length: data.days }, (_, i) => new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10));
    const pages = await Promise.all(
      stamps.map(async (stamp) => {
        try {
          const res = await fetch(`https://api.tvmaze.com/schedule?date=${stamp}`, { signal: AbortSignal.timeout(8000) });
          if (!res.ok) return [] as CalendarItem[];
          const rows = (await res.json()) as {
            name?: string;
            season?: number;
            number?: number;
            airstamp?: string;
            show?: { name?: string; externals?: { imdb?: string }; image?: { medium?: string } };
          }[];
          const items: CalendarItem[] = [];
          for (const row of rows.slice(0, 18)) {
            const imdb = row.show?.externals?.imdb;
            if (!imdb || !row.show?.name) continue;
            items.push({
              id: imdb,
              type: "series",
              name: row.show.name,
              poster: row.show.image?.medium || `https://images.metahub.space/poster/small/${imdb}/img`,
              when: row.airstamp || stamp,
              detail: `S${row.season || "?"}E${row.number || "?"} ${row.name || ""}`.trim(),
            });
          }
          return items;
        } catch {
          return [] as CalendarItem[];
        }
      }),
    );
    const items = pages.flat();
    try {
      const start = new Date().toISOString().slice(0, 10);
      const end = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      const query = `SELECT ?itemLabel ?date ?imdb WHERE { ?item wdt:P31 wd:Q11424; wdt:P577 ?date; wdt:P345 ?imdb. FILTER(?date >= "${start}T00:00:00Z"^^xsd:dateTime && ?date <= "${end}T00:00:00Z"^^xsd:dateTime) SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } LIMIT 12`;
      const filmRes = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`, {
        headers: { accept: "application/sparql-results+json", "user-agent": "PieceView/1.8 (https://pieceview.grok.me)" },
      });
      if (filmRes.ok) {
        const json = (await filmRes.json()) as { results?: { bindings?: { itemLabel?: { value?: string }; date?: { value?: string }; imdb?: { value?: string } }[] } };
        for (const row of json.results?.bindings || []) {
          const id = row.imdb?.value || "";
          const name = row.itemLabel?.value || "";
          if (!id.startsWith("tt") || !name) continue;
          items.push({ id, type: "movie", name, poster: `https://images.metahub.space/poster/small/${id}/img`, when: row.date?.value || start, detail: "In theaters" });
        }
      }
    } catch {
      /* film dates are optional */
    }
    const seen = new Set<string>();
    return items.filter((item) => {
      const key = `${item.id}:${item.detail}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 180);
  });

export const traktListRows = createServerFn({ method: "POST" })
  .validator((input: { clientId: string; token: string }) => ({
    clientId: String(input?.clientId ?? ""),
    token: String(input?.token ?? ""),
  }))
  .handler(async ({ data }) => {
    if (!data.token) return [] as { name: string; items: Title[] }[];
    const headers = {
      "content-type": "application/json",
      "trakt-api-version": "2",
      "trakt-api-key": data.clientId,
      authorization: `Bearer ${data.token}`,
    };
    const listsRes = await fetch("https://api.trakt.tv/users/me/lists", { headers });
    if (!listsRes.ok) return [];
    const lists = (await listsRes.json()) as { name?: string; ids?: { slug?: string } }[];
    const rows: { name: string; items: Title[] }[] = [];
    for (const list of lists.slice(0, 3)) {
      const slug = list.ids?.slug;
      if (!slug) continue;
      const itemsRes = await fetch(`https://api.trakt.tv/users/me/lists/${slug}/items`, { headers });
      if (!itemsRes.ok) continue;
      const body = (await itemsRes.json()) as { movie?: { title?: string; ids?: { imdb?: string }; year?: number }; show?: { title?: string; ids?: { imdb?: string }; year?: number } }[];
      const items: Title[] = [];
      for (const entry of body.slice(0, 18)) {
        const media = entry.movie || entry.show;
        const id = media?.ids?.imdb;
        if (!id || !media?.title) continue;
        items.push({
          id,
          type: entry.movie ? "movie" : "series",
          name: media.title,
          year: media.year ? String(media.year) : undefined,
          poster: /^tt\d+$/.test(id) ? `https://images.metahub.space/poster/medium/${id}/img` : undefined,
        });
      }
      if (items.length) rows.push({ name: list.name || "List", items });
    }
    return rows;
  });

async function rdUnrestrict(token: string, link: string) {
  const res = await fetch("https://api.real-debrid.com/rest/1.0/unrestrict/link", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ link }),
  });
  if (!res.ok) throw new Error("Real-Debrid did not unlock that link.");
  const json = (await res.json()) as { download?: string };
  if (!json.download) throw new Error("Real-Debrid returned no file.");
  return json.download;
}

type AdNode = { n?: string; l?: string; s?: number; e?: AdNode[] };

function largestAdLink(nodes: AdNode[] | undefined) {
  let bestLink = "";
  let bestSize = -1;
  let bestVideo = false;
  const walk = (list: AdNode[] | undefined) => {
    for (const node of list || []) {
      if (node.l) {
        const video = /\.(mp4|mkv|webm|m4v)$/i.test(node.n || "");
        const size = node.s || 0;
        if (!bestLink || (video && !bestVideo) || (video === bestVideo && size > bestSize)) {
          bestLink = node.l;
          bestSize = size;
          bestVideo = video;
        }
      }
      if (node.e) walk(node.e);
    }
  };
  walk(nodes);
  return bestLink;
}

export const resolveDebrid = createServerFn({ method: "POST" })
  .validator((input: { url: string; infoHash?: string; service: string; token: string }) => {
    const service = String(input?.service || "");
    if (service !== "rd" && service !== "ad" && service !== "tb" && service !== "pm") throw new Error("Unknown debrid service.");
    const token = String(input?.token || "").trim();
    if (token.length < 8 || token.length > 200) throw new Error("Paste your debrid API token.");
    return { url: String(input?.url || ""), infoHash: String(input?.infoHash || "").trim(), service, token };
  })
  .handler(async ({ data }) => {
    if (data.service === "ad") {
      const magnet = data.url.startsWith("magnet:") ? data.url : data.infoHash ? `magnet:?xt=urn:btih:${data.infoHash}` : "";
      if (!magnet && data.url.startsWith("http")) {
        const res = await fetch(
          `https://api.alldebrid.com/v4/link/unlock?agent=PieceView&apikey=${encodeURIComponent(data.token)}&link=${encodeURIComponent(data.url)}`,
        );
        const json = (await res.json()) as { data?: { link?: string }; error?: { message?: string } };
        if (!json.data?.link) throw new Error(json.error?.message || "AllDebrid did not unlock that link.");
        return { url: json.data.link };
      }
      if (!magnet) throw new Error("There is no link to unlock.");
      const up = await fetch(`https://api.alldebrid.com/v4/magnet/upload?agent=PieceView&apikey=${encodeURIComponent(data.token)}`, {
        method: "POST",
        body: new URLSearchParams({ "magnets[]": magnet }),
      });
      const uploaded = (await up.json()) as {
        data?: { magnets?: { id?: number; error?: { message?: string } }[] };
        error?: { message?: string };
      };
      const row = uploaded.data?.magnets?.[0];
      if (!row?.id) throw new Error(row?.error?.message || uploaded.error?.message || "AllDebrid did not accept that source.");
      let hostLink = "";
      for (let attempt = 0; attempt < 6; attempt++) {
        const filesRes = await fetch(`https://api.alldebrid.com/v4/magnet/files?agent=PieceView&apikey=${encodeURIComponent(data.token)}`, {
          method: "POST",
          body: new URLSearchParams({ "id[]": String(row.id) }),
        });
        const filesJson = (await filesRes.json()) as { data?: { magnets?: { files?: AdNode[] }[] } };
        hostLink = largestAdLink(filesJson.data?.magnets?.[0]?.files);
        if (hostLink) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      if (!hostLink) throw new Error("AllDebrid has not finished that file yet.");
      const unlocked = await fetch(
        `https://api.alldebrid.com/v4/link/unlock?agent=PieceView&apikey=${encodeURIComponent(data.token)}&link=${encodeURIComponent(hostLink)}`,
      );
      const json = (await unlocked.json()) as { data?: { link?: string }; error?: { message?: string } };
      if (json.data?.link) return { url: json.data.link };
      if (hostLink.startsWith("http")) return { url: hostLink };
      throw new Error(json.error?.message || "AllDebrid did not unlock that file.");
    }
    if (data.service === "pm") {
      const src = data.url || (data.infoHash ? `magnet:?xt=urn:btih:${data.infoHash}` : "");
      const res = await fetch(`https://www.premiumize.me/api/transfer/directdl?apikey=${encodeURIComponent(data.token)}&src=${encodeURIComponent(src)}`);
      const json = (await res.json()) as { content?: { link?: string }[]; location?: string };
      const url = json.content?.find((row) => row.link)?.link || json.location;
      if (!url) throw new Error("Premiumize did not return a file.");
      return { url };
    }
    if (data.service === "tb") {
      const headers = { authorization: `Bearer ${data.token}` };
      const magnet = data.url.startsWith("magnet:") ? data.url : data.infoHash ? `magnet:?xt=urn:btih:${data.infoHash}` : "";
      const kind = magnet ? "torrents" : "webdl";
      let id = 0;
      if (magnet) {
        const res = await fetch("https://api.torbox.app/v1/api/torrents/createtorrent", {
          method: "POST",
          headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ magnet }),
        });
        const json = (await res.json()) as { data?: { torrent_id?: number }; detail?: string; error?: string };
        id = Number(json.data?.torrent_id) || 0;
        if (!res.ok || !id) throw new Error(json.detail || json.error || "TorBox did not accept that source.");
      } else if (data.url.startsWith("http")) {
        const res = await fetch("https://api.torbox.app/v1/api/webdl/createwebdownload", {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({ link: data.url }),
        });
        const json = (await res.json()) as { data?: { webdownload_id?: number; id?: number }; detail?: string; error?: string };
        id = Number(json.data?.webdownload_id || json.data?.id) || 0;
        if (!res.ok || !id) throw new Error(json.detail || json.error || "TorBox did not accept that link.");
      } else throw new Error("There is no link to unlock.");
      let fileId = 0;
      for (let attempt = 0; attempt < 6; attempt++) {
        const list = await fetch(`https://api.torbox.app/v1/api/${kind}/mylist?id=${id}&bypass_cache=true`, { headers });
        const json = (await list.json()) as {
          data?: { files?: { id?: number; name?: string; short_name?: string }[]; download_present?: boolean; download_state?: string } | { files?: { id?: number; name?: string; short_name?: string }[]; download_present?: boolean; download_state?: string }[];
        };
        const item = Array.isArray(json.data) ? json.data[0] : json.data;
        const files = item?.files || [];
        const video = files.find((file) => /\.(mp4|mkv|webm|m4v)$/i.test(file.short_name || file.name || "")) || files[0];
        if (video) fileId = Number(video.id) || 0;
        if (video && (item?.download_present || item?.download_state === "cached" || item?.download_state === "completed")) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      const idName = kind === "torrents" ? "torrent_id" : "web_id";
      return {
        url: `https://api.torbox.app/v1/api/${kind}/requestdl?token=${encodeURIComponent(data.token)}&${idName}=${id}&file_id=${fileId}&redirect=true`,
      };
    }
    let link = data.url;
    if (data.infoHash) {
      const added = await fetch("https://api.real-debrid.com/rest/1.0/torrents/addMagnet", {
        method: "POST",
        headers: { authorization: `Bearer ${data.token}`, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ magnet: `magnet:?xt=urn:btih:${data.infoHash}` }),
      });
      if (!added.ok) throw new Error("Real-Debrid did not accept that source.");
      const body = (await added.json()) as { id?: string };
      if (!body.id) throw new Error("Real-Debrid did not accept that source.");
      await fetch(`https://api.real-debrid.com/rest/1.0/torrents/selectFiles/${body.id}`, {
        method: "POST",
        headers: { authorization: `Bearer ${data.token}`, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ files: "all" }),
      });
      for (let attempt = 0; attempt < 6; attempt++) {
        const info = await fetch(`https://api.real-debrid.com/rest/1.0/torrents/info/${body.id}`, {
          headers: { authorization: `Bearer ${data.token}` },
        });
        const torrent = (await info.json()) as { links?: string[] };
        if (torrent.links?.[0]) {
          link = torrent.links[0];
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      if (!link.startsWith("http")) throw new Error("Real-Debrid has not finished that file yet.");
    }
    if (!link.startsWith("http")) throw new Error("There is no link to unlock.");
    return { url: await rdUnrestrict(data.token, link) };
  });

export const probeMarkers = createServerFn({ method: "POST" })
  .validator((input: { url: string }) => ({ url: assertSafe(String(input?.url ?? "")) }))
  .handler(async ({ data }) => {
    const empty = { chapters: [] as { start: number; title: string }[], intro: undefined as { start: number; end: number } | undefined };
    try {
      if (/\.m3u8(\?|$)/i.test(data.url)) {
        const res = await fetch(data.url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) return empty;
        const text = (await res.text()).slice(0, 400_000);
        const chapters = parseHlsChapters(text);
        return { chapters, intro: introFromChapters(chapters) };
      }
      if (!/\.(mp4|m4v|mov)(\?|$)/i.test(data.url)) return empty;
      const head = await fetch(data.url, { headers: { range: "bytes=0-524287" }, signal: AbortSignal.timeout(8000) });
      if (!head.ok && head.status !== 206) return empty;
      let chapters = chaptersFromBytes(new Uint8Array(await head.arrayBuffer()));
      if (!chapters.length) {
        const total = Number((head.headers.get("content-range") || "").split("/")[1]);
        if (total > 524288) {
          const tail = await fetch(data.url, {
            headers: { range: `bytes=${total - 524288}-${total - 1}` },
            signal: AbortSignal.timeout(8000),
          });
          if (tail.ok || tail.status === 206) chapters = chaptersFromBytes(new Uint8Array(await tail.arrayBuffer()));
        }
      }
      return { chapters, intro: introFromChapters(chapters) };
    } catch {
      return empty;
    }
  });

export const loadWyzie = createServerFn({ method: "GET" })
  .validator((input: { id?: string; key?: string }) => {
    const id = String(input?.id || "");
    return { id: /^tt\d{5,12}$/.test(id) ? id : "", key: String(input?.key || "").trim().slice(0, 80) };
  })
  .handler(async ({ data }): Promise<SubtitleHit[]> => {
    if (!data.id || !data.key) return [];
    try {
      const res = await fetch(`https://sub.wyzie.io/search?id=${data.id}&key=${encodeURIComponent(data.key)}`, {
        headers: { accept: "application/json", "user-agent": "PieceView" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return [];
      const rows = (await res.json()) as { url?: string; display?: string; language?: string; format?: string }[];
      if (!Array.isArray(rows)) return [];
      return rows
        .filter((row) => typeof row.url === "string" && row.url.startsWith("https://"))
        .slice(0, 12)
        .map((row) => ({
          lang: String(row.language || "und"),
          url: String(row.url),
          label: `${row.display || row.language || "Subtitle"} · Wyzie`,
        }));
    } catch {
      return [];
    }
  });

export const anilistProgress = createServerFn({ method: "POST" })
  .validator((input: { token?: string; mediaId?: string; progress?: number }) => ({
    token: String(input?.token || "").trim().slice(0, 400),
    mediaId: String(input?.mediaId || "").replace(/\D/g, "").slice(0, 12),
    progress: Math.max(1, Math.min(9999, Math.round(Number(input?.progress) || 1))),
  }))
  .handler(async ({ data }) => {
    if (data.token.length < 20 || !data.mediaId) return { ok: false };
    const query = `mutation($id:Int,$progress:Int){ SaveMediaListEntry(mediaId:$id, progress:$progress, status:CURRENT){ id } }`;
    const res = await fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${data.token}` },
      body: JSON.stringify({ query, variables: { id: Number(data.mediaId), progress: data.progress } }),
      signal: AbortSignal.timeout(8000),
    });
    return { ok: res.ok };
  });

export const simklScrobble = createServerFn({ method: "POST" })
  .validator((input: { client?: string; token?: string; imdb?: string; type?: string; progress?: number }) => ({
    client: String(input?.client || "").trim().slice(0, 80),
    token: String(input?.token || "").trim().slice(0, 120),
    imdb: /^tt\d{5,12}$/.test(String(input?.imdb || "")) ? String(input?.imdb) : "",
    type: input?.type === "movie" ? "movie" : "episode",
    progress: Math.max(0, Math.min(100, Math.round(Number(input?.progress) || 0))),
  }))
  .handler(async ({ data }) => {
    if (!data.client || !data.token || !data.imdb) return { ok: false };
    const body = data.type === "movie"
      ? { movie: { ids: { imdb: data.imdb } }, progress: data.progress }
      : { show: { ids: { imdb: data.imdb } }, progress: data.progress };
    const res = await fetch(`https://api.simkl.com/scrobble/${data.type === "movie" ? "movie" : "episode"}`, {
      method: "POST",
      headers: { "content-type": "application/json", "simkl-api-key": data.client, authorization: `Bearer ${data.token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    return { ok: res.ok };
  });

export const loadMdbRows = createServerFn({ method: "GET" })
  .validator((input: { key?: string }) => ({ key: String(input?.key || "").trim().slice(0, 80) }))
  .handler(async ({ data }): Promise<{ name: string; items: Title[] }[]> => {
    if (!data.key) return [];
    try {
      const lists = await fetch(`https://api.mdblist.com/lists/user?apikey=${encodeURIComponent(data.key)}`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (!lists.ok) return [];
      const rows = (await lists.json()) as { id?: number; name?: string }[];
      if (!Array.isArray(rows)) return [];
      const picked = rows.filter((row) => row.id && row.name).slice(0, 3);
      const built = await Promise.all(
        picked.map(async (list) => {
          const res = await fetch(`https://api.mdblist.com/lists/${list.id}/items?apikey=${encodeURIComponent(data.key)}&limit=18`, {
            headers: { accept: "application/json" },
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) return { name: String(list.name), items: [] as Title[] };
          const items = (await res.json()) as { imdb_id?: string; title?: string; mediatype?: string; poster?: string }[];
          return {
            name: String(list.name),
            items: (Array.isArray(items) ? items : [])
              .filter((item) => item.imdb_id && item.title)
              .slice(0, 18)
              .map((item) => ({
                id: String(item.imdb_id),
                type: item.mediatype === "show" ? "series" as const : "movie" as const,
                name: String(item.title),
                poster: item.poster,
              })),
          };
        }),
      );
      return built.filter((row) => row.items.length);
    } catch {
      return [];
    }
  });

export const loadFanart = createServerFn({ method: "GET" })
  .validator((input: { key?: string; imdb?: string }) => ({
    key: String(input?.key || "").trim().slice(0, 80),
    imdb: /^tt\d{5,12}$/.test(String(input?.imdb || "")) ? String(input?.imdb) : "",
  }))
  .handler(async ({ data }) => {
    const empty = { logo: "", background: "" };
    if (!data.key || !data.imdb) return empty;
    try {
      const res = await fetch(`https://webservice.fanart.tv/v3/movies/${data.imdb}?api_key=${encodeURIComponent(data.key)}`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return empty;
      const json = (await res.json()) as { hdmovielogo?: { url?: string }[]; moviebackground?: { url?: string }[] };
      return {
        logo: json.hdmovielogo?.[0]?.url || "",
        background: json.moviebackground?.[0]?.url || "",
      };
    } catch {
      return empty;
    }
  });

export const loadTheme = createServerFn({ method: "GET" })
  .validator((input: { name?: string }) => ({ name: String(input?.name || "").trim().slice(0, 80) }))
  .handler(async ({ data }) => {
    if (data.name.length < 2) return { name: "" };
    try {
      const url = new URL("https://api.animethemes.moe/anime");
      url.searchParams.set("filter[name]", data.name);
      url.searchParams.set("include", "animethemes.song");
      url.searchParams.set("page[size]", "1");
      const res = await fetch(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return { name: "" };
      const json = (await res.json()) as { anime?: { animethemes?: { type?: string; song?: { title?: string } }[] }[] };
      const themes = json.anime?.[0]?.animethemes || [];
      const opening = themes.find((theme) => theme.type === "OP") || themes[0];
      return { name: opening?.song?.title || "" };
    } catch {
      return { name: "" };
    }
  });

export const loadSequel = createServerFn({ method: "GET" })
  .validator((input: { id?: string; name?: string }) => ({
    id: String(input?.id || "").replace(/\D/g, "").slice(0, 12),
    name: String(input?.name || "").trim().slice(0, 80),
  }))
  .handler(async ({ data }): Promise<Title | null> => {
    if (!data.id && data.name.length < 2) return null;
    const query = data.id
      ? `query($id:Int){ Media(id:$id, type:ANIME){ relations { edges { relationType node { id title { english romaji } coverImage { large } } } } } }`
      : `query($search:String){ Media(search:$search, type:ANIME){ relations { edges { relationType node { id title { english romaji } coverImage { large } } } } } }`;
    try {
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query, variables: data.id ? { id: Number(data.id) } : { search: data.name } }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { data?: { Media?: { relations?: { edges?: { relationType?: string; node?: { id?: number; title?: { english?: string; romaji?: string }; coverImage?: { large?: string } } }[] } } } };
      const edge = json.data?.Media?.relations?.edges?.find((row) => row.relationType === "SEQUEL" || row.relationType === "SIDE_STORY");
      const node = edge?.node;
      if (!node?.id) return null;
      return {
        id: String(node.id),
        type: "anime",
        name: node.title?.english || node.title?.romaji || "Sequel",
        poster: node.coverImage?.large,
      };
    } catch {
      return null;
    }
  });


