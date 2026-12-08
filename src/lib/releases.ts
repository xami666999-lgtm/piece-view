export type SiteFile = { name: string; url: string };

export type SiteRelease = {
  tag: string;
  name: string;
  published: string;
  windows?: SiteFile;
  iphone?: SiteFile;
};

const file = (tag: string, name: string): SiteFile => ({
  name,
  url: `https://github.com/xami666999-lgtm/piece-view/releases/download/${tag}/${name}`,
});

export const knownReleases: SiteRelease[] = [
  {
    tag: "v1.3.0",
    name: "Piece View 1.3.0",
    published: "2026-12-08T15:44:14Z",
    windows: file("v1.3.0", "PieceView-Setup-1.3.0.exe"),
    iphone: file("v1.3.0", "PieceView-1.3.0-unsigned.ipa"),
  },
  {
    tag: "v1.2.0",
    name: "Piece View 1.2.0",
    published: "2026-12-08T15:35:17Z",
    windows: file("v1.2.0", "PieceView-Setup-1.2.0.exe"),
    iphone: file("v1.2.0", "PieceView-1.2.0-unsigned.ipa"),
  },
  {
    tag: "v1.1.0",
    name: "Piece View 1.1.0",
    published: "2026-12-08T15:23:20Z",
    windows: file("v1.1.0", "PieceView-Setup-1.1.0.exe"),
    iphone: file("v1.1.0", "PieceView-1.1.0-unsigned.ipa"),
  },
  {
    tag: "v1.0.0",
    name: "Piece View 1.0.0",
    published: "2026-12-08T13:52:52Z",
    windows: file("v1.0.0", "PieceView-Setup-1.0.0.exe"),
    iphone: file("v1.0.0", "PieceView-1.0.0-unsigned.ipa"),
  },
];
