import { createFileRoute } from "@tanstack/react-router";
import { Search as SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { PosterLink } from "@/components/media";
import { Shell } from "@/components/shell";
import { loadHome, searchTitles } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { Title } from "@/lib/types";

export const Route = createFileRoute("/search")({
  component: SearchPage,
});

type KindFilter = "all" | "movie" | "series" | "anime";

function SearchPage() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Title[] | null>(null);
  const [grid, setGrid] = useState<Title[]>([]);
  const [kind, setKind] = useState<KindFilter>("all");
  const [genre, setGenre] = useState("All");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const addons = usePiece((s) => s.addons);
  const ready = usePiece((s) => s.ready);
  const translateKey = usePiece((s) => s.translateKey);

  async function run(value: string) {
    const query = value.trim();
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
        setGrid(
          rows.filter((item) => {
            const key = `${item.type}:${item.id}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          }),
        );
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
  const shown = source.filter((item) => {
    if (kind === "anime" && !(item.type === "anime" || (item.genres || []).some((name) => /anime|animation/i.test(name)))) return false;
    if (kind === "movie" || kind === "series") {
      if (item.type !== kind) return false;
    }
    if (genre !== "All" && !(item.genres || []).some((name) => name.toLowerCase() === genre.toLowerCase())) return false;
    return true;
  });
  const genres = ["All", ...new Set(source.flatMap((item) => item.genres || []).filter(Boolean))].slice(0, 16);

  return (
    <Shell>
      <main className="px-4 pt-4 pb-28 md:px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-white">Search</h1>
        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void run(q);
          }}
        >
          <label className="flex h-12 w-full items-center gap-2 rounded-xl border border-white/10 bg-[#141414] px-4">
            <SearchIcon size={16} className="text-zinc-400" />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Search movies, shows, anime"
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-500"
            />
          </label>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ["all", "All"],
              ["movie", "Movies"],
              ["series", "Series"],
              ["anime", "Anime"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setKind(id)}
              className={`h-9 rounded-full px-3 text-sm ${kind === id ? "bg-white font-semibold text-black" : "bg-white/10 text-white"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {genres.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setGenre(name)}
              className={`h-8 rounded-full px-3 text-xs ${genre === name ? "bg-white font-semibold text-black" : "bg-white/10 text-white"}`}
            >
              {name}
            </button>
          ))}
        </div>
        <h2 className="mt-6 text-2xl font-semibold tracking-tight text-white">{hits ? "Results" : "Discover"}</h2>
        {busy ? <p className="mt-4 text-sm text-zinc-400">Searching…</p> : null}
        {note ? <p className="mt-4 text-sm text-zinc-400">{note}</p> : null}
        <div className="poster-grid mt-4">
          {shown.map((item) => (
            <PosterLink key={`${item.type}-${item.id}`} item={item} />
          ))}
        </div>
      </main>
    </Shell>
  );
}
