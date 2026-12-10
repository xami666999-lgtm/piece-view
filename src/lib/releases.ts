export type SiteFile = { name: string; url: string };

export type SiteRelease = {
  tag: string;
  name: string;
  published: string;
  windows?: SiteFile;
  windowsArm?: SiteFile;
  iphone?: SiteFile;
};

const file = (tag: string, name: string): SiteFile => ({
  name,
  url: `https://github.com/xami666999-lgtm/piece-view/releases/download/${tag}/${name}`,
});

/** Used only if GitHub is unreachable. The live page reads the release API. */
export const knownReleases: SiteRelease[] = [
  {
    tag: "v1.7.0",
    name: "Piece View 1.7.0",
    published: "2026-12-08T21:58:09Z",
    windows: file("v1.7.0", "PieceView-Setup-1.7.0.exe"),
    iphone: file("v1.7.0", "PieceView-1.7.0-unsigned.ipa"),
  },
  {
    tag: "v1.6.5",
    name: "Piece View 1.6.5",
    published: "2026-12-08T21:32:37Z",
    windows: file("v1.6.5", "PieceView-Setup-1.6.5.exe"),
    iphone: file("v1.6.5", "PieceView-1.6.5-unsigned.ipa"),
  },
  {
    tag: "v1.6.4",
    name: "Piece View 1.6.4",
    published: "2026-12-08T21:29:27Z",
    windows: file("v1.6.4", "PieceView-Setup-1.6.4.exe"),
  },
  {
    tag: "v1.6.3",
    name: "Piece View 1.6.3",
    published: "2026-12-08T21:20:06Z",
    windows: file("v1.6.3", "PieceView-Setup-1.6.3.exe"),
  },
  {
    tag: "v1.6.2",
    name: "Piece View 1.6.2",
    published: "2026-12-08T21:04:45Z",
    windows: file("v1.6.2", "PieceView-Setup-1.6.2.exe"),
    iphone: file("v1.6.2", "PieceView-1.6.2-unsigned.ipa"),
  },
  {
    tag: "v1.6.1",
    name: "Piece View 1.6.1",
    published: "2026-12-08T20:44:32Z",
    windows: file("v1.6.1", "PieceView-Setup-1.6.1.exe"),
  },
  {
    tag: "v1.4.2",
    name: "Piece View 1.4.2",
    published: "2026-12-08T17:03:16Z",
    windows: file("v1.4.2", "PieceView-Setup-1.4.2.exe"),
    iphone: file("v1.4.2", "PieceView-1.4.2-unsigned.ipa"),
  },
  {
    tag: "v1.4.1",
    name: "Piece View 1.4.1",
    published: "2026-12-08T16:39:22Z",
    windows: file("v1.4.1", "PieceView-Setup-1.4.1.exe"),
    iphone: file("v1.4.1", "PieceView-1.4.1-unsigned.ipa"),
  },
  {
    tag: "v1.4.0",
    name: "Piece View 1.4.0",
    published: "2026-12-08T16:14:50Z",
    windows: file("v1.4.0", "PieceView-Setup-1.4.0.exe"),
    iphone: file("v1.4.0", "PieceView-1.4.0-unsigned.ipa"),
  },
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
