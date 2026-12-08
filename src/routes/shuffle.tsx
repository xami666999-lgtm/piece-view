import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { loadHome } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { Title } from "@/lib/types";

export const Route = createFileRoute("/shuffle")({
  component: ShufflePage,
});

function ShufflePage() {
  const progress = usePiece((s) => s.progress);
  const addons = usePiece((s) => s.addons);
  const ready = usePiece((s) => s.ready);
  const [pool, setPool] = useState<Title[]>([]);
  const [pick, setPick] = useState<Title | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [kind, setKind] = useState<"all" | "movie" | "series">("all");
  const [genre, setGenre] = useState("Any");
  const [year, setYear] = useState("");
  const [skipWatched, setSkipWatched] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!ready || !addons.length) return;
    void loadHome()
      .then((home) => {
        const rows = [...home.popularMovies, ...home.popularSeries, ...home.topMovies, ...home.topSeries, ...home.anime];
        const unique = rows.filter((item, index) => rows.findIndex((other) => other.id === item.id) === index);
        setPool(unique);
        setNote(unique.length ? "" : "No catalog titles to shuffle.");
        setPick(unique[Math.floor(Math.random() * unique.length)] || null);
      })
      .catch(() => setNote("The catalogs did not load."));
  }, [ready, addons.length]);

  function next() {
    const watched = new Set(progress.filter((item) => item.duration > 0 && item.position / item.duration > 0.9).map((item) => item.id));
    const choices = pool.filter((item) => {
      if (kind !== "all" && item.type !== kind) return false;
      if (genre !== "Any" && !(item.genres || []).some((row) => row.toLowerCase() === genre.toLowerCase())) return false;
      if (year && item.year !== year) return false;
      if (skipWatched && watched.has(item.id)) return false;
      if (seen.includes(item.id)) return false;
      return true;
    });
    const item = choices[Math.floor(Math.random() * choices.length)];
    if (!item) {
      setNote("Nothing left matches those filters.");
      return;
    }
    setNote("");
    setSeen((rows) => [...rows, item.id].slice(-30));
    setPick(item);
  }

  return (
    <Shell>
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-32">
        <h1 className="text-3xl font-semibold text-fg">Shuffle</h1>
        {ready && !addons.length ? (
          <div className="mt-8">
            <p className="text-sm text-zinc-400">Shuffle stays empty until an addon is installed.</p>
            <Link to="/settings/addons" className="mt-4 inline-flex h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-black">
              Open addons
            </Link>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">Picks one title from the catalogs already on Home.</p>
        )}
        {addons.length && note ? <p className="mt-4 text-sm text-muted">{note}</p> : null}
        {addons.length && pick ? (
          <article className="relative mt-6 overflow-hidden rounded-3xl border border-line bg-surface">
            {pick.background || pick.poster ? <img src={pick.background || pick.poster} alt="" className="h-56 w-full object-cover" /> : null}
            <div className="p-4">
              <h2 className="text-2xl font-semibold text-fg">{pick.name}</h2>
              <p className="mt-1 text-sm text-muted">
                {[pick.year, pick.type, pick.genres?.slice(0, 3).join(" · "), pick.imdbRating ? `IMDb ${pick.imdbRating}` : ""].filter(Boolean).join(" · ")}
              </p>
              {pick.description ? <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-muted">{pick.description}</p> : null}
              <div className="mt-4 flex gap-2">
                <Link to="/title/$type/$id" params={{ type: pick.type, id: pick.id }} className="grid h-10 place-items-center rounded-full bg-chip-on px-4 text-sm font-semibold text-chip-on-fg">
                  View details
                </Link>
                <button type="button" onClick={next} className="h-10 rounded-full bg-chip px-4 text-sm text-fg">
                  Shuffle again
                </button>
              </div>
            </div>
          </article>
        ) : null}
        <div className="mt-4 grid gap-3 rounded-3xl border border-line bg-surface p-4 text-sm">
          <label className="flex items-center justify-between text-fg">
            Type
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="h-9 rounded-full bg-chip px-3 text-fg">
              <option value="all">All</option>
              <option value="movie">Movies</option>
              <option value="series">Series</option>
            </select>
          </label>
          <label className="flex items-center justify-between text-fg">
            Genre
            <select value={genre} onChange={(e) => setGenre(e.target.value)} className="h-9 rounded-full bg-chip px-3 text-fg">
              {["Any", "Action", "Comedy", "Drama", "Horror", "Animation"].map((row) => (
                <option key={row}>{row}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center justify-between text-fg">
            Year
            <input value={year} onChange={(e) => setYear(e.target.value.replace(/[^\d]/g, "").slice(0, 4))} placeholder="Any" className="h-9 w-24 rounded-full bg-chip px-3 text-fg" />
          </label>
          <label className="flex items-center gap-2 text-fg">
            <input type="checkbox" checked={skipWatched} onChange={(e) => setSkipWatched(e.target.checked)} />
            Skip titles marked watched
          </label>
          <button type="button" onClick={next} className="h-10 rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg">
            Shuffle again
          </button>
        </div>
      </main>
    </Shell>
  );
}
