import { createServerFn } from "@tanstack/react-start";
import type { AddonInfo, Kind, Title } from "./types";

export type StremioProgress = Title & {
  position: number;
  duration: number;
  season?: number;
  episode?: number;
  updatedAt: number;
};

export type StremioPull = {
  email: string;
  authKey: string;
  library: Title[];
  progress: StremioProgress[];
  addons: AddonInfo[];
};

function kindOf(type: string): Kind | null {
  if (type === "movie") return "movie";
  if (type === "series" || type === "tv") return "series";
  if (type === "anime") return "anime";
  return null;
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
    const item = row as { transportUrl?: unknown; manifest?: { id?: unknown; name?: unknown; resources?: unknown } };
    let manifestUrl = String(item.transportUrl || "").trim();
    if (manifestUrl.startsWith("http://")) manifestUrl = `https://${manifestUrl.slice("http://".length)}`;
    if (!manifestUrl.startsWith("https://")) continue;
    if (!/manifest\.json/i.test(manifestUrl)) manifestUrl = `${manifestUrl.replace(/\/+$/, "")}/manifest.json`;
    const base = manifestUrl.replace(/\/manifest\.json.*$/i, "");
    const name = String(item.manifest?.name || "Addon").slice(0, 80);
    const id = String(item.manifest?.id || name).slice(0, 200);
    const resources = Array.isArray(item.manifest?.resources)
      ? item.manifest.resources.map((resource) => (typeof resource === "string" ? resource : String((resource as { name?: string }).name || ""))).filter(Boolean)
      : [];
    if (addons.some((addon) => addon.manifestUrl === manifestUrl)) continue;
    addons.push({ id, name, base, manifestUrl, resources });
    if (addons.length >= 24) break;
  }
  return addons;
}

async function stremioPost(path: string, body: unknown) {
  const res = await fetch(`https://api.strem.io/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", "user-agent": "PieceView" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => null)) as { error?: { message?: string } | string; result?: unknown } | null;
  if (!json) throw new Error("Stremio did not answer.");
  if (json.error) {
    const message = typeof json.error === "string" ? json.error : json.error.message;
    throw new Error(message || "Stremio refused that sign-in.");
  }
  return json.result;
}

function mapLibrary(raw: unknown) {
  const rows = Array.isArray(raw) ? raw : [];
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
    const id = item._id != null ? String(item._id) : "";
    const name = item.name != null ? String(item.name).slice(0, 180) : "";
    if (!type || !id || !name) continue;
    const title: Title = { id, type, name, poster: posterUrl(item.poster) };
    if (!item.temp && library.length < 300) library.push(title);
    const state = item.state || {};
    const offset = Number(state.timeOffset) || 0;
    const length = Number(state.duration) || 0;
    const flagged = Number(state.flaggedWatched) || 0;
    let position = offset > 0 ? offset / 1000 : flagged > 0 ? 100 : 0;
    let duration = length > 0 ? length / 1000 : flagged > 0 ? 100 : 0;
    const watchedAt = String(state.lastWatched || "");
    if (position < 8 && watchedAt) {
      position = 30;
      duration = duration || 1000;
    }
    if (position < 8 || progress.length >= 40) continue;
    const parts = String(state.video_id || "").split(":");
    const episode = Number(parts.at(-1));
    const season = Number(parts.at(-2));
    const updatedAt = Date.parse(String(state.lastWatched || item._mtime || "")) || Date.now();
    progress.push({
      ...title,
      position,
      duration: duration || position,
      season: Number.isFinite(season) && season > 0 ? season : undefined,
      episode: Number.isFinite(episode) && episode > 0 ? episode : undefined,
      updatedAt,
    });
  }
  return { library, progress };
}

export const importStremioLibrary = createServerFn({ method: "POST" })
  .validator((input: { email?: string; password?: string; authKey?: string }) => input)
  .handler(async ({ data }): Promise<StremioPull> => {
    const email = data.email?.trim() || "";
    const password = data.password || "";
    let authKey = data.authKey?.trim() || "";
    let account = email;
    if (!authKey) {
      if (!email || !password) throw new Error("Enter the email and password for your Stremio account.");
      const result = (await stremioPost("login", { email, password, facebook: false })) as {
        authKey?: string;
        user?: { email?: string };
      } | null;
      authKey = result?.authKey || "";
      account = result?.user?.email || email;
    }
    if (authKey.length < 8 || authKey.length > 2000 || /\s/.test(authKey)) throw new Error("Stremio did not return a sign-in key.");
    const libraryRaw = await stremioPost("datastoreGet", { authKey, collection: "libraryItem", all: true });
    const mapped = mapLibrary(libraryRaw);
    let addons: AddonInfo[] = [];
    try {
      addons = mapAddons(await stremioPost("addonCollectionGet", { authKey, update: false }));
    } catch {
      addons = [];
    }
    return { email: account, authKey, addons, ...mapped };
  });
