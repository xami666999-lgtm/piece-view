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
  windowPrefs?: (prefs: { closeToTray?: boolean; openAtLogin?: boolean }) => Promise<boolean>;
};

export function desktop(): DesktopBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as { pieceViewDesktop?: DesktopBridge }).pieceViewDesktop;
  if (!bridge) return null;
  if (!bridge.anilistOAuth && !bridge.installUpdate && !bridge.seanime && !bridge.quit) return null;
  return bridge;
}
