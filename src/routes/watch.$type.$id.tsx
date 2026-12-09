import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/shell";
import { loadStreams, loadSubtitles, openSubtitle, probeMarkers, resolveDebrid, traktScrobble, translateCues } from "@/lib/media.functions";
import { langHit, langName } from "@/lib/markers";
import { onParty, partyCode, partyPeers, sendParty } from "@/lib/party";
import { arabicFonts, latinFonts, usePiece } from "@/lib/store";
import type { Episode, Kind, SubtitleHit } from "@/lib/types";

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
  alts?: { url: string; infoHash?: string }[];
  intro?: { start: number; end: number };
  chapters?: { start: number; title: string }[];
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
  const [panel, setPanel] = useState<"subs" | "style" | null>(null);
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null);
  const [played, setPlayed] = useState(0);
  const [showSkip, setShowSkip] = useState(false);
  const [nearEnd, setNearEnd] = useState(false);
  const [chrome, setChrome] = useState(true);
  const hideTimer = useRef<number | null>(null);
  const saveProgress = usePiece((s) => s.saveProgress);
  const addons = usePiece((s) => s.addons);
  const autoNext = usePiece((s) => s.autoNext);
  const subLangs = usePiece((s) => s.subLangs);
  const style = usePiece((s) => s.subStyle);
  const setSubStyle = usePiece((s) => s.setSubStyle);
  const introSkip = usePiece((s) => s.introSkip);
  const rememberSub = usePiece((s) => s.rememberSub);
  const savedSub = usePiece((s) => s.showSubs[id]);
  const trakt = usePiece((s) => s.trakt);
  const savedAt = useRef(0);

  function poke() {
    setChrome(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    const video = videoRef.current;
    if (video && !video.paused) {
      hideTimer.current = window.setTimeout(() => setChrome(false), 2800);
    }
  }

  useEffect(() => () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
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
    if (!payload) return;
    const video = videoRef.current;
    if (!video) return;
    let dead = false;
    let hls: { destroy: () => void } | null = null;
    const url = payload.url;
    const start = () => {
      const prior = usePiece.getState().progress.find((p) => p.id === payload.id && p.type === payload.type);
      if (prior && prior.streamUrl === url && prior.position > 1) video.currentTime = prior.position;
      void video.play().catch(() => undefined);
    };
    if (url.includes(".m3u8") && video.canPlayType("application/vnd.apple.mpegurl") === "") {
      void import("hls.js").then(({ default: Hls }) => {
        if (dead) return;
        if (Hls.isSupported()) {
          const instance = new Hls();
          instance.loadSource(url);
          instance.attachMedia(video);
          instance.on(Hls.Events.MANIFEST_PARSED, start);
          instance.on(Hls.Events.ERROR, (_event, data) => {
            if (data?.fatal) failOver();
          });
          hls = instance;
        } else {
          video.src = url;
          start();
        }
      });
    } else {
      video.src = url;
      if (previewRef.current && !url.includes(".m3u8")) previewRef.current.src = url;
      video.addEventListener("loadedmetadata", start, { once: true });
    }
    return () => {
      dead = true;
      hls?.destroy();
    };
  }, [payload]);

  useEffect(() => {
    if (!payload) return;
    void loadSubtitles({
      data: {
        type: payload.type === "anime" ? "series" : payload.type,
        id: payload.episodeId || payload.id,
        addons: addons.map((a) => ({ name: a.name, base: a.base })),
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
        if (!msg.url) return;
        const nextPayload: PlayPayload = { url: msg.url, type: (msg.type as Kind) || payload.type, id: msg.id, name: msg.name || payload.name };
        sessionStorage.setItem("pv:play", JSON.stringify(nextPayload));
        void navigate({ to: "/watch/$type/$id", params: { type: nextPayload.type, id: msg.id } });
        return;
      }
      if (Math.abs(video.currentTime - msg.time) > 2.5) video.currentTime = msg.time;
      if (msg.paused && !video.paused) video.pause();
      if (!msg.paused && video.paused) void video.play().catch(() => undefined);
    });
  }, [payload]);

  useEffect(() => {
    if (!payload || !partyCode()) return;
    const mine = sessionStorage.getItem("pv:party-id") || "";
    const id = window.setInterval(() => {
      const ids = [mine, ...partyPeers().map((peer) => peer.id)].filter(Boolean).sort();
      if (ids[0] && ids[0] !== mine) return;
      const video = videoRef.current;
      if (!video) return;
      sendParty({
        kind: "sync",
        id: payload.id,
        type: payload.type,
        name: payload.name,
        url: payload.url,
        time: video.currentTime,
        paused: video.paused,
      });
    }, 2000);
    return () => window.clearInterval(id);
  }, [payload]);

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
    const marker = payload.intro;
    if (marker) setShowSkip(video.currentTime >= marker.start && video.currentTime < marker.end);
    else setShowSkip(introSkip > 0 && video.currentTime > 1 && video.currentTime < introSkip);
    setNearEnd(Boolean(video.duration) && video.duration - video.currentTime < 90);
    persist(false);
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
          addons: usePiece.getState().addons.map((a) => ({ name: a.name, base: a.base })),
        },
      });
      const hit = pack.streams[0];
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
          alts: pack.streams.slice(1).map((item) => ({ url: item.url, infoHash: item.infoHash })),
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

  function skipIntro() {
    const video = videoRef.current;
    if (!video || !payload) return;
    video.currentTime = payload.intro ? payload.intro.end : introSkip;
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
    setPayload({ ...payload, url, alts: rest });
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
            <div className="relative h-[100svh] bg-black" onMouseMove={poke} onPointerDown={poke}>
              <video ref={videoRef} playsInline className="h-full w-full bg-black object-contain" onPlay={poke} onPause={() => {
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
              }} onError={failOver} onTimeUpdate={tick} onEnded={() => { persist(true); if (autoNext) nextEpisode(); }} />
              <video ref={previewRef} muted playsInline preload="metadata" className={`pointer-events-none absolute bottom-28 w-40 rounded-xl border border-line bg-bg ${hover == null || !chrome ? "hidden" : ""}`} style={{ left: `clamp(0.5rem, calc(${hover?.x ?? 0}% - 5rem), calc(100% - 10.5rem))` }} />
              {line2 ? (
                <p className="pointer-events-none absolute inset-x-6 text-center" style={{ bottom: `${style.position + 8}%`, fontSize: `${style.size / 110}rem`, color: "#f5d76e", fontFamily: style.font, textShadow: "0 0 4px #000" }}>
                  {line2}
                </p>
              ) : null}
              {line ? (
                <p className="pointer-events-none absolute inset-x-6 text-center" style={{ bottom: `${style.position}%`, fontSize: `${style.size / 90}rem`, color: style.color, fontFamily: arabic ? style.arabicFont : style.font, opacity: style.brightness / 100, textShadow: style.outline ? "0 0 4px #000, 0 0 4px #000" : "none", background: style.background === "none" ? "transparent" : style.background }}>
                  {line}
                </p>
              ) : null}
              {showSkip && chrome ? (
                <button onClick={skipIntro} className="absolute bottom-28 left-4 h-10 rounded-md bg-white px-4 text-sm font-semibold text-black">{payload.intro ? "Skip intro" : "Skip intro"}</button>
              ) : null}
              <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent px-4 pt-16 pb-5 transition-opacity ${chrome || panel ? "opacity-100" : "pointer-events-none opacity-0"}`}>
                <div
                  className="h-1.5 cursor-pointer rounded-full bg-white/25"
                  onPointerDown={(e) => onScrub(e.clientX, e.currentTarget)}
                  onPointerMove={(e) => { if (e.buttons) onScrub(e.clientX, e.currentTarget); }}
                  onPointerUp={(e) => {
                    const video = videoRef.current;
                    if (video && hover != null) video.currentTime = hover.time;
                    setHover(null);
                    e.currentTarget.releasePointerCapture?.(e.pointerId);
                  }}
                >
                  <div className="h-full rounded-full bg-accent" style={{ width: `${played}%` }} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => navigate({ to: "/title/$type/$id", params: { type: type as Kind, id } })} className="h-10 rounded-md bg-white/15 px-4 text-sm text-white">Back</button>
                  <button onClick={() => { const v = videoRef.current; if (!v) return; if (v.paused) void v.play(); else v.pause(); }} className="h-10 rounded-md bg-white px-4 text-sm font-semibold text-black">Play / pause</button>
                  <button onClick={() => setPanel(panel === "subs" ? null : "subs")} className="h-10 rounded-md bg-white/15 px-4 text-sm text-white">Subtitles</button>
                  <button onClick={() => void translateNow()} className="h-10 rounded-md bg-white/15 px-4 text-sm text-white">Translate</button>
                  <button onClick={() => setPanel(panel === "style" ? null : "style")} className="h-10 rounded-md bg-white/15 px-4 text-sm text-white">Style</button>
                  {nearEnd ? <button onClick={nextEpisode} className="h-10 rounded-md bg-white px-4 text-sm font-semibold text-black">Next episode</button> : null}
                  <span className="min-w-0 flex-1 truncate text-sm text-white">{payload.name}{payload.episodeTitle ? ` · S${payload.season} E${payload.episode}` : ""}</span>
                </div>
                {hover != null ? <p className="mt-2 text-xs text-zinc-300">{format(hover.time)}</p> : null}
                {failNote ? <p className="mt-2 text-sm text-zinc-300">{failNote}</p> : null}
                {payload.chapters?.length ? (
                  <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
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
              <ul className="fixed inset-x-4 bottom-28 z-40 max-h-64 overflow-auto rounded-xl border border-white/10 bg-black/90">
                {subs.length ? subs.map((sub) => (
                  <li key={sub.url}>
                    <span className="flex gap-2">
                      <button onClick={() => void loadCues(sub.url, 1)} className="flex-1 border-t border-line px-4 py-3 text-left text-sm text-fg first:border-t-0">{sub.label}</button>
                      <button onClick={() => void loadCues(sub.url, 2)} className="border-t border-line px-3 text-xs text-muted">2</button>
                    </span>
                  </li>
                )) : <li className="px-4 py-3 text-sm text-muted">No subtitles from your addons for this title. The choice is remembered for the next episode.</li>}
              </ul>
            ) : null}
            {panel === "style" ? (
              <div className="fixed inset-x-4 bottom-28 z-40 grid max-h-72 gap-3 overflow-auto rounded-xl border border-white/10 bg-black/90 p-4 text-sm text-zinc-300 md:grid-cols-2">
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
                <button type="button" onClick={() => setSubStyle({ background: style.background === "none" ? "#000000aa" : "none" })} className="text-left">Background {style.background === "none" ? "none" : "dark"}</button>
                <label>
                  Latin font
                  <select value={style.font} onChange={(e) => setSubStyle({ font: e.target.value })} className="mt-1 w-full bg-transparent text-fg">
                    {latinFonts.map((font) => <option key={font}>{font}</option>)}
                  </select>
                </label>
                <label>
                  Arabic font
                  <select value={style.arabicFont} onChange={(e) => setSubStyle({ arabicFont: e.target.value })} className="mt-1 w-full bg-transparent text-fg">
                    {arabicFonts.map((font) => <option key={font}>{font}</option>)}
                  </select>
                </label>
              </div>
            ) : null}
          </div>
        )}
      </main>
    </Shell>
  );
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
