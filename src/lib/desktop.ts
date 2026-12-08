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
  anilistOAuth?: (input: { clientId: string; clientSecret: string }) => Promise<{ token: string }>;
  stremioBrowser?: () => Promise<{ authKey?: string; closed?: boolean }>;
};

export function desktop(): DesktopBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as { pieceViewDesktop?: DesktopBridge }).pieceViewDesktop;
  if (!bridge?.seanime && !bridge?.installUpdate) return null;
  return bridge;
}
