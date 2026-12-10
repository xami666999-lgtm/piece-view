export type ClearPair = { kid: string; key: string };

export type NzbHit = { title: string; url: string; size: string };

export function streamBoost(flags: { preferDv?: boolean; preferHdAudio?: boolean }) {
  return [flags.preferDv ? "dv" : "", flags.preferHdAudio ? "hd" : ""].filter(Boolean).join(",");
}

export function streamTaste(text: string, boost: string) {
  const blob = text.toLowerCase();
  let score = 0;
  if (boost.includes("dv") && /dolby\s*vision|\bdovi\b|hdr10\+/.test(blob)) score += 28;
  if (boost.includes("hd") && /truehd|dts-hd|dts\s*hd|\batmos\b|\bdts\b/.test(blob)) score += 18;
  return score;
}

function keyBytes(raw: string) {
  const text = raw.trim();
  if (/^[0-9a-fA-F]{32}$/.test(text)) {
    const out = new Uint8Array(16);
    for (let i = 0; i < 16; i += 1) out[i] = Number.parseInt(text.slice(i * 2, i * 2 + 2), 16);
    return out;
  }
  try {
    const pad = text.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(pad + "===".slice((pad.length + 3) % 4));
    if (bin.length !== 16) return null;
    return Uint8Array.from(bin, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

function b64url(bytes: Uint8Array) {
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function clearkeyConfig(raw: string): ClearPair | null {
  const text = raw.trim();
  if (!text) return null;
  if (text.startsWith("{")) {
    try {
      const json = JSON.parse(text) as { keys?: { kid?: string; k?: string }[] };
      const row = json.keys?.find((item) => item.kid && item.k);
      if (!row?.kid || !row.k) return null;
      const kid = keyBytes(row.kid);
      const key = keyBytes(row.k);
      if (!kid || !key) return null;
      return { kid: b64url(kid), key: b64url(key) };
    } catch {
      return null;
    }
  }
  const parts = text.split(/[:\s]+/).filter(Boolean);
  if (parts.length < 2) return null;
  const kid = keyBytes(parts[0] || "");
  const key = keyBytes(parts[1] || "");
  if (!kid || !key) return null;
  return { kid: b64url(kid), key: b64url(key) };
}

export function hlsClearKey(raw: string) {
  const pair = clearkeyConfig(raw);
  if (!pair) return {};
  const license = JSON.stringify({ keys: [{ kty: "oct", kid: pair.kid, k: pair.key }], type: "temporary" });
  return {
    emeEnabled: true,
    drmSystems: { "org.w3.clearkey": { licenseUrl: `data:application/json,${encodeURIComponent(license)}` } },
  };
}

export async function answerClearKey(video: HTMLVideoElement, raw: string) {
  const pair = clearkeyConfig(raw);
  if (!pair || typeof navigator === "undefined" || !navigator.requestMediaKeySystemAccess) return false;
  const access = await navigator.requestMediaKeySystemAccess("org.w3.clearkey", [
    {
      initDataTypes: ["cenc", "keyids", "webm"],
      videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }, { contentType: 'video/webm; codecs="vp9"' }],
      audioCapabilities: [{ contentType: 'audio/mp4; codecs="mp4a.40.2"' }],
    },
  ]);
  const keys = await access.createMediaKeys();
  await video.setMediaKeys(keys);
  const onEncrypted = (event: Event) => {
    const encrypted = event as MediaEncryptedEvent;
    if (!encrypted.initData) return;
    const session = keys.createSession();
    session.addEventListener("message", () => {
      const license = new TextEncoder().encode(JSON.stringify({ keys: [{ kty: "oct", kid: pair.kid, k: pair.key }], type: "temporary" }));
      void session.update(license).catch(() => undefined);
    });
    void session.generateRequest(encrypted.initDataType, encrypted.initData).catch(() => undefined);
  };
  video.addEventListener("encrypted", onEncrypted);
  return true;
}

export function playlistPlan(text: string, pageUrl: string) {
  const abs = (ref: string) => {
    if (/^https?:/i.test(ref)) return ref;
    try {
      return new URL(ref, pageUrl).href;
    } catch {
      return "";
    }
  };
  const lines = text.replace(/\r/g, "").split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.some((line) => line.startsWith("#EXT-X-STREAM-INF"))) {
    let best = "";
    let bestBw = -1;
    let pending = -1;
    for (const line of lines) {
      if (line.startsWith("#EXT-X-STREAM-INF")) {
        const matched = line.match(/BANDWIDTH=(\d+)/i);
        pending = matched ? Number(matched[1]) : 0;
      } else if (!line.startsWith("#") && pending >= 0) {
        if (pending >= bestBw) {
          bestBw = pending;
          best = abs(line);
        }
        pending = -1;
      }
    }
    return { master: best || null, segments: [] as string[] };
  }
  return { master: null, segments: lines.filter((line) => !line.startsWith("#")).map(abs).filter((line) => line.startsWith("http")) };
}

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&/g, "&")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/"/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function prettySize(raw: string) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n > 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)} GB`;
  if (n > 1_000_000) return `${Math.round(n / 1_000_000)} MB`;
  return "";
}

export function parseNewznab(text: string): NzbHit[] {
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const json = JSON.parse(trimmed) as { channel?: { item?: unknown }; rss?: { channel?: { item?: unknown } }; item?: unknown };
      const channel = json.channel || json.rss?.channel || json;
      const bag = (channel as { item?: unknown }).item;
      const items = Array.isArray(bag) ? bag : bag ? [bag] : [];
      return items.slice(0, 20).flatMap((item) => {
        const row = item as { title?: unknown; enclosure?: { url?: unknown; "@url"?: unknown; length?: unknown }; link?: unknown; size?: unknown };
        const title = String(row.title || "").replace(/<[^>]+>/g, "").trim();
        const enclosure = row.enclosure;
        const url = String(enclosure?.url || enclosure?.["@url"] || row.link || "");
        if (!title || !url.startsWith("http")) return [];
        return [{ title: title.slice(0, 180), url, size: prettySize(String(enclosure?.length || row.size || "")) }];
      });
    } catch {
      return [];
    }
  }
  const hits: NzbHit[] = [];
  for (const block of text.split(/<item\b/i).slice(1, 21)) {
    const title = decodeXml(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "");
    const url = decodeXml(block.match(/<enclosure[^>]*\burl="([^"]+)"/i)?.[1] || block.match(/<link>([^<]+)<\/link>/i)?.[1] || "");
    const size = block.match(/<enclosure[^>]*\blength="(\d+)"/i)?.[1] || "";
    if (title && url.startsWith("http")) hits.push({ title: title.slice(0, 180), url, size: prettySize(size) });
  }
  return hits;
}

export function guardHttp(raw: string) {
  const url = new URL(String(raw || ""));
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Use an http or https address.");
  const host = url.hostname.toLowerCase();
  if (host === "169.254.169.254" || host === "metadata.google.internal" || host.endsWith(".localdomain")) {
    throw new Error("That address is blocked.");
  }
  return url.toString();
}

export function newznabSearchUrl(base: string, key: string, query: string, imdb?: string) {
  const url = new URL(guardHttp(base));
  const id = String(imdb || "");
  if (/^tt\d{5,12}$/.test(id)) {
    url.searchParams.set("t", "movie");
    url.searchParams.set("imdbid", id.slice(2));
  } else {
    url.searchParams.set("t", "search");
    url.searchParams.set("q", query.slice(0, 120));
  }
  url.searchParams.set("apikey", key.slice(0, 80));
  url.searchParams.set("o", "json");
  url.searchParams.set("limit", "20");
  return url.toString();
}

export function sabAddUrl(base: string, key: string, nzb: string) {
  const root = new URL(guardHttp(base));
  const endpoint = root.pathname.includes("/api") ? root : new URL("api", root.href.endsWith("/") ? root.href : `${root.href}/`);
  endpoint.searchParams.set("mode", "addurl");
  endpoint.searchParams.set("name", nzb);
  endpoint.searchParams.set("apikey", key.slice(0, 80));
  endpoint.searchParams.set("output", "json");
  return endpoint.toString();
}

export function pickInstaller(names: string[], arch: string) {
  const exes = names.filter((name) => name.toLowerCase().endsWith(".exe"));
  const arm = arch === "arm64";
  return exes.find((name) => (arm ? /arm64/i.test(name) : !/arm64/i.test(name))) || exes.find((name) => !/arm64/i.test(name)) || exes[0] || "";
}
