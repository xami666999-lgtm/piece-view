export function pickZipEntry(names: string[], season?: number, episode?: number) {
  const files = names.filter((name) => /\.(srt|vtt|ass)$/i.test(name));
  if (!files.length) return "";
  if (episode && episode > 0) {
    const seasonBit = season && season > 0 ? String(season) : "";
    const pattern = seasonBit
      ? new RegExp(`(?:^|[^0-9a-z])s0*${seasonBit}[ ._-]*e0*${episode}(?!\\d)|(?:^|[^0-9])${seasonBit}x0*${episode}(?!\\d)`, "i")
      : new RegExp(`(?:^|[^0-9a-z])e0*${episode}(?!\\d)|episode[ ._-]*0*${episode}(?!\\d)`, "i");
    const match = files.find((name) => pattern.test(name.replace(/[\\/]/g, " ")));
    if (match) return match;
  }
  return files[0] || "";
}

export function assToVtt(text: string) {
  const cues: string[] = [];
  for (const line of text.replace(/\r/g, "").split("\n")) {
    if (!line.startsWith("Dialogue:")) continue;
    const parts = line.split(",");
    if (parts.length < 10) continue;
    const start = assStamp(parts[1] || "");
    const end = assStamp(parts[2] || "");
    const body = parts.slice(9).join(",").replace(/\{[^}]*\}/g, "").replace(/\\N/g, "\n").trim();
    if (body) cues.push(`${start} --> ${end}\n${body}`);
  }
  return cues.length ? `WEBVTT\n\n${cues.join("\n\n")}\n` : text;
}

function assStamp(value: string) {
  const [h = "0", m = "0", s = "0"] = value.trim().split(":");
  const sec = Number(s);
  const whole = Math.floor(sec);
  const ms = Math.round((sec - whole) * 1000);
  return `${h.padStart(2, "0")}:${m.padStart(2, "0")}:${String(whole).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}

export function parseHlsChapters(text: string) {
  const chapters: { start: number; title: string }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const row = line.match(/^#EXT-X-CHAPTER:.*TIME=([\d.]+).*TITLE="?([^",\n]+)/i);
    if (!row) continue;
    const start = Number(row[1]);
    if (Number.isFinite(start)) chapters.push({ start, title: row[2].trim() });
  }
  if (!chapters.length && text.includes("WEBVTT") && text.includes("-->")) {
    const blocks = text.replace(/\r/g, "").split(/\n\n+/);
    for (const block of blocks) {
      const lines = block.split("\n").filter((line) => line && !line.startsWith("WEBVTT") && !line.startsWith("NOTE"));
      const timing = lines.find((line) => line.includes("-->"));
      if (!timing) continue;
      const start = vttStamp(timing.split("-->")[0] || "");
      const title = lines.slice(lines.indexOf(timing) + 1).join(" ").replace(/<[^>]+>/g, "").trim();
      if (title) chapters.push({ start, title });
    }
  }
  return chapters.slice(0, 40);
}

function vttStamp(value: string) {
  const parts = value.trim().split(":");
  const sec = parts.pop() || "0";
  const min = parts.pop() || "0";
  const hour = parts.pop() || "0";
  return Number(hour) * 3600 + Number(min) * 60 + Number(sec.replace(",", "."));
}

export function chaptersFromBytes(data: Uint8Array) {
  const key = [0x63, 0x68, 0x70, 0x6c];
  for (let i = 0; i < data.length - 16; i++) {
    if (data[i] !== key[0] || data[i + 1] !== key[1] || data[i + 2] !== key[2] || data[i + 3] !== key[3]) continue;
    const chapters = readChpl(data, i + 4);
    if (chapters.length) return chapters;
  }
  return [] as { start: number; title: string }[];
}

function readChpl(data: Uint8Array, offset: number) {
  const chapters: { start: number; title: string }[] = [];
  if (offset + 6 > data.length) return chapters;
  const version = data[offset];
  let cursor = offset + 4;
  if (version === 1) cursor += 4;
  if (cursor >= data.length) return chapters;
  const count = data[cursor];
  cursor += 1;
  for (let n = 0; n < count; n++) {
    if (cursor + 9 > data.length) break;
    const start = readU64(data, cursor) / 10_000_000;
    cursor += 8;
    const len = data[cursor];
    cursor += 1;
    if (cursor + len > data.length) break;
    const title = new TextDecoder().decode(data.slice(cursor, cursor + len)).trim();
    cursor += len;
    if (title) chapters.push({ start, title });
  }
  return chapters.slice(0, 40);
}

function readU64(data: Uint8Array, offset: number) {
  let value = 0;
  for (let i = 0; i < 8; i++) value = value * 256 + data[offset + i];
  return value;
}

export function introFromChapters(chapters: { start: number; title: string }[]) {
  const index = chapters.findIndex((chapter) => /\b(intro|opening|recap|op)\b/i.test(chapter.title));
  if (index < 0) return undefined;
  const start = chapters[index].start;
  const end = chapters[index + 1]?.start ?? start + 90;
  if (!Number.isFinite(start) || end <= start) return undefined;
  return { start, end };
}

const LANG: Record<string, string[]> = {
  en: ["en", "eng", "english"],
  es: ["es", "spa", "esp", "spanish"],
  ja: ["ja", "jpn", "jp", "japanese"],
  ar: ["ar", "ara", "arabic"],
  fr: ["fr", "fre", "fra", "french"],
  de: ["de", "ger", "deu", "german"],
};

export function langName(code: string) {
  const names: Record<string, string> = { en: "English", es: "Spanish", ja: "Japanese", ar: "Arabic", fr: "French", de: "German" };
  return names[code] || code || "English";
}

export function langHit(value: string, want: string) {
  const aliases = LANG[want] || [want.toLowerCase()];
  const lang = value.toLowerCase();
  return aliases.some((alias) => lang === alias || lang.startsWith(`${alias}-`) || lang.startsWith(`${alias} `) || lang.startsWith(alias));
}
