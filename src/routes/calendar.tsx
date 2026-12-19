import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Shell } from "@/components/shell";
import { loadCalendar } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { CalendarItem } from "@/lib/types";

export const Route = createFileRoute("/calendar")({
  component: CalendarPage,
});

let shownCalendar: CalendarItem[] = [];

function dayKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA");
}

function CalendarPage() {
  const reminders = usePiece((s) => s.reminders);
  const addReminder = usePiece((s) => s.addReminder);
  const removeReminder = usePiece((s) => s.removeReminder);
  const [items, setItems] = useState<CalendarItem[]>(shownCalendar);
  const [note, setNote] = useState(shownCalendar.length ? "" : "Loading movies…");
  const [cursor, setCursor] = useState(() => new Date());

  useEffect(() => {
    let cancel = false;
    void loadCalendar({ data: { days: 1 } })
      .then((rows) => {
        if (cancel) return;
        shownCalendar = rows;
        setItems(rows);
        setNote(rows.length ? "" : "No movies on the schedule.");
      })
      .catch(() => {
        if (!cancel && !shownCalendar.length) setNote("The schedule did not answer.");
      });
    return () => {
      cancel = true;
    };
  }, []);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of items) {
      if (item.type !== "movie") continue;
      const key = dayKey(item.when);
      if (!key) continue;
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return map;
  }, [items]);

  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const lead = (monthStart.getDay() + 6) % 7;
  const monthDays = Array.from({ length: 42 }, (_, i) => {
    const day = new Date(monthStart);
    day.setDate(1 - lead + i);
    return day;
  });
  const weekNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const railDays = monthDays.filter((day) => day.getMonth() === cursor.getMonth());

  function remind(item: CalendarItem) {
    if (reminders.some((row) => row.id === item.id)) removeReminder(item.id);
    else addReminder({ id: item.id, name: item.name, when: item.when });
  }

  return (
    <Shell>
      <main className="flex min-h-[calc(100vh-3.5rem)] bg-[#070b18] text-white">
        <section className="min-w-0 flex-1 px-4 pt-3 pb-28 md:px-8">
          <div className="mb-3 flex items-center justify-center gap-6">
            <button type="button" aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} className="text-lg text-zinc-400">‹</button>
            <p className="text-center">
              <span className="block text-[11px] text-zinc-500">{cursor.getFullYear()}</span>
              <span className="text-xl font-semibold text-white">{cursor.toLocaleString(undefined, { month: "long" })}</span>
            </p>
            <button type="button" aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} className="text-lg text-zinc-400">›</button>
          </div>
          {note && !items.length ? <p className="mb-3 text-center text-sm text-zinc-400">{note}</p> : null}
          <div className="grid grid-cols-7 text-center text-[12px] text-zinc-500">
            {weekNames.map((name) => (
              <p key={name} className="py-2">{name}</p>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthDays.map((day) => {
              const key = day.toLocaleDateString("en-CA");
              const rows = byDay.get(key) || [];
              const inMonth = day.getMonth() === cursor.getMonth();
              const today = day.toDateString() === new Date().toDateString();
              return (
                <div key={key} className={`min-h-28 border-t border-white/5 p-1.5 md:min-h-36 ${inMonth ? "" : "opacity-30"}`}>
                  <p className={`text-[12px] ${today ? "font-semibold text-[#7aa2ff]" : "text-zinc-500"}`}>{day.getDate()}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {rows.slice(0, 3).map((item) => (
                      <Link key={`${item.id}-${item.when}`} to="/title/$type/$id" params={{ type: item.type, id: item.id }} title={`${item.name} · ${item.detail}`} className="block w-12 overflow-hidden rounded-[3px] md:w-16">
                        {item.poster ? <img src={item.poster} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" className="aspect-[2/3] w-full object-cover" /> : <span className="block aspect-[2/3] bg-zinc-800 text-[8px] text-white">{item.name}</span>}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <aside className="hidden w-[22rem] shrink-0 overflow-y-auto border-l border-white/10 bg-[#0b1020] px-3 py-4 lg:block">
          {railDays.map((day) => {
            const key = day.toLocaleDateString("en-CA");
            const rows = byDay.get(key) || [];
            if (!rows.length) return null;
            return (
              <section key={key} className="mb-5">
                <p className="text-sm font-semibold text-white">{day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
                <ul className="mt-2 grid gap-2">
                  {rows.slice(0, 4).map((item) => (
                    <li key={`${item.id}-${item.when}`}>
                      <Link to="/title/$type/$id" params={{ type: item.type, id: item.id }} className="flex items-center gap-3 rounded-2xl bg-[#171d33] p-2">
                        {item.poster ? <img src={item.poster} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" className="h-14 w-24 rounded-lg object-cover" /> : <span className="h-14 w-24 rounded-lg bg-zinc-800" />}
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-medium text-white">{item.name}</span>
                          <span className="mt-0.5 block truncate text-[11px] text-zinc-400">{item.detail}</span>
                          <button type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); remind(item); }} className="mt-1 text-[11px] text-[#7aa2ff]">{reminders.some((row) => row.id === item.id) ? "Reminder on" : "Remind me"}</button>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {!items.length && !note ? <p className="px-2 text-sm text-zinc-400">No movies on this month.</p> : null}
        </aside>
      </main>
    </Shell>
  );
}
