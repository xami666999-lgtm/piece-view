import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search as SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { PosterLink, HeroSlide } from "@/components/media";
import { Shell } from "@/components/shell";
import { parseMagnet, resolveMagnet } from "@/lib/magnet";
import { loadHome, searchTitles } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { Title } from "@/lib/types";

export const Route = createFileRoute("/search")({
  component: SearchPage,
});

type KindFilter = "all" | "movie" | "series" | "anime";

let searchCache: Title[] = [];

function SearchPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Title[] | null>(null);
  const [grid, setGrid] = useState<Title[]>(searchCache);
  const [kind, setKind] = useState<KindFilter>("all");
  const [genre, setGenre] = useState("All Genres");
  const [sort, setSort] = useState("Popular");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const addons = usePiece((s) => s.addons);
  const ready = usePiece((s) => s.ready);
  const translateKey = usePiece((s) => s.translateKey);

  async function run(value: string) {
    const query = value.trim();
    if (parseMagnet(query)) {
      setBusy(true);
      setNote("Opening magnet…");
      const result = await resolveMagnet(query);
      setBusy(false);
      if ("error" in result) {
        setNote(result.error);
        return;
      }
      try {
        sessionStorage.setItem(
          "pv:play",
          JSON.stringify({ url: result.url, infoHash: result.hash, magnet: true, type: "movie", id: result.hash, name: result.name, resume: 0 }),
        );
      } catch {
        setNote("That magnet could not be stored for the player.");
        return;
      }
      void navigate({ to: "/watch/$type/$id", params: { type: "movie", id: result.hash } });
      return;
    }
    if (query.length < 1) {
      setHits(null);
      setNote("");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const found = await searchTitles({
        data: {
          q: query,
          key: translateKey,
          addons: addons.map((addon) => ({ name: addon.name, base: addon.base })),
        },
      });
      setHits(found);
      if (!found.length) setNote("Nothing matched that search.");
    } catch {
      setNote("Search failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!ready) return;
    let cancel = false;
    void loadHome()
      .then((data) => {
        if (cancel) return;
        const rows = [...data.anime, ...data.popularMovies, ...data.popularSeries, ...data.topMovies, ...data.topSeries];
        const seen = new Set<string>();
        const unique = rows.filter((item) => {
          const key = `${item.type}:${item.id}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        searchCache = unique;
        setGrid(unique);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const pending = sessionStorage.getItem("pv:q");
    if (!pending) return;
    sessionStorage.removeItem("pv:q");
    setQ(pending);
    void run(pending);
    // Run the query the home bar just stored.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const source = hits ?? grid;
  const shown = [...source]
    .filter((item) => {
      if (kind === "anime" && !(item.type === "anime" || (item.genres || []).some((name) => /anime|animation/i.test(name)))) return false;
      if ((kind === "movie" || kind === "series") && item.type !== kind) return false;
      if (genre !== "All Genres" && !(item.genres || []).some((name) => name.toLowerCase() === genre.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => (sort === "A–Z" ? a.name.localeCompare(b.name) : 0));
  const genres = ["All Genres", ...new Set(source.flatMap((item) => item.genres || []).filter(Boolean))].slice(0, 24);
  const sourceLabel = hits ? "Your addons" : kind === "series" ? "Cinemeta · Series" : kind === "anime" ? "AniList · Anime" : "Cinemeta · Movies";

  return (
    <Shell>
      <main className="relative z-0 px-5 pt-5 pb-28 md:px-8">
        <h1 className="text-[1.7rem] font-semibold tracking-tight text-white">Search</h1>
        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(q);
          }}
        >
          <label className="flex h-11 w-full items-center gap-2 rounded-lg border border-white/10 bg-[#141414] px-3">
            <SearchIcon size={16} className="shrink-0 text-zinc-500" />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              onPaste={(event) => {
                const text = event.clipboardData.getData("text");
                if (!parseMagnet(text)) return;
                event.preventDefault();
                setQ(text);
                void run(text);
              }}
              placeholder="Search movies, shows, or paste a magnet"
              className="w-full bg-transparent text-[15px] text-white outline-none placeholder:text-zinc-500"
            />
          </label>
        </form>
        {shown[0] ? (
          <section className="relative mt-4 h-72 overflow-hidden rounded-xl bg-[#111] md:h-80">
            <HeroSlide key={`${shown[0].type}-${shown[0].id}-${shown[0].background || shown[0].poster || ""}`} item={shown[0]} active kicker={busy ? "SEARCHING" : hits ? "TOP RESULT" : "DISCOVER"}>
              <p className="mt-3 text-xs text-zinc-300">{busy ? "Updating the banner…" : shown[0].name}</p>
            </HeroSlide>
          </section>
        ) : (
          <div className="mt-4 h-72 animate-pulse rounded-xl bg-white/5" />
        )}
        <h2 className="mt-8 text-[1.7rem] font-semibold tracking-tight text-white">{hits ? "Results" : "Discover"}</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select value={kind} onChange={(event) => setKind(event.target.value as KindFilter)} className="h-8 rounded-md border border-white/10 bg-[#1a1a1a] px-2.5 text-sm text-white">
            <option value="movie">Movies</option>
            <option value="series">Series</option>
            <option value="anime">Anime</option>
            <option value="all">All</option>
          </select>
          <select value={sort} onChange={(event) => setSort(event.target.value)} className="h-8 rounded-md border border-white/10 bg-[#1a1a1a] px-2.5 text-sm text-white">
            <option>Popular</option>
            <option>A–Z</option>
          </select>
          <select value={genre} onChange={(event) => setGenre(event.target.value)} className="h-8 max-w-[11rem] rounded-md border border-white/10 bg-[#1a1a1a] px-2.5 text-sm text-white">
            {genres.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        <p className="mt-2 text-xs text-zinc-500">{sourceLabel}</p>
        {busy ? <p className="mt-4 text-sm text-zinc-400">Searching…</p> : null}
        {note ? <p className="mt-4 text-sm text-zinc-400">{note}</p> : null}
        <div className="poster-grid mt-4">
          {shown.map((item) => (
            <PosterLink key={`${item.type}-${item.id}`} item={item} plain />
          ))}
        </div>
      </main>
    </Shell>
  );
}
