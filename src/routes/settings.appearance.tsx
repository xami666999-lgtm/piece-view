import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { useRef } from "react";
import { ThemeCard } from "@/components/theme-card";
import { skins } from "@/lib/skins";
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
  const theme = usePiece((s) => s.extra.theme);
  const setExtra = usePiece((s) => s.setExtra);
  const kept = useRef(theme);
  const rowLook = usePiece((s) => s.extra.rowLook);
  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Appearance</h1>
        <p className="mt-2 text-sm text-muted">Hover a look to preview it on this page. Click to keep it. The first row is the AIOStreams community catalog, drawn with the same colours.</p>
        <div
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
          onMouseLeave={() => setExtra({ theme: kept.current })}
        >
          {skins.map((skin) => (
            <ThemeCard
              key={skin.id}
              skin={skin}
              active={theme === skin.id}
              onPreview={(id) => setExtra({ theme: id })}
              onChoose={(id) => {
                kept.current = id;
                setExtra({ theme: id });
              }}
            />
          ))}
        </div>
        <label className="mt-4 block text-sm text-muted">
          Your own CSS
          <textarea value={usePiece((s) => s.extra.customCss)} onChange={(event) => setExtra({ customCss: event.target.value })} rows={5} placeholder="Paste CSS. It applies on top of the look you picked." className="mt-2 w-full rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg outline-none" />
        </label>
        <label className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Hide the side bar until the pointer is at the left edge
          <input type="checkbox" checked={usePiece((s) => s.extra.hideChrome)} onChange={(event) => setExtra({ hideChrome: event.target.checked })} />
        </label>
        <label className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Hero as a card
          <input type="checkbox" checked={usePiece((s) => s.extra.heroCard)} onChange={(event) => setExtra({ heroCard: event.target.checked })} />
        </label>
        <label className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Slow zoom on the hero
          <input type="checkbox" checked={usePiece((s) => s.extra.kenBurns)} onChange={(event) => setExtra({ kenBurns: event.target.checked })} />
        </label>
        <p className="mt-6 text-xs tracking-wide text-faint uppercase">Row look</p>
        <div className="mt-2 flex gap-2">
          {(["poster", "wide"] as const).map((look) => (
            <button key={look} type="button" onClick={() => setExtra({ rowLook: look })} className={`h-10 rounded-full px-4 text-sm capitalize ${rowLook === look ? "bg-chip-on text-chip-on-fg" : "bg-chip text-fg"}`}>
              {look === "wide" ? "Wide" : "Posters"}
            </button>
          ))}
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