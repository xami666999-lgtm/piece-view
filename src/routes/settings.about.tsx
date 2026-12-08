import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";

export const Route = createFileRoute("/settings/about")({
  component: AboutPage,
});

function AboutPage() {
  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 font-display text-4xl text-fg">Piece View</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Movies and series come from Cinemeta. Anime art comes from AniList. Streams come only from addons you paste.
          The phone dock and the wide Home Studio are this app. The unsigned IPA and the Setup wizard already on GitHub
          belong to Mxsify, the music player, not Piece View. This sandbox cannot sign an IPA or build a Windows installer.
        </p>
      </main>
    </Shell>
  );
}
