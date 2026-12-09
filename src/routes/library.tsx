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
  return (
    <Shell>
      <main className="px-4 pt-8 pb-32 md:px-8">
        <h1 className="text-2xl font-semibold text-white">Library</h1>
        <p className="mt-1 text-sm text-zinc-400">Saved titles. Continue Watching stays on Home.</p>
        {ready && library.length ? (
          <div className="poster-grid mt-6">
            {library.map((item) => (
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
