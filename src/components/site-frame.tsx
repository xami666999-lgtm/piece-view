import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <div className="site">
      <header className="site-nav">
        <Link to="/" className="site-brand" aria-label="Piece View home">
          <img src="/piece-mark.jpg" alt="" width={40} height={40} />
        </Link>
        <nav className="site-links" aria-label="Site">
          <Link to="/discover">Web app</Link>
          <Link to="/windows">Windows</Link>
          <Link to="/iphone">iPhone</Link>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="site-foot">
        <div>
          <Link to="/" className="site-brand">
            <img src="/piece-mark.jpg" alt="" width={28} height={28} />
            <span>Piece View</span>
          </Link>
          <p>
            Piece View is not affiliated with, endorsed by, or sponsored by Stremio. Stremio is a trademark of its
            owner, used here only to say this player can read addons you install yourself. Piece View hosts no videos.
          </p>
        </div>
      </footer>
    </div>
  );
}
