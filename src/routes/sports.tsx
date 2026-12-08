import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { loadAddonBoards, loadSportsSchedule, loadStreams } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { Board, BoardItem, Kind, SportFixture } from "@/lib/types";

const sports = [
  { id: "football", label: "Football" },
  { id: "basketball", label: "Basketball" },
  { id: "hockey", label: "Hockey" },
  { id: "american-football", label: "NFL" },
] as const;

export const Route = createFileRoute("/sports")({
  component: SportsPage,
});

function SportsPage() {
  const addons = usePiece((s) => s.addons);
  const ready = usePiece((s) => s.ready);
  const follows = usePiece((s) => s.sportFollows);
  const toggle = usePiece((s) => s.toggleSportFollow);
  const navigate = useNavigate();
  const [sport, setSport] = useState<(typeof sports)[number]["id"]>("football");
  const [fixtures, setFixtures] = useState<SportFixture[]>([]);
  const [boards, setBoards] = useState<Board[]>([]);
  const [note, setNote] = useState("");
  const [scheduleNote, setScheduleNote] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let cancel = false;
    setScheduleNote("Loading the schedule…");
    void loadSportsSchedule({ data: { sport } })
      .then((rows) => {
        if (cancel) return;
        setFixtures(rows);
        setScheduleNote(rows.length ? "" : "No fixtures on this schedule right now.");
      })
      .catch(() => {
        if (!cancel) {
          setFixtures([]);
          setScheduleNote("The sports schedule did not load.");
        }
      });
    return () => {
      cancel = true;
    };
  }, [sport]);

  useEffect(() => {
    if (!ready || !addons.length) {
      setBoards([]);
      setNote("");
      return;
    }
    void loadAddonBoards({ data: { addons: addons.map((a) => ({ name: a.name, base: a.base })) } })
      .then((rows) => {
        setBoards(rows);
        setNote("");
      })
      .catch(() => setNote("The installed sports catalogs did not load."));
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
        <h1 className="text-3xl font-semibold text-white">Sports</h1>
        <p className="mt-2 max-w-xl text-sm text-zinc-400">
          Kickoff, teams, and competition only. This schedule does not play or open a stream.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {sports.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSport(item.id)}
              className={`h-9 rounded-full px-4 text-sm ${sport === item.id ? "bg-white font-semibold text-black" : "bg-zinc-900 text-white"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {scheduleNote ? <p className="mt-4 text-sm text-zinc-400">{scheduleNote}</p> : null}
        <div className="mt-4 grid gap-2">
          {fixtures.map((item) => (
            <Fixture key={item.id} item={item} />
          ))}
        </div>
        {addons.length ? (
          <>
            <h2 className="mt-10 text-lg font-semibold text-white">From your addons</h2>
            <p className="mt-1 text-sm text-zinc-400">Only catalogs you installed. Nothing here is added by the schedule above.</p>
            {note ? <p className="mt-3 text-sm text-zinc-400">{note}</p> : null}
            {busy ? <p className="mt-2 text-sm text-zinc-500">{busy}</p> : null}
            {followed.length ? (
              <section className="mt-4">
                <h3 className="text-sm font-semibold text-white">Following</h3>
                <div className="mt-3 grid gap-2">
                  {followed.map((item) => (
                    <SportRow key={item.id} item={item} on={follows.includes(item.id)} onToggle={() => toggle(item.id)} onPlay={() => void play(item)} />
                  ))}
                </div>
              </section>
            ) : null}
            {boards.map((board) => (
              <section key={`${board.addon}-${board.catalog}`} className="mt-6">
                <h3 className="text-sm font-semibold text-white">{board.catalog}</h3>
                <p className="text-xs text-zinc-500">{board.addon}</p>
                <div className="mt-3 grid gap-2">
                  {board.items.map((item) => (
                    <SportRow key={item.id} item={item} on={follows.includes(item.id)} onToggle={() => toggle(item.id)} onPlay={() => void play(item)} />
                  ))}
                </div>
              </section>
            ))}
          </>
        ) : (
          <p className="mt-8 text-sm text-zinc-500">
            Movies and shows stay hidden until you <Link to="/settings/addons" className="text-white">add an addon</Link>.
          </p>
        )}
      </main>
    </Shell>
  );
}

function Fixture({ item }: { item: SportFixture }) {
  const when = item.startsAt ? new Date(item.startsAt) : null;
  const label = when && !Number.isNaN(when.getTime())
    ? when.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : item.kickoff;
  return (
    <article className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#141414] p-3">
      <Team name={item.home} logo={item.homeLogo} />
      <div className="min-w-0 flex-1 text-center">
        <p className="text-xs text-zinc-400">{item.tournament}</p>
        <p className="mt-1 text-sm font-semibold text-white">{label}</p>
        <p className="mt-1 text-[11px] tracking-wide text-zinc-500 uppercase">{item.status || "scheduled"}</p>
      </div>
      <Team name={item.away} logo={item.awayLogo} align="end" />
    </article>
  );
}

function Team({ name, logo, align = "start" }: { name: string; logo?: string; align?: "start" | "end" }) {
  return (
    <div className={`flex w-28 items-center gap-2 sm:w-40 ${align === "end" ? "flex-row-reverse text-right" : ""}`}>
      {logo ? <img src={logo} alt="" className="h-9 w-9 shrink-0 rounded-full bg-black object-contain" /> : <span className="h-9 w-9 shrink-0 rounded-full bg-zinc-800" />}
      <span className="line-clamp-2 text-sm text-white">{name}</span>
    </div>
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
