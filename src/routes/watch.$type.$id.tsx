import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/shell";
import { loadStreams, loadSubtitles, traktScrobble } from "@/lib/media.functions";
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
  const [line, setLine] = useState("");
  const [panel, setPanel] = useState<"subs" | "style" | null>(null);
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null);
  const [played, setPlayed] = useState(0);
  const [showSkip, setShowSkip] = useState(false);
  const [nearEnd, setNearEnd] = useState(false);
  const saveProgress = usePiece((s) => s.saveProgress);
  const addons = usePiece((s) => s.addons);
  const autoNext = usePiece((s) => s.autoNext);
  const subLang = usePiece((s) => s.subLang);
  const style = usePiece((s) => s.subStyle);
  const setSubStyle = usePiece((s) => s.setSubStyle);
  const introSkip = usePiece((s) => s.introSkip);
  const rememberSub = usePiece((s) => s.rememberSub);
  const savedSub = usePiece((s) => s.showSubs[id]);
  const trakt = usePiece((s) => s.trakt);
  const savedAt = useRef(0);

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
        const preferred = rows.filter((r) => r.lang.toLowerCase().startsWith(subLang));
        const list = preferred.length ? preferred : rows;
        setSubs(list);
        const chosen = list.find((r) => r.url === savedSub) || list[0];
        if (chosen) void loadCues(chosen.url);
      })
      .catch(() => setSubs([]));
  }, [payload, addons, subLang, savedSub]);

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
      if (msg.cmd === "skip") video.currentTime = usePiece.getState().introSkip;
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

  async function loadCues(url: string) {
    rememberSub(id, url);
    try {
      const text = await (await fetch(url)).text();
      setCues(parseVtt(text));
    } catch {
      setCues([]);
    }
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
      streamUrl: payload.url,
      updatedAt: Date.now(),
    });
  }

  function tick() {
    const video = videoRef.current;
    if (!video || !payload) return;
    const t = video.currentTime - style.delay;
    const cue = cues.find((c) => t >= c.start && t <= c.end);
    setLine(cue?.text || "");
    setPlayed(video.duration ? (video.currentTime / video.duration) * 100 : 0);
    setShowSkip(introSkip > 0 && video.currentTime > 1 && video.currentTime < introSkip);
    setNearEnd(Boolean(video.duration) && video.duration - video.currentTime < 90);
    persist(false);
  }

  async function nextEpisode() {
    if (!payload?.videos?.length || payload.episode == null) return;
    const idx = payload.videos.findIndex((v) => v.season === payload.season && v.episode === payload.episode);
    const next = payload.videos[idx + 1];
    if (!next) return;
    try {
      const hits = await loadStreams({
        data: {
          type: payload.type === "movie" ? "movie" : "series",
          id: next.id,
          addons: usePiece.getState().addons.map((a) => ({ name: a.name, base: a.base })),
        },
      });
      if (hits[0]) {
        const nextPayload: PlayPayload = {
          ...payload,
          url: hits[0].url,
          episodeId: next.id,
          season: next.season,
          episode: next.episode,
          episodeTitle: next.title,
        };
        sessionStorage.setItem("pv:play", JSON.stringify(nextPayload));
        setPayload(nextPayload);
        setCues([]);
        setLine("");
        return;
      }
    } catch {
      /* title page can pick a source */
    }
    sessionStorage.setItem("pv:pending-episode", next.id);
    void navigate({ to: "/title/$type/$id", params: { type: payload.type, id: payload.id } });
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
      <main className="bg-bg pb-28 md:px-8 md:pt-4">
        {!payload ? (
          <div className="px-4 pt-16 text-sm text-muted">
            <p>Pick a source on the title page first.</p>
            <Link to="/title/$type/$id" params={{ type: type as Kind, id }} className="mt-3 inline-block text-fg">Back to title</Link>
          </div>
        ) : (
          <div>
            <div className="relative bg-bg">
              <video ref={videoRef} playsInline className="aspect-video w-full bg-bg" onTimeUpdate={tick} onPause={() => {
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
              }} onEnded={() => { persist(true); if (autoNext) nextEpisode(); }} />
              <video ref={previewRef} muted playsInline preload="metadata" className={`pointer-events-none absolute bottom-16 w-40 rounded-xl border border-line bg-bg ${hover == null ? "hidden" : ""}`} style={{ left: `clamp(0.5rem, calc(${hover?.x ?? 0}% - 5rem), calc(100% - 10.5rem))` }} />
              {line ? (
                <p className="pointer-events-none absolute inset-x-6 text-center" style={{ bottom: `${style.position}%`, fontSize: `${style.size / 90}rem`, color: style.color, fontFamily: arabic ? style.arabicFont : style.font, opacity: style.brightness / 100, textShadow: style.outline ? "0 0 4px #000, 0 0 4px #000" : "none", background: style.background === "none" ? "transparent" : style.background }}>
                  {line}
                </p>
              ) : null}
              {hover != null ? <p className="absolute right-3 bottom-20 rounded-full bg-bg px-2 py-1 text-xs text-fg">{format(hover.time)}</p> : null}
              {showSkip ? (
                <button onClick={() => { if (videoRef.current) videoRef.current.currentTime = introSkip; }} className="absolute bottom-16 left-4 h-10 rounded-full bg-chip-on px-4 text-sm font-semibold text-chip-on-fg">Skip intro</button>
              ) : null}
            </div>
            <div
              className="mx-4 mt-3 h-2 cursor-pointer rounded-full bg-line"
              onPointerDown={(e) => onScrub(e.clientX, e.currentTarget)}
              onPointerMove={(e) => { if (e.buttons) onScrub(e.clientX, e.currentTarget); }}
              onPointerUp={(e) => {
                const video = videoRef.current;
                if (video && hover != null) video.currentTime = hover.time;
                setHover(null);
                e.currentTarget.releasePointerCapture?.(e.pointerId);
              }}
            >
              <div className="h-full rounded-full bg-fg" style={{ width: `${played}%` }} />
            </div>
            <p className="px-4 pt-1 text-xs text-faint">Drag the bar. On a direct file, a picture shows where you will land.</p>
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <button onClick={() => { const v = videoRef.current; if (!v) return; if (v.paused) void v.play(); else v.pause(); }} className="h-10 rounded-full bg-chip-on px-4 text-sm font-semibold text-chip-on-fg">Play / pause</button>
              <button onClick={() => setPanel(panel === "subs" ? null : "subs")} className="h-10 rounded-full bg-chip px-4 text-sm text-fg">Subtitles</button>
              <button onClick={() => setPanel(panel === "style" ? null : "style")} className="h-10 rounded-full bg-chip px-4 text-sm text-fg">Style</button>
              {nearEnd ? <button onClick={nextEpisode} className="h-10 rounded-full bg-chip-on px-4 text-sm font-semibold text-chip-on-fg">Next episode</button> : null}
              <a href={payload.url} target="_blank" rel="noreferrer" className="text-sm text-muted">Open outside</a>
            </div>
            <div className="px-4">
              <p className="text-sm font-semibold text-fg">{payload.name}</p>
              {payload.episodeTitle ? <p className="text-xs text-muted">S{payload.season} E{payload.episode} · {payload.episodeTitle}</p> : null}
            </div>
            {panel === "subs" ? (
              <ul className="mx-4 mt-2 overflow-hidden rounded-2xl border border-line bg-surface">
                {subs.length ? subs.map((sub) => (
                  <li key={sub.url}>
                    <button onClick={() => void loadCues(sub.url)} className="w-full border-t border-line px-4 py-3 text-left text-sm text-fg first:border-t-0">{sub.label}</button>
                  </li>
                )) : <li className="px-4 py-3 text-sm text-muted">No subtitles from your addons for this title. The choice is remembered for the next episode.</li>}
              </ul>
            ) : null}
            {panel === "style" ? (
              <div className="mx-4 mt-2 grid gap-3 rounded-2xl border border-line bg-surface p-4 text-sm text-muted md:grid-cols-2">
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
