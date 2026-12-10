import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/shell";
import { loadAddonBoards, loadSportsSchedule } from "@/lib/media.functions";
import { openBoardItem } from "@/lib/open-board";
import { usePiece } from "@/lib/store";
import type { Board, BoardItem, SportFixture } from "@/lib/types";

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
  const [pair, setPair] = useState<BoardItem[]>([]);
  const [views, setViews] = useState<{ name: string; url: string }[]>([]);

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

  function pickPair(item: BoardItem) {
    setPair((current) => {
      if (current.some((row) => row.id === item.id)) return current.filter((row) => row.id !== item.id);
      const next = [...current, item].slice(-4);
      return next;
    });
  }

  async function watchBoth(chosen = pair) {
    if (chosen.length < 2) return;
    setBusy("Opening both games…");
    const opened: { name: string; url: string }[] = [];
    for (const item of chosen) {
      try {
        const next = await openBoardItem(item);
        if (next.url.startsWith("http")) opened.push({ name: item.name, url: next.url });
      } catch (err) {
        setBusy(err instanceof Error ? err.message : "One of those streams did not open.");
      }
    }
    setViews(opened);
    setBusy(opened.length >= 2 ? "" : "One game did not have a direct stream.");
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== " " || !views.length) return;
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      for (const video of document.querySelectorAll<HTMLVideoElement>("[data-multiview]")) {
        if (video.paused) void video.play();
        else video.pause();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [views.length]);

  async function play(item: BoardItem) {
    setBusy(item.name);
    try {
      const next = await openBoardItem(item);
      sessionStorage.setItem("pv:play", JSON.stringify({ ...next, sport: true }));
      void navigate({ to: "/watch/$type/$id", params: { type: next.type, id: next.id } });
    } catch (err) {
      setBusy(err instanceof Error ? err.message : "That stream did not load.");
    }
  }

  return (
    <Shell>
      <main className="px-4 pt-8 pb-32 md:px-8">
        <h1 className="text-2xl font-semibold text-white">Sports</h1>
        <p className="mt-2 max-w-xl text-sm text-zinc-400">
          The schedule is kickoff and teams only. It does not play. Streams come from a sports addon you installed.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {sports.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSport(item.id)}
              className={`h-9 rounded-md px-3 text-sm ${sport === item.id ? "bg-white font-semibold text-black" : "bg-zinc-900 text-white"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section>
            <h2 className="text-base font-semibold text-white">Schedule</h2>
            {scheduleNote ? <p className="mt-3 text-sm text-zinc-400">{scheduleNote}</p> : null}
            <div className="mt-3 grid gap-2">
              {fixtures.map((item) => (
                <Fixture key={item.id} item={item} />
              ))}
            </div>
          </section>
          <aside>
            <h2 className="text-base font-semibold text-white">Live from your sports addons</h2>
            <p className="mt-1 text-xs text-zinc-500">Pick up to four games, then watch them together. Space pauses all of them.</p>
            {pair.length ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <p className="text-sm text-white">{pair.map((item) => item.name).join(" + ")}</p>
                <button type="button" disabled={pair.length < 2} onClick={() => void watchBoth()} className="h-9 rounded-full bg-white px-3 text-xs font-semibold text-black disabled:opacity-40">
                  Watch {pair.length || ""}
                </button>
                {views.length ? (
                  <button type="button" onClick={() => setViews([])} className="h-9 rounded-full bg-white/10 px-3 text-xs text-white">
                    Close split
                  </button>
                ) : null}
              </div>
            ) : null}
            {!addons.length ? (
              <p className="mt-3 text-sm text-zinc-400">
                Install a sports addon and its catalogs show here. <Link to="/settings/addons" className="text-white">Addons</Link>
              </p>
            ) : (
              <>
                {note ? <p className="mt-3 text-sm text-zinc-400">{note}</p> : null}
                {!note && !boards.length ? <p className="mt-3 text-sm text-zinc-500">None of the installed addons published a sports catalog.</p> : null}
                {busy ? <p className="mt-2 text-sm text-zinc-500">{busy}</p> : null}
                {boards.map((board) => (
                  <section key={`${board.addon}-${board.catalog}`} className="mt-4">
                    <h3 className="text-sm font-semibold text-white">{board.catalog}</h3>
                    <p className="text-xs text-zinc-500">{board.addon}</p>
                    <div className="mt-2 grid gap-2">
                      {board.items.map((item) => (
                        <SportRow key={item.id} item={item} on={follows.includes(item.id)} paired={pair.some((row) => row.id === item.id)} onToggle={() => toggle(item.id)} onPlay={() => void play(item)} onPair={() => pickPair(item)} />
                      ))}
                    </div>
                  </section>
                ))}
              </>
            )}
          </aside>
        </div>
        {views.length ? (
          <div className="fixed inset-0 z-50 grid grid-rows-[auto_1fr] bg-black md:left-16">
            <div className="flex items-center justify-between px-4 py-3">
              <p className="truncate text-sm font-medium text-white">{views.map((view) => view.name).join("  ·  ")}</p>
              <button type="button" onClick={() => setViews([])} className="h-9 rounded-full bg-white px-3 text-xs font-semibold text-black">
                Close
              </button>
            </div>
            <div className={`grid min-h-0 gap-1 px-1 pb-2 ${views.length > 2 ? "grid-cols-2" : views.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
              {views.map((view) => (
                <MultiVideo key={view.url} name={view.name} url={view.url} />
              ))}
            </div>
          </div>
        ) : null}
      </main>
    </Shell>
  );
}

function MultiVideo({ name, url }: { name: string; url: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let dead = false;
    let hls: { destroy: () => void } | null = null;
    if (url.includes(".m3u8") && video.canPlayType("application/vnd.apple.mpegurl") === "") {
      void import("hls.js").then(({ default: Hls }) => {
        if (dead || !Hls.isSupported()) {
          if (!dead) video.src = url;
          return;
        }
        const instance = new Hls();
        instance.loadSource(url);
        instance.attachMedia(video);
        hls = instance;
      });
    } else {
      video.src = url;
    }
    return () => {
      dead = true;
      hls?.destroy();
    };
  }, [url]);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <p className="mb-1 truncate px-1 text-xs text-zinc-300">{name}</p>
      <video
        ref={ref}
        data-multiview
        playsInline
        className="min-h-0 w-full flex-1 bg-black object-contain"
        onClick={(event) => {
          const video = event.currentTarget;
          if (video.paused) void video.play();
          else video.pause();
        }}
      />
    </div>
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
  paired,
  onToggle,
  onPlay,
  onPair,
}: {
  item: BoardItem;
  on: boolean;
  paired: boolean;
  onToggle: () => void;
  onPlay: () => void;
  onPair: () => void;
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
      <button type="button" onClick={onPair} className={`h-9 rounded-full px-3 text-xs font-semibold ${paired ? "bg-[#a050f8] text-white" : "bg-chip text-fg"}`}>
        {paired ? "Picked" : "Multi"}
      </button>
      <button type="button" onClick={onPlay} className="h-9 rounded-full bg-chip-on px-3 text-xs font-semibold text-chip-on-fg">
        Play
      </button>
    </div>
  );
}
