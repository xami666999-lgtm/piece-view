import { createServerFn } from "@tanstack/react-start";
import type { Channel, Detail, HomeData, Kind, StreamHit, SubtitleHit, Title } from "./types";

const CINEMETA = "https://v3-cinemeta.strem.io";

function slim(raw: Record<string, unknown>, fallback: Kind): Title | null {
  const id = raw.id != null ? String(raw.id) : "";
  const name = raw.name != null ? String(raw.name) : "";
  if (!id || !name) return null;
  const typeRaw = String(raw.type || fallback);
  const type: Kind = typeRaw === "series" ? "series" : typeRaw === "anime" ? "anime" : "movie";
  const genres = Array.isArray(raw.genres) ? raw.genres.map(String).slice(0, 6) : [];
  return {
    id,
    type,
    name,
    poster: raw.poster ? String(raw.poster) : undefined,
    background: raw.background ? String(raw.background) : undefined,
    logo: raw.logo ? String(raw.logo) : undefined,
    description: raw.description ? strip(String(raw.description)) : undefined,
    genres,
    imdbRating: raw.imdbRating != null ? String(raw.imdbRating) : undefined,
    year: raw.year != null ? String(raw.year) : undefined,
    runtime: raw.runtime ? String(raw.runtime) : undefined,
  };
}

function strip(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/"/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&/g, "&")
    .replace(/\s+/g, " ")
    .trim();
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

async function getJson(url: string): Promise<Record<string, unknown>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(assertSafe(url), {
      signal: ctrl.signal,
      headers: { accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Catalog request failed (${res.status})`);
    const text = await res.text();
    if (text.length > 2_000_000) throw new Error("Addon response was too large.");
    return JSON.parse(text) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

function take(data: Record<string, unknown>, kind: Kind) {
  const metas = Array.isArray(data.metas) ? data.metas : [];
  return metas
    .map((m) => slim(m as Record<string, unknown>, kind))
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
  const [movies, series, topM, topS, anime] = await Promise.all([
    getJson(`${CINEMETA}/catalog/movie/top.json`).catch(() => ({})),
    getJson(`${CINEMETA}/catalog/series/top.json`).catch(() => ({})),
    getJson(`${CINEMETA}/catalog/movie/imdbRating.json`).catch(() => ({})),
    getJson(`${CINEMETA}/catalog/series/imdbRating.json`).catch(() => ({})),
    anilistTrending().catch(() => []),
  ]);
  return {
    popularMovies: take(movies, "movie"),
    popularSeries: take(series, "series"),
    topMovies: take(topM, "movie"),
    topSeries: take(topS, "series"),
    anime,
  };
});

export const searchTitles = createServerFn({ method: "GET" })
  .validator((input: { q: string }) => {
    const q = String(input?.q ?? "").trim();
    if (q.length < 1 || q.length > 80) throw new Error("Search must be 1–80 characters.");
    return { q };
  })
  .handler(async ({ data }): Promise<Title[]> => {
    const q = encodeURIComponent(data.q);
    const [movies, series] = await Promise.all([
      getJson(`${CINEMETA}/catalog/movie/top/search=${q}.json`).catch(() => ({})),
      getJson(`${CINEMETA}/catalog/series/top/search=${q}.json`).catch(() => ({})),
    ]);
    return [...take(movies, "movie"), ...take(series, "series")].slice(0, 30);
  });

export const loadDetail = createServerFn({ method: "GET" })
  .validator((input: { type: Kind; id: string }) => {
    const type = input?.type;
    const id = String(input?.id ?? "");
    if ((type !== "movie" && type !== "series" && type !== "anime") || !id || id.length > 80) {
      throw new Error("Unknown title.");
    }
    return { type, id };
  })
  .handler(async ({ data }): Promise<Detail> => {
    if (data.type === "anime") {
      const query = `query($id:Int){ Media(id:$id, type:ANIME){ id title { english romaji } description(asHtml:false) coverImage { extraLarge large } bannerImage genres averageScore seasonYear episodes duration } }`;
      const res = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ query, variables: { id: Number(data.id) } }),
      });
      if (!res.ok) throw new Error("AniList did not return this title.");
      const json = (await res.json()) as { data?: { Media?: Record<string, unknown> } };
      const m = json.data?.Media;
      if (!m) throw new Error("AniList did not return this title.");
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
      };
    }
    const json = await getJson(`${CINEMETA}/meta/${data.type}/${encodeURIComponent(data.id)}.json`);
    const meta = (json.meta || {}) as Record<string, unknown>;
    const base = slim(meta, data.type);
    if (!base) throw new Error("No details for this title.");
    const videosRaw = Array.isArray(meta.videos) ? meta.videos : [];
    const videos = videosRaw
      .slice(0, 200)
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
        };
      })
      .filter((v) => v.id);
    const cast = Array.isArray(meta.cast) ? meta.cast.map(String).slice(0, 12) : [];
    const trailers = Array.isArray(meta.trailers) ? meta.trailers : [];
    const firstTrailer = trailers[0] as { source?: string } | undefined;
    return {
      ...base,
      videos,
      cast,
      country: meta.country ? String(meta.country) : undefined,
      awards: meta.awards ? String(meta.awards) : undefined,
      trailer: firstTrailer?.source ? String(firstTrailer.source) : undefined,
    };
  });

export const readManifest = createServerFn({ method: "GET" })
  .validator((input: { url: string }) => {
    const url = String(input?.url ?? "").trim();
    if (!url.endsWith("manifest.json")) throw new Error("Paste the addon manifest URL.");
    return { url: assertSafe(url) };
  })
  .handler(async ({ data }) => {
    const json = await getJson(data.url);
    const name = String(json.name || "Addon");
    const id = String(json.id || name);
    const base = data.url.replace(/\/manifest\.json$/, "");
    const resources = Array.isArray(json.resources)
      ? json.resources.map((r) => (typeof r === "string" ? r : String((r as { name?: string }).name || "")))
      : [];
    return { id, name, base, manifestUrl: data.url, resources };
  });

export const loadStreams = createServerFn({ method: "POST" })
  .validator((input: { type: string; id: string; addons: { name: string; base: string }[] }) => {
    const type = String(input?.type ?? "");
    const id = String(input?.id ?? "");
    const addons = Array.isArray(input?.addons) ? input.addons.slice(0, 12) : [];
    if (!type || !id) throw new Error("Missing title.");
    return {
      type,
      id,
      addons: addons.map((a) => ({ name: String(a.name || "Addon"), base: String(a.base || "") })),
    };
  })
  .handler(async ({ data }): Promise<StreamHit[]> => {
    const lists = await Promise.all(
      data.addons.map(async (addon) => {
        try {
          const url = `${addon.base.replace(/\/$/, "")}/stream/${encodeURIComponent(data.type)}/${encodeURIComponent(data.id)}.json`;
          const json = await getJson(url);
          const streams = Array.isArray(json.streams) ? json.streams : [];
          return streams
            .map((s) => s as Record<string, unknown>)
            .filter((s) => typeof s.url === "string" && String(s.url).startsWith("http"))
            .slice(0, 16)
            .map((s) => ({
              addon: addon.name,
              name: String(s.name || s.title || addon.name),
              title: s.title ? String(s.title) : "",
              url: String(s.url),
            }));
        } catch {
          return [] as StreamHit[];
        }
      }),
    );
    return lists.flat().sort((a, b) => scoreStream(b) - scoreStream(a));
  });

function scoreStream(stream: StreamHit) {
  const text = `${stream.name} ${stream.title}`.toLowerCase();
  let score = 0;
  if (text.includes("2160") || text.includes("4k")) score += 40;
  if (text.includes("1080")) score += 30;
  if (text.includes("720")) score += 15;
  if (text.includes("cam") || text.includes("ts") || text.includes("hdcam")) score -= 40;
  if (stream.url.includes(".m3u8")) score -= 5;
  if (stream.url.startsWith("https://")) score += 5;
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
          const url = `${addon.base.replace(/\/$/, "")}/subtitles/${encodeURIComponent(data.type)}/${encodeURIComponent(data.id)}.json`;
          const json = await getJson(url);
          const subs = Array.isArray(json.subtitles) ? json.subtitles : [];
          return subs
            .map((s) => s as Record<string, unknown>)
            .filter((s) => typeof s.url === "string")
            .slice(0, 20)
            .map((s) => ({
              lang: String(s.lang || "und"),
              url: String(s.url),
              label: `${String(s.lang || "Subtitle")}${s.id ? "" : ""}`,
              addon: addon.name,
            }));
        } catch {
          return [] as Array<SubtitleHit & { addon?: string }>;
        }
      }),
    );
    const all = lists.flat();
    all.sort((a, b) => Number(b.lang.toLowerCase().startsWith("en")) - Number(a.lang.toLowerCase().startsWith("en")));
    return all.slice(0, 24).map((s) => ({ lang: s.lang, url: s.url, label: s.addon ? `${s.label} · ${s.addon}` : s.label }));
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
        const manifest = await getJson(`${addon.base.replace(/\/$/, "")}/manifest.json`);
        const catalogs = Array.isArray(manifest.catalogs) ? manifest.catalogs : [];
        const live = (catalogs as { type?: string; id?: string }[]).filter(
          (c) => (c.type === "tv" || c.type === "channel") && c.id,
        );
        for (const catalog of live.slice(0, 2)) {
          const json = await getJson(
            `${addon.base.replace(/\/$/, "")}/catalog/${encodeURIComponent(catalog.type || "tv")}/${encodeURIComponent(catalog.id || "")}.json`,
          );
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
  .validator((input: { clientId: string; token: string; imdb: string; progress: number; type: string }) => ({
    clientId: String(input?.clientId ?? ""),
    token: String(input?.token ?? ""),
    imdb: String(input?.imdb ?? ""),
    progress: Number(input?.progress ?? 0),
    type: input?.type === "series" || input?.type === "anime" ? "episode" : "movie",
  }))
  .handler(async ({ data }) => {
    if (!data.token || !data.imdb.startsWith("tt")) return { ok: false };
    const res = await fetch("https://api.trakt.tv/scrobble/stop", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "trakt-api-version": "2",
        "trakt-api-key": data.clientId,
        authorization: `Bearer ${data.token}`,
      },
      body: JSON.stringify({
        progress: Math.round(data.progress),
        [data.type]: { ids: { imdb: data.imdb } },
      }),
    });
    return { ok: res.ok };
  });
