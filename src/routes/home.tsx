import { createFileRoute } from "@tanstack/react-router";
import { ContinueCard, PosterLink } from "@/components/media";
import { Shell } from "@/components/shell";
import { isWatching, usePiece } from "@/lib/store";

export const Route = createFileRoute("/home")({
  component: PersonalHome,
});

function PersonalHome() {
  const progress = usePiece((s) => s.progress);
  const watching = progress.filter(isWatching);
  const library = usePiece((s) => s.library);
  const ready = usePiece((s) => s.ready);
  return (
    <Shell>
      <main className="px-4 pt-6 pb-32 md:px-8">
        <h1 className="text-2xl font-semibold text-fg">Home</h1>
        <p className="mt-1 text-sm text-muted">What you started, and what you saved.</p>
        <h2 className="mt-8 text-lg font-semibold text-fg">Continue watching</h2>
        {ready && watching.length ? (
          <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto pb-1">
            {watching.map((item) => (
              <ContinueCard key={`${item.type}-${item.id}`} {...item} />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">{ready ? "Nothing in progress." : "Loading…"}</p>
        )}
        <h2 className="mt-8 text-lg font-semibold text-fg">My list</h2>
        {ready && library.length ? (
          <div className="poster-grid mt-3">
            {library.map((item) => (
              <PosterLink key={`${item.type}-${item.id}`} item={item} />
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">Save a title and it lands here.</p>
        )}
      </main>
    </Shell>
  );
}
