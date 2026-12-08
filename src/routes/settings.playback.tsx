import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings/playback")({
  component: PlaybackPage,
});

function PlaybackPage() {
  const subLangs = usePiece((s) => s.subLangs);
  const setSubLangs = usePiece((s) => s.setSubLangs);
  const preferSdh = usePiece((s) => s.preferSdh);
  const setPreferSdh = usePiece((s) => s.setPreferSdh);
  const addonTimeout = usePiece((s) => s.addonTimeout);
  const setAddonTimeout = usePiece((s) => s.setAddonTimeout);
  const prefetch = usePiece((s) => s.prefetch);
  const setPrefetch = usePiece((s) => s.setPrefetch);
  const translateKey = usePiece((s) => s.translateKey);
  const setTranslateKey = usePiece((s) => s.setTranslateKey);
  const autoNext = usePiece((s) => s.autoNext);
  const setAutoNext = usePiece((s) => s.setAutoNext);
  const langs = [
    ["en", "English"],
    ["es", "Spanish"],
    ["ja", "Japanese"],
    ["ar", "Arabic"],
    ["fr", "French"],
    ["de", "German"],
  ];
  function setSlot(index: 0 | 1 | 2, value: string) {
    const next: [string, string, string] = [...subLangs];
    next[index] = value;
    setSubLangs(next);
  }
  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Playback</h1>
        {(["First", "Second", "Third"] as const).map((label, index) => (
          <label key={label} className="mt-4 block text-sm text-muted">
            {label} subtitle language
            <select
              value={subLangs[index]}
              onChange={(e) => setSlot(index as 0 | 1 | 2, e.target.value)}
              className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg"
            >
              {langs.map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Prefer SDH when it is offered
          <input type="checkbox" checked={preferSdh} onChange={(e) => setPreferSdh(e.target.checked)} />
        </label>
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Next episode when one ends
          <input type="checkbox" checked={autoNext} onChange={(e) => setAutoNext(e.target.checked)} />
        </label>
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Find sources before Play
          <input type="checkbox" checked={prefetch} onChange={(e) => setPrefetch(e.target.checked)} />
        </label>
        <label className="mt-4 block text-sm text-muted">
          Addon timeout {addonTimeout}s
          <input className="mt-2 w-full" type="range" min={8} max={30} value={addonTimeout} onChange={(e) => setAddonTimeout(Number(e.target.value))} />
        </label>
        <label className="mt-4 block text-sm text-muted">
          Translation key
          <input
            type="password"
            value={translateKey}
            autoComplete="off"
            onChange={(e) => setTranslateKey(e.target.value)}
            placeholder="xai-… or sk-…"
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none"
          />
        </label>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Translate uses this key on the English subtitle. An xai- key talks to xAI. An sk- key talks to OpenAI. It stays on this device.
        </p>
      </main>
    </Shell>
  );
}
