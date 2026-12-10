import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { desktop } from "@/lib/desktop";
import { guardHttp, newznabSearchUrl, parseNewznab, sabAddUrl, type NzbHit } from "@/lib/house";
import { usePiece } from "@/lib/store";

async function pull(url: string, method = "GET", body?: string, headers?: Record<string, string>) {
  const bridge = desktop();
  if (bridge?.fetchText) {
    const result = await bridge.fetchText({ url, method, body, headers });
    if (!result.ok) throw new Error(`That service answered ${result.status}.`);
    return result.text;
  }
  const response = await fetch(url, { method, body, headers });
  if (!response.ok) throw new Error(`That service answered ${response.status}.`);
  return response.text();
}

export function UsenetBox({ name, imdb }: { name: string; imdb?: string }) {
  const extra = usePiece((s) => s.extra);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [hits, setHits] = useState<NzbHit[]>([]);
  const ready = Boolean(extra.newznabUrl && extra.newznabKey);
  async function search() {
    if (!ready) return;
    setNote("Searching your indexer…");
    setHits([]);
    try {
      const text = await pull(newznabSearchUrl(extra.newznabUrl, extra.newznabKey, name, imdb));
      const rows = parseNewznab(text);
      setHits(rows);
      setNote(rows.length ? "" : "The indexer returned no NZBs.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "The indexer did not answer.";
      setNote(/failed to fetch|network|answered 0/i.test(message) ? "The browser could not reach that indexer. The Windows app can reach one on your home network." : message);
    }
  }
  async function send(hit: NzbHit) {
    try {
      if (extra.sabUrl && extra.sabKey) {
        guardHttp(hit.url);
        const text = await pull(sabAddUrl(extra.sabUrl, extra.sabKey, hit.url));
        setNote(/true|ok/i.test(text) ? `Sent “${hit.title}” to SABnzbd.` : "SABnzbd answered, but did not confirm the add.");
        return;
      }
      if (extra.nzbUrl) {
        const token = btoa(`${extra.nzbUser}:${extra.nzbPass}`);
        const endpoint = extra.nzbUrl.replace(/\/$/, "");
        const target = endpoint.endsWith("jsonrpc") ? endpoint : `${endpoint}/jsonrpc`;
        const text = await pull(target, "POST", JSON.stringify({ method: "append", params: [hit.title, hit.url, "", 0, false, false, "", 0, "SCORE"], id: 1 }), { "content-type": "application/json", authorization: `Basic ${token}` });
        setNote(text.includes("result") ? `Sent “${hit.title}” to NZBGet.` : "NZBGet did not confirm the add.");
        return;
      }
      setNote("Add a SABnzbd or NZBGet address in Playback.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "The downloader did not answer.");
    }
  }
  return (
    <div className="mt-4 max-w-md">
      <button type="button" onClick={() => { setOpen((value) => !value); if (!open && ready && !hits.length) void search(); }} className="text-sm text-zinc-200">
        {open ? "Hide Usenet" : "Find on Usenet"}
      </button>
      {open ? (
        <div className="mt-2 rounded-xl border border-white/15 bg-black/60 p-3">
          {ready ? null : (
            <p className="text-sm text-zinc-300">
              Paste your Newznab or Prowlarr address in <Link to="/settings/playback" className="underline">Playback</Link>. Piece View does not ship an indexer.
            </p>
          )}
          {note ? <p className="text-sm text-zinc-200">{note}</p> : null}
          <div className="mt-2 grid gap-2">
            {hits.map((hit) => (
              <button key={hit.url} type="button" onClick={() => void send(hit)} className="rounded-lg bg-white/10 px-3 py-2 text-left text-sm text-white">
                <span className="block">{hit.title}</span>
                <span className="text-xs text-zinc-400">{hit.size || "NZB"} · send to your downloader</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
