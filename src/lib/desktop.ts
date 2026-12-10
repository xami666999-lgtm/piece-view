export type DesktopUpdate = { version: string; status?: string };

export type SeanimeRequest = {
  url: string;
  token?: string;
  method?: "GET" | "POST";
  path: string;
  body?: unknown;
};

type DesktopBridge = {
  app?: string;
  onUpdate?: (cb: (info: DesktopUpdate) => void) => () => void;
  updateStatus?: () => Promise<DesktopUpdate | null>;
  installUpdate?: () => Promise<{ ok: boolean; error?: string }>;
  seanime?: (request: SeanimeRequest) => Promise<unknown>;
  quit?: () => Promise<void>;
  anilistOAuth?: () => Promise<{ token: string }>;
  xperienceSignIn?: () => Promise<{ manifestUrl?: string }>;
  stremioBrowser?: () => Promise<{ authKey?: string; closed?: boolean }>;
  mediaHeaders?: (rows: { url: string; headers?: Record<string, string> }[]) => Promise<boolean>;
  openExternal?: (url: string) => Promise<boolean>;
  windowPrefs?: (prefs: { closeToTray?: boolean; openAtLogin?: boolean; alwaysOnTop?: boolean }) => Promise<boolean>;
  presence?: (body: { appId?: string; title?: string; state?: string; paused?: boolean; clear?: boolean; started?: number }) => Promise<boolean>;
  magpie?: () => Promise<{ ok: boolean; note: string }>;
  saveStream?: (body: { url?: string; name?: string }) => Promise<{ ok: boolean; note: string }>;
  browseServer?: (body: { kind?: string; url?: string; token?: string }) => Promise<{ name: string; play: string }[]>;
  introSkip?: (body: { url?: string; token?: string; name?: string; season?: number; episode?: number }) => Promise<{ intro: { start: number; end: number } | null; outro: { start: number; end: number } | null }>;
  playExternal?: (body: { url?: string; name?: string; position?: number; mode?: "mpv" | "svp"; passthrough?: boolean; dolby?: boolean; smooth?: boolean; mpvPath?: string }) => Promise<{ ok: boolean; note: string }>;
  castMedia?: (body: { host?: string; url?: string; name?: string; live?: boolean }) => Promise<{ ok: boolean; note: string }>;
  fetchText?: (body: { url?: string; method?: string; body?: string; headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; text: string }>;
};

export function desktop(): DesktopBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as { pieceViewDesktop?: DesktopBridge }).pieceViewDesktop;
  if (!bridge) return null;
  if (!bridge.anilistOAuth && !bridge.installUpdate && !bridge.seanime && !bridge.quit) return null;
  return bridge;
}
