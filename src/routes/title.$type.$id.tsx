import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, Download, Eye, Menu, Play, Plus, Youtube } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Shell } from "@/components/shell";
import { ImdbMark, TitleMark } from "@/components/media";
import { loadDetail, loadStreams, resolveDebrid, searchTitles } from "@/lib/media.functions";
import { fileLike, kindLabel, usePiece } from "@/lib/store";
import { seanimeEpisodeSources } from "@/lib/seanime";
import type { CastMember, Kind, StreamHit, Title, TrailerClip } from "@/lib/types";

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
  const detail = rememberCard(Route.useLoaderData().detail);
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
  const opener = detail.videos.find((video) => video.season > 0) || detail.videos[0];
  const [trailerId, setTrailerId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [streams, setStreams] = useState<StreamHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [season, setSeason] = useState(opener?.season || 1);
  const [episodeId, setEpisodeId] = useState(opener?.id || "");
  const [epQuery, setEpQuery] = useState("");
  const [related, setRelated] = useState<Title[]>([]);
  const [playNote, setPlayNote] = useState("");

  const seasons = [...new Set(detail.videos.map((v) => v.season))].sort((a, b) => a - b);
  const episodes = detail.videos.filter((v) => v.season === season);
  const listed = episodes.filter((video) => {
    const q = epQuery.trim().toLowerCase();
    if (!q) return true;
    return `${video.episode} ${video.title} ${video.overview || ""}`.toLowerCase().includes(q);
  });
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
    const key = `${detail.type}:${detail.id}`;
    if (sessionStorage.getItem("pv:autoplay") !== key) return;
    sessionStorage.removeItem("pv:autoplay");
    void playBest();
    // The hero asked to play this title once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.id, detail.type]);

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
      const state = usePiece.getState();
      const pack = await loadStreams({
        data: {
          type: detail.type === "anime" ? "series" : detail.type,
          id: forId,
          timeout: state.addonTimeout,
          slow: state.addons.filter((addon) => state.addonHealth[addon.name]?.status === "slow").map((addon) => addon.name),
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
    void sources(streamId);
    // Prefetch the episode that Play will open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.id, streamId, prefetch, seanime, addons.length]);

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
        alts: alts.filter((item) => item.url && item.url !== hit.url).map((item) => ({ url: item.url, infoHash: item.infoHash })),
      }),
    );
    void navigate({ to: "/watch/$type/$id", params: { type: detail.type, id: detail.id } });
  }

  async function playBest() {
    setPlayNote("Looking for a stream…");
    const hits = streams?.length ? streams : await sources(streamId);
    const chosen = hits.find((hit) => hit.url.startsWith("http"));
    if (!chosen) {
      setStreams(hits);
      setOpen(true);
      setPlayNote(hits.length ? "That source has no link to play. Pick another one." : "No addon returned a stream.");
      return;
    }
    const unlocked = await unlock(chosen);
    if (!unlocked.url.startsWith("http")) {
      setStreams(hits);
      setOpen(true);
      setPlayNote("Debrid did not return a playable link. Pick another source.");
      return;
    }
    go(unlocked, selected, hits);
  }

  async function playEpisode(forId: string, video: { id: string; season: number; episode: number; title: string }) {
    setPlayNote("Looking for a stream…");
    const hits = await sources(forId);
    const chosen = hits.find((hit) => hit.url.startsWith("http"));
    if (!chosen) {
      setStreams(hits);
      setOpen(true);
      setPlayNote(hits.length ? "That source has no link to play. Pick another one." : "No addon returned a stream.");
      return;
    }
    const unlocked = await unlock(chosen);
    if (!unlocked.url.startsWith("http")) {
      setStreams(hits);
      setOpen(true);
      setPlayNote("Debrid did not return a playable link. Pick another source.");
      return;
    }
    go(unlocked, video, hits);
  }

  async function packFor(forId: string) {
    const pack = await loadStreams({
      data: {
        type: detail.type === "anime" ? "series" : detail.type,
        id: forId,
        timeout: usePiece.getState().addonTimeout,
        slow: usePiece.getState().addons.filter((addon) => usePiece.getState().addonHealth[addon.name]?.status === "slow").map((addon) => addon.name),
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
      <main className="min-h-screen bg-black pb-24 text-white">
        {detail.type === "movie" ? (
          <div className="relative min-h-[88svh]">
            {detail.background || detail.poster ? (
              <img src={detail.background || detail.poster} alt="" className="absolute inset-0 h-full w-full object-cover object-[center_20%]" />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-r from-black via-black/75 to-black/10" />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/35" />
            <div className="relative z-10 max-w-2xl px-5 pt-16 pb-12 md:px-14 md:pt-20">
              <button type="button" onClick={() => navigate({ to: "/discover" })} className="mb-6 text-sm text-zinc-200">Back</button>
              {titlesAsText ? <h1 className="text-4xl font-semibold text-white md:text-6xl">{detail.name}</h1> : <TitleMark name={detail.name} logo={detail.logo} />}
              <p className="mt-4 text-sm text-zinc-100">
                {[kindLabel(detail.type), detail.genres?.[0], detail.runtime, detail.year].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-3 flex flex-wrap items-center gap-2">
                {detail.guide ? <span className="rounded border border-white/40 px-1.5 py-0.5 text-[11px] text-white">{detail.guide}</span> : null}
                <span className="rounded border border-white/40 px-1.5 py-0.5 text-[11px] tracking-wide text-white">RELEASED</span>
                <ImdbMark rating={detail.imdbRating} />
              </p>
              {detail.genres?.length ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {detail.genres.slice(0, 4).map((genre) => (
                    <span key={genre} className="rounded-full border border-white/25 bg-black/40 px-3 py-1 text-sm">{genre}</span>
                  ))}
                </div>
              ) : null}
              {detail.description ? <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-zinc-100">{detail.description}</p> : null}
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void playBest()} onContextMenu={(e) => { e.preventDefault(); setOpen(true); void sources(); }} className="inline-flex h-12 items-center gap-2 rounded-md bg-white px-6 text-sm font-semibold text-black">
                  <Play size={16} fill="currentColor" />
                  {progress && progress.position > 8 ? "Resume" : "Play"}
                </button>
                {detail.trailer ? <Round icon={<Youtube size={18} />} label="Trailer" onClick={() => setTrailerId(detail.trailer || null)} /> : null}
                <Round icon={<Plus size={18} />} label={saved ? "In my list" : "My list"} onClick={() => toggleLibrary(detail)} />
                <Round icon={<Check size={18} />} label="Mark watched" onClick={() => saveProgress({ ...detail, position: 100, duration: 100, updatedAt: Date.now() })} />
                <Round icon={<Menu size={18} />} label="Sources" onClick={() => { setOpen(true); void sources(); }} />
              </div>
              {playNote ? <p className="mt-3 max-w-md text-sm text-zinc-200">{playNote}</p> : null}
              {detail.id.startsWith("tt") ? <a className="mt-4 inline-block text-xs text-zinc-300" href={`https://www.imdb.com/title/${detail.id}/parentalguide`} target="_blank" rel="noreferrer">Parental guide{detail.guide ? ` · ${detail.guide}` : ""}</a> : null}
              <div className="mt-4 flex gap-2 text-sm">
                {(["love", "like", "no"] as const).map((value) => (
                  <button key={value} type="button" onClick={() => setTaste(detail, value)} className={`h-9 rounded-full px-3 ${taste === value ? "bg-white text-black" : "bg-white/10 text-white"}`}>
                    {value === "no" ? "Not for me" : value === "love" ? "Love" : "Like"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="relative min-h-screen">
            {detail.background || detail.poster ? (
              <img src={detail.background || detail.poster} alt="" className="absolute inset-0 h-full w-full object-cover object-[center_15%]" />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/45 to-transparent" />
            <div className="relative z-10 grid min-h-screen lg:grid-cols-[minmax(0,1fr)_23rem]">
              <div className="flex flex-col justify-end px-5 py-8 md:justify-center md:px-12">
                <button type="button" onClick={() => navigate({ to: "/discover" })} className="mb-5 w-fit text-sm text-zinc-300">Back</button>
                {titlesAsText ? <h1 className="text-4xl font-semibold md:text-5xl">{detail.name}</h1> : <TitleMark name={detail.name} logo={detail.logo} />}
                <p className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                  {detail.year ? <span>{detail.year}</span> : null}
                  {detail.runtime ? <span>{detail.runtime}</span> : null}
                  <ImdbMark rating={detail.imdbRating} />
                </p>
                {detail.genres?.length ? (
                  <>
                    <p className="mt-5 text-[11px] font-semibold tracking-[0.16em] text-white/55">GENRES</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {detail.genres.slice(0, 4).map((genre) => (
                        <span key={genre} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-sm">{genre}</span>
                      ))}
                    </div>
                  </>
                ) : null}
                {detail.cast.length ? (
                  <>
                    <p className="mt-5 text-[11px] font-semibold tracking-[0.16em] text-white/55">CAST</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {detail.cast.slice(0, 8).map((name) => (
                        <Link key={name} to="/person/$name" params={{ name }} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-sm text-white">{name}</Link>
                      ))}
                    </div>
                  </>
                ) : null}
                {detail.description ? (
                  <>
                    <p className="mt-5 text-[11px] font-semibold tracking-[0.16em] text-white/55">SUMMARY</p>
                    <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-white">{detail.description}</p>
                  </>
                ) : null}
                <div className="mt-6 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => void playBest()} onContextMenu={(e) => { e.preventDefault(); setOpen(true); void sources(); }} className="inline-flex h-11 items-center gap-2 rounded-md bg-white px-5 text-sm font-semibold text-black">
                    <Play size={16} fill="currentColor" />
                    {progress && progress.position > 8 ? "Resume" : "Play"}
                  </button>
                  {detail.trailer ? <Round icon={<Youtube size={18} />} label="Trailer" onClick={() => setTrailerId(detail.trailer || null)} /> : null}
                  <Round icon={<Download size={18} />} label="Download" onClick={() => void saveFile(streamId, detail.name)} />
                  <Round icon={<Plus size={18} />} label={saved ? "In my list" : "My list"} onClick={() => toggleLibrary(detail)} />
                  <Round icon={<Eye size={18} />} label="Spoilers" onClick={() => setHideSpoilers(!hideSpoilers)} />
                </div>
                {playNote ? <p className="mt-3 max-w-md text-sm text-zinc-200">{playNote}</p> : null}
                <div className="mt-4 flex flex-wrap gap-2 text-sm">
                  {(["love", "like", "no"] as const).map((value) => (
                    <button key={value} type="button" onClick={() => setTaste(detail, value)} className={`h-9 rounded-full px-3 ${taste === value ? "bg-white text-black" : "bg-white/10 text-white"}`}>
                      {value === "no" ? "Not for me" : value === "love" ? "Love" : "Like"}
                    </button>
                  ))}
                  {detail.id.startsWith("tt") ? <a className="inline-flex h-9 items-center text-xs text-zinc-300" href={`https://www.imdb.com/title/${detail.id}/parentalguide`} target="_blank" rel="noreferrer">Parental guide{detail.guide ? ` · ${detail.guide}` : ""}</a> : null}
                </div>
                {episodes.length ? (
                  <div className="mt-6 lg:hidden">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-white/55">EPISODES</p>
                    <div className="no-scrollbar mt-2 flex gap-3 overflow-x-auto pb-1">
                      {episodes.slice(0, 12).map((video) => (
                        <button
                          key={video.id}
                          type="button"
                          onClick={() => {
                            setEpisodeId(video.id);
                            setStreams(null);
                            void playEpisode(video.id, video);
                          }}
                          className="w-44 shrink-0 text-left"
                        >
                          <span className="block aspect-video overflow-hidden rounded-lg bg-[#222]">
                            {video.thumbnail ? <img src={video.thumbnail} alt="" className="h-full w-full object-cover" /> : null}
                          </span>
                          <span className="mt-1 block text-sm font-semibold">{video.episode}. {video.title}{video.rating ? ` · ${video.rating}` : ""}</span>
                          {video.overview ? <span className="mt-0.5 line-clamp-2 text-xs text-white/70">{video.overview}</span> : null}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
              <aside className="hidden bg-black/75 p-4 lg:block lg:border-l lg:border-white/10">
                <div className="flex items-center gap-2">
                  <select value={season} onChange={(event) => setSeason(Number(event.target.value))} className="h-10 flex-1 rounded-lg border border-white/10 bg-[#1a1a1a] px-3 text-sm text-white">
                    {seasons.map((n) => (
                      <option key={n} value={n}>{n === 0 ? "Specials" : `Season ${n}`}</option>
                    ))}
                  </select>
                  <span className="shrink-0 text-xs text-zinc-400">{listed.length} episodes</span>
                </div>
                <input value={epQuery} onChange={(event) => setEpQuery(event.target.value)} placeholder="Search videos" className="mt-3 h-10 w-full rounded-lg border border-white/10 bg-[#1a1a1a] px-3 text-sm outline-none" />
                <ul className="mt-3 max-h-[72vh] space-y-2 overflow-y-auto pr-1">
                  {listed.map((video) => {
                    const order = video.season * 1000 + video.episode;
                    const hidden = hideSpoilers && order > reached + 1;
                    return (
                      <li key={video.id}>
                        <button type="button" onClick={() => { setEpisodeId(video.id); setStreams(null); void playEpisode(video.id, video); }} onContextMenu={(event) => { event.preventDefault(); setEpisodeId(video.id); setOpen(true); void sources(video.id); }} className={`flex w-full gap-3 rounded-xl p-2 text-left ${episodeId === video.id ? "outline outline-accent" : ""}`}>
                          <span className="relative block h-14 w-24 shrink-0 overflow-hidden rounded-md bg-[#222]">
                            {video.thumbnail ? <img src={video.thumbnail} alt="" className={`h-full w-full object-cover ${hidden ? "spoiler-img" : ""}`} /> : null}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold">{video.episode}. {hidden ? "Hidden" : video.title}{!hidden && video.rating ? ` · ${video.rating}` : ""}</span>
                            <span className="mt-0.5 line-clamp-2 text-xs text-zinc-400">{hidden ? "No spoilers until you get here." : video.overview}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </aside>
            </div>
          </div>
        )}
        <CastStrip people={detail.people} />
        <TrailerStrip clips={detail.trailers} onOpen={setTrailerId} />
        <FactList
          title={detail.type === "movie" ? "Movie details" : "Show details"}
          rows={[
            ["Status", detail.type === "movie" ? "Released" : detail.status || ""],
            ["Released", detail.released || detail.year || ""],
            ["Runtime", detail.runtime || ""],
            ["Certification", detail.guide || ""],
            ["Director", detail.director || ""],
            ["Country", detail.country || ""],
            ["IMDb", detail.imdbRating || ""],
            ["Awards", detail.awards || ""],
          ]}
        />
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
                  <button onClick={() => void unlock(stream).then((hit) => go(hit))} className="flex-1 py-3 text-left">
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
      {trailerId ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-bg/80 p-4">
          <div className="w-full max-w-3xl">
            {trailerId.startsWith("http") ? (
              <video src={trailerId} controls autoPlay className="aspect-video w-full bg-bg" />
            ) : (
              <iframe title="Trailer" src={`https://www.youtube-nocookie.com/embed/${trailerId}`} className="aspect-video w-full" allow="autoplay; encrypted-media" />
            )}
            <button type="button" onClick={() => setTrailerId(null)} className="mt-3 h-10 rounded-full bg-chip px-4 text-sm text-fg">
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
    <button type="button" aria-label={label} onClick={onClick} className="grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/50 text-white">
      {icon}
    </button>
  );
}

function CastStrip({ people }: { people: CastMember[] }) {
  if (!people.length) return null;
  return (
    <section className="px-5 py-8 md:px-14">
      <h2 className="text-lg font-semibold text-white">Cast</h2>
      <div className="no-scrollbar mt-4 flex gap-4 overflow-x-auto pb-1">
        {people.map((person) => (
          <Link key={person.name} to="/person/$name" params={{ name: person.name }} className="w-[4.5rem] shrink-0 text-center">
            <span className="mx-auto grid h-[4.5rem] w-[4.5rem] place-items-center overflow-hidden rounded-full bg-zinc-800 text-sm font-semibold text-white">
              {person.photo ? <img src={person.photo} alt="" className="h-full w-full object-cover" /> : person.name.slice(0, 1)}
            </span>
            <span className="mt-2 line-clamp-2 text-xs text-white">{person.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function TrailerStrip({ clips, onOpen }: { clips: TrailerClip[]; onOpen: (id: string) => void }) {
  if (!clips.length) return null;
  return (
    <section className="px-5 pb-4 md:px-14">
      <h2 className="text-lg font-semibold text-white">Trailers</h2>
      <div className="no-scrollbar mt-4 flex gap-3 overflow-x-auto pb-1">
        {clips.map((clip) => (
          <button key={clip.id} type="button" onClick={() => onOpen(clip.id)} className="w-56 shrink-0 text-left">
            <span className="block aspect-video overflow-hidden rounded-lg bg-zinc-900">
              <img src={`https://i.ytimg.com/vi/${clip.id}/hqdefault.jpg`} alt="" className="h-full w-full object-cover" />
            </span>
            <span className="mt-2 block truncate text-sm text-white">{clip.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function FactList({ title, rows }: { title: string; rows: [string, string][] }) {
  const shown = rows.filter(([, value]) => value);
  if (!shown.length) return null;
  return (
    <section className="px-5 pt-4 pb-8 md:px-14">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      <dl className="mt-3 max-w-xl">
        {shown.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[9rem_1fr] gap-3 border-t border-white/10 py-2 text-sm">
            <dt className="text-zinc-400">{label}</dt>
            <dd className="text-white">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function rememberCard<T extends { id: string; type: string; name: string; poster?: string; background?: string; logo?: string; description?: string; year?: string; imdbRating?: string; genres?: string[] }>(detail: T): T {
  if (typeof sessionStorage === "undefined") return detail;
  try {
    const raw = sessionStorage.getItem("pv:card");
    if (!raw) return detail;
    const card = JSON.parse(raw) as T;
    if (card.id !== detail.id || card.type !== detail.type) return detail;
    const unnamed = !detail.name || detail.name === detail.id;
    return {
      ...detail,
      name: unnamed ? card.name : detail.name,
      poster: detail.poster || card.poster,
      background: detail.background || card.background,
      logo: detail.logo || card.logo,
      description: detail.description || card.description,
      year: detail.year || card.year,
      imdbRating: detail.imdbRating || card.imdbRating,
      genres: detail.genres?.length ? detail.genres : card.genres,
    };
  } catch {
    return detail;
  }
}
