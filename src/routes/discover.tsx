import { createFileRoute, Link } from "@tanstack/react-router";
import { Clapperboard, Flame, Sparkles, SunMedium } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ContinueCard, HeroSlide, PosterLink, Row } from "@/components/media";
import { Shell } from "@/components/shell";
import { loadCalendar, loadHome, traktListRows } from "@/lib/media.functions";
import { defaultRows, usePiece, type LayoutMode } from "@/lib/store";
import type { Title } from "@/lib/types";

export const Route = createFileRoute("/discover")({
  loader: async () => {
    try {
      const home = await loadHome();
      const empty = !home.popularMovies.length && !home.popularSeries.length;
      return { home, error: empty ? "Catalogs are unreachable right now." : null };
    } catch {
      return {
        home: {
          popularMovies: [],
          popularSeries: [],
          topMovies: [],
          topSeries: [],
          anime: [],
        },
        error: "Catalogs are unreachable right now.",
      };
    }
  },
  component: Home,
});

const moods = [
  { id: "for-you", label: "For you", icon: Sparkles },
  { id: "feel-good", label: "Feel-good", icon: SunMedium },
  { id: "epic", label: "Epic", icon: Flame },
  { id: "action", label: "Action", icon: Clapperboard },
] as const;

type Mood = (typeof moods)[number]["id"];
type Filter = "all" | "movies" | "series";

const moodWords: Record<Exclude<Mood, "for-you">, string[]> = {
  "feel-good": ["comedy", "family", "romance", "animation"],
  epic: ["adventure", "fantasy", "history", "war"],
  action: ["action", "thriller", "crime"],
};

function matchMood(item: Title, mood: Mood) {
  if (mood === "for-you") return true;
  const words = moodWords[mood];
  return (item.genres || []).some((g) => words.some((w) => g.toLowerCase().includes(w)));
}

function Home() {
  const { home, error } = Route.useLoaderData();
  const layout = usePiece((s) => s.layout);
  const progress = usePiece((s) => s.progress);
  const ready = usePiece((s) => s.ready);
  const ratings = usePiece((s) => s.ratings);
  const rate = usePiece((s) => s.rate);
  const rowOrder = usePiece((s) => s.rowOrder);
  const setLayout = usePiece((s) => s.setLayout);
  const posterScale = usePiece((s) => s.posterScale);
  const setPosterScale = usePiece((s) => s.setPosterScale);
  const resetHome = usePiece((s) => s.resetHome);
  const moveRow = usePiece((s) => s.moveRow);
  const [mood, setMood] = useState<Mood>("for-you");
  const [filter, setFilter] = useState<Filter>("all");
  const [sheet, setSheet] = useState(false);
  const [studio, setStudio] = useState(false);
  const familyNight = usePiece((s) => s.familyNight);
  const setFamilyNight = usePiece((s) => s.setFamilyNight);
  const trakt = usePiece((s) => s.trakt);
  const [coming, setComing] = useState<Title[]>([]);
  const [lists, setLists] = useState<{ name: string; items: Title[] }[]>([]);
  const [hero, setHero] = useState(0);
  const [spotlight, setSpotlight] = useState<Title | null>(null);
  const [ratingFor, setRatingFor] = useState<Title | null>(null);

  function preview(item: Title) {
    if (window.matchMedia("(hover: hover)").matches) setSpotlight(item);
  }

  const pool = useMemo(() => {
    const movies = [...home.popularMovies, ...home.topMovies];
    const series = [...home.popularSeries, ...home.topSeries];
    const apply = (list: Title[]) =>
      list.filter((item) => matchMood(item, mood) && (!familyNight || !(item.genres || []).some((g) => /horror|thriller/i.test(g))));
    return {
      movies: apply(dedupe(movies)),
      series: apply(dedupe(series)),
      popularMovies: apply(home.popularMovies),
      popularSeries: apply(home.popularSeries),
      topMovies: apply(home.topMovies),
      topSeries: apply(home.topSeries),
      anime: (mood === "for-you" ? home.anime : home.anime.filter((a) => matchMood(a, mood))).filter(
        (item) => !familyNight || !(item.genres || []).some((g) => /horror|thriller/i.test(g)),
      ),
    };
  }, [home, mood, familyNight]);

  const slides = useMemo(() => {
    const mixed: Title[] = [];
    const m = filter === "series" ? [] : pool.popularMovies;
    const s = filter === "movies" ? [] : pool.popularSeries;
    const n = Math.max(m.length, s.length);
    for (let i = 0; i < n && mixed.length < 8; i++) {
      if (m[i]) mixed.push(m[i]);
      if (s[i] && mixed.length < 8) mixed.push(s[i]);
    }
    return mixed.length ? mixed : [...home.popularMovies, ...home.popularSeries].slice(0, 8);
  }, [pool, filter, home]);

  const featured = spotlight || slides[hero];

  useEffect(() => {
    setHero(0);
  }, [mood, filter]);

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    if (!trakt?.token) return;
    void traktListRows({ data: { clientId: trakt.clientId, token: trakt.token } })
      .then(setLists)
      .catch(() => setLists([]));
  }, [trakt]);

  useEffect(() => {
    if (slides.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setHero((n) => (n + 1) % slides.length), 7000);
    return () => window.clearInterval(id);
  }, [slides.length]);

  const forYou = useMemo(() => {
    const mixed: Title[] = [];
    const n = Math.max(pool.popularMovies.length, pool.popularSeries.length);
    for (let i = 0; i < n && mixed.length < 14; i++) {
      if (filter !== "series" && pool.popularMovies[i]) mixed.push(pool.popularMovies[i]);
      if (filter !== "movies" && pool.popularSeries[i]) mixed.push(pool.popularSeries[i]);
    }
    return dedupe(mixed).slice(0, 14);
  }, [pool, filter]);

  const unrated = forYou.filter((t) => ratings[t.id] == null).length;
  const order = rowOrder.length ? rowOrder : defaultRows;
  const sections = [
    filter !== "series" ? { id: "popular-movies", title: "Popular · Movies", items: pool.popularMovies } : null,
    filter !== "movies" ? { id: "popular-series", title: "Popular · Series", items: pool.popularSeries } : null,
    filter !== "series" ? { id: "top-movies", title: "Top Rated · Movies", items: pool.topMovies } : null,
    filter !== "movies" ? { id: "top-series", title: "Top Rated · Series", items: pool.topSeries } : null,
    filter === "all" ? { id: "anime", title: "Trending · Anime", items: pool.anime } : null,
  ]
    .filter((s): s is { id: string; title: string; items: Title[] } => Boolean(s && s.items.length))
    .sort((a, b) => {
      const ai = order.indexOf(a.id);
      const bi = order.indexOf(b.id);
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
    });

  return (
    <Shell>
      <main className="pb-36">
        <section className={`hero bg-surface ${layout === "unfold" ? "hero-short" : ""}`}>
          <button
            type="button"
            onClick={() => setStudio((open) => !open)}
            className="absolute top-4 left-1/2 z-10 hidden -translate-x-1/2 rounded-full border border-line bg-bg/70 px-4 py-1.5 text-sm text-fg backdrop-blur md:inline-flex"
          >
            Home Studio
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
            </div>
          ) : null}
          {featured ? <HeroSlide item={featured} active align={layout === "classic" ? "center" : "left"} /> : null}
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5 md:bottom-6">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                aria-label={`Show ${slide.name}`}
                onClick={() => setHero(i)}
                className={`h-1.5 rounded-full ${i === hero ? "w-6 bg-fg" : "w-1.5 bg-faint"}`}
              />
            ))}
          </div>
        </section>

        {error ? <p className="px-4 pt-6 text-sm text-muted md:px-8">{error}</p> : null}

        {ready && progress.length ? (
          <section className="relative z-10 mt-2 md:-mt-16">
            <h2 className="px-4 text-lg font-semibold text-fg md:px-8">Continue Watching</h2>
            <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-4 pb-1 md:px-8">
              {progress.map((item) => (
                <ContinueCard key={`${item.type}-${item.id}`} {...item} />
              ))}
            </div>
          </section>
        ) : null}

        <div className="mt-4 flex gap-3 px-4 text-sm text-fg md:px-8">
          <Link to="/scout">Scout</Link>
          <Link to="/calendar">Calendar</Link>
          <Link to="/sports">Sports</Link>
          <button type="button" onClick={() => setFamilyNight(!familyNight)} className={familyNight ? "text-fg" : "text-muted"}>
            Family night {familyNight ? "on" : "off"}
          </button>
        </div>
        <Row title="Coming up" items={dedupe(coming)} onPreview={preview} />
        {lists.map((list) => (
          <Row key={list.name} title={list.name} items={list.items} onPreview={preview} />
        ))}

        <div className={`no-scrollbar mt-5 flex gap-2 overflow-x-auto px-4 md:px-8 ${layout === "cinema" ? "md:hidden" : ""}`}>
          {moods.map((m) => {
            const Icon = m.icon;
            const on = mood === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setMood(m.id)}
                className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium ${on ? "bg-chip-on text-chip-on-fg" : "bg-chip text-fg"}`}
              >
                <Icon size={15} />
                {m.label}
              </button>
            );
          })}
        </div>

        <section className="mt-5">
          <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-1 md:px-8">
            <button
              onClick={() => setRatingFor(forYou.find((t) => ratings[t.id] == null) || forYou[0] || null)}
              className="poster relative grid place-items-end bg-surface-2 p-3 text-left"
            >
              {unrated > 0 ? (
                <span className="absolute top-2 right-2 grid h-6 min-w-6 place-items-center rounded-full bg-chip-on px-1 text-xs font-semibold text-chip-on-fg">
                  {unrated}
                </span>
              ) : null}
              <span className="text-sm font-semibold text-fg">Rate a few</span>
            </button>
            {forYou.map((item) => (
              <PosterLink key={`fy-${item.type}-${item.id}`} item={item} onPreview={preview} />
            ))}
          </div>
        </section>

        {sections.map((section) => (
          <Row key={section.id} id={section.id} title={section.title} items={section.items} onPreview={preview} />
        ))}
      </main>

      <div className="fixed inset-x-0 bottom-20 z-20 flex justify-center px-3 md:bottom-6">
        <div className="dock flex gap-1 rounded-full p-1">
          {(
            [
              ["all", "All"],
              ["series", "Series"],
              ["movies", "Movies"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`h-9 rounded-full px-4 text-sm ${filter === id ? "bg-chip-on font-semibold text-chip-on-fg" : "text-fg"}`}
            >
              {label}
            </button>
          ))}
          <button onClick={() => setSheet(true)} className="h-9 rounded-full px-4 text-sm text-fg">
            Categories
          </button>
        </div>
      </div>

      {sheet ? (
        <button className="fixed inset-0 z-40 bg-bg/70" onClick={() => setSheet(false)} aria-label="Close categories">
          <div
            className="sheet absolute inset-x-4 bottom-24 rounded-3xl p-2 text-left md:inset-x-auto md:right-8 md:bottom-24 md:w-80"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="py-3 text-center text-base font-semibold text-fg">Categories</p>
            {sections.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                onClick={() => setSheet(false)}
                className="block border-t border-line px-4 py-3 text-sm text-fg"
              >
                {section.title}
              </a>
            ))}
          </div>
        </button>
      ) : null}

      {ratingFor ? (
        <div className="fixed inset-0 z-50 grid place-items-end bg-bg/70 md:place-items-center">
          <div className="sheet w-full rounded-t-3xl p-5 md:max-w-sm md:rounded-3xl">
            <p className="text-xs text-muted">Rate</p>
            <h2 className="mt-1 font-display text-2xl text-fg">{ratingFor.name}</h2>
            <div className="mt-4 flex gap-2">
              {(["love", "like", "no"] as const).map((mark) => (
                <button
                  key={mark}
                  onClick={() => {
                    usePiece.getState().setTaste(ratingFor, mark);
                    setRatingFor(null);
                  }}
                  className="h-11 flex-1 rounded-full bg-chip text-xs font-semibold text-fg"
                >
                  {mark === "no" ? "Not for me" : mark === "love" ? "Love" : "Like"}
                </button>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-5 gap-2">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  onClick={() => {
                    rate(ratingFor.id, n);
                    setRatingFor(null);
                  }}
                  className="h-11 rounded-full bg-chip text-sm font-semibold text-fg"
                >
                  {n}
                </button>
              ))}
            </div>
            <button onClick={() => setRatingFor(null)} className="mt-4 h-11 w-full text-sm text-muted">
              Not now
            </button>
            <Link
              to="/title/$type/$id"
              params={{ type: ratingFor.type, id: ratingFor.id }}
              className="block text-center text-sm text-fg"
            >
              Open title
            </Link>
          </div>
        </div>
      ) : null}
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
