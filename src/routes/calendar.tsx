import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PosterLink } from "@/components/media";
import { Shell } from "@/components/shell";
import { loadCalendar } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { CalendarItem, Title } from "@/lib/types";

export const Route = createFileRoute("/calendar")({
  component: CalendarPage,
});

function asTitle(item: CalendarItem): Title {
  return { id: item.id, type: item.type, name: item.name, poster: item.poster };
}

function CalendarPage() {
  const progress = usePiece((s) => s.progress);
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [note, setNote] = useState("Loading the next few days…");

  useEffect(() => {
    void loadCalendar({ data: { days: 3 } })
      .then((rows) => {
        setItems(rows);
        setNote(rows.length ? "" : "No upcoming episodes came back.");
      })
      .catch(() => setNote("The schedule did not answer."));
  }, []);

  return (
    <Shell>
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-32">
        <Link to="/discover" className="text-sm text-muted">
          Discover
        </Link>
        <h1 className="mt-3 text-3xl font-semibold text-fg">Calendar</h1>
        <p className="mt-2 text-sm text-muted">Upcoming episodes from the public schedule, in your time zone. Film dates show on a title when the catalog sends a future release.</p>
        {note ? <p className="mt-4 text-sm text-muted">{note}</p> : null}
        <ul className="mt-4 grid gap-3">
          {items.map((item) => (
            <li key={`${item.id}-${item.detail}`} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <div className="w-14 shrink-0">
                <PosterLink item={asTitle(item)} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-fg">{item.name}</p>
                <p className="truncate text-xs text-muted">{item.detail}</p>
                <p className="text-xs text-faint">{new Date(item.when).toLocaleString()}</p>
              </div>
            </li>
          ))}
        </ul>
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
        {!progress.some((item) => item.episodesTotal) ? <p className="mt-2 text-sm text-muted">Play a series once and the count sticks to Continue watching.</p> : null}
      </main>
    </Shell>
  );
}
