import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFrame } from "@/components/site-frame";

export const Route = createFileRoute("/windows")({
  component: WindowsPage,
});

function WindowsPage() {
  return (
    <SiteFrame>
      <article className="site-doc">
        <Link to="/" className="site-back">
          All downloads
        </Link>
        <p className="site-kick">Windows</p>
        <h1>Piece View for Windows</h1>
        <p className="site-tag">Release v1.3.0</p>
        <p className="site-lead">
          The Windows file is PieceView-Setup-1.3.0.exe on the Piece View GitHub release. It is an installer with a
          desktop shortcut. It is not code-signed, so Windows may say unknown publisher. It is not the Mxsify music
          setup.
        </p>
        <a className="site-btn site-btn-primary" href="https://github.com/xami666999-lgtm/piece-view/releases/download/v1.3.0/PieceView-Setup-1.3.0.exe">
          Download PieceView-Setup-1.3.0.exe
        </a>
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
