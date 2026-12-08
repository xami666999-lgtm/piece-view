import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFrame } from "@/components/site-frame";

export const Route = createFileRoute("/iphone")({
  component: IphonePage,
});

function IphonePage() {
  return (
    <SiteFrame>
      <article className="site-doc">
        <Link to="/" className="site-back">
          All downloads
        </Link>
        <p className="site-kick">iPhone and iPad</p>
        <h1>Piece View on iPhone</h1>
        <p className="site-tag">Release v1.2.0</p>
        <p className="site-lead">
          The iPhone file is PieceView-1.2.0-unsigned.ipa on the Piece View GitHub release. It is unsigned, so you
          install it with Sideloadly, AltStore, or SideStore and your own Apple ID. It is not the Mxsify music IPA.
        </p>
        <a className="site-btn site-btn-primary" href="https://github.com/xami666999-lgtm/piece-view/releases/download/v1.2.0/PieceView-1.2.0-unsigned.ipa">
          Download PieceView-1.2.0-unsigned.ipa
        </a>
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
