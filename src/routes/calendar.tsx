import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PosterLink } from "@/components/media";
import { Shell } from "@/components/shell";
import { loadAddonBoards, loadCalendar } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { CalendarItem, Title } from "@/lib/types";

export const Route = createFileRoute("/calendar")({
  component: CalendarPage,
});

type Filter = "all" | "shows" | "movies" | "sports" | "following";
type View = "list" | "week" | "month";

function asTitle(item: CalendarItem): Title {
  return { id: item.id, type: item.type, name: item.name, poster: item.poster };
}

function dayKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA");
}

function CalendarPage() {
  const progress = usePiece((s) => s.progress);
  const addons = usePiece((s) => s.addons);
  const follows = usePiece((s) => s.sportFollows);
  const reminders = usePiece((s) => s.reminders);
  const addReminder = usePiece((s) => s.addReminder);
  const removeReminder = usePiece((s) => s.removeReminder);
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [sports, setSports] = useState<CalendarItem[]>([]);
  const [note, setNote] = useState("Loading the next few days…");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<View>("list");
  const [cursor, setCursor] = useState(() => new Date());

  useEffect(() => {
    if (!addons.length) {
      setItems([]);
      setNote("Add an addon before the schedule shows titles.");
      return;
    }
    void loadCalendar({ data: { days: 7 } })
      .then((rows) => {
        setItems(rows);
        setNote(rows.length ? "" : "No upcoming episodes came back.");
      })
      .catch(() => setNote("The schedule did not answer."));
  }, [addons.length]);

  useEffect(() => {
    if (!addons.length) return;
    void loadAddonBoards({ data: { addons: addons.map((a) => ({ name: a.name, base: a.base })) } })
      .then((boards) => {
        const rows: CalendarItem[] = [];
        for (const board of boards) {
          for (const item of board.items) {
            if (!item.when) continue;
            rows.push({
              id: item.playId.startsWith("tt") ? item.playId : item.id,
              type: "series",
              name: item.name,
              poster: item.poster,
              when: item.when,
              detail: `${board.catalog} · ${board.addon}`,
            });
          }
        }
        setSports(rows);
      })
      .catch(() => setSports([]));
  }, [addons]);

  const followedIds = new Set(follows);
  const merged = useMemo(() => {
    const shows = items.map((item) => ({ ...item, bucket: "shows" as const }));
    const games = sports.map((item) => ({ ...item, bucket: "sports" as const }));
    return [...shows, ...games].sort((a, b) => +new Date(a.when) - +new Date(b.when));
  }, [items, sports]);

  const visible = merged.filter((item) => {
    if (filter === "shows") return item.bucket === "shows";
    if (filter === "sports") return item.bucket === "sports";
    if (filter === "movies") return item.type === "movie";
    if (filter === "following") return followedIds.has(item.id) || reminders.some((row) => row.id === item.id);
    return true;
  });

  const weekStart = new Date(cursor);
  weekStart.setDate(cursor.getDate() - cursor.getDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(weekStart);
    day.setDate(weekStart.getDate() + i);
    return day;
  });
  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const monthDays = Array.from({ length: 42 }, (_, i) => {
    const day = new Date(monthStart);
    day.setDate(1 - monthStart.getDay() + i);
    return day;
  });

  function remind(item: CalendarItem) {
    if (reminders.some((row) => row.id === item.id)) removeReminder(item.id);
    else addReminder({ id: item.id, name: item.name, when: item.when });
  }

  return (
    <Shell>
      <main className="mx-auto max-w-5xl px-4 pt-8 pb-32">
        <Link to="/discover" className="text-sm text-muted">
          Discover
        </Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold text-fg">Calendar</h1>
            <p className="mt-2 max-w-xl text-sm text-muted">Shows from the public schedule, plus games only when a sports addon sends a date. Times are on this device. Reminders do not ring if Piece View is closed.</p>
          </div>
          <div className="flex gap-2">
            {(["list", "week", "month"] as const).map((id) => (
              <button key={id} type="button" onClick={() => setView(id)} className={`h-9 rounded-full px-3 text-sm capitalize ${view === id ? "bg-chip-on text-chip-on-fg" : "bg-chip text-fg"}`}>
                {id}
              </button>
            ))}
          </div>
        </div>
        <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto">
          {(["all", "shows", "movies", "sports", "following"] as const).map((id) => (
            <button key={id} type="button" onClick={() => setFilter(id)} className={`h-9 shrink-0 rounded-full px-3 text-sm capitalize ${filter === id ? "bg-chip-on text-chip-on-fg" : "bg-chip text-fg"}`}>
              {id}
            </button>
          ))}
          <Link to="/sports" className="grid h-9 shrink-0 place-items-center rounded-full bg-chip px-3 text-sm text-fg">
            Sports hub
          </Link>
        </div>
        {note && !items.length ? <p className="mt-4 text-sm text-muted">{note}</p> : null}
        {filter === "movies" ? <p className="mt-4 text-sm text-muted">Movie dates show only when a catalog entry includes one. None of the current rows did.</p> : null}
        {reminders.length ? (
          <p className="mt-4 text-sm text-fg">
            Reminders: {reminders.map((row) => `${row.name} ${new Date(row.when).toLocaleString()}`).join(" · ")}
          </p>
        ) : null}

        {view === "list" ? (
          <ul className="mt-4 grid gap-3">
            {visible.map((item) => (
              <li key={`${item.id}-${item.detail}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
                {item.id.startsWith("tt") ? (
                  <div className="w-14 shrink-0">
                    <PosterLink item={asTitle(item)} />
                  </div>
                ) : item.poster ? (
                  <img src={item.poster} alt="" className="h-16 w-14 rounded-xl object-cover" />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-fg">{item.name}</p>
                  <p className="truncate text-xs text-muted">{item.detail}</p>
                  <p className="text-xs text-faint">{new Date(item.when).toLocaleString()}</p>
                </div>
                <button type="button" onClick={() => remind(item)} className="h-9 rounded-full bg-chip px-3 text-xs text-fg">
                  {reminders.some((row) => row.id === item.id) ? "Reminded" : "Remind"}
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {view === "week" ? (
          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-7">
            {weekDays.map((day) => {
              const key = day.toLocaleDateString("en-CA");
              const rows = visible.filter((item) => dayKey(item.when) === key);
              return (
                <section key={key} className="rounded-2xl border border-line bg-surface p-2">
                  <p className="text-xs text-faint">{day.toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}</p>
                  {rows.slice(0, 4).map((item) => (
                    <p key={`${item.id}-${item.detail}`} className="mt-2 line-clamp-2 text-xs text-fg">
                      {new Date(item.when).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} {item.name}
                    </p>
                  ))}
                  {rows.length > 4 ? <p className="mt-1 text-xs text-muted">+{rows.length - 4}</p> : null}
                </section>
              );
            })}
          </div>
        ) : null}

        {view === "month" ? (
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between text-sm text-fg">
              <button type="button" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="h-9 rounded-full bg-chip px-3">
                Prev
              </button>
              {cursor.toLocaleString(undefined, { month: "long", year: "numeric" })}
              <button type="button" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="h-9 rounded-full bg-chip px-3">
                Next
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthDays.map((day) => {
                const key = day.toLocaleDateString("en-CA");
                const rows = visible.filter((item) => dayKey(item.when) === key);
                const inMonth = day.getMonth() === cursor.getMonth();
                return (
                  <div key={key} className={`min-h-16 rounded-xl border border-line p-1 ${inMonth ? "bg-surface" : "opacity-40"}`}>
                    <p className="text-[11px] text-faint">{day.getDate()}</p>
                    {rows.slice(0, 2).map((item) => (
                      <p key={`${item.id}-${item.detail}`} className="truncate text-[10px] text-fg">
                        {item.name}
                      </p>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <h2 className="mt-8 text-lg font-semibold text-fg">Episodes left</h2>
        <ul className="mt-3 grid gap-2">
          {progress
            .filter((item) => item.episode && item.episodesTotal)
            .map((item) => (
              <li key={item.id} className="text-sm text-fg">
                {item.name}: {Math.max(0, (item.episodesTotal || 0) - (item.episode || 0))} aired episodes after this one in the catalog
              </li>
            ))}
        </ul>
      </main>
    </Shell>
  );
}
