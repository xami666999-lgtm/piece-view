import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { usePiece, type WatchedMode } from "@/lib/store";

export const Route = createFileRoute("/settings/appearance")({
  component: AppearancePage,
});

function AppearancePage() {
  const watchedMode = usePiece((s) => s.watchedMode);
  const setWatchedMode = usePiece((s) => s.setWatchedMode);
  const titlesAsText = usePiece((s) => s.titlesAsText);
  const setTitlesAsText = usePiece((s) => s.setTitlesAsText);
  const hideSpoilers = usePiece((s) => s.hideSpoilers);
  const setHideSpoilers = usePiece((s) => s.setHideSpoilers);
  const textScale = usePiece((s) => s.textScale);
  const setTextScale = usePiece((s) => s.setTextScale);
  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Appearance</h1>
        <div className="mt-5 rounded-2xl border border-line bg-surface px-4 py-4">
          <p className="text-sm font-medium text-fg">Pitch black</p>
          <p className="mt-1 text-sm text-muted">The only theme for now.</p>
        </div>
        <p className="mt-6 text-xs tracking-wide text-faint uppercase">Watched titles</p>
        <div className="mt-2 flex gap-2">
          {(["show", "dim", "hide"] as WatchedMode[]).map((mode) => (
            <button key={mode} type="button" onClick={() => setWatchedMode(mode)} className={`h-10 rounded-full px-4 text-sm capitalize ${watchedMode === mode ? "bg-chip-on text-chip-on-fg" : "bg-chip text-fg"}`}>
              {mode}
            </button>
          ))}
        </div>
        <label className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Titles as text
          <input type="checkbox" checked={titlesAsText} onChange={(e) => setTitlesAsText(e.target.checked)} />
        </label>
        <label className="mt-4 block rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Text size {textScale}%
          <input className="mt-2 w-full" type="range" min={90} max={140} step={5} value={textScale} onChange={(event) => setTextScale(Number(event.target.value))} />
        </label>
        <label className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Blur episode photos and text, and name them Ep 1, Ep 2
          <input type="checkbox" checked={hideSpoilers} onChange={(e) => setHideSpoilers(e.target.checked)} />
        </label>
      </main>
    </Shell>
  );
}