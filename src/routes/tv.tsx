import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { desktop } from "@/lib/desktop";
import { parseM3u } from "@/lib/kit";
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
  const [playlist, setPlaylist] = useState("");
  const [channelsFromFile, setChannelsFromFile] = useState<{ name: string; url: string }[]>([]);
  const [serverNote, setServerNote] = useState("");
  const [library, setLibrary] = useState<{ name: string; play: string }[]>([]);
  const extra = usePiece((s) => s.extra);
  const navigate = useNavigate();

  function openPlay(item: { id: string; name: string; url: string; live?: boolean }) {
    sessionStorage.setItem("pv:play", JSON.stringify({ url: item.url, type: "movie", id: item.id, name: item.name, live: Boolean(item.live) }));
    void navigate({ to: "/watch/$type/$id", params: { type: "movie", id: item.id } });
  }

  async function openServer(kind: "jellyfin" | "plex") {
    const url = kind === "plex" ? extra.plexUrl : extra.jellyfinUrl;
    const token = kind === "plex" ? extra.plexToken : extra.jellyfinToken;
    const bridge = desktop();
    if (!bridge?.browseServer) {
      setServerNote("Jellyfin and Plex open from the Windows app.");
      return;
    }
    setServerNote("Asking the server…");
    try {
      const rows = await bridge.browseServer({ kind, url, token });
      setLibrary(rows);
      setServerNote(rows.length ? "" : "That server returned no videos.");
    } catch (err) {
      setLibrary([]);
      setServerNote(err instanceof Error ? err.message : "That server did not answer.");
    }
  }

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
        <section className="mt-8 max-w-xl">
          <h2 className="text-lg font-semibold text-fg">Playlist</h2>
          <p className="mt-1 text-sm text-muted">Paste an M3U. Piece View plays the links. It does not fetch a channel list from the web for you.</p>
          <textarea value={playlist} onChange={(event) => setPlaylist(event.target.value)} placeholder="#EXTM3U" className="mt-3 h-28 w-full rounded-2xl border border-line bg-surface px-3 py-2 text-sm text-fg outline-none" />
          <button type="button" className="mt-2 h-10 rounded-full bg-chip-on px-4 text-sm font-semibold text-chip-on-fg" onClick={() => setChannelsFromFile(parseM3u(playlist))}>Load playlist</button>
          <ul className="mt-3">
            {channelsFromFile.map((channel, index) => (
              <li key={channel.url}>
                <button type="button" className="py-1 text-sm text-fg" onClick={() => openPlay({ id: `m3u${index}`, name: channel.name, url: channel.url, live: true })}>{channel.name}</button>
              </li>
            ))}
          </ul>
        </section>
        <section className="mt-8 max-w-xl">
          <h2 className="text-lg font-semibold text-fg">A video on this device</h2>
          <input
            type="file"
            accept="video/*"
            className="mt-3 block text-sm text-fg"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              openPlay({ id: "local", name: file.name, url: URL.createObjectURL(file) });
            }}
          />
          <input
            type="file"
            accept="video/*"
            multiple
            className="mt-3 block text-sm text-fg"
            {...{ webkitdirectory: "", directory: "" }}
            onChange={(event) => {
              const file = Array.from(event.target.files || []).find((item) => item.type.startsWith("video/") || /\.(mp4|webm|mkv|m4v)$/i.test(item.name));
              if (!file) {
                setServerNote("That folder had no video Piece View can open.");
                return;
              }
              openPlay({ id: "local", name: file.name, url: URL.createObjectURL(file) });
            }}
          />
        </section>
        <section className="mt-8 max-w-xl">
          <h2 className="text-lg font-semibold text-fg">Jellyfin or Plex</h2>
          <p className="mt-1 text-sm text-muted">Paste the address and token in Playback. This list opens in the Windows app, because a home server usually blocks the browser.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="h-10 rounded-full bg-chip px-4 text-sm text-fg" onClick={() => void openServer("jellyfin")}>Jellyfin</button>
            <button type="button" className="h-10 rounded-full bg-chip px-4 text-sm text-fg" onClick={() => void openServer("plex")}>Plex</button>
          </div>
          {serverNote ? <p className="mt-2 text-sm text-muted">{serverNote}</p> : null}
          <ul className="mt-2">
            {library.map((item) => (
              <li key={item.play}>
                <button type="button" className="py-1 text-sm text-fg" onClick={() => openPlay({ id: "server", name: item.name, url: item.play, live: false })}>{item.name}</button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </Shell>
  );
}
