import { createServerFn } from "@tanstack/react-start";
import type { Kind, Title } from "./types";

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
};

function kindOf(type: string): Kind | null {
  if (type === "movie") return "movie";
  if (type === "series" || type === "tv") return "series";
  if (type === "anime") return "anime";
  return null;
}

function httpsUrl(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("https://")) return undefined;
  return value.slice(0, 500);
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
    const title: Title = { id, type, name, poster: httpsUrl(item.poster) };
    if (!item.temp && library.length < 300) library.push(title);
    const state = item.state || {};
    const offset = Number(state.timeOffset) || 0;
    const length = Number(state.duration) || 0;
    const flagged = Number(state.flaggedWatched) || 0;
    const position = offset > 0 ? offset / 1000 : flagged > 0 ? 100 : 0;
    const duration = length > 0 ? length / 1000 : flagged > 0 ? 100 : 0;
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
    if (authKey.length < 8 || authKey.length > 500 || /\s/.test(authKey)) throw new Error("Stremio did not return a sign-in key.");
    const libraryRaw = await stremioPost("datastoreGet", { authKey, collection: "libraryItem", all: true });
    const mapped = mapLibrary(libraryRaw);
    return { email: account, authKey, ...mapped };
  });
