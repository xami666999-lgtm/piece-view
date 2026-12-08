import type { SiteRelease } from "@/lib/releases";

export function ReleaseList({
  releases,
  only,
}: {
  releases: SiteRelease[];
  only?: "windows" | "iphone";
}) {
  const rows = releases.filter((release) => (only === "windows" ? release.windows : only === "iphone" ? release.iphone : release.windows || release.iphone));
  if (!rows.length) return <p className="site-note">No release files are listed yet.</p>;
  return (
    <div className="site-cards">
      {rows.map((release) => (
        <div key={release.tag} className="site-card">
          <span>
            <b>{release.tag}</b>
            <small>{release.published ? new Date(release.published).toLocaleDateString() : release.name}</small>
          </span>
          <span className="site-release-links">
            {only !== "iphone" && release.windows ? <a href={release.windows.url}>{release.windows.name}</a> : null}
            {only !== "windows" && release.iphone ? <a href={release.iphone.url}>{release.iphone.name}</a> : null}
          </span>
        </div>
      ))}
    </div>
  );
}
