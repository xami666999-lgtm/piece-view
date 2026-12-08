import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { traktPoll, traktStart } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings/trakt")({
  component: TraktPage,
});

function TraktPage() {
  const trakt = usePiece((s) => s.trakt);
  const setTrakt = usePiece((s) => s.setTrakt);
  const [clientId, setClientId] = useState(trakt?.clientId || "");
  const [clientSecret, setClientSecret] = useState(trakt?.clientSecret || "");
  const [code, setCode] = useState("");
  const [device, setDevice] = useState("");
  const [url, setUrl] = useState("https://trakt.tv/activate");
  const [note, setNote] = useState("");

  async function start() {
    setNote("");
    try {
      const started = await traktStart({ data: { clientId } });
      setCode(started.userCode);
      setDevice(started.deviceCode);
      setUrl(started.url);
      setNote("Open Trakt and enter the code.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Trakt did not start.");
    }
  }

  async function finish() {
    try {
      const result = await traktPoll({ data: { clientId, clientSecret, deviceCode: device } });
      if (result.pending) {
        setNote("Still waiting. Approve the code on Trakt, then try again.");
        return;
      }
      setTrakt({ clientId, clientSecret, token: result.token });
      setNote("Trakt is connected. Playback progress for IMDb titles is sent when you stop.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Not connected yet.");
    }
  }

  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Trakt</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Paste the client id and secret from a Trakt app you created. Piece View does not ship one. What you watch on
          an IMDb title is scrobbled after you stop.
        </p>
        {trakt?.token ? <p className="mt-3 text-sm text-fg">Connected.</p> : null}
        <label className="mt-4 block text-sm text-muted">
          Client id
          <input value={clientId} onChange={(e) => setClientId(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none" />
        </label>
        <label className="mt-3 block text-sm text-muted">
          Client secret
          <input value={clientSecret} onChange={(e) => setClientSecret(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none" />
        </label>
        <button onClick={() => void start()} className="mt-4 h-12 w-full rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg">
          Get a code
        </button>
        {code ? (
          <div className="mt-4 rounded-2xl border border-line bg-surface p-4 text-center">
            <p className="font-display text-3xl tracking-widest text-fg">{code}</p>
            <a href={url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-fg">
              Open Trakt
            </a>
            <button onClick={() => void finish()} className="mt-3 block w-full text-sm text-muted">
              I approved it
            </button>
          </div>
        ) : null}
        {note ? <p className="mt-3 text-sm text-muted">{note}</p> : null}
        {trakt ? (
          <button onClick={() => setTrakt(null)} className="mt-4 text-sm text-muted">
            Disconnect
          </button>
        ) : null}
      </main>
    </Shell>
  );
}
