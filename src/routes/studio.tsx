import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { usePiece, type LayoutMode } from "@/lib/store";

export const Route = createFileRoute("/studio")({
  component: HomeStudio,
});

const layouts: { id: LayoutMode; label: string; note: string }[] = [
  { id: "classic", label: "Classic", note: "Centered title, chips under the hero." },
  { id: "cinema", label: "Cinema", note: "Wide title on the left. This is the Windows home." },
  { id: "unfold", label: "Unfold", note: "Shorter hero so the rows start sooner." },
];

function HomeStudio() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const layout = usePiece((s) => s.layout);
  const setLayout = usePiece((s) => s.setLayout);
  const posterScale = usePiece((s) => s.posterScale);
  const setPosterScale = usePiece((s) => s.setPosterScale);
  const hideSpoilers = usePiece((s) => s.hideSpoilers);
  const setHideSpoilers = usePiece((s) => s.setHideSpoilers);
  const resetHome = usePiece((s) => s.resetHome);
  if (path.startsWith("/studio/")) return <Outlet />;
  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <p className="text-xs tracking-wide text-faint uppercase">Home studio</p>
        <h1 className="mt-2 text-2xl font-semibold text-fg">Make home yours</h1>
        <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-surface">
          {layouts.map((item) => (
            <button
              key={item.id}
              onClick={() => setLayout(item.id)}
              className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left first:border-t-0"
            >
              <span className="flex-1">
                <span className="block text-sm text-fg">{item.label}</span>
                <span className="block text-xs text-muted">{item.note}</span>
              </span>
              {layout === item.id ? <span className="text-sm text-fg">On</span> : null}
            </button>
          ))}
        </div>
        <label className="mt-5 block text-sm text-muted">
          Poster size {posterScale}%
          <input
            type="range"
            min={80}
            max={130}
            value={posterScale}
            onChange={(e) => setPosterScale(Number(e.target.value))}
            className="mt-2 w-full"
          />
        </label>
        <label className="mt-4 flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Blur episode photos and text, and name them Ep 1, Ep 2
          <input type="checkbox" checked={hideSpoilers} onChange={(e) => setHideSpoilers(e.target.checked)} />
        </label>
        <button onClick={resetHome} className="mt-4 h-11 w-full text-sm text-muted">
          Reset home
        </button>
        <Link to="/discover" className="mt-2 block text-center text-sm text-fg">
          See it live
        </Link>
      </main>
    </Shell>
  );
}
