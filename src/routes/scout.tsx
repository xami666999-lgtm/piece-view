import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { PosterLink } from "@/components/media";
import { Shell } from "@/components/shell";
import { loadDetail, scoutAsk } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";
import type { Title } from "@/lib/types";

export const Route = createFileRoute("/scout")({
  component: ScoutPage,
});

function ScoutPage() {
  const familyNight = usePiece((s) => s.familyNight);
  const setFamilyNight = usePiece((s) => s.setFamilyNight);
  const taste = usePiece((s) => s.taste);
  const marked = usePiece((s) => s.marked);
  const scoutNote = usePiece((s) => s.scoutNote);
  const setScoutNote = usePiece((s) => s.setScoutNote);
  const library = usePiece((s) => s.library);
  const addons = usePiece((s) => s.addons);
  const navigate = useNavigate();
  const [sentence, setSentence] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [picks, setPicks] = useState<{ title: Title; reason: string }[]>([]);
  const loved = Object.values(marked).filter((item) => taste[item.id] === "love");
  const liked = Object.values(marked).filter((item) => taste[item.id] === "like");
  const shows = library.filter((item) => item.type !== "movie");

  async function ask() {
    if (!addons.length) {
      setNote("Add an addon before Scout can suggest a film or show.");
      setPicks([]);
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const result = await scoutAsk({ data: { sentence, family: familyNight, note: scoutNote } });
      const skipped = new Set(Object.entries(taste).filter(([, value]) => value === "no").map(([id]) => id));
      setPicks(result.picks.filter((pick) => !skipped.has(pick.title.id)));
      setNote(result.note || (result.picks.length ? "" : "Nothing matched."));
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Scout could not search.");
    } finally {
      setBusy(false);
    }
  }

  async function mix() {
    const pool = (shows.length ? shows : loved).filter((item) => item.type !== "movie");
    const family = familyNight ? pool.filter((item) => !(item.genres || []).some((g) => /horror/i.test(g))) : pool;
    const choice = family[Math.floor(Math.random() * family.length)];
    if (!choice) {
      setNote("Save a series, or love one, before mixing episodes.");
      return;
    }
    setBusy(true);
    try {
      const detail = await loadDetail({ data: { type: choice.type, id: choice.id } });
      const aired = detail.videos.filter((video) => !video.released || new Date(video.released).getTime() <= Date.now());
      const episode = aired[Math.floor(Math.random() * aired.length)];
      if (!episode) {
        setNote("That series has no aired episodes in the catalog.");
        return;
      }
      sessionStorage.setItem("pv:pending-episode", episode.id);
      void navigate({ to: "/title/$type/$id", params: { type: choice.type, id: choice.id } });
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not mix an episode.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-32">
        <Link to="/discover" className="text-sm text-muted">
          Discover
        </Link>
        <h1 className="mt-3 text-3xl font-semibold text-fg">Scout</h1>
        <p className="mt-2 text-sm text-muted">Ask for something to watch. Picks only come from titles the catalog already has.</p>
        <textarea
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder="Films like a slow science-fiction story, but lighter"
          className="mt-4 h-24 w-full rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg outline-none"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button disabled={busy} onClick={() => void ask()} className="h-11 rounded-full bg-chip-on px-4 text-sm font-semibold text-chip-on-fg disabled:opacity-60">
            {busy ? "Looking…" : "Ask"}
          </button>
          <button type="button" onClick={() => setFamilyNight(!familyNight)} className={`h-11 rounded-full px-4 text-sm ${familyNight ? "bg-chip-on text-chip-on-fg" : "bg-chip text-fg"}`}>
            Family night {familyNight ? "on" : "off"}
          </button>
          <button disabled={busy} onClick={() => void mix()} className="h-11 rounded-full bg-chip px-4 text-sm text-fg">
            Random episode
          </button>
        </div>
        {note ? <p className="mt-3 text-sm text-muted">{note}</p> : null}
        <div className="mt-6 grid gap-3">
          {picks.map((pick) => (
            <div key={pick.title.id} className="flex gap-3 rounded-2xl border border-line bg-surface p-3">
              <div className="w-16 shrink-0">
                <PosterLink item={pick.title} />
              </div>
              <div>
                <p className="text-sm font-semibold text-fg">{pick.title.name}</p>
                <p className="mt-1 text-sm text-muted">{pick.reason}</p>
              </div>
            </div>
          ))}
        </div>
        <h2 className="mt-8 text-lg font-semibold text-fg">Loved</h2>
        {loved.length ? (
          <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto">
            {loved.map((item) => (
              <PosterLink key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">Love a title from its page and it stays in this row.</p>
        )}
        <h2 className="mt-8 text-lg font-semibold text-fg">Liked</h2>
        {liked.length ? (
          <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto">
            {liked.map((item) => (
              <PosterLink key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted">Like is the middle mark. Not for me is stored too, and Scout skips those ids.</p>
        )}
        <label className="mt-8 block text-sm text-muted">
          Your taste, in one sentence
          <textarea value={scoutNote} onChange={(e) => setScoutNote(e.target.value.slice(0, 180))} className="mt-2 h-20 w-full rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg outline-none" />
        </label>
      </main>
    </Shell>
  );
}
