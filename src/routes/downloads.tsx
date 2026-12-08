import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/downloads")({
  component: DownloadsPage,
});

function DownloadsPage() {
  const downloads = usePiece((s) => s.downloads);
  const ready = usePiece((s) => s.ready);
  return (
    <Shell>
      <main className="px-4 pt-8 pb-32 md:px-8">
        <h1 className="text-2xl font-semibold text-fg">Downloads</h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
          Direct files are handed to the browser, which saves them on this device. A stream that is not a single file
          cannot be kept offline here.
        </p>
        <ul className="mt-6 max-w-lg overflow-hidden rounded-2xl border border-line bg-surface">
          {ready && downloads.length ? (
            downloads.map((item) => (
              <li key={item.url} className="border-t border-line px-4 py-3 first:border-t-0">
                <a href={item.url} className="text-sm text-fg" download>
                  {item.name}
                </a>
              </li>
            ))
          ) : (
            <li className="px-4 py-4 text-sm text-muted">{ready ? "Nothing saved yet." : "Loading…"}</li>
          )}
        </ul>
      </main>
    </Shell>
  );
}
