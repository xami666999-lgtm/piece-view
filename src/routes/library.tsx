import { createFileRoute } from "@tanstack/react-router";
import { PosterLink } from "@/components/media";
import { Shell } from "@/components/shell";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/library")({
  component: LibraryPage,
});

function LibraryPage() {
  const library = usePiece((s) => s.library);
  const ready = usePiece((s) => s.ready);
  const sort = usePiece((s) => s.librarySort);
  const setSort = usePiece((s) => s.setLibrarySort);
  const ratings = usePiece((s) => s.ratings);
  const rows = [...library].sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    if (sort === "year") return String(b.year || "").localeCompare(String(a.year || ""));
    if (sort === "rating") return Number(ratings[b.id] || b.imdbRating || 0) - Number(ratings[a.id] || a.imdbRating || 0);
    return 0;
  });
  return (
    <Shell>
      <main className="px-4 pt-8 pb-32 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-white">Library</h1>
            <p className="mt-1 text-sm text-zinc-400">Saved titles. Continue Watching stays on Home.</p>
          </div>
          <label className="text-sm text-zinc-400">
            Sort
            <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="ml-2 h-9 rounded-md border border-white/15 bg-black px-2 text-white">
              <option value="added">Recently added</option>
              <option value="name">Name</option>
              <option value="year">Year</option>
              <option value="rating">Rating</option>
            </select>
          </label>
        </div>
        {ready && rows.length ? (
          <div className="poster-grid mt-6">
            {rows.map((item) => (
              <PosterLink key={`${item.type}-${item.id}`} item={item} plain />
            ))}
          </div>
        ) : (
          <p className="mt-10 text-sm text-muted">{ready ? "Nothing saved yet." : "Loading your list…"}</p>
        )}
      </main>
    </Shell>
  );
}
