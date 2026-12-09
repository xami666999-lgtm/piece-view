import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ContinueCard, HeroSlide, Row } from "@/components/media";
import { Shell } from "@/components/shell";
import { loadAddonBoards, loadCalendar, loadCard, loadHome, loadHomeCatalogs, loadStreams, traktListRows } from "@/lib/media.functions";
import { defaultRows, isWatching, playAddons, usePiece, type LayoutMode } from "@/lib/store";
import type { BoardItem, HomeData, Title } from "@/lib/types";

export const Route = createFileRoute("/discover")({
  loader: () => ({
    home: { popularMovies: [], popularSeries: [], topMovies: [], topSeries: [], anime: [] },
  }),
  component: Home,
});

type Filter = "all" | "movies" | "series";

function Home() {
  const navigate = useNavigate();
  const loaded = Route.useLoaderData();
  const [home, setHome] = useState<HomeData>(loaded.home);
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
  const [filter, setFilter] = useState<Filter>("all");
  const [studio, setStudio] = useState(false);
  const familyNight = usePiece((s) => s.familyNight);
  const setFamilyNight = usePiece((s) => s.setFamilyNight);
  const addons = usePiece((s) => s.addons);
  const removeProgress = usePiece((s) => s.removeProgress);
  const trakt = usePiece((s) => s.trakt);
  const [coming, setComing] = useState<Title[]>([]);
  const [lists, setLists] = useState<{ name: string; items: Title[] }[]>([]);
  const [hero, setHero] = useState(0);
  const [spotlight, setSpotlight] = useState<Title | null>(null);
  const [card, setCard] = useState<Title | null>(null);
  const [addonRows, setAddonRows] = useState<{ title: string; items: Title[] }[]>([]);
  const [sports, setSports] = useState<BoardItem[]>([]);
  const [playNote, setPlayNote] = useState("");
  const [playingId, setPlayingId] = useState("");

  useEffect(() => {
    if (!ready) return;
    let cancel = false;
    void loadHome()
      .then((data) => {
        if (!cancel) setHome(data);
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
    const fallback = [...pool.popularMovies, ...pool.popularSeries, ...pool.topMovies, ...pool.topSeries];
    const source = addonItems.length >= 3 ? addonItems : [...addonItems, ...fallback];
    const items = source.filter((item) => {
      if (familyNight && (item.genres || []).some((genre) => /horror|thriller/i.test(genre))) return false;
      if (filter === "movies") return item.type === "movie";
      if (filter === "series") return item.type !== "movie";
      return true;
    });
    return dedupe(items).slice(0, 8);
  }, [addonRows, pool, filter, familyNight]);

  const featured = spotlight || slides[hero];
  const cardBackdrop = card?.background && card.background !== card.poster ? card.background : "";
  const featuredBackdrop = featured?.background && featured.background !== featured.poster ? featured.background : "";
  const shown = card && featured && card.id === featured.id
    ? { ...featured, ...card, poster: featured.poster || card.poster, background: cardBackdrop || featuredBackdrop || undefined }
    : featured
      ? { ...featured, background: featuredBackdrop || undefined }
      : featured;

  useEffect(() => {
    if (!featured || !featured.id.startsWith("tt") || featured.type === "anime") {
      setCard(featured || null);
      return;
    }
    let cancel = false;
    void loadCard({ data: { type: featured.type, id: featured.id } })
      .then((row) => {
        if (cancel || !row) {
          if (!cancel) setCard(featured);
          return;
        }
        setCard({
          ...featured,
          logo: featured.logo || row.logo,
          description: featured.description || row.description,
          imdbRating: featured.imdbRating || row.imdbRating,
          trailer: row.trailer || featured.trailer,
          year: featured.year || row.year,
          runtime: featured.runtime || row.runtime,
          genres: featured.genres?.length ? featured.genres : row.genres,
        });
      })
      .catch(() => {
        if (!cancel) setCard(featured);
      });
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
      const score = (addon: (typeof addons)[number]) => {
        const resources = addon.resources || [];
        const catalog = resources.includes("catalog") ? 4 : 0;
        const posters = addon.base.includes("xperience-app.com") ? 1 : 0;
        const streamOnly = resources.length && resources.includes("stream") && !resources.includes("catalog") ? -3 : 0;
        return catalog + posters + streamOnly;
      };
      return score(b) - score(a);
    });
    let cancel = false;
    void loadHomeCatalogs({ data: { addons: ranked.slice(0, 6).map((addon) => ({ name: addon.name, base: addon.base })) } })
      .then((rows) => {
        if (!cancel) setAddonRows(rows);
      })
      .catch(() => {
        if (!cancel) setAddonRows([]);
      });
    return () => {
      cancel = true;
    };
  }, [ready, addons]);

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
          rows.slice(0, 16).map((item) => ({
            id: item.id,
            type: item.type,
            name: item.name,
            poster: item.poster,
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
    if (slides.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const wait = shown?.trailer ? 40000 : 8000;
    const id = window.setInterval(() => setHero((n) => (n + 1) % slides.length), wait);
    return () => window.clearInterval(id);
  }, [slides.length, shown?.trailer]);

  const order = rowOrder.length ? rowOrder : defaultRows;
  const watching = progress.filter(isWatching);
  const sections = [
    filter !== "series" ? { id: "popular-movies", title: "Popular - Movie", items: pool.popularMovies } : null,
    filter !== "movies" ? { id: "popular-series", title: "Popular - Series", items: pool.popularSeries } : null,
    filter !== "series" ? { id: "top-movies", title: "Top Rated - Movies", items: pool.topMovies } : null,
    filter !== "movies" ? { id: "top-series", title: "Top Rated - Series", items: pool.topSeries } : null,
    filter === "all" ? { id: "anime", title: "Trending · Anime", items: pool.anime } : null,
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
    if (!/^[\w:._%-]{1,180}$/.test(item.playId)) {
      setPlayNote("That addon id cannot be opened.");
      return;
    }
    const streamType = /^[a-z0-9._-]{1,32}$/i.test(item.playType) ? item.playType.toLowerCase() : "movie";
    const routeType = streamType === "series" || streamType === "anime" ? streamType : "movie";
    setPlayingId(item.id);
    setPlayNote("");
    try {
      const pack = await loadStreams({
        data: {
          type: streamType,
          id: item.playId,
          timeout: usePiece.getState().addonTimeout,
          addons: playAddons(addons),
        },
      });
      const hit = pack.streams.find((row) => row.url.startsWith("http"));
      if (!hit?.url) {
        setPlayNote(`${item.name} is listed, but that addon did not return a playable link.`);
        return;
      }
      sessionStorage.setItem(
        "pv:play",
        JSON.stringify({
          url: hit.url,
          type: routeType,
          id: item.playId,
          name: item.name,
          poster: item.poster,
          alts: pack.streams
            .filter((row) => row.url.startsWith("http") && row.url !== hit.url)
            .slice(0, 8)
            .map((row) => ({ url: row.url, infoHash: row.infoHash })),
        }),
      );
      void navigate({ to: "/watch/$type/$id", params: { type: routeType as "movie" | "series" | "anime", id: item.playId } });
    } catch {
      setPlayNote("That stream did not load.");
    } finally {
      setPlayingId("");
    }
  }

  return (
    <Shell>
      <main className="pb-24 md:pb-10">
        <section className={`hero bg-[#111] ${layout === "unfold" ? "hero-short" : ""}`}>
          <button
            type="button"
            onClick={() => setStudio((open) => !open)}
            className="absolute top-4 right-4 z-20 hidden h-10 rounded-md border border-white/15 bg-black/70 px-3 text-sm text-white md:inline-flex"
          >
            Layout
          </button>
          {studio ? (
            <div className="sheet absolute top-16 right-6 z-20 hidden w-60 rounded-3xl p-3 md:block">
              <p className="px-2 pb-2 text-xs tracking-wide text-faint uppercase">Layout</p>
              {(["classic", "cinema", "unfold"] as LayoutMode[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLayout(id)}
                  className={`mb-1 flex w-full items-center rounded-full px-3 py-2 text-sm capitalize ${layout === id ? "bg-chip-on text-chip-on-fg" : "text-fg"}`}
                >
                  <span className="flex-1 text-left">{id}</span>
                  {layout === id ? <span>On</span> : null}
                </button>
              ))}
              <div className="mt-2 flex items-center justify-between px-2 text-sm text-fg">
                <span>Size</span>
                <span className="flex items-center gap-2">
                  <button type="button" aria-label="Smaller posters" onClick={() => setPosterScale(Math.max(80, posterScale - 5))} className="h-7 w-7 rounded-full bg-chip">−</button>
                  {posterScale}%
                  <button type="button" aria-label="Larger posters" onClick={() => setPosterScale(Math.min(130, posterScale + 5))} className="h-7 w-7 rounded-full bg-chip">+</button>
                </span>
              </div>
              <div className="mt-3 border-t border-line pt-2">
                {sections.map((section) => (
                  <div key={section.id} className="flex items-center gap-2 px-2 py-1 text-xs text-muted">
                    <span className="flex-1 truncate">{section.title}</span>
                    <button type="button" aria-label={`Move ${section.title} up`} onClick={() => moveRow(section.id, -1)}>Up</button>
                    <button type="button" aria-label={`Move ${section.title} down`} onClick={() => moveRow(section.id, 1)}>Down</button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={resetHome} className="mt-2 w-full py-2 text-sm text-muted">Reset Home</button>
              <button type="button" onClick={() => setFamilyNight(!familyNight)} className="w-full py-2 text-sm text-fg">
                Family night {familyNight ? "on" : "off"}
              </button>
            </div>
          ) : null}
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
          <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center gap-1.5">
            {slides.map((slide, i) => (
              <button
                key={`${slide.type}-${slide.id}`}
                aria-label={`Show ${slide.name}`}
                onClick={() => setHero(i)}
                className={`h-1 rounded-full ${i === hero ? "w-5 bg-white" : "w-1.5 bg-white/40"}`}
              />
            ))}
          </div>
        </section>

        <div className="flex gap-1 px-4 pt-4 md:px-8">
          {(
            [
              ["all", "All"],
              ["movies", "Movies"],
              ["series", "Series"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`h-8 rounded px-3 text-sm ${filter === id ? "bg-white font-semibold text-black" : "text-zinc-300"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {error ? <p className="px-4 pt-4 text-sm text-zinc-400 md:px-8">{error}</p> : null}
        {!addons.length ? (
          <p className="px-4 pt-3 text-sm text-zinc-400 md:px-8">
            Home plays from your addons. Xperience is optional — paste its install link on the Addons page or in the search bar.
          </p>
        ) : null}
        {playNote ? <p className="px-4 pt-3 text-sm text-zinc-300 md:px-8">{playNote}</p> : null}

        <div className="relative z-10 -mt-10">
        {watching.length ? (
          <section className="relative z-10 mt-4">
            <h2 className="px-4 text-base font-semibold text-white md:px-8">Continue Watching</h2>
            <div
              className="no-scrollbar mt-2 flex gap-2.5 overflow-x-auto px-4 pb-1 md:px-8"
              onWheel={(event) => {
                const row = event.currentTarget;
                if (row.scrollWidth <= row.clientWidth) return;
                if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
                row.scrollLeft += event.deltaY;
                event.preventDefault();
              }}
            >
              {watching.map((item) => (
                <ContinueCard
                  key={`${item.type}-${item.id}`}
                  {...item}
                  active={item.id === shown?.id}
                  onRemove={() => removeProgress(item.id, item.type)}
                />
              ))}
            </div>
          </section>
        ) : null}

        {addonRows.map((row) => (
          <Row key={row.title} title={row.title} items={row.items} onPreview={preview} />
        ))}
        <Row title="Coming up" items={dedupe(coming)} onPreview={preview} />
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

        <div className="mt-4 flex gap-2 px-4 md:hidden">
          {(
            [
              ["all", "All"],
              ["movies", "Movies"],
              ["series", "Series"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`h-9 rounded-md px-3 text-sm ${filter === id ? "bg-white font-semibold text-black" : "bg-zinc-900 text-white"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {sections.map((section) => (
          <Row key={section.id} id={section.id} title={section.title} items={section.items} onPreview={preview} />
        ))}
        </div>
      </main>
    </Shell>
  );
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
