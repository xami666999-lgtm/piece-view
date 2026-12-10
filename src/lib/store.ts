import { create } from "zustand";
import { persist } from "zustand/middleware";
import { subtitleFonts } from "./fonts";
import type { AddonInfo, Kind, Title } from "./types";

export type Progress = Title & {
  position: number;
  duration: number;
  season?: number;
  episode?: number;
  episodeTitle?: string;
  episodeId?: string;
  streamUrl?: string;
  episodesTotal?: number;
  episodesAfter?: number;
  updatedAt: number;
};

export type LayoutMode = "classic" | "cinema" | "unfold";
export type WatchedMode = "show" | "dim" | "hide";
export type Taste = "love" | "like" | "no";
export type DebridKeys = { rd: string; ad: string; tb: string; pm: string };
export const emptyDebrid: DebridKeys = { rd: "", ad: "", tb: "", pm: "" };

export type Reminder = { id: string; name: string; when: string };

export type SubStyle = {
  size: number;
  position: number;
  color: string;
  outline: boolean;
  background: string;
  brightness: number;
  font: string;
  arabicFont: string;
  delay: number;
  thickness: number;
};

export const defaultSub: SubStyle = {
  size: 100,
  position: 10,
  color: "#f4f4f5",
  outline: true,
  background: "none",
  brightness: 100,
  font: "Segoe UI",
  arabicFont: "Amiri",
  delay: 0,
  thickness: 3,
};

export const defaultRows = ["anime", "popular-movies", "popular-series", "top-movies", "top-series"];
export const latinFonts = subtitleFonts;
export const arabicFonts = ["Amiri", "Noto Naskh Arabic", "Noto Sans Arabic"];

type Profile = {
  name: string;
  avatar?: string;
  anilistName?: string;
  anilistId?: number;
  anilistToken?: string;
  pin?: string;
  discord?: string;
  edited?: boolean;
};

export type Watcher = { id: string; name: string; avatar?: string; custom?: boolean };

type DownloadItem = { id: string; name: string; url: string; at: number };

export type Extras = {
  sharpen: "off" | "fast" | "sharp" | "anime" | "hq";
  batterySaver: boolean;
  nightDim: boolean;
  mono: boolean;
  audioOffset: number;
  preferQuality: "auto" | "2160" | "1080" | "small";
  highContrast: boolean;
  preferAd: boolean;
  hideCommentary: boolean;
  showStats: boolean;
  fanartKey: string;
  simklClient: string;
  simklToken: string;
  mdblistKey: string;
  discordAppId: string;
  wyzieKey: string;
  jellyfinUrl: string;
  jellyfinToken: string;
  plexUrl: string;
  plexToken: string;
  alwaysOnTop: boolean;
  rowLook: "poster" | "wide";
  theme: string;
  xpLeads: boolean;
  customCss: string;
  visual: "original" | "vivid" | "cinema";
  clockOn: boolean;
  privateView: boolean;
  watchedAt: number;
  eye: "off" | "dim" | "bw" | "grain";
  hideChrome: boolean;
  heroCard: boolean;
  kenBurns: boolean;
  motion: "off" | "mpv" | "svp";
  passthrough: boolean;
  preferDv: boolean;
  preferHdAudio: boolean;
  clearkey: string;
  castHost: string;
  mpvPath: string;
  newznabUrl: string;
  newznabKey: string;
  sabUrl: string;
  sabKey: string;
  nzbUrl: string;
  nzbUser: string;
  nzbPass: string;
};

export const defaultExtras: Extras = {
  sharpen: "off",
  batterySaver: false,
  nightDim: false,
  mono: false,
  audioOffset: 0,
  preferQuality: "auto",
  highContrast: false,
  preferAd: false,
  hideCommentary: false,
  showStats: false,
  fanartKey: "",
  simklClient: "",
  simklToken: "",
  mdblistKey: "",
  discordAppId: "",
  wyzieKey: "",
  jellyfinUrl: "",
  jellyfinToken: "",
  plexUrl: "",
  plexToken: "",
  alwaysOnTop: false,
  rowLook: "poster",
  theme: "blank",
  xpLeads: true,
  customCss: "",
  visual: "original",
  clockOn: false,
  privateView: false,
  watchedAt: 90,
  eye: "off",
  hideChrome: false,
  heroCard: false,
  kenBurns: false,
  motion: "off",
  passthrough: false,
  preferDv: false,
  preferHdAudio: false,
  clearkey: "",
  castHost: "",
  mpvPath: "",
  newznabUrl: "",
  newznabKey: "",
  sabUrl: "",
  sabKey: "",
  nzbUrl: "",
  nzbUser: "",
  nzbPass: "",
};

type PieceState = {
  ready: boolean;
  setReady: (v: boolean) => void;
  profile: Profile | null;
  setProfile: (p: Profile | null) => void;
  unlocked: boolean;
  setUnlocked: (v: boolean) => void;
  addons: AddonInfo[];
  addAddon: (a: AddonInfo) => void;
  removeAddon: (id: string) => void;
  library: Title[];
  toggleLibrary: (t: Title) => void;
  inLibrary: (id: string) => boolean;
  progress: Progress[];
  saveProgress: (p: Progress) => void;
  removeProgress: (id: string, type: Kind) => void;
  dropFakeProgress: () => void;
  ratings: Record<string, number>;
  rate: (id: string, score: number) => void;
  subLang: string;
  setSubLang: (v: string) => void;
  subLangs: [string, string, string];
  setSubLangs: (v: [string, string, string]) => void;
  preferSdh: boolean;
  setPreferSdh: (v: boolean) => void;
  addonTimeout: number;
  setAddonTimeout: (v: number) => void;
  prefetch: boolean;
  setPrefetch: (v: boolean) => void;
  watchedMode: WatchedMode;
  setWatchedMode: (v: WatchedMode) => void;
  titlesAsText: boolean;
  setTitlesAsText: (v: boolean) => void;
  familyNight: boolean;
  setFamilyNight: (v: boolean) => void;
  taste: Record<string, Taste>;
  marked: Record<string, Title>;
  setTaste: (title: Title, v: Taste) => void;
  scoutNote: string;
  setScoutNote: (v: string) => void;
  translateKey: string;
  setTranslateKey: (v: string) => void;
  debrid: DebridKeys;
  setDebrid: (v: DebridKeys) => void;
  addonHealth: Record<string, { ms: number; status: "ok" | "slow" | "down" }>;
  setAddonHealth: (rows: { name: string; ms: number; status: "ok" | "slow" | "down" }[]) => void;
  autoNext: boolean;
  setAutoNext: (v: boolean) => void;
  nextDelay: number;
  setNextDelay: (v: number) => void;
  skipSeconds: number;
  setSkipSeconds: (v: number) => void;
  autoFullscreen: boolean;
  setAutoFullscreen: (v: boolean) => void;
  textScale: number;
  setTextScale: (v: number) => void;
  closeToTray: boolean;
  setCloseToTray: (v: boolean) => void;
  openAtLogin: boolean;
  setOpenAtLogin: (v: boolean) => void;
  lastAddon: string;
  setLastAddon: (v: string) => void;
  hiddenRows: string[];
  hideRow: (id: string) => void;
  librarySort: "added" | "name" | "year" | "rating";
  setLibrarySort: (v: "added" | "name" | "year" | "rating") => void;
  layout: LayoutMode;
  setLayout: (v: LayoutMode) => void;
  posterScale: number;
  setPosterScale: (v: number) => void;
  hideSpoilers: boolean;
  setHideSpoilers: (v: boolean) => void;
  introSkip: number;
  setIntroSkip: (v: number) => void;
  subStyle: SubStyle;
  setSubStyle: (patch: Partial<SubStyle>) => void;
  showSubs: Record<string, string>;
  rememberSub: (showId: string, url: string) => void;
  downloads: DownloadItem[];
  addDownload: (item: DownloadItem) => void;
  trakt: { clientId: string; clientSecret: string; token: string } | null;
  setTrakt: (v: PieceState["trakt"]) => void;
  stremio: { email: string; authKey: string } | null;
  setStremio: (v: PieceState["stremio"]) => void;
  xperience: { manifestUrl: string } | null;
  setXperience: (v: PieceState["xperience"]) => void;
  setupDone: boolean;
  setSetupDone: (v: boolean) => void;
  plugins: { name: string; url: string; on: boolean }[];
  addPlugin: (row: { name: string; url: string }) => void;
  togglePlugin: (url: string) => void;
  removePlugin: (url: string) => void;
  watchers: Watcher[];
  watcherId: string | null;
  addWatcher: (name: string, avatar?: string) => void;
  copyWatcher: (id: string) => void;
  setWatcher: (id: string) => void;
  paintWatcher: (id: string, avatar: string) => void;
  renameWatcher: (id: string, name: string) => void;
  removeWatcher: (id: string) => void;
  addonOrder: string[];
  moveAddon: (name: string, dir: -1 | 1) => void;
  importStremio: (pull: { library: Title[]; progress: Progress[]; addons?: AddonInfo[] }, mode?: "replace" | "sync") => void;
  seanime: { url: string; token: string } | null;
  setSeanime: (v: PieceState["seanime"]) => void;
  anilistClient: { id: string; secret: string };
  setAnilistClient: (v: { id: string; secret: string }) => void;
  resetHome: () => void;
  rowOrder: string[];
  moveRow: (id: string, dir: -1 | 1) => void;
  tvFavs: string[];
  toggleTvFav: (id: string) => void;
  tvRecent: string[];
  touchChannel: (id: string) => void;
  sportFollows: string[];
  toggleSportFollow: (id: string) => void;
  peopleFollows: string[];
  togglePerson: (name: string) => void;
  reminders: Reminder[];
  addReminder: (item: Reminder) => void;
  removeReminder: (id: string) => void;
  extra: Extras;
  setExtra: (patch: Partial<Extras>) => void;
};

export const usePiece = create<PieceState>()(
  persist(
    (set, get) => ({
      ready: false,
      setReady: (ready) => set({ ready }),
      profile: null,
      setProfile: (profile) => set({ profile }),
      unlocked: true,
      setUnlocked: (unlocked) => set({ unlocked }),
      addons: [],
      addAddon: (a) =>
        set((s) => ({
          addons: [a, ...s.addons.filter((x) => x.manifestUrl !== a.manifestUrl)].slice(0, 48),
        })),
      removeAddon: (id) => set((s) => ({ addons: s.addons.filter((a) => a.manifestUrl !== id) })),
      library: [],
      toggleLibrary: (t) =>
        set((s) => {
          const has = s.library.some((x) => x.id === t.id && x.type === t.type);
          return {
            library: has ? s.library.filter((x) => !(x.id === t.id && x.type === t.type)) : [t, ...s.library],
          };
        }),
      inLibrary: (id) => get().library.some((x) => x.id === id),
      progress: [],
      saveProgress: (p) =>
        set((s) => {
          if (p.position < 1) return s;
          const prev = s.progress.find((x) => x.id === p.id && x.type === p.type);
          const duration = Number.isFinite(p.duration) && p.duration > 60 ? p.duration : prev?.duration || 0;
          const position = Number.isFinite(p.position) ? p.position : prev?.position || 0;
          const row = {
            ...prev,
            ...p,
            duration,
            position,
            season: p.season ?? prev?.season,
            episode: p.episode ?? prev?.episode,
            episodeTitle: p.episodeTitle || prev?.episodeTitle,
            poster: p.poster || prev?.poster,
            background: p.background || prev?.background,
            updatedAt: Date.now(),
          };
          const rest = s.progress.filter((x) => !(x.id === p.id && x.type === p.type));
          return { progress: [row, ...rest].slice(0, 40) };
        }),
      removeProgress: (id, type) => set((s) => ({ progress: s.progress.filter((row) => !(row.id === id && row.type === type)) })),
      dropFakeProgress: () =>
        set((s) => ({
          progress: s.progress.filter((row) => !(row.position === 30 && row.duration === 1000)),
        })),
      ratings: {},
      rate: (id, score) => set((s) => ({ ratings: { ...s.ratings, [id]: score } })),
      subLang: "en",
      setSubLang: (subLang) => set({ subLang }),
      subLangs: ["en", "es", "ar"],
      setSubLangs: (subLangs) => set({ subLangs, subLang: subLangs[0] }),
      preferSdh: false,
      setPreferSdh: (preferSdh) => set({ preferSdh }),
      addonTimeout: 12,
      setAddonTimeout: (addonTimeout) => set({ addonTimeout }),
      prefetch: true,
      setPrefetch: (prefetch) => set({ prefetch }),
      watchedMode: "show",
      setWatchedMode: (watchedMode) => set({ watchedMode }),
      titlesAsText: false,
      setTitlesAsText: (titlesAsText) => set({ titlesAsText }),
      familyNight: false,
      setFamilyNight: (familyNight) => set({ familyNight }),
      taste: {},
      marked: {},
      setTaste: (title, value) =>
        set((s) => ({
          taste: { ...s.taste, [title.id]: value },
          marked: { ...s.marked, [title.id]: title },
        })),
      scoutNote: "",
      setScoutNote: (scoutNote) => set({ scoutNote }),
      translateKey: "",
      setTranslateKey: (translateKey) => set({ translateKey: translateKey.trim() }),
      debrid: { ...emptyDebrid },
      setDebrid: (debrid) => set({ debrid }),
      addonHealth: {},
      setAddonHealth: (rows) =>
        set((s) => {
          const addonHealth = { ...s.addonHealth };
          for (const row of rows) addonHealth[row.name] = { ms: row.ms, status: row.status };
          return { addonHealth };
        }),
      autoNext: true,
      setAutoNext: (autoNext) => set({ autoNext }),
      nextDelay: 0,
      setNextDelay: (nextDelay) => set({ nextDelay: Math.max(0, Math.min(60, Math.round(nextDelay))) }),
      skipSeconds: 10,
      setSkipSeconds: (skipSeconds) => set({ skipSeconds: Math.max(5, Math.min(30, Math.round(skipSeconds / 5) * 5)) }),
      autoFullscreen: false,
      setAutoFullscreen: (autoFullscreen) => set({ autoFullscreen }),
      textScale: 100,
      setTextScale: (textScale) => set({ textScale: Math.max(90, Math.min(140, Math.round(textScale))) }),
      closeToTray: false,
      setCloseToTray: (closeToTray) => set({ closeToTray }),
      openAtLogin: false,
      setOpenAtLogin: (openAtLogin) => set({ openAtLogin }),
      lastAddon: "",
      setLastAddon: (lastAddon) => set({ lastAddon: lastAddon.slice(0, 80) }),
      hiddenRows: [],
      hideRow: (id) =>
        set((s) => ({
          hiddenRows: s.hiddenRows.includes(id) ? s.hiddenRows.filter((row) => row !== id) : [...s.hiddenRows, id].slice(0, 40),
        })),
      librarySort: "added",
      setLibrarySort: (librarySort) => set({ librarySort }),
      layout: "cinema",
      setLayout: (layout) => set({ layout }),
      posterScale: 100,
      setPosterScale: (posterScale) => set({ posterScale }),
      hideSpoilers: true,
      setHideSpoilers: (hideSpoilers) => set({ hideSpoilers }),
      introSkip: 85,
      setIntroSkip: (introSkip) => set({ introSkip }),
      subStyle: defaultSub,
      setSubStyle: (patch) => set((s) => ({ subStyle: { ...s.subStyle, ...patch } })),
      showSubs: {},
      rememberSub: (showId, url) => set((s) => ({ showSubs: { ...s.showSubs, [showId]: url } })),
      downloads: [],
      addDownload: (item) => set((s) => ({ downloads: [item, ...s.downloads.filter((d) => d.url !== item.url)].slice(0, 40) })),
      trakt: null,
      setTrakt: (trakt) => set({ trakt }),
      stremio: null,
      setStremio: (stremio) => {
        set({ stremio });
        if (typeof window === "undefined") return;
        try {
          if (stremio?.authKey) localStorage.setItem("pv:auth", JSON.stringify({ email: stremio.email, authKey: stremio.authKey }));
          else localStorage.removeItem("pv:auth");
        } catch {
          /* private mode */
        }
      },
      xperience: null,
      setXperience: (xperience) => set({ xperience }),
      setupDone: false,
      setSetupDone: (setupDone) => set({ setupDone }),
      plugins: [],
      addPlugin: (row) =>
        set((s) => {
          const url = row.url.trim().slice(0, 300);
          if (!url.startsWith("https://")) return s;
          const name = row.name.trim().slice(0, 80) || "Plugin";
          const rest = s.plugins.filter((item) => item.url !== url);
          return { plugins: [{ name, url, on: true }, ...rest].slice(0, 40) };
        }),
      togglePlugin: (url) => set((s) => ({ plugins: s.plugins.map((item) => (item.url === url ? { ...item, on: !item.on } : item)) })),
      removePlugin: (url) => set((s) => ({ plugins: s.plugins.filter((item) => item.url !== url) })),
      watchers: [],
      watcherId: null,
      addWatcher: (name, avatar) =>
        set((s) => {
          const row = { id: Math.random().toString(36).slice(2, 10), name: name.slice(0, 24) || "Profile", avatar, custom: Boolean(avatar) };
          return { watchers: [...s.watchers, row].slice(0, 5), watcherId: s.watcherId || row.id };
        }),
      copyWatcher: (id) =>
        set((s) => {
          const src = s.watchers.find((row) => row.id === id);
          if (!src || s.watchers.length >= 5) return s;
          const row = { id: Math.random().toString(36).slice(2, 10), name: `${src.name} 2`.slice(0, 24), avatar: src.avatar };
          return { watchers: [...s.watchers, row] };
        }),
      setWatcher: (watcherId) => set({ watcherId }),
      paintWatcher: (id, avatar) =>
        set((s) => ({
          watchers: s.watchers.map((row) => (row.id === id ? { ...row, avatar } : row)),
        })),
      renameWatcher: (id, name) =>
        set((s) => ({
          watchers: s.watchers.map((row) => (row.id === id ? { ...row, name: name.trim().slice(0, 24) || row.name } : row)),
        })),
      removeWatcher: (id) =>
        set((s) => {
          const watchers = s.watchers.filter((row) => row.id !== id);
          return { watchers, watcherId: s.watcherId === id ? watchers[0]?.id || null : s.watcherId };
        }),
      addonOrder: [],
      moveAddon: (name, dir) =>
        set((s) => {
          const names = s.addons.map((addon) => addon.name);
          const order = s.addonOrder.filter((row) => names.includes(row));
          for (const row of names) if (!order.includes(row)) order.push(row);
          const index = order.indexOf(name);
          const next = index + dir;
          if (index < 0 || next < 0 || next >= order.length) return {};
          const copy = [...order];
          const [row] = copy.splice(index, 1);
          copy.splice(next, 0, row);
          return { addonOrder: copy };
        }),
      importStremio: ({ library, progress, addons = [] }, mode = "sync") =>
        set((s) => {
          const keepLocal = mode !== "replace" && library.length === 0 && progress.length === 0;
          const real = progress.filter(isWatching);
          if (mode === "replace") {
            return { library: library.slice(0, 400), progress: real.slice(0, 40), addons: addons.slice(0, 40) };
          }
          const prog = keepLocal ? s.progress.filter(isWatching) : [...real];
          if (!keepLocal) {
            for (const item of s.progress.filter(isWatching)) {
              const index = prog.findIndex((row) => row.id === item.id && row.type === item.type);
              if (index < 0) prog.push(item);
              else if (item.updatedAt > prog[index].updatedAt) prog[index] = item;
            }
          }
          prog.sort((a, b) => b.updatedAt - a.updatedAt);
          const incoming = addons.slice(0, 40);
          if (!incoming.length) {
            return {
              library: keepLocal ? s.library : library.slice(0, 400),
              progress: prog.slice(0, 40),
              addons: s.addons,
            };
          }
          const nextAddons = [...s.addons];
          for (const row of incoming) {
            const index = nextAddons.findIndex((local) => sameAddon(local, row));
            if (index < 0) nextAddons.push(row);
            else nextAddons[index] = richerAddon(nextAddons[index], row);
          }
          return {
            library: keepLocal ? s.library : library.slice(0, 400),
            progress: prog.slice(0, 60),
            addons: nextAddons.slice(0, 48),
          };
        }),
      seanime: null,
      setSeanime: (seanime) => set({ seanime }),
      anilistClient: { id: "", secret: "" },
      setAnilistClient: (anilistClient) => set({ anilistClient }),
      resetHome: () => set({ layout: "cinema", posterScale: 100, rowOrder: [...defaultRows] }),
      rowOrder: [...defaultRows],
      moveRow: (id, dir) =>
        set((s) => {
          const order = [...(s.rowOrder.length ? s.rowOrder : defaultRows)];
          const index = order.indexOf(id);
          const next = index + dir;
          const current = order[index];
          const target = order[next];
          if (current === undefined || target === undefined) return {};
          order[index] = target;
          order[next] = current;
          return { rowOrder: order };
        }),
      tvFavs: [],
      toggleTvFav: (id) =>
        set((s) => ({ tvFavs: s.tvFavs.includes(id) ? s.tvFavs.filter((x) => x !== id) : [id, ...s.tvFavs].slice(0, 30) })),
      tvRecent: [],
      touchChannel: (id) => set((s) => ({ tvRecent: [id, ...s.tvRecent.filter((x) => x !== id)].slice(0, 12) })),
      sportFollows: [],
      toggleSportFollow: (id) =>
        set((s) => ({
          sportFollows: s.sportFollows.includes(id) ? s.sportFollows.filter((x) => x !== id) : [id, ...s.sportFollows].slice(0, 40),
        })),
      peopleFollows: [],
      togglePerson: (name) =>
        set((s) => ({
          peopleFollows: s.peopleFollows.includes(name) ? s.peopleFollows.filter((x) => x !== name) : [name, ...s.peopleFollows].slice(0, 40),
        })),
      reminders: [],
      addReminder: (item) =>
        set((s) => ({ reminders: [item, ...s.reminders.filter((row) => row.id !== item.id)].slice(0, 40) })),
      removeReminder: (id) => set((s) => ({ reminders: s.reminders.filter((row) => row.id !== id) })),
      extra: { ...defaultExtras },
      setExtra: (patch) =>
        set((s) => ({
          extra: {
            ...s.extra,
            ...patch,
            audioOffset: patch.audioOffset == null ? s.extra.audioOffset : Math.max(0, Math.min(1000, Math.round(patch.audioOffset))),
            fanartKey: patch.fanartKey == null ? s.extra.fanartKey : patch.fanartKey.trim().slice(0, 80),
            simklClient: patch.simklClient == null ? s.extra.simklClient : patch.simklClient.trim().slice(0, 80),
            simklToken: patch.simklToken == null ? s.extra.simklToken : patch.simklToken.trim().slice(0, 120),
            mdblistKey: patch.mdblistKey == null ? s.extra.mdblistKey : patch.mdblistKey.trim().slice(0, 80),
            discordAppId: patch.discordAppId == null ? s.extra.discordAppId : patch.discordAppId.replace(/\D/g, "").slice(0, 24),
            wyzieKey: patch.wyzieKey == null ? s.extra.wyzieKey : patch.wyzieKey.trim().slice(0, 80),
            customCss: patch.customCss == null ? s.extra.customCss : patch.customCss.replace(/<\/?style/gi, "").slice(0, 4000),
            watchedAt: patch.watchedAt == null ? s.extra.watchedAt : Math.max(80, Math.min(99, Math.round(patch.watchedAt))),
            clearkey: patch.clearkey == null ? s.extra.clearkey : patch.clearkey.trim().slice(0, 240),
            castHost: patch.castHost == null ? s.extra.castHost : patch.castHost.trim().slice(0, 80),
            mpvPath: patch.mpvPath == null ? s.extra.mpvPath : patch.mpvPath.trim().slice(0, 240),
            newznabUrl: patch.newznabUrl == null ? s.extra.newznabUrl : patch.newznabUrl.trim().slice(0, 180),
            newznabKey: patch.newznabKey == null ? s.extra.newznabKey : patch.newznabKey.trim().slice(0, 80),
            sabUrl: patch.sabUrl == null ? s.extra.sabUrl : patch.sabUrl.trim().slice(0, 180),
            sabKey: patch.sabKey == null ? s.extra.sabKey : patch.sabKey.trim().slice(0, 80),
            nzbUrl: patch.nzbUrl == null ? s.extra.nzbUrl : patch.nzbUrl.trim().slice(0, 180),
            nzbUser: patch.nzbUser == null ? s.extra.nzbUser : patch.nzbUser.trim().slice(0, 60),
            nzbPass: patch.nzbPass == null ? s.extra.nzbPass : patch.nzbPass.trim().slice(0, 80),
          },
        })),
    }),
    {
      name: "piece-view",
      version: 22,
      skipHydration: true,
      merge: (persisted, current) => {
        const saved = persisted && typeof persisted === "object" ? (persisted as Partial<PieceState>) : {};
        return { ...current, ...saved, extra: { ...defaultExtras, ...(saved.extra || {}) } };
      },
      migrate: (persisted, version) => {
        const state = persisted && typeof persisted === "object" ? (persisted as Record<string, unknown>) : {};
        if (version < 21) {
          try {
            localStorage.removeItem("pv:auth");
          } catch {
            /* private mode */
          }
          const profile = state.profile && typeof state.profile === "object" ? (state.profile as { name?: string; avatar?: string; discord?: string }) : null;
          return {
            ...state,
            stremio: null,
            trakt: null,
            xperience: null,
            addons: [],
            rowOrder: [...defaultRows],
            setupDone: false,
            profile: profile?.name ? { name: profile.name, avatar: profile.avatar, discord: profile.discord } : null,
            extra: { ...defaultExtras, theme: "blank" },
          };
        }
        if (version < 22) {
          try {
            localStorage.removeItem("pv:auth");
          } catch {
            /* private mode */
          }
          const extra = state.extra && typeof state.extra === "object" ? (state.extra as Partial<Extras>) : {};
          return {
            ...state,
            stremio: null,
            setupDone: false,
            extra: { ...defaultExtras, ...extra, theme: "blank" },
          };
        }
        return state;
      },
      partialize: (s) => ({
        profile: s.profile,
        addons: s.addons,
        library: s.library,
        progress: s.progress,
        ratings: s.ratings,
        subLang: s.subLang,
        subLangs: s.subLangs,
        preferSdh: s.preferSdh,
        addonTimeout: s.addonTimeout,
        prefetch: s.prefetch,
        watchedMode: s.watchedMode,
        titlesAsText: s.titlesAsText,
        familyNight: s.familyNight,
        taste: s.taste,
        marked: s.marked,
        scoutNote: s.scoutNote,
        translateKey: s.translateKey,
        debrid: s.debrid,
        autoNext: s.autoNext,
        nextDelay: s.nextDelay,
        skipSeconds: s.skipSeconds,
        autoFullscreen: s.autoFullscreen,
        textScale: s.textScale,
        closeToTray: s.closeToTray,
        openAtLogin: s.openAtLogin,
        lastAddon: s.lastAddon,
        hiddenRows: s.hiddenRows,
        librarySort: s.librarySort,
        layout: s.layout,
        posterScale: s.posterScale,
        hideSpoilers: s.hideSpoilers,
        introSkip: s.introSkip,
        subStyle: s.subStyle,
        showSubs: s.showSubs,
        downloads: s.downloads,
        trakt: s.trakt,
        stremio: s.stremio,
        xperience: s.xperience,
        setupDone: s.setupDone,
        plugins: s.plugins,
        watchers: s.watchers,
        watcherId: s.watcherId,
        addonOrder: s.addonOrder,
        seanime: s.seanime,
        anilistClient: s.anilistClient,
        rowOrder: s.rowOrder,
        tvFavs: s.tvFavs,
        tvRecent: s.tvRecent,
        sportFollows: s.sportFollows,
        peopleFollows: s.peopleFollows,
        reminders: s.reminders,
        extra: s.extra,
      }),
    },
  ),
);

let watchedRatio = 0.9;

export function isWatching(item: { position: number; duration: number }) {
  if (!(item.position > 8)) return false;
  if (!(item.duration > 60) || !Number.isFinite(item.duration)) return item.position > 20;
  const ratio = item.position / item.duration;
  return ratio > 0.008 && ratio < watchedRatio;
}

usePiece.subscribe((state) => {
  const next = (state.extra?.watchedAt || 90) / 100;
  watchedRatio = Math.max(0.8, Math.min(0.99, next));
});

function sameAddon(a: AddonInfo, b: AddonInfo) {
  const left = a.id?.trim().toLowerCase();
  const right = b.id?.trim().toLowerCase();
  if (left && right && left === right) return true;
  return Boolean(a.manifestUrl) && a.manifestUrl === b.manifestUrl;
}

function richerAddon(local: AddonInfo, incoming: AddonInfo): AddonInfo {
  const localQuery = local.manifestUrl.includes("?") ? local.manifestUrl.length : 0;
  const incomingQuery = incoming.manifestUrl.includes("?") ? incoming.manifestUrl.length : 0;
  if (localQuery > incomingQuery) return { ...incoming, ...local, name: incoming.name || local.name };
  return { ...local, ...incoming };
}

export function playAddons(addons: { name: string; base: string; resources?: string[] }[]) {
  return [...addons]
    .filter((addon) => addon.base.startsWith("https://"))
    .filter((addon) => {
      const resources = addon.resources || [];
      return !resources.length || resources.includes("stream");
    })
    .slice(0, 40)
    .map((addon) => ({ name: addon.name, base: addon.base }));
}

export function kindLabel(type: Kind) {
  if (type === "series") return "Series";
  if (type === "anime") return "Anime";
  return "Movie";
}

export function fileLike(url: string) {
  return /\.(mp4|mkv|webm|m4v)(\?|$)/i.test(url) && !url.includes(".m3u8");
}
