import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Captions, ChevronLeft, Languages, Maximize2, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, Settings, SlidersHorizontal, Users, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/shell";
import { desktop } from "@/lib/desktop";
import { ensureSubtitleFont, subtitleFonts } from "@/lib/fonts";
import { loadAddonBoards, loadSegments, loadStreams, loadSubtitles, openSubtitle, probeMarkers, resolveDebrid, traktScrobble, translateCues } from "@/lib/media.functions";
import { langHit, langName } from "@/lib/markers";
import { openBoardItem } from "@/lib/open-board";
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
  sport?: boolean;
};

type Cue = { start: number; end: number; text: string };

export const Route = createFileRoute("/watch/$type/$id")({
  component: WatchPage,
});

function WatchPage() {
  const { type, id } = Route.useParams();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const [payload, setPayload] = useState<PlayPayload | null>(null);
  const [subs, setSubs] = useState<SubtitleHit[]>([]);
  const [cues, setCues] = useState<Cue[]>([]);
  const [cues2, setCues2] = useState<Cue[]>([]);
  const [line, setLine] = useState("");
  const [line2, setLine2] = useState("");
  const [failNote, setFailNote] = useState("");
  const [panel, setPanel] = useState<"subs" | "style" | "picture" | "party" | "gear" | null>(null);
  const [fit, setFit] = useState(100);
  const [mate, setMate] = useState<{ name: string; url: string } | null>(null);
  const [sportOpen, setSportOpen] = useState(false);
  const [sportList, setSportList] = useState<BoardItem[]>([]);
  const flipAt = useRef(0);
  const [soundMode, setSoundMode] = useState<"normal" | "dialogue" | "night">("normal");
  const [partyName, setPartyName] = useState("");
  const [partyInput, setPartyInput] = useState("");
  const [partyNote, setPartyNote] = useState("");
  const audioRef = useRef<{ filter: BiquadFilterNode; comp: DynamicsCompressorNode; gain: GainNode; ctx: AudioContext } | null>(null);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [audios, setAudios] = useState<{ index: number; label: string }[]>([]);
  const hlsRef = useRef<{ audioTrack: number; audioTracks?: { name?: string; lang?: string }[] } | null>(null);
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null);
  const [played, setPlayed] = useState(0);
  const [showSkip, setShowSkip] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const [nearEnd, setNearEnd] = useState(false);
  const [dismissNext, setDismissNext] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [paused, setPaused] = useState(true);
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
      if (parsed.id === id) setPayload(parsed);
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
    ensureSubtitleFont(style.font);
    ensureSubtitleFont(style.arabicFont);
  }, [style.font, style.arabicFont]);

  useEffect(() => {
    if (!payload) return;
    const video = videoRef.current;
    if (!video) return;
    let dead = false;
    let hls: { destroy: () => void; audioTrack: number; audioTracks?: { name?: string; lang?: string }[] } | null = null;
    const url = payload.url;
    const headers = payload.headers;
    const start = () => {
      const prior = usePiece.getState().progress.find((p) => p.id === payload.id && p.type === payload.type);
      if (prior && prior.streamUrl === url && prior.position > 1) video.currentTime = prior.position;
      readNativeAudio(video);
      void video.play().catch(() => undefined);
    };
    const origin = safeOrigin(url);
    const bag = headers && Object.keys(headers).length ? headers : origin ? { Referer: origin } : undefined;
    void desktop()?.mediaHeaders?.([
      { url, headers: bag },
      ...(payload.alts || []).filter((item) => item.headers).map((item) => ({ url: item.url, headers: item.headers })),
    ]).finally(() => {
      if (dead) return;
      if (url.includes(".m3u8") && video.canPlayType("application/vnd.apple.mpegurl") === "") {
        void import("hls.js").then(({ default: Hls }) => {
          if (dead) return;
          if (Hls.isSupported()) {
            const instance = new Hls({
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
            instance.on(Hls.Events.MANIFEST_PARSED, () => {
              const tracks = instance.audioTracks || [];
              setAudios(tracks.map((track, index) => ({ index, label: track.name || track.lang || `Audio ${index + 1}` })));
              start();
            });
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
        video.src = url;
        video.addEventListener("loadedmetadata", start, { once: true });
      }
    });
    return () => {
      dead = true;
      hls?.destroy();
      hlsRef.current = null;
      setAudios([]);
    };
  }, [payload?.url]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const saved = JSON.parse(localStorage.getItem("pv:tune") || "{}") as { volume?: number; rate?: number };
      if (typeof saved.volume === "number") {
        const next = Math.min(1, Math.max(0, saved.volume));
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
    void loadSubtitles({
      data: {
        type: payload.type === "anime" ? "series" : payload.type,
        id: payload.episodeId || payload.id,
        addons: addons.filter((addon) => addon.base.startsWith("https://")).slice(0, 12).map((addon) => ({ name: addon.name, base: addon.base })),
      },
    })
      .then((rows) => {
        const langs = usePiece.getState().subLangs;
        const prefer = usePiece.getState().preferSdh;
        const ranked = [...rows].sort((a, b) => rankSub(b, langs, prefer) - rankSub(a, langs, prefer));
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
      if (msg.cmd === "seek" && typeof msg.time === "number") video.currentTime = msg.time;
      if (msg.cmd === "skip") video.currentTime = payload.intro?.end || usePiece.getState().introSkip;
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
    if (slot === 1) rememberSub(id, url);
    try {
      const opened = await openSubtitle({ data: { url, episode: payload?.episode, season: payload?.season } });
      const parsed = parseVtt(opened.text);
      if (slot === 1) setCues(parsed);
      else setCues2(parsed);
    } catch {
      if (slot === 1) setCues([]);
      else setCues2([]);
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

  function pickAudio(index: number) {
    const hls = hlsRef.current;
    if (hls?.audioTracks && index < hls.audioTracks.length) {
      hls.audioTrack = index;
      return;
    }
    const list = (videoRef.current as (HTMLVideoElement & { audioTracks?: { length: number; [n: number]: { enabled: boolean } } }) | null)?.audioTracks;
    if (!list) return;
    for (let i = 0; i < list.length; i += 1) list[i].enabled = i === index;
  }

  function readNativeAudio(video: HTMLVideoElement) {
    const list = (video as HTMLVideoElement & { audioTracks?: { length: number; [n: number]: { label?: string; language?: string } } }).audioTracks;
    if (!list || list.length < 2) return;
    setAudios(Array.from({ length: list.length }, (_, index) => ({ index, label: list[index]?.label || list[index]?.language || `Audio ${index + 1}` })));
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
      episodesTotal: payload.episodesTotal,
      episodesAfter: episodesAfter(payload),
      streamUrl: payload.url,
      updatedAt: Date.now(),
    });
  }

  function tick() {
    const video = videoRef.current;
    if (!video || !payload) return;
    const t = video.currentTime - style.delay;
    const cue = cues.find((c) => t >= c.start && t <= c.end);
    const second = cues2.find((c) => t >= c.start && t <= c.end);
    setLine(cue?.text || "");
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
    setNearEnd(Boolean(video.duration) && video.duration - video.currentTime < 90);
    persist(false);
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

  function skipIntro() {
    const video = videoRef.current;
    if (!video || !payload) return;
    video.currentTime = payload.intro ? payload.intro.end : introSkip;
    pushParty();
  }

  function skipCredits() {
    const video = videoRef.current;
    if (!video || !payload?.outro) return;
    video.currentTime = payload.outro.end;
    setShowCredits(false);
    pushParty();
  }

  async function failOver() {
    const next = payload?.alts?.[0];
    if (!payload || !next?.url) {
      setFailNote("That source failed, and there isn’t another one ready.");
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
    const end = Number.isFinite(video.duration) ? video.duration : video.currentTime + delta;
    video.currentTime = Math.max(0, Math.min(end, video.currentTime + delta));
    pushParty();
  }

  function tune(mode: "normal" | "dialogue" | "night") {
    const video = videoRef.current;
    if (!video) return;
    setSoundMode(mode);
    if (!audioRef.current) {
      const ctx = new AudioContext();
      const source = ctx.createMediaElementSource(video);
      const filter = ctx.createBiquadFilter();
      filter.type = "peaking";
      filter.frequency.value = 2800;
      filter.Q.value = 0.8;
      const comp = ctx.createDynamicsCompressor();
      const gain = ctx.createGain();
      source.connect(filter);
      filter.connect(comp);
      comp.connect(gain);
      gain.connect(ctx.destination);
      audioRef.current = { filter, comp, gain, ctx };
    }
    const { filter, comp, gain, ctx } = audioRef.current;
    void ctx.resume();
    if (mode === "dialogue") {
      filter.gain.value = 7;
      comp.threshold.value = -18;
      comp.ratio.value = 2;
      gain.gain.value = 1.05;
    } else if (mode === "night") {
      filter.gain.value = 3;
      comp.threshold.value = -28;
      comp.ratio.value = 8;
      gain.gain.value = 0.65;
    } else {
      filter.gain.value = 0;
      comp.threshold.value = 0;
      comp.ratio.value = 1;
      gain.gain.value = 1;
    }
  }

  function onScrub(clientX: number, bar: HTMLElement) {
    const video = videoRef.current;
    if (!video?.duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const time = ratio * video.duration;
    setHover({ time, x: ratio * 100 });
    const preview = previewRef.current;
    if (preview && payload && !payload.url.includes(".m3u8")) preview.currentTime = time;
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
        video.currentTime = (Number(event.key) / 10) * video.duration;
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

  const arabic = /[\u0600-\u06FF]/.test(line);

  return (
    <Shell>
      <main className="bg-black">
        {!payload ? (
          <div className="px-4 pt-16 text-sm text-muted">
            <p>Pick a source on the title page first.</p>
            <Link to="/title/$type/$id" params={{ type: type as Kind, id }} className="mt-3 inline-block text-fg">Back to title</Link>
          </div>
        ) : !payload.url.startsWith("http") ? (
          <div className="px-4 pt-16 text-sm text-muted">
            <p>That source has no playable link. Go back and open Sources.</p>
            <Link to="/title/$type/$id" params={{ type: type as Kind, id }} className="mt-3 inline-block text-fg">Back to title</Link>
          </div>
        ) : (
          <div>
            <div
              className="fixed inset-0 z-40 bg-black"
              onMouseMove={poke}
              onClick={(event) => {
                const target = event.target as HTMLElement;
                if (target.closest("button, a, input, label, [data-controls]")) return;
                flipPlay();
              }}
            >
            <div className={mate ? "grid h-full grid-cols-2" : "h-full"}>
              <video ref={videoRef} playsInline className="h-full w-full bg-black" style={{ objectFit: fit > 100 ? "cover" : "contain", transform: fit > 100 ? `scale(${fit / 100})` : undefined }} onClick={(event) => { event.stopPropagation(); flipPlay(); }} onPlay={() => { setPaused(false); poke(); pushParty(); if (usePiece.getState().autoFullscreen && !document.fullscreenElement) void videoRef.current?.requestFullscreen?.(); }} onPause={() => {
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
              {nextIn > 0 ? (
                <div className="absolute right-4 bottom-28 z-30 flex items-center gap-3 rounded-lg bg-black/80 px-3 py-2 text-sm text-white">
                  Next episode in {nextIn}s
                  <button type="button" className="text-zinc-300" onClick={() => { if (nextTimer.current) window.clearInterval(nextTimer.current); nextTimer.current = null; setNextIn(0); }}>Cancel</button>
                </div>
              ) : null}
              {mate ? <MateVideo name={mate.name} url={mate.url} onClose={() => setMate(null)} /> : null}
            </div>
              <video ref={previewRef} muted playsInline preload="none" className="hidden" />
              {line2 ? (
                <p className="pointer-events-none absolute inset-x-6 text-center" style={{ bottom: `${style.position + 8}%`, fontSize: `${style.size / 110}rem`, color: "#f5d76e", fontFamily: `"${style.font}", "Segoe UI", sans-serif`, textShadow: "0 0 4px #000" }}>
                  {line2}
                </p>
              ) : null}
              {line ? (
                <p className="pointer-events-none absolute inset-x-6 text-center" style={{ bottom: `${chrome ? Math.min(46, style.position + 12) : style.position}%`, fontSize: `${style.size / 90}rem`, color: style.color, fontFamily: `"${arabic ? style.arabicFont : style.font}", "Segoe UI", sans-serif`, opacity: style.brightness / 100, textShadow: style.outline ? `0 0 ${style.thickness || 3}px #000, 0 0 ${(style.thickness || 3) + 1}px #000` : "none", background: style.background === "none" ? "transparent" : style.background }}>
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
                  className="group h-4 cursor-pointer"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); onScrub(e.clientX, e.currentTarget); }}
                  onPointerMove={(e) => { if (e.buttons) onScrub(e.clientX, e.currentTarget); }}
                  onPointerUp={(e) => {
                    const video = videoRef.current;
                    if (video && hover != null) video.currentTime = hover.time;
                    setHover(null);
                    pushParty();
                    e.currentTarget.releasePointerCapture?.(e.pointerId);
                  }}
                >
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
                  <label className="hidden items-center gap-1 text-white sm:flex">
                    <Volume2 size={16} />
                    <input
                      aria-label="Volume"
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={volume}
                      onChange={(event) => {
                        const next = Number(event.target.value);
                        setVolume(next);
                        const video = videoRef.current;
                        if (video) video.volume = next;
                        try {
                          const prev = JSON.parse(localStorage.getItem("pv:tune") || "{}") as { rate?: number };
                          localStorage.setItem("pv:tune", JSON.stringify({ ...prev, volume: next }));
                        } catch {
                          /* ignore */
                        }
                      }}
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
                      <button key={`${chapter.start}-${chapter.title}`} type="button" onClick={() => { if (videoRef.current) videoRef.current.currentTime = chapter.start; }} className="h-8 shrink-0 rounded-md bg-white/15 px-3 text-xs text-white">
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
                {audios.length > 1 ? (
                  <div className="mt-2 flex flex-col">
                    {audios.map((track) => (
                      <button key={track.index} type="button" onClick={() => pickAudio(track.index)} className="border-t border-white/10 py-2 text-left text-sm text-white">
                        {track.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-zinc-400">This file has one audio track, or the browser cannot list them.</p>
                )}
                <p className="mt-3 px-1 text-xs font-semibold tracking-wide text-[#a050f8]">SUBTITLES</p>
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
                        setPanel(null);
                      });
                    }}
                  />
                </label>
                <ul className="mt-2">
                  {subs.length ? subs.map((sub) => (
                    <li key={sub.url}>
                      <span className="flex gap-2">
                        <button onClick={() => void loadCues(sub.url, 1)} className="flex-1 border-t border-white/10 px-2 py-3 text-left text-sm text-white">{sub.label}</button>
                        <button onClick={() => void loadCues(sub.url, 2)} className="border-t border-white/10 px-3 text-xs text-zinc-400">2</button>
                      </span>
                    </li>
                  )) : <li className="px-1 py-2 text-sm text-zinc-400">No addon subtitles for this title. Import a file, or pick a language above.</li>}
                </ul>
              </div>
            ) : null}
            {panel === "style" ? (
              <div className="fixed inset-x-4 bottom-36 z-50 grid max-h-72 gap-3 overflow-auto rounded-xl border border-white/10 bg-black/95 p-4 text-sm text-zinc-300 md:inset-x-auto md:right-6 md:w-96 md:grid-cols-2">
                <label>Size {style.size}% <input className="mt-1 w-full" type="range" min={80} max={180} value={style.size} onChange={(e) => setSubStyle({ size: Number(e.target.value) })} /></label>
                <label>Position {style.position}% <input className="mt-1 w-full" type="range" min={4} max={40} value={style.position} onChange={(e) => setSubStyle({ position: Number(e.target.value) })} /></label>
                <label>Brightness {style.brightness}% <input className="mt-1 w-full" type="range" min={40} max={100} value={style.brightness} onChange={(e) => setSubStyle({ brightness: Number(e.target.value) })} /></label>
                <label>Delay {style.delay}s <input className="mt-1 w-full" type="range" min={-5} max={5} step={0.5} value={style.delay} onChange={(e) => setSubStyle({ delay: Number(e.target.value) })} /></label>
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
                <p className="mt-2 text-xs text-zinc-400">Zoom crops the black bars. 100% shows the whole frame.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[100, 110, 125, 133].map((value) => (
                    <button key={value} type="button" onClick={() => setFit(value)} className={`h-9 rounded-full px-3 ${fit === value ? "bg-white text-black" : "bg-white/10"}`}>
                      {value === 100 ? "Off" : `${value}%`}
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
                <p className="mt-3 text-xs text-zinc-500">Subtitle sync is under Style. A second subtitle is the 2 button in Subtitles.</p>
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
