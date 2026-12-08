import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { loadAddonBoards, loadStreams } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { Board, BoardItem, Kind } from "@/lib/types";

export const Route = createFileRoute("/sports")({
  component: SportsPage,
});

function SportsPage() {
  const addons = usePiece((s) => s.addons);
  const ready = usePiece((s) => s.ready);
  const follows = usePiece((s) => s.sportFollows);
  const toggle = usePiece((s) => s.toggleSportFollow);
  const navigate = useNavigate();
  const [boards, setBoards] = useState<Board[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!ready) return;
    if (!addons.length) {
      setBoards([]);
      setNote("Install a sports addon. Its catalogs show up here. Nothing is built in.");
      return;
    }
    setNote("Checking your addons for sports catalogs…");
    void loadAddonBoards({ data: { addons: addons.map((a) => ({ name: a.name, base: a.base })) } })
      .then((rows) => {
        setBoards(rows);
        setNote(rows.length ? "" : "None of the installed addons published a sports catalog.");
      })
      .catch(() => setNote("The sports catalogs did not load."));
  }, [ready, addons]);

  const followed = boards.flatMap((board) => board.items).filter((item) => follows.includes(item.id));

  async function play(item: BoardItem) {
    if (!/^[A-Za-z0-9:_-]{1,80}$/.test(item.playId)) {
      setBusy("That addon id cannot be opened from here.");
      return;
    }
    setBusy(item.name);
    try {
      const pack = await loadStreams({
        data: {
          type: item.playType === "series" || item.playType === "anime" ? item.playType : "movie",
          id: item.playId,
          timeout: usePiece.getState().addonTimeout,
          addons: addons.map((a) => ({ name: a.name, base: a.base })),
        },
      });
      const hit = pack.streams[0];
      if (!hit?.url) {
        setBusy("That addon listed it, but did not return a stream.");
        return;
      }
      const type: Kind = item.playType === "series" || item.playType === "anime" ? item.playType : "movie";
      sessionStorage.setItem(
        "pv:play",
        JSON.stringify({
          url: hit.url,
          type,
          id: item.playId,
          name: item.name,
          poster: item.poster,
          alts: pack.streams.slice(1).map((row) => ({ url: row.url, infoHash: row.infoHash })),
        }),
      );
      void navigate({ to: "/watch/$type/$id", params: { type, id: item.playId } });
    } catch {
      setBusy("That stream did not load.");
    }
  }

  return (
    <Shell>
      <main className="px-4 pt-8 pb-32 md:px-8">
        <Link to="/discover" className="text-sm text-muted">
          Discover
        </Link>
        <h1 className="mt-3 text-3xl font-semibold text-fg">Sports</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Rows come only from sports catalogs on addons you installed. There is no league list and no TV lineup in the app.
        </p>
        {note ? <p className="mt-4 text-sm text-muted">{note}</p> : null}
        {busy && busy !== note ? <p className="mt-2 text-sm text-faint">{busy}</p> : null}
        {followed.length ? (
          <section className="mt-6">
            <h2 className="text-lg font-semibold text-fg">Following</h2>
            <div className="mt-3 grid gap-2">
              {followed.map((item) => (
                <SportRow key={item.id} item={item} on={follows.includes(item.id)} onToggle={() => toggle(item.id)} onPlay={() => void play(item)} />
              ))}
            </div>
          </section>
        ) : null}
        {boards.map((board) => (
          <section key={`${board.addon}-${board.catalog}`} className="mt-8">
            <h2 className="text-lg font-semibold text-fg">{board.catalog}</h2>
            <p className="text-xs text-faint">{board.addon}</p>
            <div className="mt-3 grid gap-2">
              {board.items.map((item) => (
                <SportRow key={item.id} item={item} on={follows.includes(item.id)} onToggle={() => toggle(item.id)} onPlay={() => void play(item)} />
              ))}
            </div>
          </section>
        ))}
      </main>
    </Shell>
  );
}

function SportRow({
  item,
  on,
  onToggle,
  onPlay,
}: {
  item: BoardItem;
  on: boolean;
  onToggle: () => void;
  onPlay: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
      {item.poster ? <img src={item.poster} alt="" className="h-14 w-24 rounded-xl object-cover" /> : <span className="grid h-14 w-24 place-items-center rounded-xl bg-surface-2 text-xs text-faint">No art</span>}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-fg">{item.name}</p>
        <p className="truncate text-xs text-muted">{item.when ? new Date(item.when).toLocaleString() : item.description || item.catalog}</p>
      </div>
      <button type="button" onClick={onToggle} className="h-9 rounded-full bg-chip px-3 text-xs text-fg">
        {on ? "Following" : "Follow"}
      </button>
      <button type="button" onClick={onPlay} className="h-9 rounded-full bg-chip-on px-3 text-xs font-semibold text-chip-on-fg">
        Play
      </button>
    </div>
  );
}
