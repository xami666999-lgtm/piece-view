import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";

export const Route = createFileRoute("/settings/appearance")({
  component: AppearancePage,
});

function AppearancePage() {
  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Appearance</h1>
        <div className="mt-5 rounded-2xl border border-line bg-surface px-4 py-4">
          <p className="text-sm font-medium text-fg">Pitch black</p>
          <p className="mt-1 text-sm text-muted">The only theme for now. A logo comes later.</p>
        </div>
        <p className="mt-6 text-xs tracking-wide text-faint uppercase">Language</p>
        <div className="mt-2 rounded-2xl border border-line bg-surface px-4 py-4 text-sm text-fg">English</div>
      </main>
    </Shell>
  );
}
