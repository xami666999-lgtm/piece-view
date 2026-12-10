import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ReleaseList } from "@/components/release-list";
import { SiteFrame } from "@/components/site-frame";
import { knownReleases } from "@/lib/releases";
import { loadReleases } from "@/lib/releases.functions";

export const Route = createFileRoute("/")({
  loader: async () => {
    try {
      return { releases: await loadReleases() };
    } catch {
      return { releases: knownReleases };
    }
  },
  component: DownloadSite,
});

function installedApp() {
  if (typeof navigator !== "undefined" && /Electron/i.test(navigator.userAgent)) return true;
  const native = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(native?.isNativePlatform?.());
}

function DownloadSite() {
  const navigate = useNavigate();
  const { releases } = Route.useLoaderData();
  const latestWindows = releases.find((release) => release.windows || release.windowsArm);
  const latestIphone = releases.find((release) => release.iphone);
  useEffect(() => {
    if (installedApp()) navigate({ to: "/discover", replace: true });
  }, [navigate]);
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
            {latestWindows?.windows ? (
              <a className="site-btn site-btn-primary" href={latestWindows.windows.url}>
                Windows · {latestWindows.tag}
              </a>
            ) : null}
            {latestWindows?.windowsArm ? (
              <a className="site-btn site-btn-primary" href={latestWindows.windowsArm.url}>
                Windows ARM · {latestWindows.tag}
              </a>
            ) : null}
            {latestIphone?.iphone ? (
              <a className="site-btn site-btn-primary" href={latestIphone.iphone.url}>
                iPhone · {latestIphone.tag}
              </a>
            ) : null}
            <Link to="/discover" className="site-btn">
              Open the web app
            </Link>
          </div>
        </div>
      </section>

      <section className="site-pad" id="devices">
        <h2>What are you installing?</h2>
        <div className="site-cards">
          {latestWindows?.windows ? (
            <a href={latestWindows.windows.url} className="site-card">
              <span>
                <b>Windows</b>
                <small>{latestWindows.windows.name}</small>
              </span>
              <span aria-hidden="true">↓</span>
            </a>
          ) : null}
          {latestWindows?.windowsArm ? (
            <a href={latestWindows.windowsArm.url} className="site-card">
              <span>
                <b>Windows ARM</b>
                <small>{latestWindows.windowsArm.name}</small>
              </span>
              <span aria-hidden="true">↓</span>
            </a>
          ) : null}
          {latestIphone?.iphone ? (
            <a href={latestIphone.iphone.url} className="site-card">
              <span>
                <b>iPhone and iPad</b>
                <small>{latestIphone.iphone.name}</small>
              </span>
              <span aria-hidden="true">↓</span>
            </a>
          ) : null}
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

      <section className="site-pad" id="releases">
        <h2>Every release</h2>
        <p className="site-lead">Windows and iPhone files from each Piece View GitHub release. The newest is listed first.</p>
        <ReleaseList releases={releases} />
      </section>
    </SiteFrame>
  );
}
