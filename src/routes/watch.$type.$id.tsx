import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Captions, ChevronLeft, Languages, Maximize2, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, Settings, SlidersHorizontal, Users, Volume2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Shell } from "@/components/shell";
import { desktop } from "@/lib/desktop";
import { answerClearKey, hlsClearKey, playlistPlan, streamBoost } from "@/lib/house";
import { ensureSubtitleFont, subtitleFonts } from "@/lib/fonts";
import { pickAudioIndex, stillWatchingDue } from "@/lib/kit";
import { anilistProgress, loadAddonBoards, loadAniSkip, loadSegments, loadStreams, loadSubtitles, loadWyzie, openSubtitle, probeMarkers, resolveDebrid, simklScrobble, traktScrobble, translateCues } from "@/lib/media.functions";
import { langHit, langName } from "@/lib/markers";
import { openBoardItem } from "@/lib/open-board";
import { paintVideo } from "@/lib/picture";
import { joinParty, leaveParty, onParty, partyCode, partyIsHost, sendParty } from "@/lib/party";
import { arabicFonts, playAddons, usePiece } from "@/lib/store";
import type { BoardItem, Episode, Kind, SubtitleHit } from "@/lib/types";

type PlayPayload = {
  url: string;
  type: Kind;
  id: string;
  name: string;
  poster?: string;
  background?: string;
  episodeId?: string;
  season?: number;
  episode?: number;
  episodeTitle?: string;
  videos?: Episode[];
  episodesTotal?: number;
  alts?: { url: string; infoHash?: string; headers?: Record<string, string> }[];
  headers?: Record<string, string>;
  intro?: { start: number; end: number };
  outro?: { start: number; end: number };
  chapters?: { start: number; title: string }[];
  infoHash?: string;
  fileIdx?: number;
  magnet?: boolean;
  sport?: boolean;
  live?: boolean;
  resume?: number;
};

type Cue = { start: number; end: number; text: string };

export const Route = createFileRoute("/watch/$type/$id")({
  component: WatchPage,
});

function WatchPage() {
  const { type, id } = Route.useParams();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const frames = useRef<Map<number, string>>(new Map());
  const thumbRef = useRef<HTMLCanvasElement>(null);
  const [payload, setPayload] = useState<PlayPayload | null>(null);
  const [subs, setSubs] = useState<SubtitleHit[]>([]);
  const [cues, setCues] = useState<Cue[]>([]);
  const [cues2, setCues2] = useState<Cue[]>([]);
  const [line, setLine] = useState("");
  const [line2, setLine2] = useState("");
  const [failNote, setFailNote] = useState("");
  const [panel, setPanel] = useState<"subs" | "style" | "picture" | "party" | "gear" | null>(null);
  const [fit, setFit] = useState<"fit" | "fill" | "full">("fit");
  const [mate, setMate] = useState<{ name: string; url: string } | null>(null);
  const [sportOpen, setSportOpen] = useState(false);
  const [sportList, setSportList] = useState<BoardItem[]>([]);
  const flipAt = useRef(0);
  const [soundMode, setSoundMode] = useState<"normal" | "dialogue" | "night">("normal");
  const [partyName, setPartyName] = useState("");
  const [partyInput, setPartyInput] = useState("");
  const [partyNote, setPartyNote] = useState("");
  const audioRef = useRef<{ filter: BiquadFilterNode; comp: DynamicsCompressorNode; gain: GainNode; delay: DelayNode; splitter: ChannelSplitterNode; merger: ChannelMergerNode; ctx: AudioContext; mode: number } | null>(null);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [stats, setStats] = useState("");
  const [sleepLeft, setSleepLeft] = useState(0);
  const [askStill, setAskStill] = useState(false);
  const [loopNote, setLoopNote] = useState("");
  const [recNote, setRecNote] = useState("");
  const loopRef = useRef({ a: 0, b: 0 });
  const recStop = useRef<(() => void) | null>(null);
  const sleepUntil = useRef(0);
  const pausedAt = useRef(0);
  const scrobbled = useRef("");
  const bytesAt = useRef({ t: 0, n: 0 });
  const [audios, setAudios] = useState<{ index: number; label: string }[]>([]);
  const [audioOn, setAudioOn] = useState(-1);
  const [subOn, setSubOn] = useState("");
  const [embeddedSubs, setEmbeddedSubs] = useState<{ index: number; label: string }[]>([]);
  const hlsRef = useRef<{ destroy: () => void; audioTrack: number; subtitleTrack: number; audioTracks?: { name?: string; lang?: string }[]; subtitleTracks?: { name?: string; lang?: string }[] } | null>(null);
  const scrubRef = useRef<{ time: number; x: number } | null>(null);
  const seekHold = useRef(false);
  const audioPicked = useRef(false);
  const embedOn = useRef(false);
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null);
  const [played, setPlayed] = useState(0);
  const [showSkip, setShowSkip] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const [nearEnd, setNearEnd] = useState(false);
  const [dismissNext, setDismissNext] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [paused, setPaused] = useState(true);
  const [filler, setFiller] = useState(false);
  const [now, setNow] = useState(0);
  const [total, setTotal] = useState(0);
  const hideTimer = useRef<number | null>(null);
  const saveProgress = usePiece((s) => s.saveProgress);
  const addons = usePiece((s) => s.addons);
  const autoNext = usePiece((s) => s.autoNext);
  const skipSeconds = usePiece((s) => s.skipSeconds);
  const [nextIn, setNextIn] = useState(0);
  const nextTimer = useRef<number | null>(null);
  const subLangs = usePiece((s) => s.subLangs);
  const style = usePiece((s) => s.subStyle);
  const setSubStyle = usePiece((s) => s.setSubStyle);
  const introSkip = usePiece((s) => s.introSkip);
  const rememberSub = usePiece((s) => s.rememberSub);
  const savedSub = usePiece((s) => s.showSubs[id]);
  const extra = usePiece((s) => s.extra);
  const setExtra = usePiece((s) => s.setExtra);
  const profile = usePiece((s) => s.profile);
  const trakt = usePiece((s) => s.trakt);
  const savedAt = useRef(0);
  const applyingRemote = useRef(false);
  const partyRestored = useRef(false);
  const [fontQuery, setFontQuery] = useState("");
  const [wall, setWall] = useState("");
  const profileName = usePiece((s) => s.profile?.name || "");

  function poke() {
    setChrome(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    const video = videoRef.current;
    if (video && !video.paused) {
      hideTimer.current = window.setTimeout(() => setChrome(false), 2800);
    }
  }

  useEffect(() => {
    ensureSubtitleFont(style.font);
  }, [style.font]);

  useEffect(() => {
    const paint = () => setWall(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    paint();
    const id = window.setInterval(paint, 15000);
    return () => {
      window.clearInterval(id);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, []);

  useEffect(() => {
    const raw = sessionStorage.getItem("pv:play");
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as PlayPayload;
      const same = parsed.id === id || decodeURIComponent(parsed.id) === decodeURIComponent(id);
      if (same) setPayload({ ...parsed, url: (parsed.url || "").trim() });
      else setPayload(null);
    } catch {
      setPayload(null);
    }
  }, [id]);

  useEffect(() => {
    if (!payload?.url || payload.chapters?.length) return;
    let cancel = false;
    void probeMarkers({ data: { url: payload.url } })
      .then((found) => {
        if (cancel || (!found.chapters.length && !found.intro)) return;
        setPayload((current) => {
          if (!current || current.url !== payload.url) return current;
          return {
            ...current,
            chapters: current.chapters?.length ? current.chapters : found.chapters,
            intro: current.intro || found.intro,
          };
        });
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [payload?.url, payload?.chapters?.length, payload?.intro]);

  useEffect(() => {
    if (!payload?.id.startsWith("tt")) return;
    const movie = payload.type === "movie" || payload.episode == null;
    let cancel = false;
    void loadSegments({
      data: { imdb: payload.id, season: payload.season, episode: payload.episode, movie },
    })
      .then((found) => {
        if (cancel || (!found.intro && !found.outro)) return;
        setPayload((current) => {
          if (!current || current.id !== payload.id) return current;
          return {
            ...current,
            intro: found.intro || current.intro,
            outro: found.outro || current.outro,
          };
        });
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [payload?.id, payload?.season, payload?.episode, payload?.type]);

  useEffect(() => {
    const bridge = desktop();
    const saved = usePiece.getState().extra;
    if (!payload || !bridge?.introSkip || !saved.jellyfinUrl || !saved.jellyfinToken) return;
    let cancel = false;
    void bridge.introSkip({
      url: saved.jellyfinUrl,
      token: saved.jellyfinToken,
      name: payload.name,
      season: payload.season,
      episode: payload.episode,
    }).then((found) => {
      if (cancel || (!found?.intro && !found?.outro)) return;
      setPayload((current) => {
        if (!current || current.id !== payload.id) return current;
        return {
          ...current,
          intro: current.intro || found.intro || undefined,
          outro: current.outro || found.outro || undefined,
        };
      });
    }).catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [payload?.id, payload?.season, payload?.episode, payload?.name]);

  useEffect(() => {
    if (!payload) return;
    if (payload.type === "movie" && payload.episode == null) return;
    let cancel = false;
    void loadAniSkip({ data: { name: payload.name, episode: payload.episode || 1 } })
      .then((found) => {
        if (cancel) return;
        if (found.filler) setFiller(true);
        if (!found.intro && !found.outro) return;
        setPayload((current) => {
          if (!current || current.id !== payload.id) return current;
          return {
            ...current,
            intro: current.intro || found.intro || undefined,
            outro: current.outro || found.outro || undefined,
          };
        });
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [payload?.id, payload?.episode, payload?.name, payload?.type]);

  useEffect(() => {
    const video = videoRef.current;
    const key = usePiece.getState().extra.clearkey;
    if (!video || !payload?.url || !key) return;
    void answerClearKey(video, key).catch(() => setFailNote("ClearKey is not available in this browser."));
  }, [payload?.url]);

  useEffect(() => {
    ensureSubtitleFont(style.font);
    ensureSubtitleFont(style.arabicFont);
  }, [style.font, style.arabicFont]);

  useEffect(() => {
    if (!payload) return;
    const video = videoRef.current;
    if (!video) return;
    let dead = false;
    let hls: { destroy: () => void; audioTrack: number; subtitleTrack: number; audioTracks?: { name?: string; lang?: string }[]; subtitleTracks?: { name?: string; lang?: string }[] } | null = null;
    const url = payload.url;
    const headers = payload.headers;
    let began = false;
    let placed = false;
    let opened = false;
    let resumeAt = 0;
    seekHold.current = false;
    audioPicked.current = false;
    const place = () => {
      if (!opened || placed || seekHold.current) return;
      if (!(resumeAt > 8)) {
        placed = true;
        return;
      }
      if (!Number.isFinite(video.duration) || video.duration < 1) return;
      const cap = Math.min(resumeAt, Math.max(0, video.duration - 3));
      if (cap > 1) video.currentTime = cap;
      placed = true;
    };
    const start = () => {
      if (began || dead) return;
      began = true;
      opened = true;
      const prior = usePiece.getState().progress.find((p) => p.id === payload.id && p.type === payload.type);
      const movie = payload.type === "movie" && payload.episode == null;
      const sameSpot = movie || ((prior?.episode || 0) === (payload.episode || 0) && (prior?.season || 0) === (payload.season || 0));
      const hinted = Number(payload.resume || 0);
      resumeAt = hinted > 8 ? hinted : prior && sameSpot && prior.position > 8 ? prior.position : 0;
      place();
      readNativeAudio(video);
      readEmbedded(video);
      void video.play().catch(() => undefined);
    };
    const origin = safeOrigin(url);
    const bag = headers && Object.keys(headers).length ? headers : origin ? { Referer: origin } : undefined;
    const ready = desktop()?.mediaHeaders?.([
      { url, headers: bag },
      ...(payload.alts || []).filter((item) => item.headers).map((item) => ({ url: item.url, headers: item.headers })),
    ]);
    void Promise.resolve(ready).finally(() => {
      if (dead) return;
      if (url.includes(".m3u8") && video.canPlayType("application/vnd.apple.mpegurl") === "") {
        void import("hls.js").then(({ default: Hls }) => {
          if (dead) return;
          if (Hls.isSupported()) {
            const instance = new Hls({
              ...hlsClearKey(usePiece.getState().extra.clearkey),
              xhrSetup: (xhr) => {
                const bag = headers || {};
                for (const [key, value] of Object.entries(bag)) {
                  try {
                    xhr.setRequestHeader(key, value);
                  } catch {
                    /* the browser refuses a few header names */
                  }
                }
              },
            });
            instance.loadSource(url);
            instance.attachMedia(video);
            const publishAudio = () => {
              const tracks = instance.audioTracks || [];
              setAudios(tracks.map((track, index) => ({ index, label: track.name || track.lang || `Audio ${index + 1}` })));
              if (typeof instance.audioTrack === "number" && instance.audioTrack >= 0) setAudioOn(instance.audioTrack);
            };
            const publishSubs = () => {
              const tracks = instance.subtitleTracks || [];
              if (!tracks.length) return;
              setEmbeddedSubs(tracks.map((track, index) => ({ index, label: track.name || track.lang || `Subtitles ${index + 1}` })));
            };
            instance.on(Hls.Events.MANIFEST_PARSED, () => {
              publishAudio();
              publishSubs();
              start();
            });
            instance.on(Hls.Events.AUDIO_TRACKS_UPDATED, publishAudio);
            instance.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, publishSubs);
            instance.on(Hls.Events.ERROR, (_event, data) => {
              if (data?.fatal) failOver();
            });
            hls = instance;
            hlsRef.current = instance;
          } else {
            video.src = url;
            start();
          }
        });
      } else {
        video.addEventListener("loadedmetadata", start, { once: true });
        video.addEventListener("loadedmetadata", place);
        video.addEventListener("error", () => {
          if (dead) return;
          if (payload.magnet && /\.mkv(\?|$)/i.test(url) && desktop()?.playExternal) {
            openInMpv("mpv");
            return;
          }
          failOver();
        }, { once: true });
        video.src = url;
        if (video.readyState >= 1) start();
      }
    });
    video.addEventListener("loadedmetadata", place);
    video.addEventListener("durationchange", place);
    return () => {
      dead = true;
      video.removeEventListener("loadedmetadata", place);
      video.removeEventListener("durationchange", place);
      video.removeEventListener("loadedmetadata", start);
      hls?.destroy();
      hlsRef.current = null;
      setAudios([]);
      setAudioOn(-1);
      setEmbeddedSubs([]);
    };
  }, [payload?.url]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const saved = JSON.parse(localStorage.getItem("pv:tune") || "{}") as { volume?: number; rate?: number };
      if (typeof saved.volume === "number") {
        const next = Math.min(2, Math.max(0, saved.volume));
        video.volume = next;
        setVolume(next);
      }
      if (typeof saved.rate === "number" && saved.rate >= 0.5 && saved.rate <= 3) {
        video.playbackRate = saved.rate;
        setRate(saved.rate);
      }
    } catch {
      /* ignore a bad saved setting */
    }
  }, [payload?.url]);

  useEffect(() => {
    if (!payload) return;
    const imdb = `${payload.episodeId || ""} ${payload.id}`.match(/tt\d{5,12}/)?.[0] || "";
    void Promise.all([
      loadSubtitles({
        data: {
          type: payload.type === "anime" ? "series" : payload.type,
          id: payload.episodeId || payload.id,
          addons: addons.filter((addon) => addon.base.startsWith("https://")).slice(0, 12).map((addon) => ({ name: addon.name, base: addon.base })),
        },
      }),
      imdb ? loadWyzie({ data: { id: imdb, key: usePiece.getState().extra.wyzieKey } }) : Promise.resolve([]),
    ])
      .then(([rows, wyzie]) => {
        const langs = usePiece.getState().subLangs;
        const prefer = usePiece.getState().preferSdh;
        const ranked = [...rows, ...wyzie].sort((a, b) => rankSub(b, langs, prefer) - rankSub(a, langs, prefer));
        setSubs(ranked);
        const chosen = ranked.find((r) => r.url === savedSub) || ranked.find((r) => langHit(r.lang, langs[0])) || ranked[0];
        if (chosen) void loadCues(chosen.url, 1);
        const second =
          ranked.find((r) => langHit(r.lang, langs[1]) && r.url !== chosen?.url) ||
          ranked.find((r) => langHit(r.lang, langs[2]) && r.url !== chosen?.url);
        if (second) void loadCues(second.url, 2);
      })
      .catch(() => setSubs([]));
  }, [payload, addons, subLangs, savedSub]);

  useEffect(() => {
    if (!payload) return;
    return onParty((msg) => {
      const video = videoRef.current;
      if (!video) return;
      if (msg.id !== payload.id) {
        setPartyNote(`They're watching ${msg.name || "another title"}. Open that title and press play. Links stay on each device.`);
        return;
      }
      const drift = Math.abs(video.currentTime - msg.time) > 2.5;
      const pauseMismatch = msg.paused !== video.paused;
      if (!drift && !pauseMismatch) return;
      applyingRemote.current = true;
      window.setTimeout(() => {
        applyingRemote.current = false;
      }, 1200);
      if (drift) video.currentTime = msg.time;
      if (msg.paused && !video.paused) video.pause();
      if (!msg.paused && video.paused) void video.play().catch(() => undefined);
    });
  }, [payload]);

  useEffect(() => {
    if (!payload) return;
    const id = window.setInterval(() => {
      if (!partyIsHost() || applyingRemote.current) return;
      const video = videoRef.current;
      if (!video || !partyCode()) return;
      sendParty({
        kind: "sync",
        id: payload.id,
        type: payload.type,
        name: payload.name,
        url: "",
        time: video.currentTime,
        paused: video.paused,
      });
    }, 2000);
    return () => window.clearInterval(id);
  }, [payload]);

  useEffect(() => {
    if (!payload || partyRestored.current) return;
    partyRestored.current = true;
    const saved = sessionStorage.getItem("pv:party");
    if (!saved || partyCode()) return;
    void joinParty(saved, profileName || "Guest").catch((err: unknown) => {
      setPartyNote(err instanceof Error ? err.message : "The watch room did not reconnect.");
    });
  }, [payload, profileName]);

  useEffect(() => {
    if (!payload) return;
    const channel = new BroadcastChannel("piece-view");
    channel.onmessage = (event) => {
      const video = videoRef.current;
      const msg = event.data as { cmd?: string; time?: number };
      if (!video || !msg?.cmd) return;
      if (msg.cmd === "toggle") {
        if (video.paused) void video.play();
        else video.pause();
      }
      if (msg.cmd === "seek" && typeof msg.time === "number") {
        seekHold.current = true;
        video.currentTime = msg.time;
      }
      if (msg.cmd === "skip") {
        seekHold.current = true;
        video.currentTime = payload.intro?.end || usePiece.getState().introSkip;
      }
    };
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video) return;
      channel.postMessage({
        kind: "state",
        name: payload.name,
        paused: video.paused,
        time: video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
      });
    }, 1000);
    return () => {
      window.clearInterval(id);
      channel.close();
    };
  }, [payload]);

  async function loadCues(url: string, slot: 1 | 2) {
    if (slot === 1) {
      rememberSub(id, url);
      setSubOn(url);
      embedOn.current = false;
      const hls = hlsRef.current;
      if (hls) hls.subtitleTrack = -1;
      const video = videoRef.current;
      if (video?.textTracks) {
        for (let i = 0; i < video.textTracks.length; i += 1) video.textTracks[i].mode = "disabled";
      }
    }
    try {
      let text = "";
      try {
        const opened = await openSubtitle({ data: { url, episode: payload?.episode, season: payload?.season } });
        text = opened.text;
      } catch {
        const res = await fetch(url);
        if (!res.ok) throw new Error("That subtitle file did not download.");
        text = await res.text();
      }
      const parsed = parseVtt(text);
      if (!parsed.length) {
        setFailNote("That subtitle file had no lines.");
        return;
      }
      if (slot === 1) setCues(parsed);
      else setCues2(parsed);
      setFailNote(slot === 1 ? `Subtitles on · ${parsed.length} lines` : "Second subtitle on.");
      setPanel(null);
    } catch (err) {
      setFailNote(err instanceof Error ? err.message : "That subtitle did not open.");
      if (slot === 1) setCues([]);
      else setCues2([]);
    }
  }

  function openInMpv(mode: "mpv" | "svp") {
    if (!payload) return;
    const saved = usePiece.getState().extra;
    const handoff = desktop()?.playExternal?.({
      url: payload.url,
      name: payload.name,
      position: videoRef.current?.currentTime || 0,
      mode,
      passthrough: saved.passthrough,
      dolby: saved.preferDv,
      smooth: mode === "svp" || saved.motion !== "off",
      mpvPath: saved.mpvPath,
    });
    void Promise.resolve(handoff).then((result) => setFailNote(result?.note || "MPV opens from the Windows app.")).catch(() => setFailNote("MPV opens from the Windows app. It is not bundled."));
  }

  function castNow() {
    if (!payload) return;
    const host = usePiece.getState().extra.castHost;
    if (!/^https?:/i.test(payload.url)) {
      setFailNote("Chromecast can only open an http link.");
      return;
    }
    if (desktop()?.castMedia && host) {
      void desktop()?.castMedia?.({ host, url: payload.url, name: payload.name, live: Boolean(payload.live) }).then((result) => setFailNote(result?.note || "")).catch(() => setFailNote("Could not reach that Chromecast."));
      return;
    }
    const remote = videoRef.current && "remote" in videoRef.current ? (videoRef.current as HTMLVideoElement & { remote?: { prompt?: () => Promise<void> } }).remote : undefined;
    if (remote?.prompt) {
      void remote.prompt().catch(() => setFailNote("Add the Chromecast address in Playback. Chrome can also cast when it sees the device."));
      return;
    }
    setFailNote(host ? "Cast runs in the Windows app." : "Add the Chromecast address in Playback.");
  }

  async function toggleRecord() {
    if (recStop.current) {
      recStop.current();
      return;
    }
    if (!payload?.url) return;
    const url = payload.url;
    const started = Date.now();
    let stop = false;
    recStop.current = () => {
      stop = true;
    };
    const tick = window.setInterval(() => {
      const sec = Math.round((Date.now() - started) / 1000);
      setRecNote(`Recording ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
    }, 1000);
    const finish = (blob: Blob, ext: string) => {
      window.clearInterval(tick);
      recStop.current = null;
      setRecNote(blob.size ? "Recording saved." : "Nothing was recorded.");
      if (!blob.size) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${payload.name.replace(/[<>:"/\\|?*]/g, "").slice(0, 80) || "recording"}.${ext}`;
      link.click();
    };
    try {
      if (/\.m3u8(\?|$)/i.test(url)) {
        const seen = new Set<string>();
        const chunks: ArrayBuffer[] = [];
        let page = url;
        let bytes = 0;
        let hops = 0;
        while (!stop && Date.now() - started < 3 * 60 * 60 * 1000 && bytes < 1_500_000_000) {
          const res = await fetch(page);
          if (!res.ok) break;
          const plan = playlistPlan(await res.text(), page);
          if (plan.master) {
            hops += 1;
            if (hops > 3) break;
            page = plan.master;
            continue;
          }
          for (const segment of plan.segments) {
            if (seen.has(segment) || stop) continue;
            seen.add(segment);
            const file = await fetch(segment);
            if (!file.ok) continue;
            const buf = await file.arrayBuffer();
            bytes += buf.byteLength;
            chunks.push(buf);
          }
          await new Promise((resolve) => window.setTimeout(resolve, 2000));
        }
        finish(new Blob(chunks, { type: "video/mp2t" }), "ts");
        return;
      }
      const video = videoRef.current as (HTMLVideoElement & { captureStream?: () => MediaStream }) | null;
      const capture = video?.captureStream?.();
      if (!capture || typeof MediaRecorder === "undefined") {
        window.clearInterval(tick);
        recStop.current = null;
        setRecNote("This picture cannot be recorded here.");
        return;
      }
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus") ? "video/webm;codecs=vp9,opus" : "video/webm";
      const recorder = new MediaRecorder(capture, { mimeType: mime });
      const parts: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) parts.push(event.data);
      };
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });
      recStop.current = () => {
        stop = true;
        if (recorder.state !== "inactive") recorder.stop();
      };
      recorder.start(1000);
      await new Promise<void>((resolve) => {
        const timer = window.setInterval(() => {
          if (stop || Date.now() - started > 3 * 60 * 60 * 1000) {
            window.clearInterval(timer);
            if (recorder.state !== "inactive") recorder.stop();
            resolve();
          }
        }, 500);
      });
      await stopped;
      finish(new Blob(parts, { type: "video/webm" }), "webm");
    } catch {
      window.clearInterval(tick);
      recStop.current = null;
      setRecNote("The recording stopped.");
    }
  }

  function applyRate(value: number) {
    const next = Math.min(3, Math.max(0.25, Math.round((Number.isFinite(value) ? value : 1) * 20) / 20));
    setRate(next);
    const video = videoRef.current;
    if (video) video.playbackRate = next;
    try {
      const prev = JSON.parse(localStorage.getItem("pv:tune") || "{}") as { volume?: number };
      localStorage.setItem("pv:tune", JSON.stringify({ ...prev, rate: next }));
    } catch {
      /* ignore */
    }
  }

  function applyAudio(index: number, user: boolean) {
    if (user) audioPicked.current = true;
    setAudioOn(index);
    const hls = hlsRef.current;
    if (hls?.audioTracks && index >= 0 && index < hls.audioTracks.length) {
      hls.audioTrack = index;
      return;
    }
    const list = (videoRef.current as (HTMLVideoElement & { audioTracks?: { length: number; [n: number]: { enabled: boolean } } }) | null)?.audioTracks;
    if (!list || index < 0 || index >= list.length) return;
    for (let i = 0; i < list.length; i += 1) list[i].enabled = i === index;
  }

  function readNativeAudio(video: HTMLVideoElement) {
    const list = (video as HTMLVideoElement & { audioTracks?: { length: number; [n: number]: { label?: string; language?: string; enabled?: boolean } } }).audioTracks;
    if (!list || list.length < 1) return;
    const rows = Array.from({ length: list.length }, (_, index) => ({ index, label: list[index]?.label || list[index]?.language || `Audio ${index + 1}` }));
    setAudios(rows);
    const on = rows.findIndex((_, index) => list[index]?.enabled !== false);
    if (on >= 0) setAudioOn(on);
  }

  function readEmbedded(video: HTMLVideoElement) {
    const list = video.textTracks;
    if (!list?.length) return;
    const rows: { index: number; label: string }[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const track = list[i];
      if (!track || track.kind === "metadata") continue;
      rows.push({ index: i, label: track.label || track.language || `Subtitles ${i + 1}` });
    }
    if (rows.length) setEmbeddedSubs(rows);
  }

  function pickEmbedded(index: number) {
    const video = videoRef.current;
    const hls = hlsRef.current;
    embedOn.current = true;
    setSubOn(`embed:${index}`);
    setCues([]);
    if (hls && index >= 0) hls.subtitleTrack = index;
    if (!video?.textTracks) return;
    for (let i = 0; i < video.textTracks.length; i += 1) {
      const track = video.textTracks[i];
      if (!track) continue;
      track.mode = i === index ? "hidden" : "disabled";
      if (i === index) {
        track.oncuechange = () => {
          const active = track.activeCues;
          const text = active?.length ? Array.from(active).map((cue) => ("text" in cue ? String(cue.text) : "")).filter(Boolean).join("\n") : "";
          setLine(text);
        };
      }
    }
    setFailNote("Subtitles on.");
    setPanel(null);
  }

  function subsOff() {
    embedOn.current = false;
    setCues([]);
    setCues2([]);
    setLine("");
    setLine2("");
    setSubOn("");
    const hls = hlsRef.current;
    if (hls) hls.subtitleTrack = -1;
    const video = videoRef.current;
    if (video?.textTracks) {
      for (let i = 0; i < video.textTracks.length; i += 1) {
        const track = video.textTracks[i];
        if (track) track.mode = "disabled";
      }
    }
    setPanel(null);
  }

  async function translateNow() {
    const key = usePiece.getState().translateKey;
    if (!key) {
      setFailNote("Add your translation key in Playback settings.");
      return;
    }
    const to = langName(usePiece.getState().subLangs[1] || "en");
    const chunks: Cue[][] = [];
    for (let i = 0; i < Math.min(cues.length, 120); i += 20) chunks.push(cues.slice(i, i + 20));
    const translated: Cue[] = [];
    for (const chunk of chunks) {
      const vtt = chunk.map((cue) => `${stampBack(cue.start)} --> ${stampBack(cue.end)}\n${cue.text}`).join("\n\n");
      const result = await translateCues({ data: { vtt: `WEBVTT\n\n${vtt}`, to, key } });
      if (!result.ok) {
        setFailNote(result.error);
        return;
      }
      translated.push(...parseVtt(result.text));
    }
    setCues2(translated);
    setFailNote(translated.length ? "Translation is on the second line." : "Translation came back empty.");
  }

  function persist(force = false) {
    if (usePiece.getState().extra.privateView) return;
    const video = videoRef.current;
    if (!video || !payload) return;
    if (!force && Date.now() - savedAt.current < 4000) return;
    savedAt.current = Date.now();
    saveProgress({
      id: payload.id,
      type: payload.type,
      name: payload.name,
      poster: payload.poster,
      background: payload.background,
      position: video.currentTime,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      season: payload.season,
      episode: payload.episode,
      episodeTitle: payload.episodeTitle,
      episodeId: payload.episodeId,
      episodesTotal: payload.episodesTotal,
      episodesAfter: episodesAfter(payload),
      streamUrl: payload.url,
      updatedAt: Date.now(),
    });
  }

  useEffect(() => {
    return () => {
      persist(true);
    };
    // Save the second you were on when leaving the player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload?.url]);

  useLayoutEffect(() => {
    if (!payload) return;
    const raw = (payload.url || "").trim();
    const direct = /^(https?:|blob:|file:)/i.test(raw) ? raw : raw.startsWith("//") ? `https:${raw}` : "";
    if (direct) {
      if (direct !== payload.url) setPayload({ ...payload, url: direct });
      return;
    }
    const alt = (payload.alts || []).find((item) => /^(https?:|blob:)/i.test(item.url || "") || (item.url || "").startsWith("//"));
    if (alt?.url) {
      const next = alt.url.startsWith("//") ? `https:${alt.url}` : alt.url;
      setPayload({ ...payload, url: next, headers: alt.headers, alts: (payload.alts || []).filter((item) => item !== alt) });
      return;
    }
    const hash = `${payload.infoHash || ""} ${raw}`.match(/([a-f0-9]{32,40})/i)?.[1] || "";
    if (hash.length >= 32) {
      setPayload({ ...payload, url: `http://127.0.0.1:11470/${hash}/${payload.fileIdx || 0}` });
      return;
    }
    try {
      sessionStorage.setItem("pv:open-sources", "1");
    } catch {
      /* ignore */
    }
    void navigate({ to: "/title/$type/$id", params: { type: type as Kind, id } });
  }, [payload, id, type, navigate]);

  function tick() {
    const video = videoRef.current;
    if (!video || !payload) return;
    const t = video.currentTime - style.delay;
    if (!embedOn.current) {
      const cue = cues.find((c) => t >= c.start && t <= c.end);
      setLine(cue?.text || "");
    }
    const second = cues2.find((c) => t >= c.start && t <= c.end);
    setLine2(second?.text || "");
    setPlayed(video.duration ? (video.currentTime / video.duration) * 100 : 0);
    setNow(video.currentTime || 0);
    setTotal(Number.isFinite(video.duration) ? video.duration : 0);
    const marker = payload.intro;
    const episodePlay = payload.type !== "movie" || payload.episode != null;
    const skipEnd = marker ? marker.end : episodePlay ? Math.max(introSkip, 85) : introSkip;
    const skipStart = marker ? marker.start : 2;
    setShowSkip(skipEnd > skipStart + 1 && video.currentTime >= skipStart && video.currentTime < skipEnd);
    if (payload.outro) setShowCredits(video.currentTime >= payload.outro.start && video.currentTime < payload.outro.end);
    else setShowCredits(false);
    const loop = loopRef.current;
    if (loop.b > loop.a + 0.4 && video.currentTime >= loop.b) video.currentTime = loop.a;
    if (sleepUntil.current && Date.now() >= sleepUntil.current) {
      sleepUntil.current = 0;
      setSleepLeft(0);
      video.pause();
    } else if (sleepUntil.current) setSleepLeft(Math.ceil((sleepUntil.current - Date.now()) / 1000));
    setNearEnd(Boolean(video.duration) && video.duration - video.currentTime < 90);
    persist(false);
    captureFrame(video);
    const ratio = video.duration ? video.currentTime / video.duration : 0;
    const mark = `${payload.id}:${payload.episode || 0}`;
    if (ratio > 0.85 && scrobbled.current !== mark) {
      scrobbled.current = mark;
      const state = usePiece.getState();
      const mediaId = /^anilist:\d+$/.test(payload.id) ? payload.id.slice(8) : /^\d{1,12}$/.test(payload.id) ? payload.id : "";
      if (state.profile?.anilistToken && payload.type === "anime" && mediaId) {
        void anilistProgress({ data: { token: state.profile.anilistToken, mediaId, progress: payload.episode || 1 } });
      }
      if (state.extra.simklClient && state.extra.simklToken && payload.id.startsWith("tt")) {
        void simklScrobble({
          data: {
            client: state.extra.simklClient,
            token: state.extra.simklToken,
            imdb: payload.id,
            type: payload.type === "movie" ? "movie" : "episode",
            progress: Math.round(ratio * 100),
          },
        });
      }
    }
  }

  function queueNext() {
    if (nextTimer.current) window.clearInterval(nextTimer.current);
    if (!autoNext) return;
    const delay = usePiece.getState().nextDelay;
    if (delay <= 0) {
      void nextEpisode();
      return;
    }
    const started = Date.now();
    setNextIn(delay);
    nextTimer.current = window.setInterval(() => {
      const left = delay - Math.round((Date.now() - started) / 1000);
      if (left <= 0) {
        if (nextTimer.current) window.clearInterval(nextTimer.current);
        nextTimer.current = null;
        setNextIn(0);
        void nextEpisode();
      } else setNextIn(left);
    }, 250);
  }

  async function nextEpisode() {
    if (!payload?.videos?.length || payload.episode == null) return;
    const idx = payload.videos.findIndex((v) => v.season === payload.season && v.episode === payload.episode);
    const next = payload.videos[idx + 1];
    if (!next) return;
    try {
      const pack = await loadStreams({
        data: {
          type: payload.type === "movie" ? "movie" : "series",
          id: next.id,
          timeout: usePiece.getState().addonTimeout,
          prefer: usePiece.getState().extra.preferQuality,
          boost: streamBoost(usePiece.getState().extra),
          addons: playAddons(usePiece.getState().addons),
        },
      });
      const hit = pack.streams.find((row) => row.url.startsWith("http"));
      if (hit) {
        const nextPayload: PlayPayload = {
          ...payload,
          url: hit.url,
          episodeId: next.id,
          season: next.season,
          episode: next.episode,
          episodeTitle: next.title,
          intro: hit.intro,
          chapters: hit.chapters,
          headers: hit.headers,
          alts: pack.streams.filter((item) => item.url.startsWith("http") && item.url !== hit.url).slice(0, 8).map((item) => ({ url: item.url, infoHash: item.infoHash, headers: item.headers })),
        };
        sessionStorage.setItem("pv:play", JSON.stringify(nextPayload));
        setPayload(nextPayload);
        setCues([]);
        setCues2([]);
        setLine("");
        setLine2("");
        return;
      }
    } catch {
      /* title page can pick a source */
    }
    sessionStorage.setItem("pv:pending-episode", next.id);
    void navigate({ to: "/title/$type/$id", params: { type: payload.type, id: payload.id } });
  }

  function pushParty() {
    const video = videoRef.current;
    if (!payload || !video || applyingRemote.current || !partyCode()) return;
    sendParty({
      kind: "sync",
      id: payload.id,
      type: payload.type,
      name: payload.name,
      url: "",
      time: video.currentTime,
      paused: video.paused,
    });
  }

  function seekTo(seconds: number) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(seconds)) return;
    seekHold.current = true;
    const end = Number.isFinite(video.duration) && video.duration > 1 ? Math.max(0, video.duration - 0.25) : seconds;
    video.currentTime = Math.max(0, Math.min(end, seconds));
    pushParty();
  }

  function skipIntro() {
    const video = videoRef.current;
    if (!video || !payload) return;
    const marker = payload.intro;
    let target = marker && marker.end > marker.start ? marker.end : introSkip;
    if (video.duration && target > video.duration * 2 && target > 1000) target = target / 1000;
    if (video.duration && target >= video.duration - 1) target = Math.min(introSkip > 8 ? introSkip : 85, Math.max(10, video.duration * 0.12));
    seekTo(target);
    setShowSkip(false);
  }

  function skipCredits() {
    const video = videoRef.current;
    if (!video || !payload?.outro) return;
    seekTo(payload.outro.end);
    setShowCredits(false);
  }

  async function failOver() {
    const next = payload?.alts?.[0];
    if (!payload || !next?.url) {
      const local = Boolean(payload?.url.includes("127.0.0.1:11470"));
      setFailNote(local ? "Stremio is not serving that magnet. Add a debrid key in Settings and paste it again." : "That source failed, and there isn’t another one ready.");
      return;
    }
    const rest = payload.alts?.slice(1) || [];
    setFailNote("That source failed. Playing the next one.");
    let url = next.url;
    const keys = usePiece.getState().debrid;
    const service = keys.rd ? "rd" : keys.ad ? "ad" : keys.pm ? "pm" : keys.tb ? "tb" : "";
    const direct = /\.(mp4|mkv|webm|m3u8)(\?|$)/i.test(url);
    if (service && keys[service] && (!direct || next.infoHash)) {
      try {
        const unlocked = await resolveDebrid({ data: { url, infoHash: next.infoHash, service, token: keys[service] } });
        if (unlocked.url) url = unlocked.url;
      } catch {
        /* try the link as the addon returned it */
      }
    }
    setPayload({ ...payload, url, headers: next.headers, alts: rest });
  }

  function skipBy(delta: number) {
    const video = videoRef.current;
    if (!video) return;
    seekTo(video.currentTime + delta);
  }

  function tune(mode: "normal" | "dialogue" | "night") {
    const node = ensureAudio();
    if (!node) return;
    setSoundMode(mode);
    void node.ctx.resume();
    if (mode === "dialogue") {
      node.filter.gain.value = 7;
      node.comp.threshold.value = -18;
      node.comp.ratio.value = 2;
      node.mode = 1.05;
    } else if (mode === "night") {
      node.filter.gain.value = 3;
      node.comp.threshold.value = -28;
      node.comp.ratio.value = 8;
      node.mode = 0.65;
    } else {
      node.filter.gain.value = 0;
      node.comp.threshold.value = 0;
      node.comp.ratio.value = 1;
      node.mode = 1;
    }
    wireMix(node);
  }

  function ensureAudio() {
    const video = videoRef.current;
    if (!video) return null;
    if (!audioRef.current) {
      const ctx = new AudioContext();
      const source = ctx.createMediaElementSource(video);
      const filter = ctx.createBiquadFilter();
      filter.type = "peaking";
      filter.frequency.value = 2800;
      filter.Q.value = 0.8;
      const comp = ctx.createDynamicsCompressor();
      const delay = ctx.createDelay(1);
      const gain = ctx.createGain();
      const splitter = ctx.createChannelSplitter(2);
      const merger = ctx.createChannelMerger(2);
      source.connect(filter);
      filter.connect(comp);
      comp.connect(delay);
      delay.connect(gain);
      gain.connect(ctx.destination);
      audioRef.current = { filter, comp, gain, delay, splitter, merger, ctx, mode: 1 };
      video.volume = 1;
    }
    return audioRef.current;
  }

  function wireMix(node = audioRef.current, level = volume) {
    if (!node) return;
    const mix = usePiece.getState().extra;
    node.delay.delayTime.value = Math.max(0, Math.min(1, mix.audioOffset / 1000));
    node.gain.gain.value = Math.max(0, Math.min(2, level)) * node.mode;
    try {
      node.gain.disconnect();
      node.splitter.disconnect();
      node.merger.disconnect();
    } catch {
      /* a fresh graph has nothing extra connected */
    }
    if (mix.mono) {
      node.gain.connect(node.splitter);
      node.splitter.connect(node.merger, 0, 0);
      node.splitter.connect(node.merger, 1, 0);
      node.splitter.connect(node.merger, 0, 1);
      node.splitter.connect(node.merger, 1, 1);
      node.merger.connect(node.ctx.destination);
    } else node.gain.connect(node.ctx.destination);
  }

  function setLevel(next: number) {
    const level = Math.max(0, Math.min(2, next));
    setVolume(level);
    const mix = usePiece.getState().extra;
    const video = videoRef.current;
    if (level > 1 || mix.mono || mix.audioOffset > 0 || audioRef.current) {
      const node = ensureAudio();
      wireMix(node, level);
      if (video) video.volume = 1;
    } else if (video) video.volume = level;
    try {
      const prev = JSON.parse(localStorage.getItem("pv:tune") || "{}") as { rate?: number };
      localStorage.setItem("pv:tune", JSON.stringify({ ...prev, volume: level }));
    } catch {
      /* ignore */
    }
  }

  function captureFrame(video: HTMLVideoElement) {
    if (video.readyState < 2 || video.videoWidth < 2) return;
    const bucket = Math.floor(video.currentTime / 8) * 8;
    if (frames.current.has(bucket)) return;
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    try {
      ctx.drawImage(video, 0, 0, 320, 180);
      const url = canvas.toDataURL("image/jpeg", 0.62);
      if (url.length < 64) return;
      frames.current.set(bucket, url);
      if (frames.current.size > 70) {
        const first = frames.current.keys().next().value;
        if (first != null) frames.current.delete(first);
      }
    } catch {
      /* the stream does not allow a still */
    }
  }

  function frameAt(time: number) {
    let best = "";
    let gap = 999;
    for (const [stamp, url] of frames.current) {
      const next = Math.abs(stamp - time);
      if (next < gap) {
        gap = next;
        best = url;
      }
    }
    return gap < 40 ? best : "";
  }

  function paintThumb() {
    const preview = previewRef.current;
    const canvas = thumbRef.current;
    if (!preview || !canvas || preview.videoWidth < 2) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(preview, 0, 0, canvas.width, canvas.height);
  }

  function onScrub(clientX: number, bar: HTMLElement) {
    const video = videoRef.current;
    if (!video?.duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const time = ratio * video.duration;
    const next = { time, x: ratio * 100 };
    scrubRef.current = next;
    setHover(next);
    const preview = previewRef.current;
    if (preview && payload && !payload.url.includes(".m3u8") && preview.readyState >= 1) {
      const stamp = Math.round(time);
      if (Math.abs(preview.currentTime - stamp) > 1.2) preview.currentTime = stamp;
    }
  }

  function flipPlay() {
    const now = performance.now();
    if (now - flipAt.current < 280) return;
    flipAt.current = now;
    const video = videoRef.current;
    if (!video) return;
    const pausing = !video.paused;
    if (pausing) video.pause();
    else void video.play();
    document.querySelectorAll<HTMLVideoElement>("[data-mate]").forEach((other) => {
      if (pausing) other.pause();
      else void other.play();
    });
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      const video = videoRef.current;
      if (!video || !payload) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        skipBy(-usePiece.getState().skipSeconds);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        skipBy(usePiece.getState().skipSeconds);
      } else if (/^[0-9]$/.test(event.key) && Number.isFinite(video.duration)) {
        event.preventDefault();
        seekTo((Number(event.key) / 10) * video.duration);
        pushParty();
      } else if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        flipPlay();
      } else if (event.key === "f") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void video.requestFullscreen?.();
      } else if (event.key === "Escape" && !document.fullscreenElement) {
        void navigate({ to: "/title/$type/$id", params: { type: type as Kind, id } });
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [payload, navigate, type, id]);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || extra.sharpen === "off" || extra.batterySaver) return;
    return paintVideo(video, canvas, extra.sharpen === "hq" ? 1.35 : extra.sharpen === "anime" ? 1 : extra.sharpen === "fast" ? 0.35 : 0.65);
  }, [extra.sharpen, extra.batterySaver, payload?.url]);

  useEffect(() => {
    if (!extra.showStats) {
      setStats("");
      return;
    }
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video) return;
      const quality = video.getVideoPlaybackQuality?.();
      const dropped = quality?.droppedVideoFrames ?? 0;
      const decoded = (video as HTMLVideoElement & { webkitVideoDecodedByteCount?: number }).webkitVideoDecodedByteCount || 0;
      const now = performance.now();
      let rate = "";
      if (decoded && bytesAt.current.n && now > bytesAt.current.t) {
        const kbps = ((decoded - bytesAt.current.n) * 8) / (now - bytesAt.current.t);
        if (kbps > 1) rate = ` · ${Math.round(kbps)} kbps`;
      }
      if (decoded) bytesAt.current = { t: now, n: decoded };
      setStats(`${video.videoWidth || "—"}×${video.videoHeight || "—"} · ${dropped} dropped${rate}`);
    }, 1000);
    return () => window.clearInterval(id);
  }, [extra.showStats, payload?.url]);

  useEffect(() => {
    if (!audioRef.current && !extra.mono && extra.audioOffset <= 0) return;
    wireMix();
  }, [extra.mono, extra.audioOffset, volume]);

  useEffect(() => {
    if (audioPicked.current && !extra.preferAd && !extra.hideCommentary) return;
    const labels = audios.map((row) => row.label);
    const index = pickAudioIndex(labels, extra.preferAd, extra.hideCommentary);
    if (index >= 0) applyAudio(index, false);
  }, [audios, extra.preferAd, extra.hideCommentary]);

  useEffect(() => {
    const appId = extra.discordAppId;
    if (!appId || !payload) return;
    void desktop()?.presence?.({
      appId,
      title: payload.name,
      state: payload.episode ? `S${payload.season} E${payload.episode}` : payload.live ? "Live" : "Watching",
      paused: false,
      started: Math.floor(Date.now() / 1000),
    });
    return () => {
      void desktop()?.presence?.({ appId, clear: true });
    };
  }, [extra.discordAppId, payload?.id, payload?.name, payload?.season, payload?.episode]);

  useEffect(() => {
    let raf = 0;
    let held = false;
    let seekAt = 0;
    const loop = () => {
      const pad = navigator.getGamepads?.() ? Array.from(navigator.getGamepads()).find(Boolean) : null;
      const video = videoRef.current;
      if (pad && video) {
        const pressed = Boolean(pad.buttons[0]?.pressed);
        if (pressed && !held) {
          if (video.paused) void video.play();
          else video.pause();
        }
        held = pressed;
        const now = performance.now();
        if (now - seekAt > 350) {
          if (pad.buttons[15]?.pressed || (pad.axes[0] || 0) > 0.75) {
            skipBy(usePiece.getState().skipSeconds);
            seekAt = now;
          } else if (pad.buttons[14]?.pressed || (pad.axes[0] || 0) < -0.75) {
            skipBy(-usePiece.getState().skipSeconds);
            seekAt = now;
          }
        }
      }
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [payload?.url]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || !pausedAt.current) return;
      const live = Boolean(payload?.live || payload?.sport || video.duration === Infinity);
      if (stillWatchingDue(Date.now() - pausedAt.current, live)) setAskStill(true);
    }, 15000);
    return () => window.clearInterval(id);
  }, [payload?.live, payload?.sport]);

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    const url = payload?.url || "";
    if (!url.startsWith("http") || url.includes(".m3u8")) {
      preview.removeAttribute("src");
      return;
    }
    if (preview.getAttribute("src") !== url) {
      preview.src = url;
    }
  }, [payload?.url]);

  const arabic = /[\u0600-\u06FF]/.test(line);
  const pictureOn = extra.sharpen !== "off" && !extra.batterySaver;
  const subLook = extra.highContrast
    ? { ...style, color: "#ffffff", background: "#000000", thickness: Math.max(style.thickness || 3, 6), outline: true }
    : style;

  return (
    <Shell>
      <main className="bg-black">
        {!payload ? (
          <div className="px-4 pt-16 text-sm text-muted">
            <p>Pick a source on the title page first.</p>
            <Link to="/title/$type/$id" params={{ type: type as Kind, id }} className="mt-3 inline-block text-fg">Back to title</Link>
          </div>
        ) : !/^(https?|blob|file):/i.test(payload.url) ? (
          <div className="px-4 pt-16 text-sm text-muted">
            <p>That source has no playable link. Go back and open Sources.</p>
            <Link to="/title/$type/$id" params={{ type: type as Kind, id }} className="mt-3 inline-block text-fg">Back to title</Link>
          </div>
        ) : (
          <div>
            <div
              className="pv-player fixed inset-0 z-40 bg-black"
              onMouseMove={poke}
              onClick={(event) => {
                const target = event.target as HTMLElement;
                if (target.closest("button, a, input, label, [data-controls]")) return;
                flipPlay();
              }}
            >
            <div className={mate ? "grid h-full grid-cols-2" : "relative h-full"}>
              <canvas ref={canvasRef} className={pictureOn ? "pointer-events-none absolute inset-0 z-[1] h-full w-full" : "hidden"} style={{ objectFit: fit === "fit" ? "contain" : "cover", filter: pictureFilter(extra) }} />
              <video ref={videoRef} playsInline className={`h-full w-full bg-black ${pictureOn ? "opacity-0" : ""}`} style={{ objectFit: fit === "fit" ? "contain" : "cover", filter: pictureFilter(extra) }} onClick={(event) => { event.stopPropagation(); flipPlay(); }} onPlay={() => { pausedAt.current = 0; setAskStill(false); setPaused(false); poke(); pushParty(); if ((usePiece.getState().autoFullscreen || fit === "full") && !document.fullscreenElement) void videoRef.current?.parentElement?.requestFullscreen?.(); }} onPause={() => {
                pausedAt.current = Date.now();
                setPaused(true);
                setChrome(true);
                persist(true);
                const video = videoRef.current;
                if (trakt?.token && video?.duration && payload.id.startsWith("tt")) {
                  void traktScrobble({
                    data: {
                      clientId: trakt.clientId,
                      token: trakt.token,
                      imdb: payload.id,
                      progress: (video.currentTime / video.duration) * 100,
                      type: payload.type,
                    },
                  });
                }
                pushParty();
              }} onError={failOver} onTimeUpdate={tick} onEnded={() => { persist(true); queueNext(); }} />
              {extra.nightDim || extra.eye === "dim" ? <div className="pointer-events-none absolute inset-0 z-[2] bg-black/40" /> : null}
              {extra.eye === "grain" ? <div className="pointer-events-none absolute inset-0 z-[2] opacity-30" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.35) 0.6px, transparent 0.6px)", backgroundSize: "3px 3px" }} /> : null}
              {extra.clockOn ? <ClockPill /> : null}
              {filler ? <p className="pointer-events-none absolute top-16 left-4 z-30 rounded bg-amber-500 px-2 py-1 text-[11px] font-semibold text-black">Filler</p> : null}
              {stats ? <p className="pointer-events-none absolute top-14 left-4 z-30 rounded bg-black/70 px-2 py-1 text-[11px] text-white">{stats}</p> : null}
              {sleepLeft > 0 ? <p className="pointer-events-none absolute top-14 right-4 z-30 rounded bg-black/70 px-2 py-1 text-[11px] text-white">Sleep {sleepLeft}s</p> : null}
              {askStill ? (
                <div className="absolute inset-0 z-40 grid place-items-center bg-black/70">
                  <div className="rounded-xl bg-zinc-900 px-5 py-4 text-white">
                    <p className="text-base font-semibold">Still watching?</p>
                    <button type="button" className="mt-3 h-10 rounded-md bg-white px-4 text-sm font-semibold text-black" onClick={() => { pausedAt.current = 0; setAskStill(false); void videoRef.current?.play(); }}>Keep watching</button>
                  </div>
                </div>
              ) : null}
              {nextIn > 0 ? (
                <div className="absolute right-4 bottom-28 z-30 flex items-center gap-3 rounded-lg bg-black/80 px-3 py-2 text-sm text-white">
                  Next episode in {nextIn}s
                  <button type="button" className="text-zinc-300" onClick={() => { if (nextTimer.current) window.clearInterval(nextTimer.current); nextTimer.current = null; setNextIn(0); }}>Cancel</button>
                </div>
              ) : null}
              {mate ? <MateVideo name={mate.name} url={mate.url} onClose={() => setMate(null)} /> : null}
            </div>
              {line2 ? (
                <p className="pointer-events-none absolute inset-x-6 text-center" style={{ bottom: `${style.position + 8}%`, fontSize: `${style.size / 110}rem`, color: "#f5d76e", fontFamily: `"${style.font}", "Segoe UI", sans-serif`, textShadow: "0 0 4px #000" }}>
                  {line2}
                </p>
              ) : null}
              {line ? (
                <p className="pointer-events-none absolute inset-x-6 text-center" style={{ bottom: `${chrome ? Math.min(46, subLook.position + 12) : subLook.position}%`, fontSize: `${subLook.size / 90}rem`, color: subLook.color, fontFamily: `"${arabic ? subLook.arabicFont : subLook.font}", "Segoe UI", sans-serif`, opacity: subLook.brightness / 100, textShadow: subLook.outline ? `0 0 ${subLook.thickness || 3}px #000, 0 0 ${(subLook.thickness || 3) + 1}px #000` : "none", background: subLook.background === "none" ? "transparent" : subLook.background, padding: subLook.background === "none" ? undefined : "0.15rem 0.4rem" }}>
                  {line}
                </p>
              ) : null}
              <button type="button" aria-label="Back" onClick={() => navigate({ to: "/title/$type/$id", params: { type: type as Kind, id } })} className={`absolute top-3 left-3 z-30 grid h-10 w-10 place-items-center text-white ${chrome || panel ? "opacity-100" : "opacity-0"}`}>
                <ChevronLeft size={28} />
              </button>
              <div className={`absolute top-3 right-4 z-30 text-sm tabular-nums text-white ${chrome || panel ? "opacity-100" : "opacity-0"}`}>
                {wall}
              </div>
              {failNote ? <p className="absolute top-4 left-1/2 z-30 max-w-md -translate-x-1/2 rounded-lg bg-black/80 px-3 py-2 text-sm text-white">{failNote}</p> : null}
              {sportOpen ? (
                <div className="absolute top-14 right-4 z-40 max-h-[70vh] w-80 overflow-y-auto rounded-xl border border-white/10 bg-black/95 p-3 text-white">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">Second game</p>
                    <button type="button" onClick={() => setSportOpen(false)} className="text-xs text-zinc-400">Close</button>
                  </div>
                  <div className="mt-2 grid gap-1">
                    {sportList.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="truncate rounded-md px-2 py-2 text-left text-sm hover:bg-white/10"
                        onClick={() => {
                          void openBoardItem(item).then((next) => {
                            if (next.url.startsWith("http")) {
                              setMate({ name: item.name, url: next.url });
                              setSportOpen(false);
                            }
                          }).catch(() => undefined);
                        }}
                      >
                        {item.name}
                      </button>
                    ))}
                    {!sportList.length ? <p className="px-2 py-2 text-xs text-zinc-400">No sports addon streams yet.</p> : null}
                  </div>
                </div>
              ) : null}
              {showSkip ? <button type="button" onClick={skipIntro} className="absolute right-6 bottom-24 z-40 h-11 rounded-md bg-white px-5 text-sm font-semibold text-black shadow-lg">Skip intro</button> : null}
              {showCredits ? <button type="button" onClick={skipCredits} className="absolute right-6 bottom-28 z-30 h-11 rounded-md bg-white/90 px-5 text-sm font-semibold text-black">Skip credits</button> : null}
              {nearEnd && !dismissNext && payload.episode != null ? (
                <div className="absolute right-4 bottom-28 z-30 w-[22rem] max-w-[calc(100%-2rem)] rounded-xl bg-black/85 p-3 text-white shadow-2xl">
                  <p className="text-[11px] font-semibold tracking-wide text-white/80">NEXT EPISODE</p>
                  <p className="mt-1 text-base font-semibold">{payload.videos?.find((video) => video.season === payload.season && video.episode === (payload.episode || 0) + 1)?.title || `Episode ${(payload.episode || 0) + 1}`}</p>
                  <p className="text-xs text-zinc-400">S{payload.season} E{(payload.episode || 0) + 1}</p>
                  <div className="mt-3 flex items-center gap-3">
                    <button type="button" onClick={() => setDismissNext(true)} className="text-sm text-white">Not now</button>
                    <button type="button" onClick={() => void nextEpisode()} className="h-10 rounded-md bg-white px-4 text-sm font-semibold text-black">Play next</button>
                  </div>
                </div>
              ) : null}
              <div data-controls className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/90 to-transparent px-4 pt-8 pb-4 transition-opacity md:px-6 ${chrome || panel ? "opacity-100" : "pointer-events-none opacity-0"}`}>
                <div className="mb-1 flex items-center justify-between text-xs tabular-nums text-white/90">
                  <span>{clock(hover?.time ?? now)}</span>
                  <span>{total ? `${clock(Math.max(0, total - (hover?.time ?? now)), true)} · ends ${new Date(Date.now() + Math.max(0, total - now) * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""}</span>
                </div>
                <div
                  className="group relative h-4 cursor-pointer"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); onScrub(e.clientX, e.currentTarget); }}
                  onPointerMove={(e) => onScrub(e.clientX, e.currentTarget)}
                  onPointerLeave={() => setHover(null)}
                  onPointerUp={(e) => {
                    const stamp = scrubRef.current;
                    if (stamp) seekTo(stamp.time);
                    scrubRef.current = null;
                    setHover(null);
                    e.currentTarget.releasePointerCapture?.(e.pointerId);
                  }}
                >
                  <div className={hover ? "pointer-events-none absolute bottom-6 z-30 flex -translate-x-1/2 items-end gap-1" : "pointer-events-none absolute h-px w-px overflow-hidden opacity-0"} style={hover ? { left: `${hover.x}%` } : undefined}>
                    <span className="w-24 overflow-hidden rounded-md bg-zinc-900 opacity-80 shadow-2xl">
                      {hover && frameAt(Math.max(0, hover.time - 12)) ? <img src={frameAt(Math.max(0, hover.time - 12))} alt="" className="h-14 w-full object-cover" /> : <span className="grid h-14 place-items-center text-[11px] text-white">{hover ? clock(Math.max(0, hover.time - 12)) : ""}</span>}
                    </span>
                    <span className="w-44 overflow-hidden rounded-md bg-black shadow-2xl">
                      <video ref={previewRef} muted playsInline preload="auto" className="h-24 w-44 bg-black object-cover" onSeeked={paintThumb} />
                      {hover ? <span className="block bg-black/80 py-1 text-center text-xs text-white">{clock(hover.time)}</span> : null}
                    </span>
                    <span className="w-24 overflow-hidden rounded-md bg-zinc-900 opacity-80 shadow-2xl">
                      {hover && frameAt(hover.time + 12) ? <img src={frameAt(hover.time + 12)} alt="" className="h-14 w-full object-cover" /> : <span className="grid h-14 place-items-center text-[11px] text-white">{hover ? clock(hover.time + 12) : ""}</span>}
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-[3px] rounded-full bg-white/30">
                    <div className="absolute inset-y-0 left-0 rounded-full bg-[#a050f8]" style={{ width: `${played}%` }} />
                    <span className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-[#a050f8]" style={{ left: `calc(${played}% - 6px)` }} />
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                  <div className="flex items-center">
                  <button type="button" aria-label={paused ? "Play" : "Pause"} onClick={() => { const v = videoRef.current; if (!v) return; if (v.paused) void v.play(); else v.pause(); }} className="grid h-10 w-10 place-items-center text-white">
                    {paused ? <Play size={22} fill="currentColor" /> : <Pause size={22} fill="currentColor" />}
                  </button>
                  <button type="button" aria-label={`Back ${skipSeconds} seconds`} onClick={() => skipBy(-skipSeconds)} className="grid h-10 w-10 place-items-center text-white">
                    <RotateCcw size={18} />
                  </button>
                  <button type="button" aria-label={`Forward ${skipSeconds} seconds`} onClick={() => skipBy(skipSeconds)} className="grid h-10 w-10 place-items-center text-white">
                    <RotateCw size={18} />
                  </button>
                  <button type="button" aria-label="Skip intro" title="Skip intro" onClick={skipIntro} className="h-10 px-2 text-xs font-semibold text-white">
                    Skip
                  </button>
                  <label className="hidden items-center gap-1 text-white sm:flex">
                    <Volume2 size={16} />
                    <input
                      aria-label="Volume"
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={volume}
                      onChange={(event) => setLevel(Number(event.target.value))}
                      className="w-16 accent-[#a050f8]"
                    />
                  </label>
                  </div>
                  <span className="min-w-0 truncate text-center text-sm font-medium text-white">{payload.name}</span>
                  <div className="flex items-center">
                  <button type="button" aria-label="Subtitles" onClick={() => setPanel(panel === "subs" ? null : "subs")} className="grid h-10 w-10 place-items-center text-white">
                    <Captions size={18} />
                  </button>
                  <button type="button" aria-label="Audio language" onClick={() => setPanel(panel === "subs" ? null : "subs")} className="grid h-10 w-10 place-items-center text-white">
                    <Languages size={18} />
                  </button>
                  <button type="button" aria-label="Watch party" title="Watch party" onClick={() => setPanel(panel === "party" ? null : "party")} className={`grid h-10 w-10 place-items-center ${partyCode() ? "text-[#a050f8]" : "text-white"}`}>
                    <Users size={18} />
                  </button>
                  {payload.sport ? (
                    <button
                      type="button"
                      aria-label="Second game"
                      title="Watch a second game"
                      onClick={() => {
                        setSportOpen(true);
                        if (sportList.length) return;
                        const addons = usePiece.getState().addons.map((addon) => ({ name: addon.name, base: addon.base }));
                        void loadAddonBoards({ data: { addons } })
                          .then((boards) => setSportList(boards.flatMap((board) => board.items).slice(0, 24)))
                          .catch(() => setSportList([]));
                      }}
                      className={`h-10 px-2 text-xs font-semibold ${mate ? "text-[#a050f8]" : "text-white"}`}
                    >
                      2-up
                    </button>
                  ) : null}
                  <button type="button" aria-label="Picture and sound" onClick={() => setPanel(panel === "picture" ? null : "picture")} className="grid h-10 w-10 place-items-center text-white">
                    <SlidersHorizontal size={18} />
                  </button>
                  <button type="button" aria-label="Playback speed" onClick={() => setPanel(panel === "gear" ? null : "gear")} className="h-10 min-w-10 px-1 text-sm font-semibold text-white">
                    {rate}×
                  </button>
                  <button type="button" aria-label="Picture in picture" onClick={() => {
                    const video = videoRef.current;
                    if (!video) return;
                    if (document.pictureInPictureElement) void document.exitPictureInPicture();
                    else void video.requestPictureInPicture?.();
                  }} className="hidden h-10 w-10 place-items-center text-white sm:grid">
                    <PictureInPicture2 size={18} />
                  </button>
                  <button type="button" aria-label="Picture size" title="Fit, fill, or full screen" onClick={() => setFit((value) => {
                    const next = value === "fit" ? "fill" : value === "fill" ? "full" : "fit";
                    const node = videoRef.current?.parentElement;
                    if (next === "full") void node?.requestFullscreen?.();
                    else if (document.fullscreenElement) void document.exitFullscreen();
                    return next;
                  })} className="h-10 min-w-10 px-1 text-xs font-semibold text-white">
                    {fit === "fit" ? "Fit" : fit === "fill" ? "Fill" : "Full"}
                  </button>
                  <button
                    type="button"
                    aria-label="Fullscreen"
                    onClick={() => {
                      const node = videoRef.current?.parentElement;
                      if (!node) return;
                      if (document.fullscreenElement) void document.exitFullscreen();
                      else void node.requestFullscreen?.();
                    }}
                    className="grid h-10 w-10 place-items-center text-white"
                  >
                    <Maximize2 size={18} />
                  </button>
                  <button type="button" aria-label="Settings" onClick={() => setPanel(panel === "style" ? null : "style")} className="grid h-10 w-10 place-items-center text-white">
                    <Settings size={18} />
                  </button>
                  </div>
                </div>
                {payload.chapters?.length ? (
                  <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
                    {payload.chapters.map((chapter) => (
                      <button key={`${chapter.start}-${chapter.title}`} type="button" onClick={() => seekTo(chapter.start)} className="h-8 shrink-0 rounded-md bg-white/15 px-3 text-xs text-white">
                        {chapter.title}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
            {panel === "subs" ? (
              <div className="fixed inset-x-4 bottom-36 z-50 max-h-80 overflow-auto rounded-xl border border-white/10 bg-black/95 p-3 md:inset-x-auto md:right-6 md:w-80">
                <p className="px-1 text-xs font-semibold tracking-wide text-[#a050f8]">AUDIO</p>
                {audios.length ? (
                  <div className="mt-2 flex flex-col">
                    {audios.map((track) => (
                      <button key={track.index} type="button" onClick={() => applyAudio(track.index, true)} className={`border-t border-white/10 py-2 text-left text-sm ${audioOn === track.index ? "text-[#a050f8]" : "text-white"}`}>
                        {audioOn === track.index ? "● " : ""}{track.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-zinc-400">This file has one audio track, or the browser cannot list them yet. If the stream is HLS, the languages show up once the playlist loads.</p>
                )}
                <p className="mt-3 px-1 text-xs font-semibold tracking-wide text-[#a050f8]">SUBTITLES</p>
                <button type="button" onClick={subsOff} className={`mt-2 w-full rounded-md px-3 py-2 text-left text-sm ${subOn ? "bg-white/10 text-white" : "bg-white text-black"}`}>Off</button>
                <label className="mt-2 block cursor-pointer rounded-md bg-white/10 px-3 py-2 text-sm text-white">
                  Import SRT, VTT, or ASS
                  <input
                    type="file"
                    accept=".srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file) return;
                      void file.text().then((text) => {
                        const parsed = cuesFromFile(file.name, text);
                        if (!parsed.length) {
                          setFailNote("That subtitle file had no lines.");
                          return;
                        }
                        setCues(parsed);
                        embedOn.current = false;
                        setSubOn("file");
                        setFailNote(`Subtitles on · ${parsed.length} lines`);
                        setPanel(null);
                      });
                    }}
                  />
                </label>
                <ul className="mt-2">
                  {embeddedSubs.map((track) => (
                    <li key={`embed-${track.index}`}>
                      <button type="button" onClick={() => pickEmbedded(track.index)} className={`w-full border-t border-white/10 px-2 py-3 text-left text-sm ${subOn === `embed:${track.index}` ? "text-[#a050f8]" : "text-white"}`}>
                        {subOn === `embed:${track.index}` ? "● " : ""}In the file · {track.label}
                      </button>
                    </li>
                  ))}
                  {subs.length ? subs.map((sub) => (
                    <li key={sub.url}>
                      <span className="flex gap-2">
                        <button type="button" onClick={() => void loadCues(sub.url, 1)} className={`flex-1 border-t border-white/10 px-2 py-3 text-left text-sm ${subOn === sub.url ? "text-[#a050f8]" : "text-white"}`}>{subOn === sub.url ? "● " : ""}{sub.label}</button>
                        <button type="button" onClick={() => void loadCues(sub.url, 2)} className="border-t border-white/10 px-3 text-xs text-zinc-400">2</button>
                      </span>
                    </li>
                  )) : embeddedSubs.length ? null : <li className="px-1 py-2 text-sm text-zinc-400">No addon subtitles for this title. Import a file, or pick a language above.</li>}
                </ul>
              </div>
            ) : null}
            {panel === "style" ? (
              <div className="fixed inset-x-4 bottom-36 z-50 grid max-h-72 gap-3 overflow-auto rounded-xl border border-white/10 bg-black/95 p-4 text-sm text-zinc-300 md:inset-x-auto md:right-6 md:w-96 md:grid-cols-2">
                <label>Size {style.size}% <input className="mt-1 w-full" type="range" min={80} max={180} value={style.size} onChange={(e) => setSubStyle({ size: Number(e.target.value) })} /></label>
                <label>Position {style.position}% <input className="mt-1 w-full" type="range" min={4} max={40} value={style.position} onChange={(e) => setSubStyle({ position: Number(e.target.value) })} /></label>
                <label>Brightness {style.brightness}% <input className="mt-1 w-full" type="range" min={40} max={100} value={style.brightness} onChange={(e) => setSubStyle({ brightness: Number(e.target.value) })} /></label>
                <label>Delay {style.delay}s <input className="mt-1 w-full" type="range" min={-5} max={5} step={0.5} value={style.delay} onChange={(e) => setSubStyle({ delay: Number(e.target.value) })} /></label>
                <div className="flex gap-2">
                  <button type="button" className="h-9 flex-1 rounded-md bg-white/10" onClick={() => setSubStyle({ delay: Math.round((style.delay - 0.5) * 10) / 10 })}>−0.5s</button>
                  <button type="button" className="h-9 flex-1 rounded-md bg-white/10" onClick={() => setSubStyle({ delay: 0 })}>Reset</button>
                  <button type="button" className="h-9 flex-1 rounded-md bg-white/10" onClick={() => setSubStyle({ delay: Math.round((style.delay + 0.5) * 10) / 10 })}>+0.5s</button>
                </div>
                <div className="flex items-center gap-2">
                  Colour
                  {["#f4f4f5", "#f5d76e", "#7ec8ff"].map((color) => (
                    <button key={color} type="button" aria-label={color} onClick={() => setSubStyle({ color })} className="h-7 w-7 rounded-full border border-line" style={{ background: color }} />
                  ))}
                </div>
                <button type="button" onClick={() => setSubStyle({ outline: !style.outline })} className="text-left">Outline {style.outline ? "on" : "off"}</button>
                <label>Outline thickness {style.thickness || 3}<input className="mt-1 w-full" type="range" min={1} max={8} value={style.thickness || 3} onChange={(e) => setSubStyle({ thickness: Number(e.target.value), outline: true })} /></label>
                <button type="button" onClick={() => setSubStyle({ background: style.background === "none" ? "#000000aa" : "none" })} className="text-left">Background {style.background === "none" ? "none" : "dark"}</button>
                <label className="md:col-span-2">
                  Font · {subtitleFonts.length} open faces. Import a .ttf or .otf you downloaded if you want another one.
                  <input value={fontQuery} onChange={(event) => setFontQuery(event.target.value)} placeholder="Search fonts" className="mt-1 h-9 w-full rounded border border-white/15 bg-black px-2 text-white" />
                  <select
                    value={style.font}
                    onChange={(event) => {
                      setSubStyle({ font: event.target.value });
                      ensureSubtitleFont(event.target.value);
                    }}
                    className="mt-1 w-full bg-transparent text-white"
                  >
                    {subtitleFonts
                      .filter((font) => font.toLowerCase().includes(fontQuery.trim().toLowerCase()))
                      .map((font) => (
                        <option key={font}>{font}</option>
                      ))}
                  </select>
                </label>
                <label className="md:col-span-2 cursor-pointer">
                  Import a font file
                  <input
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    className="mt-1 block w-full text-xs"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file) return;
                      void file.arrayBuffer().then(async (buffer) => {
                        const face = new FontFace("Piece Import", buffer);
                        await face.load();
                        document.fonts.add(face);
                        setSubStyle({ font: "Piece Import" });
                      }).catch(() => setFailNote("That font file could not be used."));
                    }}
                  />
                </label>
                <label>
                  Arabic font
                  <select value={style.arabicFont} onChange={(e) => setSubStyle({ arabicFont: e.target.value })} className="mt-1 w-full bg-transparent text-fg">
                    {arabicFonts.map((font) => <option key={font}>{font}</option>)}
                  </select>
                </label>
              </div>
            ) : null}
            {panel === "gear" ? (
              <div className="fixed inset-x-4 bottom-36 z-50 rounded-xl border border-white/10 bg-black/95 p-4 text-sm text-white md:inset-x-auto md:right-6 md:w-72">
                <p className="text-xs font-semibold tracking-wide text-[#a050f8]">PLAYBACK</p>
                <label className="mt-2 block text-xs text-zinc-300">
                  Speed {rate}×
                  <input
                    className="mt-1 w-full"
                    type="range"
                    min={0.25}
                    max={3}
                    step={0.05}
                    value={rate}
                    onChange={(event) => applyRate(Number(event.target.value))}
                  />
                </label>
                <label className="mt-2 flex items-center justify-between text-xs text-zinc-300">
                  Custom
                  <input
                    className="h-9 w-24 rounded-md border border-white/15 bg-black px-2 text-white"
                    type="number"
                    min={0.25}
                    max={3}
                    step={0.05}
                    value={rate}
                    onChange={(event) => applyRate(Number(event.target.value))}
                  />
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[0.75, 1, 1.25, 1.5, 2].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => applyRate(value)}
                      className={`h-9 rounded-full px-3 ${rate === value ? "bg-white text-black" : "bg-white/10"}`}
                    >
                      {value}×
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setPanel("style")} className="mt-3 h-10 w-full rounded-md bg-white/10 px-3 text-left">Subtitle style · {subtitleFonts.length} fonts</button>
                <button type="button" onClick={() => setPanel("party")} className="mt-2 h-10 w-full rounded-md bg-white/10 text-left px-3">Watch party</button>
              </div>
            ) : null}
            {panel === "picture" ? (
              <div className="fixed inset-x-4 bottom-36 z-50 rounded-xl border border-white/10 bg-black/95 p-4 text-sm text-white md:inset-x-auto md:right-6 md:w-80">
                <p className="text-xs font-semibold tracking-wide text-[#a050f8]">PICTURE</p>
                <p className="mt-2 text-xs text-zinc-400">Fit shows the whole frame. Fill crops the bars. Full screen fills the monitor.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(["fit", "fill", "full"] as const).map((value) => (
                    <button key={value} type="button" onClick={() => { setFit(value); if (value === "full") void videoRef.current?.requestFullscreen?.(); }} className={`h-9 rounded-full px-3 capitalize ${fit === value ? "bg-white text-black" : "bg-white/10"}`}>
                      {value === "full" ? "Full screen" : value}
                    </button>
                  ))}
                </div>
                <p className="mt-4 text-xs font-semibold tracking-wide text-[#a050f8]">SOUND</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(["normal", "dialogue", "night"] as const).map((mode) => (
                    <button key={mode} type="button" onClick={() => tune(mode)} className={`h-9 rounded-full px-3 capitalize ${soundMode === mode ? "bg-white text-black" : "bg-white/10"}`}>
                      {mode === "dialogue" ? "Dialogue boost" : mode === "night" ? "Night mode" : "Normal"}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-zinc-500">
                  {soundMode === "dialogue" ? "Raises voices and softens loud peaks." : soundMode === "night" ? "Keeps loud moments down." : "Leaves the stream as it arrives."}
                </p>
                <p className="mt-3 text-xs text-zinc-500">Subtitle sync is under Style. A second subtitle is the 2 button in Subtitles. Audio delay is separate and only slows the sound.</p>
                <p className="mt-4 text-xs font-semibold tracking-wide text-[#a050f8]">SHARPEN</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(["off", "fast", "sharp", "anime", "hq"] as const).map((mode) => (
                    <button key={mode} type="button" onClick={() => setExtra({ sharpen: mode })} className={`h-9 rounded-full px-3 capitalize ${extra.sharpen === mode ? "bg-white text-black" : "bg-white/10"}`}>{mode === "hq" ? "HQ" : mode === "anime" ? "Anime" : mode === "fast" ? "Fast" : mode === "sharp" ? "Sharp" : "Off"}</button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-zinc-500">Fast, Sharp, Anime, and HQ are live shaders. Anime darkens lines. None of them encode a new 4K file. Off is the default.</p>
                <label className="mt-2 flex items-center justify-between text-xs"><span>Battery mode skips the shader</span><input type="checkbox" checked={extra.batterySaver} onChange={(event) => setExtra({ batterySaver: event.target.checked })} /></label>
                <label className="mt-2 flex items-center justify-between text-xs"><span>Night dim</span><input type="checkbox" checked={extra.nightDim} onChange={(event) => setExtra({ nightDim: event.target.checked })} /></label>
                <label className="mt-2 flex items-center justify-between text-xs"><span>Mono</span><input type="checkbox" checked={extra.mono} onChange={(event) => setExtra({ mono: event.target.checked })} /></label>
                <label className="mt-2 flex items-center justify-between text-xs"><span>High-contrast subtitles</span><input type="checkbox" checked={extra.highContrast} onChange={(event) => setExtra({ highContrast: event.target.checked })} /></label>
                <label className="mt-2 flex items-center justify-between text-xs"><span>Prefer audio description</span><input type="checkbox" checked={extra.preferAd} onChange={(event) => setExtra({ preferAd: event.target.checked })} /></label>
                <label className="mt-2 flex items-center justify-between text-xs"><span>Hide commentary</span><input type="checkbox" checked={extra.hideCommentary} onChange={(event) => setExtra({ hideCommentary: event.target.checked })} /></label>
                <label className="mt-2 flex items-center justify-between text-xs"><span>Stats</span><input type="checkbox" checked={extra.showStats} onChange={(event) => setExtra({ showStats: event.target.checked })} /></label>
                <label className="mt-2 block text-xs">Audio delay {extra.audioOffset} ms<input className="mt-1 w-full" type="range" min={0} max={1000} step={50} value={extra.audioOffset} onChange={(event) => setExtra({ audioOffset: Number(event.target.value) })} /></label>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[15, 30, 60].map((minutes) => (
                    <button key={minutes} type="button" className="h-9 rounded-full bg-white/10 px-3" onClick={() => { sleepUntil.current = Date.now() + minutes * 60 * 1000; setSleepLeft(minutes * 60); }}>Sleep {minutes}m</button>
                  ))}
                  <button type="button" className="h-9 rounded-full bg-white/10 px-3" onClick={() => { sleepUntil.current = 0; setSleepLeft(0); }}>Stop sleep</button>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="h-9 rounded-full bg-white/10 px-3" onClick={() => { const video = videoRef.current; if (!video) return; loopRef.current.a = video.currentTime; setLoopNote(`A ${Math.round(video.currentTime)}s`); }}>Set A</button>
                  <button type="button" className="h-9 rounded-full bg-white/10 px-3" onClick={() => { const video = videoRef.current; if (!video) return; loopRef.current.b = video.currentTime; setLoopNote(`Loop ${Math.round(loopRef.current.a)}–${Math.round(video.currentTime)}s`); }}>Set B</button>
                  <button type="button" className="h-9 rounded-full bg-white/10 px-3" onClick={() => { loopRef.current = { a: 0, b: 0 }; setLoopNote(""); }}>Clear loop</button>
                </div>
                {loopNote ? <p className="mt-1 text-xs text-zinc-400">{loopNote}</p> : null}
                <button type="button" className="mt-3 h-10 w-full rounded-md bg-white/10 text-left px-3" onClick={() => {
                  void desktop()?.saveStream?.({ url: payload.url, name: payload.name }).then((result) => setFailNote(result?.note || "")).catch(() => {
                    const link = document.createElement("a");
                    link.href = payload.url;
                    link.download = payload.name;
                    link.target = "_blank";
                    link.rel = "noreferrer";
                    link.click();
                  });
                }}>Save this video</button>
                <button type="button" className="mt-2 h-10 w-full rounded-md bg-white/10 text-left px-3" onClick={() => openInMpv(extra.motion === "svp" ? "svp" : "mpv")}>Play in MPV{extra.motion === "svp" ? " with SVP" : extra.passthrough ? " · passthrough" : ""}</button>
                <button type="button" className="mt-2 h-10 w-full rounded-md bg-white/10 text-left px-3" onClick={() => openInMpv("svp")}>Open in SVP’s MPV</button>
                <button type="button" className="mt-2 h-10 w-full rounded-md bg-white/10 text-left px-3" onClick={castNow}>Cast</button>
                <button type="button" className="mt-2 h-10 w-full rounded-md bg-white/10 text-left px-3" onClick={() => void toggleRecord()}>{recNote.startsWith("Recording") ? "Stop recording" : "Record"}</button>
                {recNote ? <p className="mt-1 text-xs text-zinc-400">{recNote}</p> : null}
                <button type="button" className="mt-2 h-10 w-full rounded-md bg-white/10 text-left px-3" onClick={() => { void desktop()?.magpie?.().then((result) => setFailNote(result?.note || "Magpie runs in the Windows app.")); }}>Hand this window to Magpie</button>
                <button type="button" className="mt-2 h-10 w-full rounded-md bg-white/10 text-left px-3" onClick={() => { const next = !extra.alwaysOnTop; setExtra({ alwaysOnTop: next }); void desktop()?.windowPrefs?.({ alwaysOnTop: next }); }}>{extra.alwaysOnTop ? "Window stays on top" : "Keep window on top"}</button>
              </div>
            ) : null}
            {panel === "party" ? (
              <div className="fixed inset-x-4 bottom-36 z-50 rounded-xl border border-white/10 bg-black/95 p-4 text-sm text-white md:inset-x-auto md:right-6 md:w-80">
                <p className="text-xs font-semibold tracking-wide text-[#a050f8]">WATCH PARTY</p>
                <p className="mt-1 text-base font-semibold">Watch together</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">This room is built into Piece View. Each person plays from their own addons. Links and keys stay on this device.</p>
                <input value={partyName} onChange={(event) => setPartyName(event.target.value)} placeholder="Your name" className="mt-3 h-10 w-full rounded-lg border border-white/15 bg-black px-3 outline-none" />
                <button
                  type="button"
                  className="mt-2 h-10 w-full rounded-lg bg-[#a050f8] font-semibold"
                  onClick={() => {
                    const code = Math.random().toString(36).slice(2, 8);
                    void joinParty(code, partyName || "Guest")
                      .then((clean) => {
                        setPartyInput(clean);
                        setPartyNote(`Party ${clean}. Friends join with that code.`);
                      })
                      .catch((err: unknown) => setPartyNote(err instanceof Error ? err.message : "Could not start the party."));
                  }}
                >
                  Start a party
                </button>
                <div className="mt-3 flex gap-2">
                  <input value={partyInput} onChange={(event) => setPartyInput(event.target.value)} placeholder="Code" className="h-10 min-w-0 flex-1 rounded-lg border border-white/15 bg-black px-3 uppercase outline-none" />
                  <button
                    type="button"
                    className="h-10 rounded-lg bg-white px-3 font-semibold text-black"
                    onClick={() => {
                      void joinParty(partyInput, partyName || "Guest")
                        .then((clean) => setPartyNote(`Joined ${clean}.`))
                        .catch((err: unknown) => setPartyNote(err instanceof Error ? err.message : "Could not join."));
                    }}
                  >
                    Join
                  </button>
                </div>
                {partyNote ? <p className="mt-2 text-xs text-zinc-300">{partyNote}</p> : null}
                {partyCode() ? (
                  <button type="button" className="mt-2 text-xs text-zinc-400" onClick={() => { leaveParty(); setPartyNote("Left the party."); }}>
                    Leave
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </main>
    </Shell>
  );
}

function cuesFromFile(name: string, text: string): Cue[] {
  if (/\.ass$|\.ssa$/i.test(name) || text.includes("[Events]")) {
    const cues: Cue[] = [];
    for (const line of text.replace(/\r/g, "").split("\n")) {
      if (!line.startsWith("Dialogue:")) continue;
      const parts = line.split(",");
      if (parts.length < 10) continue;
      const start = stamp(parts[1] || "");
      const end = stamp(parts[2] || "");
      const body = parts.slice(9).join(",").replace(/\{[^}]*\}/g, "").replace(/\\N/gi, "\n").trim();
      if (body && end > start) cues.push({ start, end, text: body });
    }
    return cues;
  }
  const normalised = text.replace(/\r/g, "").replace(/(\d\d:\d\d:\d\d),(\d+)/g, "$1.$2");
  return parseVtt(normalised.includes("WEBVTT") ? normalised : `WEBVTT\n\n${normalised}`);
}

function rankSub(sub: SubtitleHit, langs: string[], preferSdh: boolean) {
  const index = langs.findIndex((lang) => langHit(sub.lang, lang) || langHit(sub.label, lang));
  let score = index < 0 ? 0 : 30 - index * 8;
  if (preferSdh && sub.sdh) score += 12;
  return score;
}

function episodesAfter(payload: PlayPayload) {
  if (!payload.videos?.length || payload.episode == null) return undefined;
  const index = payload.videos.findIndex((video) => video.season === payload.season && video.episode === payload.episode);
  if (index < 0) return undefined;
  return payload.videos.length - index - 1;
}

function stampBack(seconds: number) {
  const ms = Math.max(0, Math.floor(seconds * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const milli = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(milli).padStart(3, "0")}`;
}

function MateVideo({ name, url, onClose }: { name: string; url: string; onClose: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let dead = false;
    let hls: { destroy: () => void } | null = null;
    if (url.includes(".m3u8") && video.canPlayType("application/vnd.apple.mpegurl") === "") {
      void import("hls.js").then(({ default: Hls }) => {
        if (dead || !Hls.isSupported()) {
          if (!dead) video.src = url;
          return;
        }
        const instance = new Hls();
        instance.loadSource(url);
        instance.attachMedia(video);
        hls = instance;
      });
    } else {
      video.src = url;
    }
    return () => {
      dead = true;
      hls?.destroy();
    };
  }, [url]);
  return (
    <div className="relative min-w-0 bg-black">
      <video
        ref={ref}
        data-mate
        playsInline
        className="h-full w-full object-contain"
        onClick={(event) => {
          event.stopPropagation();
          const video = event.currentTarget;
          if (video.paused) void video.play();
          else video.pause();
        }}
      />
      <p className="pointer-events-none absolute top-3 left-3 max-w-[70%] truncate text-xs text-white">{name}</p>
      <button type="button" onClick={onClose} className="absolute top-2 right-2 rounded bg-black/70 px-2 py-1 text-xs text-white">
        Close
      </button>
    </div>
  );
}

function safeOrigin(url: string) {
  try {
    return `${new URL(url).origin}/`;
  } catch {
    return "";
  }
}

function pictureFilter(extra: { visual: string; eye: string }) {
  const parts = [
    extra.visual === "vivid" ? "contrast(1.12) saturate(1.28)" : "",
    extra.visual === "cinema" ? "contrast(1.06) saturate(0.88) sepia(0.14)" : "",
    extra.eye === "bw" ? "grayscale(1)" : "",
  ].filter(Boolean);
  return parts.join(" ") || undefined;
}

function ClockPill() {
  const [label, setLabel] = useState(() => new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));
  useEffect(() => {
    const id = window.setInterval(() => setLabel(new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })), 15000);
    return () => window.clearInterval(id);
  }, []);
  return <p className="pointer-events-none absolute top-4 right-5 z-30 text-sm text-white/80">{label}</p>;
}

function clock(seconds: number, remaining = false) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const body = h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
  return remaining ? `-${body}` : body;
}

function format(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function parseVtt(text: string): Cue[] {
  const cues: Cue[] = [];
  const blocks = text.replace(/\r/g, "").split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split("\n").filter((line) => line && !line.startsWith("WEBVTT") && !line.startsWith("NOTE"));
    const timing = lines.find((line) => line.includes("-->"));
    if (!timing) continue;
    const [a, b] = timing.split("-->");
    const start = stamp(a || "");
    const end = stamp((b || "").split(" ")[0] || "");
    const body = lines.slice(lines.indexOf(timing) + 1).join("\n").replace(/<[^>]+>/g, "");
    if (body) cues.push({ start, end, text: body });
  }
  return cues;
}

function stamp(value: string) {
  const parts = value.trim().split(":");
  const sec = parts.pop() || "0";
  const min = parts.pop() || "0";
  const hour = parts.pop() || "0";
  return Number(hour) * 3600 + Number(min) * 60 + Number(sec.replace(",", "."));
}
