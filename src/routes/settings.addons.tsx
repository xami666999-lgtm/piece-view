import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { readManifest } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings/addons")({
  component: AddonsPage,
});

function AddonsPage() {
  const addons = usePiece((s) => s.addons);
  const addAddon = usePiece((s) => s.addAddon);
  const removeAddon = usePiece((s) => s.removeAddon);
  const addonHealth = usePiece((s) => s.addonHealth);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function install() {
    setBusy(true);
    setNote("");
    try {
      const manifest = await readManifest({ data: { url: url.trim() } });
      addAddon(manifest);
      setUrl("");
      setNote(`${manifest.name} is installed.`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not install that addon.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Addons</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Home catalogs come from Cinemeta and AniList. Paste a Stremio manifest URL to add streams. Nothing is bundled
          for you.
        </p>
        <label className="mt-5 block text-sm text-muted">
          Manifest URL
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…/manifest.json"
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-sm text-fg outline-none"
          />
        </label>
        <button
          disabled={busy}
          onClick={() => void install()}
          className="mt-4 h-12 w-full rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg disabled:opacity-60"
        >
          {busy ? "Installing…" : "Install"}
        </button>
        {note ? <p className="mt-3 text-sm text-muted">{note}</p> : null}
        <ul className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface">
          {addons.length ? (
            addons.map((addon) => (
              <li key={addon.manifestUrl} className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-fg">{addon.name}</p>
                  <p className="truncate text-xs text-faint">
                    {addon.manifestUrl}
                    {addonHealth[addon.name] ? ` · ${addonHealth[addon.name]?.status} ${Math.round((addonHealth[addon.name]?.ms || 0) / 100) / 10}s` : ""}
                  </p>
                </div>
                <button onClick={() => removeAddon(addon.id)} className="text-sm text-muted">
                  Remove
                </button>
              </li>
            ))
          ) : (
            <li className="px-4 py-4 text-sm text-muted">No stream addons yet.</li>
          )}
        </ul>
      </main>
    </Shell>
  );
}
