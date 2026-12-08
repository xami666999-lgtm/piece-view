import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { desktop } from "@/lib/desktop";

export const Route = createFileRoute("/settings/about")({
  component: AboutPage,
});

function AboutPage() {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function check() {
    setBusy(true);
    setNote("");
    try {
      const info = await desktop()?.updateStatus?.();
      if (info?.version) {
        setNote(`Version ${info.version} is ready. Use the Update button at the top.`);
      } else {
        setNote("You are on the newest version.");
      }
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not check for updates.");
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
        <h1 className="mt-3 font-display text-4xl text-fg">Piece View</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Movies and series come from Cinemeta. Anime art comes from AniList. Streams come only from addons you paste.
        </p>
        <button
          disabled={busy}
          onClick={() => void check()}
          className="mt-6 h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-60"
        >
          {busy ? "Checking…" : "Check for updates"}
        </button>
        {note ? <p className="mt-3 text-sm text-muted">{note}</p> : null}
      </main>
    </Shell>
  );
}
