import { createFileRoute, Link } from "@tanstack/react-router";
import { ReleaseList } from "@/components/release-list";
import { SiteFrame } from "@/components/site-frame";
import { knownReleases } from "@/lib/releases";
import { loadReleases } from "@/lib/releases.functions";

export const Route = createFileRoute("/iphone")({
  loader: async () => {
    try {
      return { releases: await loadReleases() };
    } catch {
      return { releases: knownReleases };
    }
  },
  component: IphonePage,
});

function IphonePage() {
  const { releases } = Route.useLoaderData();
  const latest = releases.find((release) => release.iphone) || knownReleases[0];
  return (
    <SiteFrame>
      <article className="site-doc">
        <Link to="/" className="site-back">
          All downloads
        </Link>
        <p className="site-kick">iPhone and iPad</p>
        <h1>Piece View on iPhone</h1>
        <p className="site-tag">{latest?.tag}</p>
        <p className="site-lead">
          Each iPhone file is an unsigned Piece View .ipa on the Piece View GitHub release. Install it with Sideloadly,
          AltStore, or SideStore and your own Apple ID. It is not the Mxsify music IPA.
        </p>
        {latest?.iphone ? (
          <a className="site-btn site-btn-primary" href={latest.iphone.url}>
            Download {latest.iphone.name}
          </a>
        ) : null}
        <h2>Every iPhone release</h2>
        <ReleaseList releases={releases} only="iphone" />
        <h2>When a file exists</h2>
        <ol>
          <li>Install Sideloadly, AltStore, or SideStore on a computer.</li>
          <li>Download the Piece View .ipa from its own GitHub release.</li>
          <li>Sign it with your Apple ID. A paid developer account is not required for a personal install.</li>
          <li>If asked, turn on Developer Mode, then trust the app under Settings, General, VPN and Device Management.</li>
        </ol>
        <p>iPhone or iPad on iOS 15 or later. The web app works in Safari today.</p>
        <Link to="/discover" className="site-btn site-btn-primary">
          Open the web app
        </Link>
      </article>
    </SiteFrame>
  );
}
