import { createServerFn } from "@tanstack/react-start";
import type { AddonInfo, Kind, Title } from "./types";

export const XPERIENCE_PROFILE_ID = "7cf7ba69-15c0-421a-a889-89410fe38a3c";

export type StremioProgress = Title & {
  position: number;
  duration: number;
  season?: number;
  episode?: number;
  episodeId?: string;
  updatedAt: number;
};

export type StremioPull = {
  email: string;
  authKey: string;
  library: Title[];
  progress: StremioProgress[];
  addons: AddonInfo[];
  partial?: boolean;
  avatar?: string;
  name?: string;
};

function kindOf(type: string): Kind | null {
  if (type === "movie") return "movie";
  if (type === "series" || type === "tv") return "series";
  if (type === "anime") return "anime";
  return null;
}

function addonBaseFromManifest(manifestUrl: string) {
  const hash = manifestUrl.indexOf("#");
  const noHash = hash >= 0 ? manifestUrl.slice(0, hash) : manifestUrl;
  const q = noHash.indexOf("?");
  const path = q >= 0 ? noHash.slice(0, q) : noHash;
  const query = q >= 0 ? noHash.slice(q) : "";
  return `${path.replace(/\/manifest\.json$/i, "").replace(/\/+$/, "")}${query}`;
}

function ensureManifest(url: string) {
  const hash = url.indexOf("#");
  const noHash = hash >= 0 ? url.slice(0, hash) : url;
  const q = noHash.indexOf("?");
  const path = q >= 0 ? noHash.slice(0, q) : noHash;
  const query = q >= 0 ? noHash.slice(q) : "";
  if (/\/manifest\.json$/i.test(path)) return `${path}${query}`;
  return `${path.replace(/\/+$/, "")}/manifest.json${query}`;
}

function posterUrl(value: unknown) {
  if (typeof value !== "string") return undefined;
  const raw = value.startsWith("http://") ? `https://${value.slice("http://".length)}` : value;
  if (!raw.startsWith("https://")) return undefined;
  return raw.slice(0, 500);
}

function mapAddons(raw: unknown): AddonInfo[] {
  const record = raw && typeof raw === "object" ? (raw as { addons?: unknown }) : {};
  const rows = Array.isArray(raw) ? raw : Array.isArray(record.addons) ? record.addons : [];
  const addons: AddonInfo[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as { transportUrl?: unknown; url?: unknown; manifest?: { id?: unknown; name?: unknown; resources?: unknown } };
    let manifestUrl = String(item.transportUrl || item.url || "").trim();
    if (manifestUrl.startsWith("stremio://")) manifestUrl = `https://${manifestUrl.slice("stremio://".length)}`;
    if (manifestUrl.startsWith("http://")) manifestUrl = `https://${manifestUrl.slice("http://".length)}`;
    if (!manifestUrl.startsWith("https://")) continue;
    manifestUrl = ensureManifest(manifestUrl);
    const base = addonBaseFromManifest(manifestUrl);
    const name = String(item.manifest?.name || "Addon").slice(0, 80);
    const id = String(item.manifest?.id || name).slice(0, 200);
    const resources = Array.isArray(item.manifest?.resources)
      ? item.manifest.resources.map((resource) => (typeof resource === "string" ? resource : String((resource as { name?: string }).name || ""))).filter(Boolean)
      : [];
    if (addons.some((addon) => addon.manifestUrl === manifestUrl)) continue;
    addons.push({ id, name, base, manifestUrl, resources });
  }
  addons.sort((a, b) => Number(b.resources.includes("stream")) - Number(a.resources.includes("stream")));
  return addons.slice(0, 40);
}

async function stremioPost(path: string, body: unknown, timeoutMs = 20000) {
  const res = await fetch(`https://api.strem.io/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", "user-agent": "PieceView" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = (await res.json().catch(() => null)) as { error?: { message?: string } | string; result?: unknown } | null;
  if (!json) throw new Error("Stremio did not answer. Check the connection and try again.");
  if (json.error) {
    const message = typeof json.error === "string" ? json.error : json.error.message;
    if (/user not found|wrong email/i.test(message || "")) throw new Error("That Stremio email was not found.");
    if (/password/i.test(message || "")) throw new Error("That Stremio password was not accepted.");
    throw new Error(message || "Stremio refused that sign-in.");
  }
  return json.result;
}

function asRows(raw: unknown) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return [];
  const record = raw as Record<string, unknown>;
  for (const key of ["libraryItems", "items", "result"]) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return Object.values(record).filter((row) => row && typeof row === "object");
}

function mapLibrary(raw: unknown) {
  const rows = asRows(raw);
  const library: Title[] = [];
  const progress: StremioProgress[] = [];
  const sorted = rows
    .filter((row) => row && typeof row === "object")
    .sort((a, b) => {
      const left = Date.parse(String((b as { _mtime?: string })._mtime || "")) || 0;
      const right = Date.parse(String((a as { _mtime?: string })._mtime || "")) || 0;
      return left - right;
    });
  for (const row of sorted) {
    const item = row as {
      _id?: unknown;
      name?: unknown;
      type?: unknown;
      poster?: unknown;
      removed?: unknown;
      temp?: unknown;
      _mtime?: unknown;
      state?: {
        timeOffset?: unknown;
        duration?: unknown;
        video_id?: unknown;
        flaggedWatched?: unknown;
        lastWatched?: unknown;
      };
    };
    if (item.removed) continue;
    const type = kindOf(String(item.type || ""));
    let id = item._id != null ? String(item._id) : "";
    const prefixed = id.match(/^(?:movie|series|anime|tv):(.+)$/i);
    if (prefixed?.[1]) id = prefixed[1];
    const name = item.name != null ? String(item.name).slice(0, 180) : "";
    if (!type || !id || !name || id.length > 180) continue;
    const poster =
      posterUrl(item.poster) || (id.startsWith("tt") ? `https://images.metahub.space/poster/medium/${id}/img` : undefined);
    const title: Title = {
      id,
      type,
      name,
      poster,
      background: id.startsWith("tt") ? `https://images.metahub.space/background/medium/${id}/img` : poster,
      logo: id.startsWith("tt") ? `https://images.metahub.space/logo/medium/${id}/img` : undefined,
    };
    if (!item.temp && library.length < 400) library.push(title);
    const state = item.state || {};
    const rawOffset = Number(state.timeOffset) || 0;
    const rawLength = Number(state.duration) || 0;
    const millis = rawLength > 10000 || rawOffset > 10000;
    const position = millis ? rawOffset / 1000 : rawOffset;
    const duration = millis ? rawLength / 1000 : rawLength;
    if (state.flaggedWatched) continue;
    if (!(position > 8)) continue;
    if (duration > 60 && position / duration > 0.92) continue;
    if (progress.length >= 40) continue;
    const videoId = String(state.video_id || "");
    const parts = videoId.split(":");
    const episode = Number(parts.at(-1));
    const season = Number(parts.at(-2));
    const updatedAt = Date.parse(String(state.lastWatched || item._mtime || "")) || Date.now();
    progress.push({
      ...title,
      position: position > 8 ? position : 9,
      duration: duration > 60 ? duration : Math.max(duration, position + 60, 120),
      season: Number.isFinite(season) && parts.length >= 3 && season >= 0 ? season : undefined,
      episode: Number.isFinite(episode) && parts.length >= 2 && episode > 0 ? episode : undefined,
      episodeId: videoId || undefined,
      updatedAt,
    });
  }
  progress.sort((a, b) => b.updatedAt - a.updatedAt);
  return { library, progress };
}

export const stremioLogin = createServerFn({ method: "POST" })
  .validator((input: { email?: string; password?: string }) => ({
    email: String(input?.email || "").trim(),
    password: String(input?.password || ""),
  }))
  .handler(async ({ data }) => {
    if (!data.email || !data.password) throw new Error("Enter the email and password for your Stremio account.");
    const result = (await stremioPost("login", { type: "Login", email: data.email, password: data.password, facebook: false })) as {
      authKey?: string;
      user?: { email?: string };
    } | null;
    const authKey = result?.authKey || "";
    if (authKey.length < 8 || authKey.length > 2000 || /\s/.test(authKey)) throw new Error("Stremio did not return a sign-in key.");
    return { email: result?.user?.email || data.email, authKey };
  });

export const importStremioLibrary = createServerFn({ method: "POST" })
  .validator((input: { email?: string; password?: string; authKey?: string }) => input)
  .handler(async ({ data }): Promise<StremioPull> => {
    const email = data.email?.trim() || "";
    const password = data.password || "";
    let authKey = data.authKey?.trim() || "";
    let account = email;
    if (!authKey) {
      if (!email || !password) throw new Error("Enter the email and password for your Stremio account.");
      const result = (await stremioPost("login", { type: "Login", email, password, facebook: false })) as {
        authKey?: string;
        user?: { email?: string };
      } | null;
      authKey = result?.authKey || "";
      account = result?.user?.email || email;
    }
    if (authKey.length < 8 || authKey.length > 2000 || /\s/.test(authKey)) throw new Error("Stremio did not return a sign-in key.");
    let mapped = { library: [] as Title[], progress: [] as StremioProgress[] };
    let partial = false;
    try {
      mapped = mapLibrary(await stremioPost("datastoreGet", { authKey, collection: "libraryItem", all: true }, 45000));
    } catch {
      partial = true;
    }
    let addons: AddonInfo[] = [];
    try {
      addons = mapAddons(await stremioPost("addonCollectionGet", { type: "AddonCollectionGet", authKey, update: false }, 30000));
    } catch {
      partial = true;
      addons = [];
    }
    let avatar = "";
    let name = account.split("@")[0] || "You";
    try {
      const user = (await stremioPost("getUser", { authKey })) as { email?: string; avatar?: string; fullname?: string } | null;
      if (user?.email) account = user.email;
      if (user?.fullname) name = String(user.fullname).slice(0, 40);
      if (typeof user?.avatar === "string" && user.avatar.startsWith("http")) avatar = user.avatar.slice(0, 500);
    } catch {
      /* the library still loads without a picture */
    }
    return { email: account, authKey, addons, partial, avatar, name, ...mapped };
  });
