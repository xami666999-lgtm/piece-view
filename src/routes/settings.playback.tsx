import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings/playback")({
  component: PlaybackPage,
});

function PlaybackPage() {
  const subLang = usePiece((s) => s.subLang);
  const setSubLang = usePiece((s) => s.setSubLang);
  const autoNext = usePiece((s) => s.autoNext);
  const setAutoNext = usePiece((s) => s.setAutoNext);
  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Playback</h1>
        <label className="mt-6 block text-sm text-muted">
          Subtitle language
          <select
            value={subLang}
            onChange={(e) => setSubLang(e.target.value)}
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg"
          >
            <option value="en">English</option>
            <option value="es">Spanish</option>
            <option value="ja">Japanese</option>
            <option value="ar">Arabic</option>
          </select>
        </label>
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Next episode when one ends
          <input type="checkbox" checked={autoNext} onChange={(e) => setAutoNext(e.target.checked)} />
        </label>
        <p className="mt-4 text-sm leading-relaxed text-muted">
          Skip intro and skip credits show up only when an addon sends timestamps. English subtitles from the addon are
          preferred.
        </p>
      </main>
    </Shell>
  );
}
