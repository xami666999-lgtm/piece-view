import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Link2, Search as SearchIcon } from "lucide-react";
import { useState } from "react";
import { PosterLink } from "@/components/media";
import { Shell } from "@/components/shell";
import { searchTitles } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { Title } from "@/lib/types";

export const Route = createFileRoute("/search")({
  component: SearchPage,
});

function SearchPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Title[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const addons = usePiece((s) => s.addons);
  const ready = usePiece((s) => s.ready);

  async function run(value: string) {
    const query = value.trim();
    if (!addons.length) {
      setHits([]);
      setNote("Add an addon before search can show titles.");
      return;
    }
    if (query.length < 1) {
      setHits([]);
      setNote("");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const found = await searchTitles({ data: { q: query } });
      setHits(found);
      if (!found.length) setNote("Nothing matched.");
    } catch {
      setNote("Search failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <main className="px-4 pt-8 pb-40 md:px-8">
        <h1 className="text-2xl font-semibold text-fg">Search</h1>
        {!addons.length && ready ? (
          <div className="mt-10 max-w-sm">
            <p className="text-sm text-zinc-400">No movies or shows until an addon is installed.</p>
            <Link to="/settings/addons" className="mt-4 inline-flex h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-black">
              Open addons
            </Link>
          </div>
        ) : null}
        {addons.length && !hits.length && !busy ? (
          <div className="grid min-h-[40vh] place-items-center text-center">
            <div>
              <SearchIcon className="mx-auto text-muted" />
              <p className="mt-3 max-w-xs text-sm text-muted">Films, series and people, from your addons.</p>
            </div>
          </div>
        ) : null}
        {busy ? <p className="mt-8 text-sm text-muted">Searching…</p> : null}
        {note ? <p className="mt-8 text-sm text-muted">{note}</p> : null}
        <div className="poster-grid mt-6">
          {hits.map((item) => (
            <PosterLink key={`${item.type}-${item.id}`} item={item} />
          ))}
        </div>
      </main>
      <form
        className="fixed inset-x-0 bottom-20 z-20 flex items-center gap-2 px-3 md:bottom-6 md:left-24"
        onSubmit={(e) => {
          e.preventDefault();
          void run(q);
        }}
      >
        <button
          type="button"
          aria-label="Back"
          onClick={() => navigate({ to: "/discover" })}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line bg-surface text-fg"
        >
          ←
        </button>
        <label className="dock flex h-12 flex-1 items-center gap-2 rounded-full px-4">
          <SearchIcon size={16} className="text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Titles, people, genres"
            className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-faint"
          />
        </label>
        <Link
          to="/settings/addons"
          aria-label="Addons"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line bg-surface text-fg"
        >
          <Link2 size={16} />
        </Link>
      </form>
    </Shell>
  );
}
