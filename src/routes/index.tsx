import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFrame } from "@/components/site-frame";

export const Route = createFileRoute("/")({
  component: DownloadSite,
});

function DownloadSite() {
  return (
    <SiteFrame>
      <section className="site-hero">
        <img className="site-hero-still" src="/site-preview.png" alt="" />
        <div className="site-hero-copy">
          <p className="site-kick">Movies, shows, anime</p>
          <h1>Piece View</h1>
          <p className="site-lead">
            A player for catalogs and the Stremio addons you paste in yourself. The web app is open now. Windows and
            iPhone builds are on the GitHub release as PieceView-Setup-1.0.0.exe and PieceView-1.0.0-unsigned.ipa.
          </p>
          <div className="site-actions">
            <Link to="/discover" className="site-btn site-btn-primary">
              Open the web app
            </Link>
            <a className="site-btn" href="https://github.com/xami666999-lgtm/piece-view/releases/latest">
              GitHub release
            </a>
          </div>
        </div>
      </section>

      <section className="site-pad" id="devices">
        <h2>What are you installing?</h2>
        <div className="site-cards">
          <Link to="/windows" className="site-card">
            <span>
              <b>Windows</b>
              <small>PieceView-Setup-1.0.0.exe</small>
            </span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link to="/iphone" className="site-card">
            <span>
              <b>iPhone and iPad</b>
              <small>PieceView-1.0.0-unsigned.ipa</small>
            </span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link to="/discover" className="site-card site-card-on">
            <span>
              <b>Web app</b>
              <small>Open it in this browser</small>
            </span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
        <p className="site-note">
          The purple mark is the Piece View logo. It is not a Discord bot and not a Stremio addon icon until those are
          set up separately. The old MFY AltStore link pointed at a deleted repository and is not this app.
        </p>
      </section>
    </SiteFrame>
  );
}
