import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { desktop } from "@/lib/desktop";
import { readManifest } from "@/lib/media.functions";
import { installSeanimeExtension, seanimeExtensions, type SeanimeExtension } from "@/lib/seanime";
import { usePiece } from "@/lib/store";

function healthWord(status?: string) {
  if (status === "ok") return "OK";
  if (status === "slow") return "Slow";
  if (status === "down") return "Down";
  return "";
}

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
  const seanime = usePiece((s) => s.seanime);
  const setSeanime = usePiece((s) => s.setSeanime);
  const [host, setHost] = useState(seanime?.url || "http://127.0.0.1:43211");
  const [token, setToken] = useState(seanime?.token || "");
  const [manifest, setManifest] = useState("");
  const [extensions, setExtensions] = useState<SeanimeExtension[]>([]);
  const inApp = Boolean(desktop());

  async function install() {
    const raw = url.trim();
    if (!raw) {
      setNote("Paste a manifest link first.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const next = await readManifest({ data: { url: raw } });
      addAddon(next);
      if (next.base.includes("xperience-app.com") || next.manifestUrl.includes("xperience-app.com")) {
        usePiece.getState().setXperience({ manifestUrl: next.manifestUrl });
      }
      setUrl("");
      setNote(`${next.name} is installed. Home can use it now.`);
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
          Paste a Stremio manifest or an Xperience install link. Xperience is an addon, not a second login. Playback still uses whatever streams your addons return.
        </p>
        <label className="mt-5 block text-sm text-muted">
          Manifest URL
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void install();
            }}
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
        {note ? <p className="mt-3 text-sm text-white">{note}</p> : null}
        <ul className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface">
          {addons.length ? (
            addons.map((addon) => (
              <li key={addon.manifestUrl} className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-fg">{addon.name}</p>
                  <p className="truncate text-xs text-faint">
                    {addon.manifestUrl}
                    {addonHealth[addon.name] ? ` · ${healthWord(addonHealth[addon.name]?.status)} ${Math.round((addonHealth[addon.name]?.ms || 0) / 100) / 10}s` : ""}
                  </p>
                </div>
                <button onClick={() => removeAddon(addon.manifestUrl)} className="text-sm text-muted">
                  Remove
                </button>
              </li>
            ))
          ) : (
            <li className="px-4 py-4 text-sm text-muted">No stream addons yet.</li>
          )}
        </ul>

        <h2 className="mt-10 text-lg font-semibold text-fg">Seanime extensions</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Paste the same manifest link you would paste into Seanime. Piece View sends it to the Seanime server on this
          computer and can play what that server returns. It does not run the extension code itself.
        </p>
        {inApp ? null : (
          <p className="mt-3 text-sm text-muted">This works in the Windows app. The website cannot reach Seanime on your computer.</p>
        )}
        <label className="mt-4 block text-sm text-muted">
          Seanime address
          <input
            value={host}
            onChange={(e) => setHost(e.target.value)}
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-sm text-fg outline-none"
          />
        </label>
        <label className="mt-4 block text-sm text-muted">
          Server password, if you set one
          <input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            type="password"
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-sm text-fg outline-none"
          />
        </label>
        <button
          type="button"
          className="mt-4 h-11 w-full rounded-full border border-line text-sm text-fg"
          onClick={() => {
            setSeanime({ url: host.trim(), token: token.trim() });
            void seanimeExtensions(host.trim(), token.trim())
              .then((rows) => {
                setExtensions(rows);
                setNote(rows.length ? `Connected. ${rows.length} extensions on Seanime.` : "Connected. No extensions yet.");
              })
              .catch((err) => setNote(err instanceof Error ? err.message : "Could not reach Seanime."));
          }}
        >
          Connect
        </button>
        <label className="mt-4 block text-sm text-muted">
          Seanime manifest URL
          <input
            value={manifest}
            onChange={(e) => setManifest(e.target.value)}
            placeholder="https://…/manifest.json"
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-sm text-fg outline-none"
          />
        </label>
        <button
          type="button"
          disabled={busy}
          className="mt-4 h-12 w-full rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg disabled:opacity-60"
          onClick={() => {
            setBusy(true);
            const saved = { url: host.trim(), token: token.trim() };
            setSeanime(saved);
            void installSeanimeExtension(saved.url, saved.token, manifest.trim())
              .then((rows) => {
                setExtensions(rows);
                setManifest("");
                setNote("Extension sent to Seanime.");
              })
              .catch((err) => setNote(err instanceof Error ? err.message : "Could not install that extension."))
              .finally(() => setBusy(false));
          }}
        >
          Add Seanime extension
        </button>
        <ul className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
          {extensions.length ? (
            extensions.map((item) => (
              <li key={item.id} className="border-t border-line px-4 py-3 first:border-t-0">
                <p className="text-sm text-fg">{item.name}</p>
                <p className="truncate text-xs text-faint">{item.version || item.id}</p>
              </li>
            ))
          ) : (
            <li className="px-4 py-4 text-sm text-muted">No Seanime extensions listed yet.</li>
          )}
        </ul>
      </main>
    </Shell>
  );
}
