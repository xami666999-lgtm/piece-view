import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ContinueCard, HeroSlide, Row } from "@/components/media";
import { Shell } from "@/components/shell";
import { loadAddonBoards, loadCalendar, loadCard, loadHome, loadHomeCatalogs, loadMdbRows, resolveBackdrop, traktListRows } from "@/lib/media.functions";
import { openBoardItem } from "@/lib/open-board";
import { defaultRows, isWatching, usePiece, type LayoutMode } from "@/lib/store";
import type { BoardItem, HomeData, Title } from "@/lib/types";

let homeCache: HomeData | null = null;
let rowCache: { title: string; addon: string; items: Title[] }[] = [];

export const Route = createFileRoute("/discover")({
  loader: () => ({
    home: { popularMovies: [], popularSeries: [], topMovies: [], topSeries: [], anime: [] },
  }),
  component: Home,
});

type Filter = "all" | "movies" | "series" | "anime";

function Home() {
  const navigate = useNavigate();
  const loaded = Route.useLoaderData();
  const [home, setHome] = useState<HomeData>(homeCache || loaded.home);
  const [error, setError] = useState<string | null>(null);
  const layout = usePiece((s) => s.layout);
  const progress = usePiece((s) => s.progress);
  const ready = usePiece((s) => s.ready);
  const rowOrder = usePiece((s) => s.rowOrder);
  const setLayout = usePiece((s) => s.setLayout);
  const posterScale = usePiece((s) => s.posterScale);
  const setPosterScale = usePiece((s) => s.setPosterScale);
  const resetHome = usePiece((s) => s.resetHome);
  const moveRow = usePiece((s) => s.moveRow);
  const moveAddon = usePiece((s) => s.moveAddon);
  const [filter, setFilter] = useState<Filter>("all");
  const [studio, setStudio] = useState(false);
  const familyNight = usePiece((s) => s.familyNight);
  const setFamilyNight = usePiece((s) => s.setFamilyNight);
  const hiddenRows = usePiece((s) => s.hiddenRows);
  const hideRow = usePiece((s) => s.hideRow);
  const addons = usePiece((s) => s.addons);
  const removeProgress = usePiece((s) => s.removeProgress);
  const trakt = usePiece((s) => s.trakt);
  const [coming, setComing] = useState<Title[]>([]);
  const [lists, setLists] = useState<{ name: string; items: Title[] }[]>([]);
  const [mdb, setMdb] = useState<{ name: string; items: Title[] }[]>([]);
  const addonOrder = usePiece((s) => s.addonOrder);
  const xpLeads = usePiece((s) => s.extra.xpLeads);
  const heroCard = usePiece((s) => s.extra.heroCard);
  const mdblistKey = usePiece((s) => s.extra.mdblistKey);
  const [hero, setHero] = useState(0);
  const [spotlight, setSpotlight] = useState<Title | null>(null);
  const [card, setCard] = useState<Title | null>(null);
  const [addonRows, setAddonRows] = useState<{ title: string; addon: string; items: Title[] }[]>(rowCache);
  const [sports, setSports] = useState<BoardItem[]>([]);
  const [playNote, setPlayNote] = useState("");
  const [playingId, setPlayingId] = useState("");

  useEffect(() => {
    if (!ready) return;
    let cancel = false;
    void loadHome()
      .then((data) => {
        if (!cancel) {
          homeCache = data;
          setHome(data);
        }
      })
      .catch(() => {
        if (!cancel) setError("Popular titles did not load. Your addons can still fill the rows.");
      });
    return () => {
      cancel = true;
    };
  }, [ready]);

  function preview(item: Title) {
    if (window.matchMedia("(hover: hover)").matches) setSpotlight(item);
  }

  const pool = useMemo(() => {
    const movies = [...home.popularMovies, ...home.topMovies];
    const series = [...home.popularSeries, ...home.topSeries];
    const apply = (list: Title[]) =>
      list.filter((item) => !familyNight || !(item.genres || []).some((g) => /horror|thriller/i.test(g)));
    return {
      movies: apply(dedupe(movies)),
      series: apply(dedupe(series)),
      popularMovies: apply(home.popularMovies),
      popularSeries: apply(home.popularSeries),
      topMovies: apply(home.topMovies),
      topSeries: apply(home.topSeries),
      anime: home.anime.filter((item) => !familyNight || !(item.genres || []).some((g) => /horror|thriller/i.test(g))),
    };
  }, [home, familyNight]);

  const slides = useMemo(() => {
    const addonItems = addonRows.flatMap((row) => row.items);
    const curated = [...pool.anime.slice(0, 4), ...pool.popularSeries.slice(0, 3), ...pool.popularMovies.slice(0, 3)];
    const source = curated.length >= 3 ? curated : [...curated, ...addonItems];
    const items = source.filter((item) => {
      if (familyNight && (item.genres || []).some((genre) => /horror|thriller/i.test(genre))) return false;
      if (filter === "movies") return item.type === "movie";
      if (filter === "anime") return item.type === "anime" || (item.genres || []).some((genre) => /anime|animation/i.test(genre));
      if (filter === "series") return item.type !== "movie";
      return true;
    });
    return dedupe(items).slice(0, 8);
  }, [addonRows, pool, filter, familyNight]);

  const featured = spotlight || slides[hero];
  const cardBackdrop = card?.background || "";
  const featuredBackdrop = featured?.background || "";
  const shown = card && featured && card.id === featured.id
    ? { ...featured, ...card, poster: featured.poster || card.poster, background: cardBackdrop || featuredBackdrop || featured.background, logo: card.logo || featured.logo }
    : featured;

  useEffect(() => {
    if (!featured) return;
    let cancel = false;
    const base = featured;
    setCard((current) => (current && current.id === base.id && (current.background || current.logo) ? { ...base, background: current.background || base.background, poster: current.poster || base.poster, logo: current.logo || base.logo } : base));
    if (base.id.startsWith("tt") && base.type !== "anime") {
      void loadCard({ data: { type: base.type, id: base.id } })
        .then((row) => {
          if (cancel || !row) return;
          setCard((current) => ({
            ...(current && current.id === base.id ? current : base),
            logo: current?.logo || base.logo || row.logo,
            description: base.description || row.description,
            imdbRating: base.imdbRating || row.imdbRating,
            trailer: row.trailer || base.trailer,
            year: base.year || row.year,
            runtime: base.runtime || row.runtime,
            genres: base.genres?.length ? base.genres : row.genres,
          }));
        })
        .catch(() => undefined);
    }
    const needsArt = base.type === "anime" || !base.background || base.background === base.poster;
    if (needsArt) {
      void resolveBackdrop({ data: { id: base.id, name: base.name, type: base.type } })
        .then((art) => {
          if (cancel || (!art.background && !art.poster)) return;
          setCard((current) => {
            const prev = current && current.id === base.id ? current : base;
            return { ...prev, background: art.background || prev.background, poster: prev.poster || art.poster };
          });
        })
        .catch(() => undefined);
    }
    return () => {
      cancel = true;
    };
  }, [featured]);

  useEffect(() => {
    if (!ready || !addons.length) {
      setAddonRows([]);
      return;
    }
    const ranked = [...addons].sort((a, b) => {
      const rank = (addon: (typeof addons)[number]) => {
        const index = addonOrder.indexOf(addon.name);
        const xp = xpLeads && /xperi[ae]nce/i.test(`${addon.name} ${addon.base} ${addon.manifestUrl}`) ? -100 : 0;
        return xp + (index < 0 ? 80 : index);
      };
      return rank(a) - rank(b);
    });
    const catalogAddons = ranked.filter((addon) => {
      const resources = addon.resources || [];
      return !resources.length || resources.includes("catalog");
    });
    let cancel = false;
    void loadHomeCatalogs({ data: { addons: catalogAddons.slice(0, 18).map((addon) => ({ name: addon.name, base: addon.base })) } })
      .then((rows) => {
        if (!cancel) {
          rowCache = rows;
          setAddonRows(rows);
        }
      })
      .catch(() => {
        if (!cancel) setAddonRows([]);
      });
    return () => {
      cancel = true;
    };
  }, [ready, addons, addonOrder, xpLeads]);

  useEffect(() => {
    setHero(0);
  }, [filter]);

  useEffect(() => {
    if (!ready || !addons.length) {
      setComing([]);
      return;
    }
    void loadCalendar({ data: { days: 2 } })
      .then((rows) =>
        setComing(
          rows.slice(0, 12).map((item) => ({
            id: item.id,
            type: item.type,
            name: item.name,
            poster: item.poster,
            year: item.when,
            description: item.detail,
          })),
        ),
      )
      .catch(() => setComing([]));
  }, [ready, addons.length]);

  useEffect(() => {
    if (!ready || !addons.length) {
      setSports([]);
      return;
    }
    let cancel = false;
    void loadAddonBoards({ data: { addons: addons.map((addon) => ({ name: addon.name, base: addon.base })) } })
      .then((boards) => {
        if (cancel) return;
        setSports(boards.flatMap((board) => board.items).slice(0, 16));
      })
      .catch(() => {
        if (!cancel) setSports([]);
      });
    return () => {
      cancel = true;
    };
  }, [ready, addons]);

  useEffect(() => {
    if (!trakt?.token) return;
    void traktListRows({ data: { clientId: trakt.clientId, token: trakt.token } })
      .then(setLists)
      .catch(() => setLists([]));
  }, [trakt]);

  useEffect(() => {
    if (!mdblistKey) {
      setMdb([]);
      return;
    }
    void loadMdbRows({ data: { key: mdblistKey } }).then(setMdb).catch(() => setMdb([]));
  }, [mdblistKey]);

  useEffect(() => {
    if (slides.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const wait = shown?.trailer ? 40000 : 8000;
    const id = window.setInterval(() => setHero((n) => (n + 1) % slides.length), wait);
    return () => window.clearInterval(id);
  }, [slides.length, shown?.trailer]);

  const xpOwns = xpLeads && addons.some((addon) => /xperi[ae]nce/i.test(`${addon.name} ${addon.base} ${addon.manifestUrl}`));
  const order = rowOrder.length ? rowOrder : defaultRows;
  const watching = progress.filter(isWatching);
  const sections = [
    filter !== "series" && filter !== "anime" ? { id: "popular-movies", title: "Popular · Movies", items: pool.popularMovies } : null,
    filter !== "movies" && filter !== "anime" ? { id: "popular-series", title: "Popular · Series", items: pool.popularSeries } : null,
    filter !== "series" && filter !== "anime" ? { id: "top-movies", title: "Top rated · Movies", items: pool.topMovies } : null,
    filter !== "movies" && filter !== "anime" ? { id: "top-series", title: "Top rated · Series", items: pool.topSeries } : null,
    filter === "all" || filter === "anime" ? { id: "anime", title: "Trending · Anime", items: pool.anime } : null,
  ]
    .filter((s): s is { id: string; title: string; items: Title[] } => Boolean(s && s.items.length))
    .sort((a, b) => {
      const ai = order.indexOf(a.id);
      const bi = order.indexOf(b.id);
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
    });

  if (!ready) {
    return (
      <Shell>
        <main className="grid min-h-screen place-items-center text-sm text-zinc-400">Loading…</main>
      </Shell>
    );
  }

  async function playBoard(item: BoardItem) {
    if (playingId) return;
    setPlayingId(item.id);
    setPlayNote("");
    try {
      const next = await openBoardItem(item);
      sessionStorage.setItem("pv:play", JSON.stringify(next));
      void navigate({ to: "/watch/$type/$id", params: { type: next.type, id: next.id } });
    } catch (err) {
      setPlayNote(err instanceof Error ? err.message : "That stream did not load.");
    } finally {
      setPlayingId("");
    }
  }

  return (
    <Shell>
      <main className="pb-24 md:pb-10">
        <section className={`hero relative overflow-hidden bg-[#111] ${heroCard ? "mx-3 mt-3 rounded-2xl md:mx-8" : ""}`} style={{ height: heroCard ? "62vh" : "78vh", minHeight: "28rem" }}>
          {shown ? (
            <HeroSlide item={shown} active kicker={shown.type === "movie" ? "POPULAR - MOVIE" : shown.type === "anime" ? "POPULAR - ANIME" : "POPULAR - SERIES"}>
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-white px-5 text-sm font-semibold text-black"
                  onClick={() => {
                    sessionStorage.setItem("pv:card", JSON.stringify(shown));
                    sessionStorage.setItem("pv:autoplay", `${shown.type}:${shown.id}`);
                    void navigate({ to: "/title/$type/$id", params: { type: shown.type, id: shown.id } });
                  }}
                >
                  <Play size={16} fill="currentColor" />
                  Play
                </button>
                <Link
                  to="/title/$type/$id"
                  params={{ type: shown.type, id: shown.id }}
                  onClick={() => sessionStorage.setItem("pv:card", JSON.stringify(shown))}
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-white/20 px-5 text-sm font-semibold text-white"
                >
                  More info
                </Link>
              </div>
            </HeroSlide>
          ) : (
            <div className="absolute inset-0 grid place-items-center px-6 text-center">
              <p className="max-w-sm text-sm text-zinc-400">{error || "Loading posters…"}</p>
            </div>
          )}
          <div className="absolute top-1/3 right-3 z-10 flex flex-col gap-1.5">
            {slides.map((slide, i) => (
              <button
                key={`${slide.type}-${slide.id}`}
                aria-label={`Show ${slide.name}`}
                onClick={() => setHero(i)}
                className={`w-1 rounded-full ${i === hero ? "h-5 bg-white" : "h-1.5 bg-white/40"}`}
              />
            ))}
          </div>
        </section>

        <div className="relative z-10">
        {watching.some((item) => item.type === "movie") ? (
          <section className="relative z-10 mt-6">
            <h2 className="px-4 text-[1.35rem] font-semibold tracking-tight text-white md:px-8">Continue Watching — Movies</h2>
            <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-4 pb-1 md:px-8">
              {watching.filter((item) => item.type === "movie").map((item) => (
                <ContinueCard key={`${item.type}-${item.id}`} {...item} onRemove={() => removeProgress(item.id, item.type)} />
              ))}
            </div>
          </section>
        ) : null}
        {watching.some((item) => item.type !== "movie") ? (
          <section className="relative z-10 mt-6">
            <h2 className="px-4 text-[1.35rem] font-semibold tracking-tight text-white md:px-8">Continue Watching — TV Shows</h2>
            <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-4 pb-1 md:px-8">
              {watching.filter((item) => item.type !== "movie").map((item) => (
                <ContinueCard key={`${item.type}-${item.id}`} {...item} onRemove={() => removeProgress(item.id, item.type)} />
              ))}
            </div>
          </section>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-2 px-4 md:px-8">
          {(
            [
              ["all", "All"],
              ["movies", "Movies"],
              ["series", "Series"],
              ["anime", "Anime"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`h-9 rounded-md px-3 text-sm ${filter === id ? "bg-white font-semibold text-black" : "bg-white/10 text-white"}`}
            >
              {label}
            </button>
          ))}
          <Link to="/shuffle" className="inline-flex h-9 items-center rounded-md bg-white/10 px-3 text-sm text-white">
            Shuffle
          </Link>
          <button type="button" onClick={() => setStudio((open) => !open)} className="h-9 rounded-md bg-white/10 px-3 text-sm text-white">
            Layout
          </button>
        </div>
        {error ? <p className="mt-3 px-4 text-sm text-zinc-400 md:px-8">{error}</p> : null}
        {!addons.length ? (
          <p className="mt-2 px-4 text-sm text-zinc-500 md:px-8">Home plays from your addons. Until one is installed, these rows are the public catalogs.</p>
        ) : null}
        {playNote ? <p className="mt-2 px-4 text-sm text-zinc-300 md:px-8">{playNote}</p> : null}
        {studio ? (
          <div className="fixed top-16 right-4 z-40 w-72 rounded-xl border border-white/10 bg-black/95 p-4 text-sm text-white shadow-2xl md:right-6">
            <div className="flex items-center justify-between">
              <p className="font-semibold">Layout</p>
              <button type="button" onClick={() => setStudio(false)} className="text-zinc-400">
                Close
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(["classic", "cinema", "unfold"] as LayoutMode[]).map((mode) => (
                <button key={mode} type="button" onClick={() => setLayout(mode)} className={`h-9 rounded-full px-3 capitalize ${layout === mode ? "bg-white text-black" : "bg-white/10"}`}>
                  {mode}
                </button>
              ))}
            </div>
            <label className="mt-3 block text-xs text-zinc-400">
              Poster size {posterScale}%
              <input type="range" min={80} max={140} value={posterScale} onChange={(event) => setPosterScale(Number(event.target.value))} className="mt-1 w-full" />
            </label>
            <div className="mt-3 flex max-h-40 flex-col gap-1 overflow-y-auto">
              {(rowOrder.length ? rowOrder : defaultRows).map((row) => (
                <div key={row} className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs capitalize">{row.replaceAll("-", " ")}</span>
                  <span className="flex gap-1">
                    <button type="button" onClick={() => moveRow(row, -1)} className="h-7 rounded bg-white/10 px-2">
                      Up
                    </button>
                    <button type="button" onClick={() => moveRow(row, 1)} className="h-7 rounded bg-white/10 px-2">
                      Down
                    </button>
                  </span>
                </div>
              ))}
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={xpLeads} onChange={(event) => usePiece.getState().setExtra({ xpLeads: event.target.checked })} />
              Xperience controls the home rows
            </label>
            <div className="mt-3 flex max-h-32 flex-col gap-1 overflow-y-auto">
              {(addonOrder.length ? addonOrder : addons.map((addon) => addon.name)).map((name) => (
                <div key={name} className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs">{name}</span>
                  <span className="flex gap-1">
                    <button type="button" onClick={() => moveAddon(name, -1)} className="h-7 rounded bg-white/10 px-2">Up</button>
                    <button type="button" onClick={() => moveAddon(name, 1)} className="h-7 rounded bg-white/10 px-2">Down</button>
                  </span>
                </div>
              ))}
            </div>
            <label className="mt-3 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={familyNight} onChange={(event) => setFamilyNight(event.target.checked)} />
              Family night
            </label>
            <button
              type="button"
              onClick={() => {
                resetHome();
                setStudio(false);
              }}
              className="mt-3 h-9 w-full rounded-md bg-white/10"
            >
              Reset home
            </button>
          </div>
        ) : null}

        {freshAddonRows(addonRows, addonOrder, xpLeads)
          .filter((row) => !hiddenRows.includes(`${row.addon} · ${row.title}`))
          .map((row) => (
          <Row key={`${row.addon}-${row.title}`} title={`${row.addon} · ${row.title}`} items={row.items} onPreview={preview} onHide={() => hideRow(`${row.addon} · ${row.title}`)} />
        ))}
        {hiddenRows.length ? (
          <button type="button" onClick={() => hiddenRows.forEach((id) => hideRow(id))} className="mx-4 mt-4 text-xs text-zinc-500 md:mx-8">
            Show {hiddenRows.length} hidden {hiddenRows.length === 1 ? "row" : "rows"}
          </button>
        ) : null}
        {coming.length ? (
          <section className="mt-6">
            <h2 className="px-4 text-[1.35rem] font-semibold tracking-tight text-white md:px-8">Upcoming</h2>
            <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-4 pb-1 md:px-8">
              {dedupe(coming).map((item) => (
                <Link key={`${item.type}-${item.id}`} to="/title/$type/$id" params={{ type: item.type, id: item.id }} className="relative block w-[18.5rem] shrink-0 overflow-hidden rounded-[4px] bg-[#141414] md:w-[22rem]">
                  <span className="relative block aspect-video">
                    {item.poster ? <img src={item.poster} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : null}
                    <span className="absolute top-2 right-2 rounded bg-black/80 px-2 py-0.5 text-[12px] font-medium text-white">{airsIn(item.year) || "Upcoming"}</span>
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black to-transparent px-3 pt-10 pb-3">
                      <span className="block truncate text-[15px] font-semibold text-white">{item.name}</span>
                      {item.description ? <span className="block truncate text-[12px] text-zinc-300">{item.description}</span> : null}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
        {sports.length ? (
          <section className="mt-7">
            <div className="flex items-center justify-between px-4 md:px-8">
              <h2 className="text-base font-semibold text-white">Sports</h2>
              <Link to="/sports" className="text-sm text-zinc-300">Schedule and addons</Link>
            </div>
            <div className="no-scrollbar mt-2 flex gap-3 overflow-x-auto px-4 pb-1 md:px-8">
              {sports.map((item) => (
                <button key={item.id} type="button" onClick={() => void playBoard(item)} className="w-56 shrink-0 text-left">
                  <span className="relative block aspect-video overflow-hidden rounded-lg bg-[#111]">
                    {item.poster ? <img src={item.poster} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-end p-2 text-xs text-white">{item.name}</span>}
                  </span>
                  <span className="mt-1 block truncate text-sm text-white">{playingId === item.id ? "Opening…" : item.name}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {lists.map((list) => (
          <Row key={list.name} title={list.name} items={list.items} onPreview={preview} />
        ))}
        {mdb.map((list) => (
          <Row key={`mdb-${list.name}`} title={list.name} items={list.items} onPreview={preview} />
        ))}

        {xpOwns && addonRows.length ? null : sections.map((section) => (
          <Row key={section.id} id={section.id} title={section.title} items={section.items} onPreview={preview} />
        ))}
        </div>
      </main>
    </Shell>
  );
}

function freshAddonRows(rows: { title: string; addon: string; items: Title[] }[], order: string[] = [], lead = false) {
  const rank = (addon: string) => {
    const index = order.indexOf(addon);
    const xp = lead && /xperience/i.test(addon) ? -100 : 0;
    return xp + (index < 0 ? 80 : index);
  };
  const sorted = [...rows].sort((a, b) => rank(a.addon) - rank(b.addon));
  const seen = new Set<string>();
  const titles = new Set<string>();
  const next: { title: string; addon: string; items: Title[] }[] = [];
  for (const row of sorted) {
    const rowKey = `${row.addon}:${row.title}`.toLowerCase();
    if (titles.has(rowKey)) continue;
    const items = row.items.filter((item) => {
      const key = `${item.type}:${item.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (items.length < 1) continue;
    titles.add(rowKey);
    next.push({ ...row, items: items.slice(0, 24) });
    if (next.length >= 16) break;
  }
  return next;
}

function airsIn(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const days = Math.round((date.getTime() - Date.now()) / 86400000);
  if (days <= 0) return "Airs today";
  if (days === 1) return "Airs in 1 Day";
  return `Airs in ${days} Days`;
}

function dedupe(items: Title[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.type}:${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
