import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, Download, Eye, Menu, Play, Plus, Youtube } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Shell } from "@/components/shell";
import { loadDetail, loadStreams, resolveDebrid, searchTitles } from "@/lib/media.functions";
import { fileLike, kindLabel, usePiece } from "@/lib/store";
import { seanimeEpisodeSources } from "@/lib/seanime";
import type { Kind, StreamHit, Title } from "@/lib/types";

export const Route = createFileRoute("/title/$type/$id")({
  loader: async ({ params }) => {
    const detail = await loadDetail({ data: { type: params.type as Kind, id: params.id } });
    return { detail };
  },
  component: TitlePage,
  errorComponent: ({ error }) => (
    <Shell>
      <main className="px-4 pt-16 text-sm text-muted">
        <p>{error instanceof Error ? error.message : "This title could not be opened."}</p>
        <Link to="/discover" className="mt-4 inline-block text-fg">Home</Link>
      </main>
    </Shell>
  ),
});

function TitlePage() {
  const { detail } = Route.useLoaderData();
  const navigate = useNavigate();
  const addons = usePiece((s) => s.addons);
  const saved = usePiece((s) => s.library.some((x) => x.id === detail.id && x.type === detail.type));
  const toggleLibrary = usePiece((s) => s.toggleLibrary);
  const progress = usePiece((s) => s.progress.find((x) => x.id === detail.id && x.type === detail.type));
  const hideSpoilers = usePiece((s) => s.hideSpoilers);
  const setHideSpoilers = usePiece((s) => s.setHideSpoilers);
  const addDownload = usePiece((s) => s.addDownload);
  const titlesAsText = usePiece((s) => s.titlesAsText);
  const taste = usePiece((s) => s.taste[detail.id]);
  const setTaste = usePiece((s) => s.setTaste);
  const saveProgress = usePiece((s) => s.saveProgress);
  const prefetch = usePiece((s) => s.prefetch);
  const seanime = usePiece((s) => s.seanime);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [streams, setStreams] = useState<StreamHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [season, setSeason] = useState(detail.videos[0]?.season || 1);
  const [episodeId, setEpisodeId] = useState(detail.videos[0]?.id || "");
  const [related, setRelated] = useState<Title[]>([]);
  const holdTimer = useRef<number | null>(null);
  const held = useRef(false);

  const seasons = [...new Set(detail.videos.map((v) => v.season))];
  const episodes = detail.videos.filter((v) => v.season === season);
  const selected = detail.videos.find((v) => v.id === episodeId) || episodes[0];
  const streamId = detail.type === "movie" ? detail.id : selected?.id || detail.id;
  const reached = (progress?.season || 1) * 1000 + (progress?.episode || 1);

  useEffect(() => {
    const pending = sessionStorage.getItem("pv:pending-episode");
    if (!pending) return;
    sessionStorage.removeItem("pv:pending-episode");
    const video = detail.videos.find((item) => item.id === pending);
    if (!video) return;
    setSeason(video.season);
    setEpisodeId(video.id);
  }, [detail.id, detail.videos]);

  useEffect(() => {
    const q = detail.name.replace(/\s+\d+$/, "").replace(/:\s+.*/, "");
    if (q.length < 3) return;
    void searchTitles({ data: { q } })
      .then((rows) => setRelated(rows.filter((r) => r.id !== detail.id).slice(0, 8)))
      .catch(() => setRelated([]));
  }, [detail.id, detail.name]);

  async function sources(forId = streamId) {
    setBusy(true);
    try {
      const pack = await loadStreams({
        data: {
          type: detail.type === "anime" ? "series" : detail.type,
          id: forId,
          timeout: usePiece.getState().addonTimeout,
          addons: addons.map((a) => ({ name: a.name, base: a.base })),
        },
      });
      usePiece.getState().setAddonHealth(pack.health);
      let hits = pack.streams;
      const link = usePiece.getState().seanime;
      const mediaId = Number(detail.id);
      const episode = Number(String(forId).split(":").pop()) || 1;
      if (detail.type === "anime" && link && mediaId) {
        const extra = await seanimeEpisodeSources({
          url: link.url,
          token: link.token,
          mediaId,
          episode,
          query: detail.name,
        }).catch(() => []);
        hits = [...extra, ...hits];
      }
      setStreams(hits);
      return hits;
    } catch {
      setStreams([]);
      return [];
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!prefetch || (!addons.length && !seanime)) return;
    void sources();
    // Prefetch once per title so Play can start from sources already found.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.id, prefetch, seanime, addons.length]);

  async function unlock(hit: StreamHit) {
    const keys = usePiece.getState().debrid;
    const service = keys.rd ? "rd" : keys.ad ? "ad" : keys.pm ? "pm" : keys.tb ? "tb" : "";
    const token = service ? keys[service] : "";
    const direct = /\.(mp4|mkv|webm|m3u8)(\?|$)/i.test(hit.url);
    if (!service || !token || (direct && !hit.infoHash)) return hit;
    try {
      const next = await resolveDebrid({ data: { url: hit.url, infoHash: hit.infoHash, service, token } });
      return next.url ? { ...hit, url: next.url } : hit;
    } catch {
      return hit;
    }
  }

  function go(hit: StreamHit, video = selected, alts: StreamHit[] = streams || []) {
    sessionStorage.setItem(
      "pv:play",
      JSON.stringify({
        url: hit.url,
        type: detail.type,
        id: detail.id,
        name: detail.name,
        poster: detail.poster,
        background: detail.background,
        episodeId: video?.id || streamId,
        season: video?.season,
        episode: video?.episode,
        episodeTitle: video?.title,
        videos: detail.videos,
        episodesTotal: detail.videos.length,
        intro: hit.intro,
        chapters: hit.chapters,
        alts: alts.map((item) => item.url).filter((url) => url && url !== hit.url),
      }),
    );
    void navigate({ to: "/watch/$type/$id", params: { type: detail.type, id: detail.id } });
  }

  async function playBest() {
    const hits = streams || (await sources());
    if (!hits[0]) {
      setOpen(true);
      return;
    }
    go(await unlock(hits[0]), selected, hits);
  }

  function startHold() {
    held.current = false;
    holdTimer.current = window.setTimeout(() => {
      held.current = true;
      setOpen(true);
      void sources();
    }, 480);
  }

  function endHold() {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
    if (!held.current) void playBest();
  }

  async function playEpisode(forId: string, video: { id: string; season: number; episode: number; title: string }) {
    const hits = await sources(forId);
    if (!hits[0]) {
      setOpen(true);
      return;
    }
    go(await unlock(hits[0]), video, hits);
  }

  async function packFor(forId: string) {
    const pack = await loadStreams({
      data: {
        type: detail.type === "anime" ? "series" : detail.type,
        id: forId,
        timeout: usePiece.getState().addonTimeout,
        addons: addons.map((a) => ({ name: a.name, base: a.base })),
      },
    });
    usePiece.getState().setAddonHealth(pack.health);
    return pack.streams;
  }

  async function saveFile(forId: string, name: string) {
    const hits = await packFor(forId);
    const file = hits.find((hit) => fileLike(hit.url));
    if (!file) {
      setStreams(hits);
      setOpen(true);
      return;
    }
    addDownload({ id: forId, name, url: file.url, at: Date.now() });
    window.open(file.url, "_blank", "noreferrer");
  }

  async function downloadSeason() {
    const list = episodes.slice(0, 12);
    for (const episode of list) {
      const hits = await packFor(episode.id);
      const file = hits.find((hit) => fileLike(hit.url));
      if (!file) continue;
      addDownload({ id: episode.id, name: `${detail.name} S${episode.season}E${episode.episode}`, url: file.url, at: Date.now() });
      const link = document.createElement("a");
      link.href = file.url;
      link.download = "";
      link.rel = "noreferrer";
      link.target = "_blank";
      link.click();
    }
  }

  return (
    <Shell>
      <main className="pb-28">
        <section className="relative min-h-[68svh] bg-surface md:min-h-[78vh]">
          {detail.background || detail.poster ? (
            <img src={detail.background || detail.poster} alt="" className="absolute inset-0 h-full w-full object-cover object-top" />
          ) : null}
          <div className="hero-fade absolute inset-0" />
          <div className="relative z-10 flex min-h-[68svh] flex-col justify-end px-5 pb-6 md:min-h-[78vh] md:grid md:grid-cols-[minmax(0,1fr)_15rem] md:items-end md:gap-10 md:px-16 md:pb-12">
            <div>
              {detail.logo && !titlesAsText ? (
                <img src={detail.logo} alt="" className="max-h-24 w-auto object-contain" />
              ) : (
                <h1 className="font-display text-4xl text-fg uppercase md:text-6xl">{detail.name}</h1>
              )}
              <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-fg">
                {detail.imdbRating ? <span className="rounded bg-badge px-1.5 py-0.5 text-[11px] font-bold text-chip-on-fg">IMDb {detail.imdbRating}</span> : null}
                {[detail.year, detail.runtime, detail.genres?.slice(0, 3).join(" · ")].filter(Boolean).join(" · ")}
              </p>
              {detail.awards || detail.country ? (
                <p className="mt-2 text-xs text-fg">{[detail.awards, detail.country].filter(Boolean).join(" · ")}</p>
              ) : null}
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={startHold}
                  onPointerUp={endHold}
                  onPointerCancel={endHold}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setOpen(true);
                    void sources();
                  }}
                  className="inline-flex h-12 items-center gap-2 rounded-full bg-chip-on px-5 text-sm font-semibold text-chip-on-fg"
                >
                  <Play size={16} fill="currentColor" />
                  {progress && progress.position > 8 ? "Resume" : "Play"}
                </button>
                <Round icon={<Download size={18} />} label="Download" onClick={() => void saveFile(streamId, detail.name)} />
                <Round icon={<Plus size={18} />} label={saved ? "In my list" : "My list"} onClick={() => toggleLibrary(detail)} />
                <Round
                  icon={<Check size={18} />}
                  label={progress && progress.duration > 0 && progress.position / progress.duration > 0.9 ? "Watched" : "Mark watched"}
                  onClick={() => saveProgress({ ...detail, position: 100, duration: 100, updatedAt: Date.now() })}
                />
                {detail.trailer ? (
                  <button type="button" aria-label="Trailer" onClick={() => setTrailerOpen(true)} className="grid h-11 w-11 place-items-center rounded-full border border-line bg-bg/50 text-fg">
                    <Youtube size={18} />
                  </button>
                ) : null}
                <Round icon={<Eye size={18} />} label="Spoilers" onClick={() => setHideSpoilers(!hideSpoilers)} />
                <Round
                  icon={<Menu size={18} />}
                  label="Sources"
                  onClick={() => {
                    setOpen(true);
                    void sources();
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-faint">
                {streams?.length ? `${streams.length} sources ready. ` : "Sources load before Play when that is on. "}
                Plays the best stream. Hold Play to choose one.
              </p>
              <div className="mt-3 flex gap-2">
                {(["love", "like", "no"] as const).map((mark) => (
                  <button key={mark} type="button" onClick={() => setTaste(detail, mark)} className={`h-9 rounded-full px-3 text-xs ${taste === mark ? "bg-chip-on text-chip-on-fg" : "bg-chip text-fg"}`}>
                    {mark === "no" ? "Not for me" : mark === "love" ? "Love" : "Like"}
                  </button>
                ))}
              </div>
              {detail.guide ? <p className="mt-3 text-sm text-fg">Guide: {detail.guide}</p> : <p className="mt-3 text-xs text-faint">No parental guide was in this catalog entry.</p>}
              {detail.description ? <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">{detail.description}</p> : null}
            </div>
            {detail.poster ? (
              <img src={detail.poster} alt="" className="mt-4 hidden aspect-[2/3] w-full rounded-xl object-cover md:block" />
            ) : null}
          </div>
        </section>
        <div className="px-4 md:px-16">
          {detail.cast.length ? (
            <div className="no-scrollbar mt-6 flex gap-4 overflow-x-auto">
              {detail.cast.map((name) => (
                <Link key={name} to="/person/$name" params={{ name }} className="w-16 shrink-0 text-center">
                  <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-surface text-sm text-fg">{name.slice(0, 1)}</div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted">{name}</p>
                </Link>
              ))}
            </div>
          ) : null}
          {episodes.length ? (
            <section className="mt-8">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-fg">Episodes</h2>
                <button type="button" onClick={() => void downloadSeason()} className="text-sm text-muted">Download season</button>
              </div>
              <p className="text-xs text-faint">Hold an episode to choose its stream.</p>
              <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
                {seasons.map((n) => (
                  <button key={n} type="button" onClick={() => setSeason(n)} className={`h-9 shrink-0 rounded-full px-4 text-sm ${season === n ? "bg-chip-on text-chip-on-fg" : "bg-chip text-fg"}`}>Season {n}</button>
                ))}
              </div>
              <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-1">
                {episodes.map((video) => {
                  const order = video.season * 1000 + video.episode;
                  const hidden = hideSpoilers && order > reached + 1;
                  const upcoming = video.released ? new Date(video.released).getTime() > Date.now() : false;
                  return (
                    <button
                      key={video.id}
                      type="button"
                      onClick={() => {
                        setEpisodeId(video.id);
                        setStreams(null);
                        void playEpisode(video.id, video);
                      }}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        setEpisodeId(video.id);
                        setOpen(true);
                        void sources(video.id);
                      }}
                      className="ep-card text-left"
                    >
                      <span className="relative block aspect-video overflow-hidden rounded-2xl bg-surface">
                        {video.thumbnail ? <img src={video.thumbnail} alt="" className={`h-full w-full object-cover ${hidden || upcoming ? "spoiler-img" : ""}`} /> : null}
                        {upcoming ? <span className="absolute top-2 left-2 rounded-full bg-bg/80 px-2 py-1 text-[11px] text-fg">Upcoming · {video.released?.slice(0, 10)}</span> : null}
                        {hidden && !upcoming ? <span className="absolute inset-0 grid place-items-center text-fg"><Eye size={18} /></span> : null}
                      </span>
                      <span className="mt-2 block text-sm text-fg">{video.episode}. {hidden ? "Hidden" : video.title}{video.rating ? ` · ${video.rating}` : ""}</span>
                      <span className="mt-1 line-clamp-2 block text-xs text-muted">
                        {upcoming ? "Expected later." : hidden ? "No spoilers until you get here." : video.overview}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}
          {related.length > 1 ? (
            <section className="mt-8">
              <h2 className="text-lg font-semibold text-fg">Collection</h2>
              <p className="text-xs text-faint">{related.length + 1} titles sharing this name, newest last.</p>
              <div className="mt-3 grid gap-2">
                {related.map((item) => (
                  <Link key={item.id} to="/title/$type/$id" params={{ type: item.type, id: item.id }} className="flex items-center gap-3 rounded-2xl bg-surface p-2">
                    <img src={item.poster || ""} alt="" className="h-16 w-11 rounded-lg object-cover" />
                    <span>
                      <span className="block text-sm text-fg">{item.name}</span>
                      <span className="block text-xs text-muted">{item.year}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          <p className="mt-6 text-xs text-faint">{kindLabel(detail.type)}</p>
        </div>
      </main>
      {open ? (
        <div className="fixed inset-0 z-40 grid place-items-end bg-bg/70">
          <div className="sheet max-h-[70vh] w-full overflow-y-auto rounded-t-3xl p-5 md:mx-auto md:mb-8 md:max-w-lg md:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-fg">Sources</h2>
              <button onClick={() => setOpen(false)} className="text-sm text-muted">Close</button>
            </div>
            {busy ? <p className="mt-4 text-sm text-muted">Checking addons…</p> : null}
            {!busy && streams && !streams.length ? (
              <p className="mt-4 text-sm text-muted">No playable links. Paste a stream addon in Settings.</p>
            ) : null}
            <ul className="mt-3">
              {(streams || []).map((stream) => (
                <li key={stream.url} className="flex items-center border-t border-line">
                  <button onClick={() => go(stream)} className="flex-1 py-3 text-left">
                    <p className="text-sm text-fg">{stream.name}</p>
                    <p className="text-xs text-faint">{stream.addon}</p>
                  </button>
                  {fileLike(stream.url) ? (
                    <button
                      className="text-xs text-muted"
                      onClick={() => {
                        addDownload({ id: streamId, name: detail.name, url: stream.url, at: Date.now() });
                        window.open(stream.url, "_blank", "noreferrer");
                      }}
                    >
                      Save
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      {trailerOpen && detail.trailer ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-bg/80 p-4">
          <div className="w-full max-w-3xl">
            {detail.trailer.startsWith("http") ? (
              <video src={detail.trailer} controls autoPlay className="aspect-video w-full bg-bg" />
            ) : (
              <iframe title="Trailer" src={`https://www.youtube-nocookie.com/embed/${detail.trailer}`} className="aspect-video w-full" allow="autoplay; encrypted-media" />
            )}
            <button type="button" onClick={() => setTrailerOpen(false)} className="mt-3 h-10 rounded-full bg-chip px-4 text-sm text-fg">
              Close
            </button>
          </div>
        </div>
      ) : null}
    </Shell>
  );
}

function Round({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid h-11 w-11 place-items-center rounded-full border border-line bg-bg/50 text-fg">
      {icon}
    </button>
  );
}
