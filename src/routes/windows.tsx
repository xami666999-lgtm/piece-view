import { createFileRoute, Link } from "@tanstack/react-router";
import { ReleaseList } from "@/components/release-list";
import { SiteFrame } from "@/components/site-frame";
import { knownReleases } from "@/lib/releases";
import { loadReleases } from "@/lib/releases.functions";

export const Route = createFileRoute("/windows")({
  loader: async () => {
    try {
      return { releases: await loadReleases() };
    } catch {
      return { releases: knownReleases };
    }
  },
  component: WindowsPage,
});

function WindowsPage() {
  const { releases } = Route.useLoaderData();
  const latest = releases.find((release) => release.windows || release.windowsArm) || knownReleases[0];
  return (
    <SiteFrame>
      <article className="site-doc">
        <Link to="/" className="site-back">
          All downloads
        </Link>
        <p className="site-kick">Windows</p>
        <h1>Piece View for Windows</h1>
        <p className="site-tag">{latest?.tag}</p>
        <p className="site-lead">
          Each Windows file is a PieceView setup on the Piece View GitHub release. It is an installer with a desktop
          shortcut. It is not code-signed, so Windows may say unknown publisher. It is not the Mxsify music setup.
        </p>
        {latest?.windows ? (
          <a className="site-btn site-btn-primary" href={latest.windows.url}>
            Download {latest.windows.name}
          </a>
        ) : null}
        {latest?.windowsArm ? (
          <a className="site-btn site-btn-primary" href={latest.windowsArm.url}>
            Windows ARM · {latest.windowsArm.name}
          </a>
        ) : null}
        <p className="site-note">The ARM installer is the file with arm64 in the name. The other Windows file is for a regular PC. The installed app checks GitHub and installs the matching one by itself.</p>
        <h2>Every Windows release</h2>
        <ReleaseList releases={releases} only="windows" />
        <h2>When a file exists</h2>
        <ol>
          <li>Download the setup from the Piece View GitHub release, not from another project.</li>
          <li>If Windows says unknown publisher, that means the file is unsigned. Check the name before you run it.</li>
          <li>The app still plays only streams your own addons return.</li>
        </ol>
        <Link to="/discover" className="site-btn site-btn-primary">
          Use the web app instead
        </Link>
      </article>
    </SiteFrame>
  );
}
