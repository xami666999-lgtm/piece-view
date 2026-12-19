import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings/debrid")({
  component: DebridPage,
});

function DebridPage() {
  const debrid = usePiece((s) => s.debrid);
  const setDebrid = usePiece((s) => s.setDebrid);
  const fields = [
    ["rd", "Real-Debrid API token"],
    ["ad", "AllDebrid API key"],
    ["pm", "Premiumize API key"],
    ["tb", "TorBox API key"],
  ] as const;
  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Debrid</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          These keys stay on this device. The Magnet button, and any addon hash, uses the first service you filled in. A cached magnet starts in the player. Direct video files play as they are.
        </p>
        {fields.map(([key, label]) => (
          <label key={key} className="mt-4 block text-sm text-muted">
            {label}
            <input
              type="password"
              value={debrid[key]}
              autoComplete="off"
              onChange={(e) => setDebrid({ ...debrid, [key]: e.target.value.trim() })}
              className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none"
            />
          </label>
        ))}
      </main>
    </Shell>
  );
}
