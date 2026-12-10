export type SkinInk = {
  accent: string;
  bg: string;
  fg: string;
  muted: string;
  faint: string;
  surface: string;
  surface2: string;
  line: string;
  chip: string;
  chipOn: string;
  chipOnFg: string;
};

function ink(accent: string, bg: string, surface: string, fg = "#f4f4f5", muted = "#a1a1aa", faint = "#71717a"): SkinInk {
  return {
    accent,
    bg,
    fg,
    muted,
    faint,
    surface,
    surface2: surface,
    line: mixLine(bg),
    chip: surface,
    chipOn: fg,
    chipOnFg: bg,
  };
}

function mixLine(bg: string) {
  return bg === "#f6f3ee" ? "#e4ddd2" : "#2a2a2a";
}

/** Palettes drawn for Piece View. Community CSS targets another app, so each look is painted here and previewed before you keep it. */
export const skins = [
  { id: "blank", name: "Plain", group: "Start", note: "Black page and the system font.", ink: ink("#f4f4f5", "#000000", "#0a0a0a") },
  {
    id: "htpc",
    name: "HTPC Style",
    group: "AIOStreams community",
    note: "Glass panels and a calm couch layout. By SLOKKER.",
    author: "SLOKKER",
    shot: "/themes/htpc.webp",
    ink: ink("#ffffff", "#070707", "#121217", "#e4e4ea", "#9a9aa3", "#6e6e78"),
  },
  {
    id: "notflix",
    name: "Notflix",
    group: "AIOStreams community",
    note: "Rounded hero, glowing cards, a red accent.",
    author: "Community",
    shot: "/themes/notflix.webp",
    ink: ink("#e50914", "#141414", "#181818", "#ffffff", "#b3b3b3", "#808080"),
  },
  {
    id: "cinemaui",
    name: "Cinema UI",
    group: "AIOStreams community",
    note: "Mint highlights on a deep cinema page.",
    author: "Prokyro",
    shot: "/themes/cinemaui.webp",
    ink: ink("#86e3cf", "#0b1014", "#111a20", "#edf4f4", "#9eafb6", "#6d7c84"),
  },
  {
    id: "netflixaio",
    name: "Netflix",
    group: "AIOStreams community",
    note: "Netflix red on #141414, clean player chrome.",
    author: "danielsdian",
    shot: "/themes/netflix.webp",
    ink: ink("#e50914", "#141414", "#232323", "#ffffff", "#e5e5e5", "#a3a3a3"),
  },
  {
    id: "youtube",
    name: "YouTube Player",
    group: "AIOStreams community",
    note: "Dark player chrome with a red accent.",
    author: "Community",
    shot: "/themes/youtube.webp",
    ink: ink("#ff0033", "#0f0f0f", "#212121", "#f1f1f1", "#aaaaaa", "#717171"),
  },
  {
    id: "goldgrey",
    name: "Gold & Grey",
    group: "AIOStreams community",
    note: "Gold marks on a grey page.",
    author: "Community",
    shot: "/themes/gold.webp",
    ink: ink("#d4b483", "#141414", "#242424", "#f3f3f3", "#b5b5b5", "#7a7a7a"),
  },
  { id: "piece", name: "Piece", group: "Piece View", note: "Black, with a purple accent.", ink: ink("#a050f8", "#000000", "#141414") },
  { id: "oled", name: "OLED black", group: "Community looks", note: "Pure black, for a dark room.", ink: ink("#ffffff", "#000000", "#000000", "#f4f4f5", "#a1a1aa", "#52525b") },
  { id: "cinema", name: "Cinema", group: "Community looks", note: "Warm black and a soft gold accent.", ink: ink("#e8d5b5", "#070605", "#14110e", "#f6f1e7", "#c4b8a4", "#8a7d6b") },
  { id: "vivid", name: "Vivid", group: "Community looks", note: "High contrast red on near-black.", ink: ink("#ff2d55", "#14040c", "#2a0a16") },
  { id: "glass", name: "Glass", group: "Community looks", note: "Cool blue panels.", ink: ink("#9ec1ff", "#070b14", "#121a2e", "#e7eeff", "#9aabc8") },
  { id: "catppuccin", name: "Catppuccin", group: "Community looks", note: "Mauve on a dark mocha page.", ink: ink("#cba6f7", "#1e1e2e", "#313244", "#cdd6f4", "#a6adc8", "#6c7086") },
  { id: "dracula", name: "Dracula", group: "Community looks", note: "Purple on the Dracula background.", ink: ink("#bd93f9", "#282a36", "#343746", "#f8f8f2", "#c8c8d4", "#6272a4") },
  { id: "tokyo", name: "Tokyo Night", group: "Community looks", note: "Blue accent, night background.", ink: ink("#7aa2f7", "#1a1b26", "#24283b", "#c0caf5", "#9aa5ce", "#565f89") },
  { id: "rose", name: "Rosé Pine", group: "Community looks", note: "Dusty pink on a dark rose page.", ink: ink("#ebbcba", "#191724", "#1f1d2e", "#e0def4", "#908caa", "#6e6a86") },
  { id: "gruv", name: "Gruvbox", group: "Community looks", note: "Warm yellow on brown.", ink: ink("#fabd2f", "#282828", "#3c3836", "#ebdbb2", "#bdae93", "#7c6f64") },
  { id: "onedark", name: "One Dark", group: "Community looks", note: "Blue on the One Dark page.", ink: ink("#61afef", "#282c34", "#21252b", "#abb2bf", "#828997", "#5c6370") },
  { id: "solar", name: "Solarized", group: "Community looks", note: "Deep teal and a blue accent.", ink: ink("#268bd2", "#002b36", "#073642", "#eee8d5", "#93a1a1", "#586e75") },
  { id: "jellyflix", name: "Jellyflix", group: "Jellyfin", note: "Red on black. Same palette as Jellyflix, drawn here.", ink: ink("#e50914", "#090909", "#141414") },
  { id: "jellyskin", name: "JellySkin", group: "Jellyfin", note: "Soft blue panels.", ink: ink("#00a4dc", "#10141f", "#182033", "#e8f4ff", "#9eb4c8") },
  { id: "jellytheme", name: "JellyTheme", group: "Jellyfin", note: "Jellyfin blue on navy.", ink: ink("#00a4dc", "#0b1020", "#151b2e", "#e7f6ff", "#8eabbf") },
  { id: "monochromic", name: "Monochromic", group: "Jellyfin", note: "Black and white.", ink: ink("#f4f4f5", "#000000", "#111111") },
  { id: "kaleidochromic", name: "Kaleidochromic", group: "Jellyfin", note: "A brighter mix of color.", ink: ink("#ff4d8d", "#120814", "#241028", "#ffe4f0", "#d4a0b8") },
  { id: "novachromic", name: "Novachromic", group: "Jellyfin", note: "Violet glow.", ink: ink("#b388ff", "#100818", "#1c1030", "#f3e8ff", "#c4b5d6") },
  { id: "ultrachromic", name: "Ultrachromic", group: "Jellyfin", note: "Cyan accent.", ink: ink("#3ee0c5", "#041416", "#0c2428", "#e7fffa", "#8ecfc4") },
  { id: "darkgreen", name: "Dark and Green", group: "Jellyfin", note: "Green on near-black.", ink: ink("#3dd68c", "#041208", "#0c1f14", "#e7fff3", "#8ecfaa") },
  { id: "blur", name: "Blur", group: "Jellyfin", note: "Frosted blue panels.", ink: ink("#8eb4ff", "#070b16", "#12182a", "#e7eeff", "#9aabc8") },
  { id: "elegant", name: "ElegantFin", group: "Jellyfin", note: "Slate page and a violet accent, from the ElegantFin colors.", ink: ink("#756fe2", "#111827", "#1e2836", "#d1d5db", "#9ca3af", "#6b7280") },
  { id: "nord", name: "Nord", group: "Jellyfin", note: "Cool gray and pale blue.", ink: ink("#88c0d0", "#242933", "#2e3440", "#eceff4", "#d8dee9", "#7b88a1") },
  { id: "scandi", name: "Scandinavian", group: "Jellyfin", note: "Light paper around the posters.", ink: { accent: "#111111", bg: "#f6f3ee", fg: "#1c1915", muted: "#5e584e", faint: "#8a8175", surface: "#fffdf8", surface2: "#fffdf8", line: "#e4ddd2", chip: "#efeae2", chipOn: "#111111", chipOnFg: "#f6f3ee" } },
  { id: "abyss", name: "Abyss", group: "Jellyfin", note: "Near-black glass and a cool blue accent.", ink: ink("#7aa2ff", "#07080d", "#12141c", "#e8eaf2", "#9aa3b8") },
  { id: "better", name: "BetterUI", group: "Jellyfin", note: "Tight dark panels and an iOS blue accent.", ink: ink("#0a84ff", "#0c0c0e", "#1a1a1f") },
  { id: "glassfin", name: "GlassFin", group: "Jellyfin", note: "Blue glass on a deep slate page.", ink: ink("#8ab4f8", "#0e141c", "#1a2430", "#e8eef8", "#a8b6c8") },
  { id: "neutral", name: "NeutralFin", group: "Jellyfin", note: "Gray on gray, almost no color.", ink: ink("#d4d4d4", "#161616", "#222222", "#eeeeee", "#b5b5b5") },
  { id: "jellyfish", name: "Jellyfish", group: "Jellyfin", note: "Deep water and a bright cyan accent.", ink: ink("#3ec6ff", "#071018", "#10202c", "#e7f7ff", "#8eb4c8") },
  { id: "zesty", name: "Zesty", group: "Jellyfin", note: "Warm amber on brown-black.", ink: ink("#ffb020", "#12100c", "#241e14", "#fff4e0", "#d4c4a8") },
  { id: "scyfin", name: "Scyfin", group: "Jellyfin", note: "Seafoam on a dark green page.", ink: ink("#2ee6c7", "#071614", "#102422", "#e7fff8", "#8ecfc0") },
  { id: "glassmorph", name: "Glassmorphism", group: "Jellyfin", note: "Frosted navy panels.", ink: ink("#b9c6ff", "#0b1020", "#182038", "#eef1ff", "#b0b8d4") },
  { id: "finimal", name: "Finimalism", group: "Jellyfin", note: "Almost nothing but type and posters.", ink: ink("#e8e8e8", "#0a0a0a", "#141414", "#f5f5f5", "#8a8a8a", "#5c5c5c") },
] as const;

export type SkinId = (typeof skins)[number]["id"];

export function skinById(id: string) {
  return skins.find((skin) => skin.id === id) || skins[0];
}
