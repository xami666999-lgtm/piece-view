import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { loadChannels } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { Channel } from "@/lib/types";

export const Route = createFileRoute("/tv")({
  component: LivePage,
});

function LivePage() {
  const addons = usePiece((s) => s.addons);
  const ready = usePiece((s) => s.ready);
  const favs = usePiece((s) => s.tvFavs);
  const recentIds = usePiece((s) => s.tvRecent);
  const toggleTvFav = usePiece((s) => s.toggleTvFav);
  const touchChannel = usePiece((s) => s.touchChannel);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState<"all" | "recent" | "fav">("all");
  const [current, setCurrent] = useState<Channel | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!addons.length) {
      setNote("Install a live-TV addon. Names and art come only from that addon.");
      return;
    }
    setNote("Looking for channels…");
    void loadChannels({ data: { addons: addons.map((a) => ({ name: a.name, base: a.base })) } })
      .then((rows) => {
        setChannels(rows);
        setCurrent(rows[0] || null);
        setNote(rows.length ? "" : "None of the installed addons published a live catalog.");
      })
      .catch(() => setNote("The channel list did not load."));
  }, [ready, addons]);

  const shown =
    filter === "fav"
      ? channels.filter((channel) => favs.includes(channel.id))
      : filter === "recent"
        ? recentIds.map((id) => channels.find((channel) => channel.id === id)).filter((channel): channel is Channel => Boolean(channel))
        : channels;

  return (
    <Shell>
      <main className="px-4 pt-6 pb-32 md:px-8">
        <h1 className="text-2xl font-semibold text-fg">All channels</h1>
        <div className="mt-4 overflow-hidden rounded-2xl bg-surface">
          {current?.poster ? (
            <img src={current.poster} alt="" className="aspect-video w-full object-cover" />
          ) : (
            <div className="grid aspect-video place-items-center text-sm text-muted">{current?.name || "No preview yet"}</div>
          )}
          {current ? (
            <div className="flex items-center gap-3 px-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-fg">{current.name}</p>
                <p className="truncate text-xs text-faint">{current.description}</p>
              </div>
              <button type="button" onClick={() => toggleTvFav(current.id)} className="h-10 rounded-full bg-chip px-3 text-sm text-fg">
                {favs.includes(current.id) ? "Saved" : "Favourite"}
              </button>
            </div>
          ) : null}
        </div>
        <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
          {(
            [
              ["all", `All channels ${channels.length}`],
              ["recent", `Recent ${recentIds.length}`],
              ["fav", `Favourites ${favs.length}`],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setFilter(id)} className={`h-9 shrink-0 rounded-full px-4 text-sm ${filter === id ? "bg-chip-on text-chip-on-fg" : "bg-chip text-fg"}`}>
              {label}
            </button>
          ))}
        </div>
        {note ? <p className="mt-3 max-w-md text-sm text-muted">{note}</p> : null}
        <div className="mt-4 grid grid-cols-3 gap-3 md:grid-cols-6">
          {shown.map((channel) => (
            <button
              key={channel.id}
              type="button"
              onClick={() => {
                setCurrent(channel);
                touchChannel(channel.id);
              }}
              className={`rounded-2xl border p-2 text-left ${current?.id === channel.id ? "border-fg" : "border-line"} bg-surface`}
            >
              <span className="grid aspect-video place-items-center overflow-hidden rounded-xl bg-surface-2">
                {channel.poster ? <img src={channel.poster} alt="" className="h-full w-full object-contain" /> : <span className="px-1 text-center text-xs font-semibold text-fg">{channel.name}</span>}
              </span>
              <span className="mt-1 block truncate text-xs text-fg">{channel.name}</span>
            </button>
          ))}
        </div>
        <Link to="/settings/addons" className="mt-6 inline-block text-sm text-fg">
          Addons
        </Link>
      </main>
    </Shell>
  );
}
