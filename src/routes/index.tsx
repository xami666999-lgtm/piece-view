import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFrame } from "@/components/site-frame";

const windowsFile =
  "https://github.com/xami666999-lgtm/piece-view/releases/download/v1.2.0/PieceView-Setup-1.2.0.exe";
const iphoneFile =
  "https://github.com/xami666999-lgtm/piece-view/releases/download/v1.2.0/PieceView-1.2.0-unsigned.ipa";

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
            A player for catalogs and the Stremio addons you paste in yourself. Download the Windows installer or the
            unsigned iPhone file below.
          </p>
          <div className="site-actions">
            <a className="site-btn site-btn-primary" href={windowsFile}>
              Windows · Setup 1.2.0
            </a>
            <a className="site-btn site-btn-primary" href={iphoneFile}>
              iPhone · IPA 1.2.0
            </a>
            <Link to="/discover" className="site-btn">
              Open the web app
            </Link>
          </div>
        </div>
      </section>

      <section className="site-pad" id="devices">
        <h2>What are you installing?</h2>
        <div className="site-cards">
          <a href={windowsFile} className="site-card">
            <span>
              <b>Windows</b>
              <small>Download PieceView-Setup-1.2.0.exe</small>
            </span>
            <span aria-hidden="true">↓</span>
          </a>
          <a href={iphoneFile} className="site-card">
            <span>
              <b>iPhone and iPad</b>
              <small>Download PieceView-1.2.0-unsigned.ipa</small>
            </span>
            <span aria-hidden="true">↓</span>
          </a>
          <Link to="/discover" className="site-card site-card-on">
            <span>
              <b>Web app</b>
              <small>Open it in this browser</small>
            </span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>
        <p className="site-note">
          Windows is the full installer. The iPhone file is unsigned, so install it with Sideloadly, AltStore, or
          SideStore. <Link to="/windows">Windows steps</Link>
          {" · "}
          <Link to="/iphone">iPhone steps</Link>
        </p>
      </section>
    </SiteFrame>
  );
}
