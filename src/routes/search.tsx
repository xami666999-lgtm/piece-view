import { createFileRoute, Link } from "@tanstack/react-router";
import { Search as SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { PosterLink } from "@/components/media";
import { Shell } from "@/components/shell";
import { searchTitles } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { Title } from "@/lib/types";

export const Route = createFileRoute("/search")({
  component: SearchPage,
});

function SearchPage() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Title[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const addons = usePiece((s) => s.addons);
  const ready = usePiece((s) => s.ready);
  const translateKey = usePiece((s) => s.translateKey);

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
      const found = await searchTitles({
        data: {
          q: query,
          key: translateKey,
          addons: addons.map((addon) => ({ name: addon.name, base: addon.base })),
        },
      });
      setHits(found);
      if (!found.length) setNote("Nothing matched. Try a title, or a sentence if a translation key is saved in Playback.");
    } catch {
      setNote("Search failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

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

  return (
    <Shell>
      <main className="px-4 pt-6 pb-28 md:px-8">
        <h1 className="text-2xl font-semibold text-white">Search</h1>
        <form
          className="mt-4 flex max-w-2xl items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void run(q);
          }}
        >
          <label className="flex h-11 flex-1 items-center gap-2 rounded-md border border-white/15 bg-[#141414] px-3">
            <SearchIcon size={16} className="text-zinc-400" />
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Title, actor, or a sentence"
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-500"
            />
          </label>
          <button type="submit" className="h-11 rounded-md bg-white px-4 text-sm font-semibold text-black">
            Search
          </button>
        </form>
        <p className="mt-2 max-w-xl text-xs text-zinc-500">
          Looks through Cinemeta and the search catalogs on your addons. A sentence uses the key in Playback.
        </p>
        {!addons.length && ready ? (
          <div className="mt-8 max-w-sm">
            <p className="text-sm text-zinc-400">No movies or shows until an addon is installed.</p>
            <Link to="/settings/addons" className="mt-4 inline-flex h-11 items-center rounded-md bg-white px-5 text-sm font-semibold text-black">
              Open addons
            </Link>
          </div>
        ) : null}
        {busy ? <p className="mt-8 text-sm text-zinc-400">Searching…</p> : null}
        {note ? <p className="mt-8 text-sm text-zinc-400">{note}</p> : null}
        <div className="poster-grid mt-6">
          {hits.map((item) => (
            <PosterLink key={`${item.type}-${item.id}`} item={item} />
          ))}
        </div>
      </main>
    </Shell>
  );
}