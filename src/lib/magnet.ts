import { resolveDebrid } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";

const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";

export function parseMagnet(text: string) {
  const raw = text.trim();
  if (!/^magnet:\?/i.test(raw)) return null;
  const xt = raw.match(/xt=urn:btih:([a-z2-7]{32}|[a-f0-9]{40})/i)?.[1] || "";
  if (!xt) return null;
  const hash = xt.length === 32 ? base32ToHex(xt) : xt.toLowerCase();
  if (!/^[a-f0-9]{40}$/.test(hash)) return null;
  let name = "Magnet";
  const dn = raw.match(/(?:^|[?&])dn=([^&]*)/i)?.[1] || "";
  if (dn) {
    try {
      name = decodeURIComponent(dn.replace(/\+/g, " ")).replace(/[<>]/g, "").trim().slice(0, 140) || name;
    } catch {
      name = dn.slice(0, 140) || name;
    }
  }
  return { hash, name, magnet: raw.slice(0, 4000) };
}

export function base32ToHex(input: string) {
  let bits = "";
  for (const char of input.toLowerCase()) {
    const value = BASE32.indexOf(char);
    if (value < 0) return "";
    bits += value.toString(2).padStart(5, "0");
  }
  let hex = "";
  for (let i = 0; i + 4 <= bits.length; i += 4) hex += Number.parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex.slice(0, 40);
}

export async function resolveMagnet(raw: string): Promise<{ url: string; hash: string; name: string } | { error: string }> {
  const parsed = parseMagnet(raw);
  if (!parsed) return { error: "That is not a magnet link." };
  const keys = usePiece.getState().debrid;
  const service = keys.rd ? "rd" : keys.ad ? "ad" : keys.pm ? "pm" : keys.tb ? "tb" : "";
  if (service) {
    try {
      const next = await resolveDebrid({ data: { url: parsed.magnet, infoHash: parsed.hash, service, token: keys[service] } });
      if (next.url?.startsWith("http")) return { url: next.url, hash: parsed.hash, name: parsed.name };
    } catch (err) {
      const local = await localPlayable(parsed.hash);
      if (local) return { url: local, hash: parsed.hash, name: parsed.name };
      return { error: err instanceof Error ? err.message : "That magnet did not open." };
    }
  }
  const local = await localPlayable(parsed.hash);
  if (local) return { url: local, hash: parsed.hash, name: parsed.name };
  return { error: service ? "That magnet did not come back as a video." : "Add a debrid key in Settings, or leave Stremio open, then paste the magnet again." };
}

async function localPlayable(hash: string) {
  const url = `http://127.0.0.1:11470/${hash}/0`;
  try {
    const res = await fetch(url, { headers: { Range: "bytes=0-1" }, signal: AbortSignal.timeout(1200) });
    if (res.ok || res.status === 206) return url;
  } catch {
    return "";
  }
  return "";
}
