import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check, Download, Eye, Menu, Play, Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Shell } from "@/components/shell";
import { Row, TitleMark } from "@/components/media";
import { highestRated, ratingLinks, songLinks } from "@/lib/kit";
import { streamBoost } from "@/lib/house";
import { UsenetBox } from "@/components/usenet-box";
import { animeIds, loadBestMeta, loadDetail, loadFanart, loadScores, loadSequel, loadStreams, loadTheme, resolveDebrid, searchTitles, type ScoreCard } from "@/lib/media.functions";
import { fileLike, playAddons, usePiece } from "@/lib/store";
import { seanimeEpisodeSources } from "@/lib/seanime";
import type { CastMember, Detail, Kind, StreamHit, Title, TrailerClip } from "@/lib/types";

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
  const loaded = rememberCard(Route.useLoaderData().detail);
  const [fromAddon, setFromAddon] = useState<Detail | null>(null);
  const detail = mergeDetail(loaded, fromAddon);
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
  const savedSpot = progress && (progress.episode != null || progress.episodeId)
    ? detail.videos.find((video) => (progress.episodeId && video.id === progress.episodeId) || (video.season === Number(progress.season) && video.episode === Number(progress.episode)))
    : undefined;
  const [trailerId, setTrailerId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [streams, setStreams] = useState<StreamHit[] | null>(null);
  const [sourceOnly, setSourceOnly] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [season, setSeason] = useState(savedSpot?.season || opener?.season || 1);
  const [episodeId, setEpisodeId] = useState(savedSpot?.id || opener?.id || "");
  const [epQuery, setEpQuery] = useState("");
  const [epNewest, setEpNewest] = useState(false);
  const [related, setRelated] = useState<Title[]>([]);
  const [sequel, setSequel] = useState<Title | null>(null);
  const [themeName, setThemeName] = useState("");
  const [fanart, setFanart] = useState({ logo: "", background: "" });
  const [playNote, setPlayNote] = useState("");
  const [reviews, setReviews] = useState(false);
  const [metaReady, setMetaReady] = useState(false);
  const [scores, setScores] = useState<ScoreCard>({});
  const [omdbKey, setOmdbKey] = useState("");
  const trakt = usePiece((s) => s.trakt);

  const seasons = [...new Set(detail.videos.map((v) => v.season))].sort((a, b) => a - b);
  const episodes = detail.videos.filter((v) => v.season === season);
  const listed = episodes.filter((video) => {
    const q = epQuery.trim().toLowerCase();
    if (!q) return true;
    return `${video.episode} ${video.title} ${video.overview || ""}`.toLowerCase().includes(q);
  });
  const shown = epNewest ? [...listed].reverse() : listed;
  const bestRating = highestRated(shown);
  const selected = detail.videos.find((v) => v.id === episodeId) || episodes[0];
  const streamId = detail.type === "movie" ? detail.id : selected?.id || detail.id;

  useEffect(() => {
    let stored = "";
    try {
      stored = localStorage.getItem("pv:omdb") || "";
    } catch {
      stored = "";
    }
    setOmdbKey(stored);
    let cancel = false;
    void loadScores({
      data: {
        imdb: detail.id.startsWith("tt") ? detail.id : detail.playId,
        type: detail.type,
        omdbKey: stored,
        trakt,
      },
    })
      .then((row) => {
        if (!cancel) setScores(row);
      })
      .catch(() => {
        if (!cancel) setScores({});
      });
    return () => {
      cancel = true;
    };
  }, [detail.id, detail.playId, detail.type, trakt]);

  useEffect(() => {
    if (sessionStorage.getItem("pv:open-sources") !== "1") return;
    sessionStorage.removeItem("pv:open-sources");
    setOpen(true);
    setPlayNote("That source had no direct link. Pick another one, or add a debrid key.");
    void sources(streamId);
    // The player sent this title back because the link could not start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.id]);

  useEffect(() => {
    const pending = sessionStorage.getItem("pv:pending-episode");
    if (pending) {
      sessionStorage.removeItem("pv:pending-episode");
      const video = detail.videos.find((item) => item.id === pending);
      if (video) {
        setSeason(video.season);
        setEpisodeId(video.id);
        return;
      }
    }
    const spot = hintedEpisode() || progress;
    if (spot?.episode == null && !spot?.episodeId) return;
    const video = detail.videos.find((item) => (spot.episodeId && item.id === spot.episodeId) || (Number(item.season) === Number(spot.season) && Number(item.episode) === Number(spot.episode)));
    if (!video) return;
    setSeason(video.season);
    setEpisodeId(video.id);
  }, [detail.id, detail.videos, progress?.season, progress?.episode]);

  useEffect(() => {
    const key = `${detail.type}:${detail.id}`;
    if (sessionStorage.getItem("pv:autoplay") !== key) return;
    if (detail.type !== "movie" && !detail.videos.length && !metaReady) return;
    sessionStorage.removeItem("pv:autoplay");
    void playBest();
    // Wait until the episode list exists so continue watching does not restart at episode 1.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.id, detail.type, detail.videos.length, metaReady]);

  useEffect(() => {
    const addons = usePiece.getState().addons;
    const bases = [loaded.from || "", ...addons.map((addon) => addon.base)].filter(
      (base, index, all) => base.startsWith("https://") && all.indexOf(base) === index,
    );
    if (!bases.length) return;
    let cancel = false;
    void loadBestMeta({ data: { id: loaded.id, type: streamResource(loaded), bases } })
      .then((meta) => {
        if (!cancel) setFromAddon(meta);
      })
      .catch(() => {
        if (!cancel) setFromAddon(null);
      })
      .finally(() => {
        if (!cancel) setMetaReady(true);
      });
    return () => {
      cancel = true;
    };
  }, [loaded.id, loaded.type, loaded.streamType, loaded.from]);

  useEffect(() => {
    const q = detail.name.replace(/\s+\d+$/, "").replace(/:\s+.*/, "");
    if (q.length < 3) return;
    void searchTitles({ data: { q } })
      .then((rows) => setRelated(rows.filter((r) => r.id !== detail.id).slice(0, 8)))
      .catch(() => setRelated([]));
  }, [detail.id, detail.name]);

  useEffect(() => {
    const key = usePiece.getState().extra.fanartKey;
    const imdb = detail.id.startsWith("tt") ? detail.id : detail.playId || "";
    if (!key || !imdb.startsWith("tt")) return;
    let cancel = false;
    void loadFanart({ data: { key, imdb } }).then((art) => {
      if (!cancel) setFanart(art);
    }).catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [detail.id, detail.playId]);

  useEffect(() => {
    if (detail.type !== "anime") return;
    let cancel = false;
    void loadTheme({ data: { name: detail.name } }).then((row) => {
      if (!cancel) setThemeName(row.name);
    }).catch(() => undefined);
    void loadSequel({ data: { id: /^\d+$/.test(detail.id) ? detail.id : "", name: detail.name } }).then((row) => {
      if (!cancel) setSequel(row);
    }).catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [detail.id, detail.name, detail.type]);

  async function sources(forId = streamId, quick = false, only = sourceOnly) {
    setBusy(true);
    try {
      const state = usePiece.getState();
      let id = forId;
      let altId = streamAlt(detail, forId);
      let type = streamResource(detail);
      if (detail.type === "anime" && /^\d{1,12}$/.test(detail.id)) {
        const mapped = await animeIds({ data: { id: detail.id } }).catch(() => ({ imdb: "", kitsu: "" }));
        const parts = forId.split(":");
        const episodeNo = parts.at(-1) || "";
        const seasonNo = parts.at(-2) || "";
        const hasEpisode = forId !== detail.id && /^\d+$/.test(episodeNo);
        if (mapped.kitsu) {
          id = hasEpisode ? `kitsu:${mapped.kitsu}:${episodeNo}` : `kitsu:${mapped.kitsu}`;
          type = "anime";
        }
        if (mapped.imdb) {
          const imdbId = hasEpisode && /^\d+$/.test(seasonNo) ? `${mapped.imdb}:${seasonNo}:${episodeNo}` : mapped.imdb;
          if (mapped.kitsu) altId = imdbId;
          else id = imdbId;
        }
      }
      const list = playAddons(state.addons).filter((addon) => !only.length || only.includes(addon.name));
      const slow = state.addons.filter((addon) => state.addonHealth[addon.name]?.status === "slow").map((addon) => addon.name);
      let hits: StreamHit[] = [];
      setStreams([]);
      for (let index = 0; index < list.length; index += 5) {
        const pack = await loadStreams({
          data: {
            type,
            id,
            altId,
            timeout: index === 0 ? 8 : Math.max(12, state.addonTimeout),
            slow,
            prefer: state.extra.preferQuality,
            boost: streamBoost(state.extra),
            addons: list.slice(index, index + 5),
          },
        });
        usePiece.getState().setAddonHealth(pack.health);
        if (!pack.streams.length) continue;
        hits = [...hits, ...pack.streams];
        setStreams([...hits]);
        if (quick && hits.some((hit) => hit.url.startsWith("http"))) {
          const rest = list.slice(index + 5);
          if (rest.length) {
            void loadStreams({
              data: { type, id, altId, timeout: Math.max(12, state.addonTimeout), slow, prefer: state.extra.preferQuality, boost: streamBoost(state.extra), addons: rest },
            }).then((more) => {
              setStreams((current) => [...(current || []), ...more.streams]);
            }).catch(() => undefined);
          }
          break;
        }
      }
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
      const alt = streamAlt(detail, forId);
      if (alt && !hits.some((hit) => hit.url.startsWith("http") || hit.infoHash)) {
        const again = await loadStreams({
          data: {
            type: streamResource(detail),
            id: alt,
            altId: streamAlt(detail, alt),
            timeout: Math.max(20, state.addonTimeout),
            slow: state.addons.filter((addon) => state.addonHealth[addon.name]?.status === "slow").map((addon) => addon.name),
            addons: list,
          },
        });
        if (again.streams.length) hits = again.streams;
      }
      if (!hits.length && detail.name && detail.name !== detail.id) {
        const found = await searchTitles({
          data: { q: detail.name.replace(/\s+\(\d{4}\)$/, "").slice(0, 80), addons: [] },
        }).catch(() => []);
        const match =
          found.find((row) => row.id.startsWith("tt") && row.name.toLowerCase() === detail.name.toLowerCase()) ||
          found.find((row) => row.id.startsWith("tt"));
        if (match && !forId.startsWith(match.id)) {
          const parts = forId.split(":");
          const seasonNo = parts.at(-2) || "";
          const episodeNo = parts.at(-1) || "";
          const altId =
            parts.length >= 3 && /^\d+$/.test(seasonNo) && /^\d+$/.test(episodeNo)
              ? `${match.id}:${seasonNo}:${episodeNo}`
              : match.id;
          const again = await loadStreams({
            data: {
              type: match.type === "movie" ? "movie" : "series",
              id: altId,
              timeout: Math.max(20, state.addonTimeout),
              slow: state.addons.filter((addon) => state.addonHealth[addon.name]?.status === "slow").map((addon) => addon.name),
              addons: list,
            },
          });
          if (again.streams.length) hits = again.streams;
        }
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

  function hintedEpisode() {
    try {
      const raw = sessionStorage.getItem("pv:resume");
      if (!raw) return null;
      const row = JSON.parse(raw) as { season?: number; episode?: number; episodeId?: string };
      if (row.episode == null && !row.episodeId) return null;
      return row;
    } catch {
      return null;
    }
  }

  function episodeWindow(video?: { id: string; season: number; episode: number; title: string }) {
    const index = video ? detail.videos.findIndex((item) => item.id === video.id) : 0;
    const start = Math.max(0, (index < 0 ? 0 : index) - 4);
    return detail.videos.slice(start, start + 30).map((item) => ({
      id: item.id,
      title: item.title,
      season: item.season,
      episode: item.episode,
    }));
  }

  async function playableAddress(hit: StreamHit) {
    const direct = hit.url.trim();
    if (direct.startsWith("http") || direct.startsWith("blob:")) return direct;
    const hash = (hit.infoHash || "").replace(/[^a-f0-9]/gi, "");
    if (hash.length < 32) return "";
    const local = `http://127.0.0.1:11470/${hash}/${hit.fileIdx || 0}`;
    try {
      const res = await fetch(local, { headers: { Range: "bytes=0-1" }, signal: AbortSignal.timeout(1200) });
      if (res.ok || res.status === 206) return local;
    } catch {
      /* Stremio is not running on this computer */
    }
    return "";
  }

  async function go(hit: StreamHit, video = selected, alts: StreamHit[] = streams || []) {
    const url = await playableAddress(hit);
    if (!url.startsWith("http") && !url.startsWith("blob:")) {
      setOpen(true);
      setPlayNote("That source has no direct link. Add a debrid key in Settings, or leave Stremio open so Piece View can use it.");
      return;
    }
    if (hit.addon) usePiece.getState().setLastAddon(hit.addon);
    const prior = usePiece.getState().progress.find((row) => row.id === detail.id && row.type === detail.type);
    const movie = detail.type === "movie";
    const sameEpisode = Boolean(
      prior &&
        video &&
        ((prior.episodeId && prior.episodeId === video.id) ||
          (Number(prior.season) === Number(video.season) && Number(prior.episode) === Number(video.episode))),
    );
    const resumeAt = movie || sameEpisode ? (prior && prior.position > 8 ? prior.position : 0) : 0;
    saveProgress({
      id: detail.id,
      type: detail.type,
      name: detail.name,
      poster: detail.poster,
      background: detail.background,
      position: resumeAt > 8 ? resumeAt : 12,
      duration: (movie || sameEpisode) && prior && prior.duration > 60 ? prior.duration : Math.max(prior?.duration || 0, 1000),
      season: video?.season ?? prior?.season,
      episode: video?.episode ?? (movie ? prior?.episode : video?.episode),
      episodeId: video?.id || prior?.episodeId,
      episodeTitle: video?.title || prior?.episodeTitle,
      episodesTotal: detail.videos.length,
      streamUrl: url,
      updatedAt: Date.now(),
    });
    const payload = {
      url,
      infoHash: hit.infoHash,
      fileIdx: hit.fileIdx,
      type: detail.type,
      id: detail.id,
      name: detail.name,
      poster: detail.poster,
      background: detail.background,
      episodeId: video?.id || streamId,
      season: video?.season,
      episode: video?.episode,
      episodeTitle: video?.title,
      videos: episodeWindow(video),
      episodesTotal: detail.videos.length,
      intro: hit.intro,
      chapters: hit.chapters,
      headers: hit.headers,
      resume: resumeAt,
      alts: alts.filter((item) => item.url && item.url !== url).slice(0, 6).map((item) => ({ url: item.url, infoHash: item.infoHash, headers: item.headers })),
    };
    try {
      sessionStorage.setItem("pv:play", JSON.stringify(payload));
    } catch {
      sessionStorage.removeItem("pv:play");
      sessionStorage.setItem("pv:play", JSON.stringify({ ...payload, videos: episodeWindow(video).slice(0, 8), alts: [] }));
    }
    void navigate({ to: "/watch/$type/$id", params: { type: detail.type, id: detail.id } });
  }

  async function firstPlayable(hits: StreamHit[]) {
    const ranked = hits
      .filter((hit) => hit.url.startsWith("http"))
      .sort((a, b) => browserRank(b.url) - browserRank(a.url));
    for (const hit of ranked.slice(0, 8)) {
      const unlocked = await unlock(hit);
      if (unlocked.url.startsWith("http") && browserRank(unlocked.url) > 0) return unlocked;
    }
    const fallback = ranked.find((hit) => hit.url.startsWith("http"));
    if (fallback) {
      const unlocked = await unlock(fallback);
      if (unlocked.url.startsWith("http")) return unlocked;
    }
    for (const hit of hits.filter((item) => item.infoHash).slice(0, 3)) {
      const url = await playableAddress(hit);
      if (url.startsWith("http")) return { ...hit, url };
    }
    const keys = usePiece.getState().debrid;
    if (!keys.rd && !keys.ad && !keys.pm && !keys.tb) return null;
    for (const hit of hits.filter((item) => item.infoHash && !item.url.startsWith("http")).slice(0, 2)) {
      const unlocked = await unlock(hit);
      if (unlocked.url.startsWith("http")) return unlocked;
    }
    return null;
  }

  async function playBest() {
    setPlayNote("Looking for a stream…");
    const spot = usePiece.getState().progress.find((row) => row.id === detail.id && row.type === detail.type);
    const hinted = hintedEpisode();
    const video =
      detail.videos.find((item) => hinted?.episodeId && item.id === hinted.episodeId) ||
      detail.videos.find((item) => hinted?.episode != null && item.season === Number(hinted.season) && item.episode === Number(hinted.episode)) ||
      detail.videos.find((item) => spot?.episodeId && item.id === spot.episodeId) ||
      detail.videos.find((item) => spot?.episode != null && item.season === Number(spot.season) && item.episode === Number(spot.episode)) ||
      selected;
    const forId = detail.type === "movie" ? detail.id : video?.id || streamId;
    const hits = streams?.length && forId === streamId ? streams : await sources(forId, true);
    const chosen = await firstPlayable(hits);
    if (!chosen) {
      setStreams(hits);
      setOpen(true);
      setPlayNote(whyNot(hits));
      return;
    }
    go(chosen, video, hits);
  }

  async function playEpisode(forId: string, video: { id: string; season: number; episode: number; title: string }) {
    setPlayNote("Looking for a stream…");
    const hits = await sources(forId);
    const chosen = await firstPlayable(hits);
    if (!chosen) {
      setStreams(hits);
      setOpen(true);
      setPlayNote(whyNot(hits));
      return;
    }
    go(chosen, video, hits);
  }

  async function packFor(forId: string) {
    const pack = await loadStreams({
      data: {
        type: streamResource(detail),
        id: forId,
        altId: streamAlt(detail, forId),
        timeout: Math.max(20, usePiece.getState().addonTimeout),
        slow: usePiece.getState().addons.filter((addon) => usePiece.getState().addonHealth[addon.name]?.status === "slow").map((addon) => addon.name),
        prefer: usePiece.getState().extra.preferQuality,
        boost: streamBoost(usePiece.getState().extra),
        addons: playAddons(usePiece.getState().addons),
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
      <main className="relative min-h-[100svh] bg-black pb-16 text-white">
        {fanart.background || detail.background || detail.poster ? (
          <img src={fanart.background || detail.background || detail.poster} alt="" className="pointer-events-none fixed inset-0 h-full w-full object-cover object-[center_18%]" />
        ) : null}
        <div className="pointer-events-none fixed inset-0 bg-gradient-to-r from-black via-black/80 to-black/25" />
        <div className="pointer-events-none fixed inset-0 bg-gradient-to-t from-black via-transparent to-black/40" />
        <div className="relative z-10 flex min-h-[100svh] flex-col items-start gap-8 px-5 pt-6 pb-16 lg:flex-row lg:justify-between lg:px-10 lg:pt-16">
          <div className="w-full max-w-xl">
            <button type="button" onClick={() => navigate({ to: "/discover" })} className="text-sm text-white/60">← Home</button>
            <div className="mt-6">
              {titlesAsText ? <h1 className="text-5xl font-semibold tracking-tight text-white md:text-7xl">{detail.name}</h1> : <TitleMark name={detail.name} logo={fanart.logo || detail.logo} className="max-h-28 md:max-h-36" />}
            </div>
            <p className="mt-5 flex flex-wrap items-center gap-2 text-sm text-white/90">
              {detail.runtime ? <span>{detail.runtime}</span> : null}
              {detail.year ? <span>{String(detail.year).slice(0, 4)}</span> : null}
              {detail.imdbRating ? <ScoreBadge value={detail.imdbRating} label="IMDb" tone="imdb" /> : null}
              {scores.tomatoes ? <ScoreBadge value={scores.tomatoes} label="RT" tone="rt" /> : null}
              {scores.metacritic ? <ScoreBadge value={scores.metacritic} label="MC" tone="mc" /> : null}
              {scores.trakt ? <ScoreBadge value={scores.trakt} label="TRAKT" tone="trakt" /> : null}
              {detail.guide ? <span className="rounded border border-white/30 px-1.5 py-0.5 text-[11px] font-semibold">{detail.guide}</span> : null}
            </p>
            {detail.genres?.length ? (
              <div className="mt-5">
                <p className="text-[11px] font-semibold tracking-[0.18em] text-white/50">GENRES</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {detail.genres.slice(0, 6).map((genre) => (
                    <span key={genre} className="rounded-full border border-white/20 bg-black/35 px-3 py-1 text-sm">{genre}</span>
                  ))}
                </div>
              </div>
            ) : null}
            {(detail.people.length || detail.cast.length) ? (
              <div className="mt-4">
                <p className="text-[11px] font-semibold tracking-[0.18em] text-white/50">CAST</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(detail.people.length ? detail.people.map((person) => person.name) : detail.cast).slice(0, 8).map((name) => (
                    <Link key={name} to="/person/$name" params={{ name }} className="rounded-full border border-white/25 bg-black/40 px-3 py-1 text-sm">{name}</Link>
                  ))}
                </div>
              </div>
            ) : null}
            {detail.director ? (
              <div className="mt-4">
                <p className="text-[11px] font-semibold tracking-[0.18em] text-white/50">DIRECTORS</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {detail.director.split(",").slice(0, 4).map((name) => (
                    <span key={name} className="rounded-full border border-white/25 bg-black/40 px-3 py-1 text-sm">{name.trim()}</span>
                  ))}
                </div>
              </div>
            ) : null}
            {detail.description ? <p className="mt-4 line-clamp-4 max-w-lg text-sm leading-relaxed text-zinc-100">{detail.description}</p> : null}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void playBest()} onContextMenu={(e) => { e.preventDefault(); setOpen(true); void sources(); }} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-black">
                <Play size={16} fill="currentColor" />
                {progress && progress.position > 8 ? "Resume" : "Play"}
              </button>
              <button type="button" onClick={() => setTrailerId(detail.trailer || detail.trailers[0]?.id || null)} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-black">
                Trailer
              </button>
              <button type="button" onClick={() => setReviews(true)} className="inline-flex h-11 items-center gap-2 rounded-full border border-white/20 bg-black/50 px-4 text-sm font-semibold text-white">
                Reviews
              </button>
              {detail.type !== "movie" ? <Round icon={<Download size={18} />} label="Download season" onClick={() => void downloadSeason()} /> : <Round icon={<Download size={18} />} label="Download" onClick={() => void saveFile(streamId, detail.name)} />}
              <Round icon={<Plus size={18} />} label={saved ? "In my list" : "My list"} onClick={() => toggleLibrary(detail)} />
              <Round icon={<Check size={18} />} label="Mark watched" onClick={() => saveProgress({ ...detail, position: 100, duration: 100, updatedAt: Date.now() })} />
              <Round icon={<Menu size={18} />} label="Sources" onClick={() => { setOpen(true); void sources(); }} />
              {detail.type !== "movie" ? <Round icon={<Eye size={18} />} label="Spoilers" onClick={() => setHideSpoilers(!hideSpoilers)} /> : null}
            </div>
            {playNote ? <p className="mt-3 max-w-md text-sm text-zinc-200">{playNote}</p> : null}
            <UsenetBox name={detail.name} imdb={detail.id.startsWith("tt") ? detail.id : detail.playId} />
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              {(["love", "like", "no"] as const).map((value) => (
                <button key={value} type="button" onClick={() => setTaste(detail, value)} className={`h-9 rounded-full px-3 ${taste === value ? "bg-white text-black" : "bg-white/10 text-white"}`}>
                  {value === "no" ? "Not for me" : value === "love" ? "Love" : "Like"}
                </button>
              ))}
              {detail.id.startsWith("tt") ? <a className="inline-flex h-9 items-center text-xs text-zinc-300" href={`https://www.imdb.com/title/${detail.id}/parentalguide`} target="_blank" rel="noreferrer">Parental guide{detail.guide ? ` · ${detail.guide}` : ""}</a> : null}
            </div>
          </div>
          {detail.videos.length ? (
            <aside className="z-20 w-full max-w-md lg:sticky lg:top-20 lg:ml-auto lg:w-[28rem]">
              <div className="max-h-[78vh] overflow-hidden rounded-2xl border border-white/10 bg-black/70 backdrop-blur-md">
              <div className="flex items-center gap-2 px-3 py-3">
                <button type="button" className="text-sm text-white/80" onClick={() => {
                  const index = seasons.indexOf(season);
                  if (index > 0) setSeason(seasons[index - 1] || season);
                }}>Prev</button>
                <select value={season} onChange={(event) => setSeason(Number(event.target.value))} className="mx-auto h-9 rounded-full border border-white/15 bg-black/50 px-3 text-sm text-white">
                  {seasons.map((n) => (
                    <option key={n} value={n}>{n === 0 ? "Specials" : `Season ${n}`}</option>
                  ))}
                </select>
                <button type="button" className="text-sm text-white/80" onClick={() => {
                  const index = seasons.indexOf(season);
                  if (index >= 0 && index < seasons.length - 1) setSeason(seasons[index + 1] || season);
                }}>Next</button>
              </div>
              <label className="block px-3 pb-2">
                <input value={epQuery} onChange={(event) => setEpQuery(event.target.value)} placeholder="Search episodes" className="h-9 w-full rounded-lg border border-white/10 bg-black/40 px-3 text-sm outline-none" />
                <button type="button" onClick={() => setEpNewest((value) => !value)} className="mt-2 text-xs text-zinc-400">{epNewest ? "Newest first" : "Oldest first"}</button>
              </label>
              <div className="no-scrollbar max-h-[calc(78vh-6.5rem)] overflow-y-auto px-2 pb-3">
                {shown.map((video) => {
                  const hidden = hideSpoilers;
                  const label = hidden ? `Episode ${video.episode}` : video.title || `Episode ${video.episode}`;
                  return (
                    <button
                      key={video.id}
                      type="button"
                      onClick={() => { setEpisodeId(video.id); setStreams(null); void playEpisode(video.id, video); }}
                      onContextMenu={(event) => { event.preventDefault(); setEpisodeId(video.id); setOpen(true); void sources(video.id); }}
                      className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left ${episodeId === video.id ? "bg-white/15" : ""}`}
                    >
                      <span className="relative block h-14 w-24 shrink-0 overflow-hidden rounded-md bg-zinc-900">
                        <EpisodeThumb src={video.thumbnail} fallback={detail.poster || detail.background} />
                        <span className="absolute inset-0 bg-black/45" />
                        <span className="absolute inset-0 grid place-items-center text-sm font-semibold text-white">Ep {video.episode}</span>
                      </span>
                      <span className="min-w-0">
                        <span className={`block truncate text-sm font-medium text-white ${hidden ? "blur-[5px] select-none" : ""}`}>{label}</span>
                        {video.rating ? <span className={`text-xs ${Number(video.rating) === bestRating && bestRating > 0 ? "text-amber-300" : "text-zinc-400"}`}>{video.rating}{Number(video.rating) === bestRating && bestRating > 0 ? " · highest" : ""}</span> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
              </div>
            </aside>
          ) : null}
        </div>
        <div className="relative z-10 bg-gradient-to-b from-transparent to-black">
          <CastStrip people={detail.people} />
          <div className="flex flex-wrap gap-3 px-5 pt-4 text-sm text-zinc-300 md:px-12">
            {songLinks(detail.name, detail.type === "anime").map(([label, href]) => (
              <a key={label} href={href} target="_blank" rel="noreferrer" className="underline">{label}</a>
            ))}
            {themeName ? <span>Opening · {themeName}</span> : null}
          </div>
          {sequel ? <Row title="Sequel" items={[sequel]} /> : null}
          {related.length ? <Row title="More like this" items={related} /> : null}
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
        </div>
      </main>
      {open ? (
        <div className="fixed inset-0 z-40 grid place-items-end bg-bg/70">
          <div className="sheet max-h-[70vh] w-full overflow-y-auto rounded-t-3xl p-5 md:mx-auto md:mb-8 md:max-w-lg md:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-fg">Sources</h2>
              <button onClick={() => setOpen(false)} className="text-sm text-muted">Close</button>
            </div>
            <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
              <button type="button" onClick={() => { setSourceOnly([]); void sources(streamId, false, []); }} className={`h-8 shrink-0 rounded-full px-3 text-xs font-medium ${sourceOnly.length ? "bg-white/10 text-white" : "bg-white text-black"}`}>All</button>
              {playAddons(addons).map((addon) => (
                <button
                  key={addon.base}
                  type="button"
                  onClick={() => {
                    const next = sourceOnly.length === 1 && sourceOnly[0] === addon.name ? [] : [addon.name];
                    setSourceOnly(next);
                    void sources(streamId, true, next);
                  }}
                  className={`h-8 shrink-0 rounded-full px-3 text-xs font-medium ${sourceOnly.includes(addon.name) ? "bg-white text-black" : "bg-white/10 text-white"}`}
                >
                  {addon.name}
                </button>
              ))}
            </div>
            {playNote ? <p className="mt-3 text-sm text-amber-100">{playNote}</p> : null}
            {busy ? <p className="mt-4 text-sm text-muted">Checking addons…</p> : null}
            {!busy && streams && !streams.length ? (
              <p className="mt-4 text-sm text-muted">No playable links. Paste a stream addon in Settings.</p>
            ) : null}
            <ul className="mt-3">
              {groupStreams(streams || []).map((group) => (
                <li key={group.addon} className="border-t border-line py-2">
                  <p className="text-xs font-semibold tracking-wide text-[#a050f8]">{group.addon}</p>
                  {group.hits.map((stream, index) => (
                    <button key={`${stream.url}-${stream.infoHash || index}`} onClick={() => { void unlock(stream).then((hit) => go(hit)).catch(() => setPlayNote("That source did not open. Try the next one.")); }} className="block w-full rounded-lg px-1 py-2 text-left hover:bg-white/5">
                      <p className="text-sm text-fg">{stream.name}</p>
                      <p className="text-xs text-faint">{stream.url.startsWith("http") ? "Play this link" : "Torrent · needs your debrid key"}</p>
                    </button>
                  ))}
                </li>
              ))}
              {busy ? <li className="py-2 text-sm text-muted">Still asking the rest of your addons…</li> : null}
            </ul>
          </div>
        </div>
      ) : null}
      {reviews ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
          <div className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#141414] p-5 text-white">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Reviews</h2>
              <button type="button" onClick={() => setReviews(false)} className="text-sm text-zinc-300">Close</button>
            </div>
            <ul className="mt-4 divide-y divide-white/10">
              <ScoreRow label="IMDb" value={scores.imdb || (detail.imdbRating ? `${detail.imdbRating} / 10` : "")} />
              <ScoreRow label="Rotten Tomatoes" value={scores.tomatoes} />
              <ScoreRow label="Metacritic" value={scores.metacritic} />
              <ScoreRow label="Letterboxd" value="" />
              <ScoreRow label="Trakt" value={scores.trakt} />
            </ul>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-zinc-300">
              {ratingLinks(detail.name).map(([label, href]) => (
                <a key={label} href={href} target="_blank" rel="noreferrer" className="underline">{label}</a>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {detail.id.startsWith("tt") ? <a className="rounded-md bg-white/10 px-3 py-2 text-xs" href={`https://www.imdb.com/title/${detail.id}/`} target="_blank" rel="noreferrer">IMDb</a> : null}
              <a className="rounded-md bg-white/10 px-3 py-2 text-xs" href={`https://www.rottentomatoes.com/search?search=${encodeURIComponent(detail.name)}`} target="_blank" rel="noreferrer">Rotten Tomatoes</a>
              <a className="rounded-md bg-white/10 px-3 py-2 text-xs" href={`https://www.metacritic.com/search/${encodeURIComponent(detail.name)}/`} target="_blank" rel="noreferrer">Metacritic</a>
              <a className="rounded-md bg-white/10 px-3 py-2 text-xs" href={`https://letterboxd.com/search/${encodeURIComponent(detail.name)}/`} target="_blank" rel="noreferrer">Letterboxd</a>
              {detail.id.startsWith("tt") ? <a className="rounded-md bg-white/10 px-3 py-2 text-xs" href={`https://trakt.tv/search/imdb?query=${detail.id}`} target="_blank" rel="noreferrer">Trakt</a> : null}
            </div>
            {!scores.tomatoes ? (
              <form
                className="mt-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const key = omdbKey.trim();
                  try {
                    if (key) localStorage.setItem("pv:omdb", key);
                    else localStorage.removeItem("pv:omdb");
                  } catch {
                    /* ignore */
                  }
                  void loadScores({
                    data: { imdb: detail.id.startsWith("tt") ? detail.id : detail.playId, type: detail.type, omdbKey: key, trakt },
                  }).then(setScores).catch(() => undefined);
                }}
              >
                <p className="text-xs leading-relaxed text-zinc-500">Rotten Tomatoes and Metacritic need a free OMDb key. Letterboxd has no public score. Trakt fills in when that account is connected.</p>
                <input value={omdbKey} onChange={(event) => setOmdbKey(event.target.value)} placeholder="OMDb key" className="mt-2 h-10 w-full rounded-lg border border-white/15 bg-black px-3 text-sm outline-none" />
                <button className="mt-2 h-10 w-full rounded-md bg-white text-sm font-semibold text-black">Save key</button>
              </form>
            ) : null}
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

function EpisodeThumb({ src, fallback }: { src?: string; fallback?: string }) {
  const [current, setCurrent] = useState(src || fallback || "");
  if (!current) return null;
  return (
    <img
      src={current}
      alt=""
      className="h-full w-full scale-110 object-cover blur-md"
      onError={() => {
        if (fallback && current !== fallback) setCurrent(fallback);
        else setCurrent("");
      }}
    />
  );
}

function ScoreBadge({ value, label, tone }: { value: string; label: string; tone: "imdb" | "rt" | "mc" | "trakt" }) {
  const toneClass =
    tone === "imdb" ? "bg-[#f5c518] text-black" : tone === "rt" ? "bg-[#1f7a3a] text-white" : tone === "mc" ? "bg-[#2f6f4e] text-white" : "bg-[#00b34a] text-white";
  return (
    <span className={`inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[11px] font-black tracking-wide ${toneClass}`}>
      <span className="tabular-nums">{value}</span>
      <span className="font-black">{label}</span>
    </span>
  );
}

function ScoreRow({ label, value }: { label: string; value?: string }) {
  return (
    <li className="flex items-center justify-between py-3 text-sm">
      <span>{label}</span>
      <span className="font-semibold tabular-nums">{value || "—"}</span>
    </li>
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

function groupStreams(hits: StreamHit[]) {
  const order: string[] = [];
  const map = new Map<string, StreamHit[]>();
  for (const hit of hits) {
    const name = hit.addon || "Addon";
    if (!map.has(name)) {
      map.set(name, []);
      order.push(name);
    }
    map.get(name)?.push(hit);
  }
  return order.map((addon) => ({ addon, hits: map.get(addon) || [] }));
}

function whyNot(hits: StreamHit[]) {
  if (!hits.length) return "No addon returned a stream. Sign in again so Stremio reinstalls them, or paste the addon in Addons.";
  if (!hits.some((hit) => hit.url.startsWith("http"))) return "These addons sent torrent links only. Add your own debrid key in Settings, then play again.";
  return "That source has no link this player can open. Pick another one.";
}

function shortWhen(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function browserRank(url: string) {
  if (/\.mkv(\?|$)/i.test(url)) return 0;
  if (/\.(mp4|webm|m4v)(\?|$)/i.test(url)) return 3;
  if (url.includes(".m3u8")) return 2;
  return 1;
}

function mergeDetail(base: Detail, extra: Detail | null): Detail {
  if (!extra) return base;
  return {
    ...base,
    name: extra.name && extra.name !== extra.id && extra.name !== base.id ? extra.name : base.name,
    poster: extra.poster || base.poster,
    background: extra.background || base.background,
    logo: extra.logo || base.logo,
    description: extra.description || base.description,
    genres: extra.genres?.length ? extra.genres : base.genres,
    videos: extra.videos.length ? extra.videos : base.videos,
    type: (extra.type === "series" || extra.type === "anime") && extra.videos.some((video) => video.episode > 0) ? extra.type : base.type,
    imdbRating: base.imdbRating || extra.imdbRating,
    year: base.year || extra.year,
    runtime: base.runtime || extra.runtime,
    trailer: extra.trailer || base.trailer,
    streamType: base.streamType || extra.streamType,
    playId: extra.playId || base.playId,
  };
}

function streamResource(detail: { type: string; streamType?: string }) {
  const raw = String(detail.streamType || (detail.type === "anime" ? "series" : detail.type)).toLowerCase();
  return /^[a-z0-9._-]{1,32}$/.test(raw) ? raw : "movie";
}

function streamAlt(detail: { id: string; playId?: string }, forId: string) {
  const imdb = detail.playId;
  if (!imdb || forId.includes(imdb)) return "";
  const parts = forId.split(":");
  const season = parts.at(-2) || "";
  const episode = parts.at(-1) || "";
  if (parts.length >= 3 && /^\d+$/.test(season) && /^\d+$/.test(episode)) return `${imdb}:${season}:${episode}`;
  return forId === detail.id ? imdb : "";
}

function rememberCard<T extends { id: string; type: string; name: string; poster?: string; background?: string; logo?: string; description?: string; year?: string; imdbRating?: string; genres?: string[]; streamType?: string; trailer?: string; playId?: string; from?: string }>(detail: T): T {
  if (typeof sessionStorage === "undefined") return detail;
  try {
    const raw = sessionStorage.getItem("pv:card");
    if (!raw) return detail;
    const card = JSON.parse(raw) as T;
    if (card.id !== detail.id) return detail;
    const unnamed = !detail.name || detail.name === detail.id;
    return {
      ...detail,
      name: unnamed || !detail.background ? card.name || detail.name : detail.name,
      poster: detail.poster || card.poster,
      background: detail.background || card.background,
      logo: detail.logo || card.logo,
      description: detail.description || card.description,
      year: detail.year || card.year,
      imdbRating: detail.imdbRating || card.imdbRating,
      genres: detail.genres?.length ? detail.genres : card.genres,
      streamType: card.streamType || detail.streamType,
      trailer: detail.trailer || card.trailer,
      playId: detail.playId || card.playId,
      from: detail.from || card.from,
    };
  } catch {
    return detail;
  }
}
