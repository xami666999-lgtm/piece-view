import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { Blocks, Bookmark, Cast, ChevronLeft, Dices, Download, House, PanelLeft, Power, Search, Settings, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { desktop } from "@/lib/desktop";
import { anilistViewer, readManifest } from "@/lib/media.functions";
import { importStremioLibrary, XPERIENCE_PROFILE_ID, type StremioPull } from "@/lib/stremio.functions";
import { usePiece } from "@/lib/store";

const rail = [
  { to: "/discover", label: "Home", icon: House },
  { to: "/search", label: "Search", icon: Search },
  { to: "/shuffle", label: "Shuffle", icon: Dices },
  { to: "/library", label: "Library", icon: Bookmark },
  { to: "/sports", label: "Sports", icon: Trophy },
  { to: "/downloads", label: "Downloads", icon: Download },
  { to: "/settings/addons", label: "Addons", icon: Blocks },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const dock = [
  { to: "/discover", label: "Home", icon: House },
  { to: "/library", label: "Library", icon: Bookmark },
  { to: "/downloads", label: "Downloads", icon: Download },
  { to: "/search", label: "Search", icon: Search },
  { to: "/remote", label: "Remote", icon: Cast },
] as const;

export function Shell({ children }: { children: React.ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const router = useRouter();
  const navigate = useNavigate();
  const profile = usePiece((s) => s.profile);
  const stremio = usePiece((s) => s.stremio);
  const xperience = usePiece((s) => s.xperience);
  const addons = usePiece((s) => s.addons);
  const ready = usePiece((s) => s.ready);
  const posterScale = usePiece((s) => s.posterScale);
  const setReady = usePiece((s) => s.setReady);
  const pin = profile?.pin;
  const unlocked = usePiece((s) => s.unlocked);
  const setUnlocked = usePiece((s) => s.setUnlocked);
  const [update, setUpdate] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateStatus, setUpdateStatus] = useState("");
  const [railOpen, setRailOpen] = useState(false);
  const [railQuery, setRailQuery] = useState("");
  const watching = path.startsWith("/watch/");

  useEffect(() => {
    let live = true;
    void Promise.resolve(usePiece.persist.rehydrate()).finally(() => {
      if (!live) return;
      usePiece.getState().dropFakeProgress();
      setReady(true);
      if (usePiece.getState().profile?.pin) setUnlocked(false);
    });
    const bridge = desktop();
    if (!bridge?.updateStatus) return () => { live = false; };
    void bridge.updateStatus().then((info) => {
      if (info?.version) setUpdate(info.version);
      if (info?.status) {
        setUpdateStatus(info.status);
        if (info.status === "downloading" || info.status === "installing") setUpdating(true);
      }
    });
    const off = bridge.onUpdate?.((info) => {
      setUpdate(info.version);
      if (info.status) setUpdateStatus(info.status);
      if (info.status === "downloading" || info.status === "installing") setUpdating(true);
      if (info.status === "ready") setUpdating(false);
    });
    return () => {
      live = false;
      off?.();
    };
  }, [setReady, setUnlocked]);

  useEffect(() => {
    if (!ready || profile?.name || !stremio?.email) return;
    const name = stremio.email.split("@")[0] || "Stremio";
    usePiece.getState().setProfile({ ...(profile || { name }), name });
  }, [ready, profile, stremio?.email]);

  useEffect(() => {
    if (!ready || !stremio?.authKey) return;
    let cancel = false;
    void importStremioLibrary({ data: { authKey: stremio.authKey, email: stremio.email } })
      .then((pull) => {
        if (cancel) return;
        usePiece.getState().importStremio(pull, "sync");
        const saved = usePiece.getState().xperience;
        const found = pull.addons.find((addon) => addon.manifestUrl.toLowerCase().includes(XPERIENCE_PROFILE_ID));
        if (!saved?.manifestUrl && found) {
          usePiece.getState().setXperience({ manifestUrl: found.manifestUrl });
          return;
        }
        if (!saved?.manifestUrl) return;
        const have = usePiece.getState().addons.some((addon) => addon.manifestUrl === saved.manifestUrl);
        if (have) return;
        void readManifest({ data: { url: saved.manifestUrl } })
          .then((info) => usePiece.getState().addAddon(info))
          .catch(() => undefined);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [ready, stremio?.authKey, stremio?.email]);

  if (!ready) return <div className="min-h-screen bg-black" />;
  if (!stremio?.authKey || !xperience?.manifestUrl) {
    return (
      <>
        <AnilistGate />
        {update ? (
          <div className="fixed top-3 right-3 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-white/20 bg-black px-5 py-3 text-sm text-white shadow-2xl">
            <span className="font-semibold">{updateStatus === "downloading" ? `Downloading ${update}…` : updateStatus === "installing" ? `Installing ${update}…` : `Update ${update} ready`}</span>
            <button
              type="button"
              disabled={updating}
              onClick={() => {
                setUpdating(true);
                void desktop()?.installUpdate?.();
              }}
              className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-black disabled:opacity-60"
            >
              {updateStatus === "downloading" ? "Downloading…" : updating ? "Installing…" : "Update"}
            </button>
          </div>
        ) : null}
      </>
    );
  }
  const browsing = path === "/discover" || path.startsWith("/title/") || path.startsWith("/watch/") || path.startsWith("/search") || path.startsWith("/person/");
  if (!addons.length && !browsing && !path.startsWith("/settings") && path !== "/downloads" && path !== "/sports") {
    return (
      <main className="grid min-h-screen place-items-center bg-black px-6 text-center text-white">
        <div className="max-w-md">
          <p className="text-xs font-semibold tracking-[0.18em] text-zinc-400">PIECE VIEW</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Add an addon</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            Nothing from the catalogs shows until a Stremio addon is installed.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link to="/settings/addons" className="inline-flex h-11 items-center rounded-xl bg-white px-5 text-sm font-semibold text-black">
              Open addons
            </Link>
            <Link to="/sports" className="inline-flex h-11 items-center rounded-xl border border-white/20 px-5 text-sm font-semibold text-white">
              Sports schedule
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-bg text-fg" style={{ ["--poster-scale" as string]: String(posterScale) }}>
      <aside className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-white/10 bg-black/80 py-4 backdrop-blur-md md:flex ${watching ? "!hidden" : ""} ${railOpen ? "w-56" : "w-[4.75rem]"}`}>
        <div className="mx-2 mb-3 flex items-center gap-2 px-1">
          <Link to="/settings/profile" className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
            <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-surface text-xs text-fg">
              <Avatar profile={profile} />
            </span>
            {railOpen ? <span className="truncate text-sm text-fg">{profile?.name || "Profile"}</span> : null}
          </Link>
        </div>
        <button
          type="button"
          onClick={() => setRailOpen((open) => !open)}
          aria-label={railOpen ? "Collapse menu" : "Expand menu"}
          className="mx-2 mb-2 flex h-11 items-center gap-3 overflow-hidden rounded-xl px-3 text-sm text-zinc-300"
        >
          <PanelLeft size={18} strokeWidth={1.75} />
          {railOpen ? <span>Hide</span> : null}
        </button>
        {railOpen ? (
          <form
            className="mx-3 mb-3"
            onSubmit={(event) => {
              event.preventDefault();
              const next = railQuery.trim();
              if (!next) {
                void navigate({ to: "/search" });
                return;
              }
              sessionStorage.setItem("pv:q", next);
              void navigate({ to: "/search" });
            }}
          >
            <label className="flex h-10 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3">
              <Search size={15} className="text-zinc-400" />
              <input
                value={railQuery}
                onChange={(event) => setRailQuery(event.target.value)}
                placeholder="Search"
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-500"
              />
            </label>
          </form>
        ) : null}
        <nav className="flex flex-1 flex-col gap-1 px-2">
          {rail.map((item) => (
            <RailLink key={item.to} {...item} active={path === item.to} open={railOpen} />
          ))}
        </nav>
        <button
          type="button"
          onClick={() => void desktop()?.quit?.()}
          className="mx-2 flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2 text-sm text-zinc-400"
        >
          <Power size={18} />
          {railOpen ? <span>Exit</span> : null}
        </button>
      </aside>

      <Link to="/settings" aria-label="Settings" className={`fixed top-3 left-3 z-30 grid h-10 w-10 place-items-center rounded-full bg-bg/70 text-fg md:hidden ${watching ? "hidden" : ""}`}>
        <Settings size={18} />
      </Link>

      <div className={watching ? "" : railOpen ? "md:pl-56" : "md:pl-[4.75rem]"}>{children}</div>
      {update ? (
        <div className="fixed top-3 right-3 z-40 flex max-w-sm items-center gap-3 rounded-2xl border border-white/20 bg-black px-5 py-3 text-sm text-white shadow-2xl">
          <span className="font-semibold">{updateStatus === "downloading" ? `Downloading ${update}…` : updateStatus === "installing" ? `Installing ${update}…` : `Update ${update} ready`}</span>
          <button
            type="button"
            disabled={updating}
            onClick={() => {
              setUpdating(true);
              void desktop()
                ?.installUpdate?.()
                .then((result) => {
                  if (!result?.ok) setUpdating(false);
                });
            }}
            className="rounded-full bg-chip-on px-3 py-1 text-xs font-semibold text-chip-on-fg disabled:opacity-60"
          >
            {updateStatus === "downloading" ? "Downloading…" : updating ? "Installing…" : "Update"}
          </button>
        </div>
      ) : null}

      <nav className={`fixed inset-x-3 bottom-3 z-30 md:hidden ${watching ? "hidden" : ""}`}>
        <div className="dock flex h-16 items-center justify-around rounded-full px-1">
          <button
            type="button"
            aria-label="Back"
            onClick={() => router.history.back()}
            className="grid h-11 w-11 place-items-center rounded-full text-fg"
          >
            <ChevronLeft size={22} />
          </button>
          {dock.map((item) => (
            <DockLink key={item.to} {...item} active={path === item.to} />
          ))}
        </div>
      </nav>

      {pin && !unlocked ? <PinGate pin={pin} onUnlock={() => setUnlocked(true)} /> : null}
    </div>
  );
}

function nativeAnilist() {
  if (typeof window === "undefined") return null;
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean; registerPlugin?: (name: string) => { signIn: () => Promise<{ token?: string }>; connectXperience?: () => Promise<{ manifestUrl?: string }> } } }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  try {
    return cap.registerPlugin?.("AnilistAuth") ?? null;
  } catch {
    return null;
  }
}

function Avatar({ profile }: { profile: { name: string; avatar?: string } | null }) {
  if (profile?.avatar) {
    return <img src={profile.avatar} alt="" className="h-full w-full object-cover" />;
  }
  return <span>{profile?.name?.slice(0, 1).toUpperCase() || "P"}</span>;
}

function RailLink({
  to,
  label,
  icon: Icon,
  active,
  open,
}: {
  to: "/discover" | "/search" | "/shuffle" | "/library" | "/sports" | "/downloads" | "/settings" | "/settings/addons";
  label: string;
  icon: typeof House;
  active: boolean;
  open: boolean;
}) {
  return (
    <Link
      to={to}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`flex h-11 items-center gap-3 overflow-hidden rounded-xl px-3 text-sm ${active ? "bg-accent text-[#04150c]" : "text-zinc-100"}`}
    >
      <Icon size={18} strokeWidth={1.75} />
      {open ? <span className="truncate">{label}</span> : null}
    </Link>
  );
}

function DockLink({
  to,
  label,
  icon: Icon,
  active,
}: {
  to: "/discover" | "/library" | "/downloads" | "/search" | "/remote";
  label: string;
  icon: typeof House;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`grid h-11 w-11 place-items-center rounded-full ${active ? "bg-accent text-[#04150c]" : "text-fg"}`}
    >
      <Icon size={20} strokeWidth={1.75} />
    </Link>
  );
}

function AnilistGate() {
  const setProfile = usePiece((s) => s.setProfile);
  const stremio = usePiece((s) => s.stremio);
  const setStremio = usePiece((s) => s.setStremio);
  const importStremio = usePiece((s) => s.importStremio);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState(stremio?.email || "");
  const [password, setPassword] = useState("");
  const [manifestPaste, setManifestPaste] = useState("");
  const [stremioBusy, setStremioBusy] = useState(false);
  const [tokenPaste, setTokenPaste] = useState("");
  const [phone, setPhone] = useState(false);
  const inApp = Boolean(desktop()?.anilistOAuth);
  useEffect(() => setPhone(Boolean(nativeAnilist())), []);

  async function attachManifest(manifestUrl: string) {
    const info = await readManifest({ data: { url: manifestUrl.trim() } });
    if (!info.manifestUrl.toLowerCase().includes(XPERIENCE_PROFILE_ID)) {
      throw new Error("That link is not the saved Xperience profile.");
    }
    usePiece.getState().addAddon(info);
    usePiece.getState().setXperience({ manifestUrl: info.manifestUrl });
  }

  function keepStremio(pull: StremioPull) {
    const name = (pull.email.split("@")[0] || "Stremio").slice(0, 40);
    importStremio(pull, "replace");
    setStremio({ email: pull.email, authKey: pull.authKey });
    setProfile({ name });
    const found = pull.addons?.find((addon) => addon.manifestUrl.toLowerCase().includes(XPERIENCE_PROFILE_ID));
    if (!found) return false;
    usePiece.getState().setXperience({ manifestUrl: found.manifestUrl });
    return true;
  }

  async function openXperience() {
    const desk = desktop();
    const native = nativeAnilist();
    const opened = desk?.xperienceSignIn
      ? await desk.xperienceSignIn()
      : native?.connectXperience
        ? await native.connectXperience()
        : null;
    if (!opened?.manifestUrl) throw new Error("Xperience window closed. Paste the install link from that profile.");
    await attachManifest(opened.manifestUrl);
  }

  async function finish(token: string) {
    const user = await anilistViewer({ data: { token } });
    if (email && password) {
      try {
        const pull = await importStremioLibrary({ data: { email, password } });
        setStremio({ email: pull.email, authKey: pull.authKey });
        importStremio(pull);
        setPassword("");
      } catch (err) {
        setNote(err instanceof Error ? err.message : "Stremio sign-in failed. AniList is still connected.");
      }
    }
    setProfile({
      name: user.name,
      avatar: user.avatar,
      anilistName: user.name,
      anilistId: user.id,
      anilistToken: token,
    });
  }

  async function connectOAuth(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNote("");
    try {
      const bridge = desktop();
      if (bridge?.anilistOAuth) {
        const result = await bridge.anilistOAuth();
        if (result?.token) await finish(result.token);
        else setNote("AniList did not return a token.");
        return;
      }
      const plugin = nativeAnilist();
      if (!plugin) throw new Error("Open the Windows or iPhone app to sign in with the AniList page.");
      const result = await plugin.signIn();
      if (result?.token) await finish(result.token);
      else setNote("AniList did not return a token.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "AniList sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function connectStremio(event: React.FormEvent) {
    event.preventDefault();
    if (!email || !password) return;
    setStremioBusy(true);
    setNote("");
    try {
      const pull = await importStremioLibrary({ data: { email, password } });
      const ready = keepStremio(pull);
      setPassword("");
      if (ready) {
        setNote("");
        return;
      }
      setNote("Stremio is saved. Opening Xperience for posters and home rows.");
      await openXperience();
      setNote("");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setStremioBusy(false);
    }
  }

  async function connectToken(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNote("");
    try {
      await finish(tokenPaste.trim());
    } catch (err) {
      setNote(err instanceof Error ? err.message : "AniList token failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-black px-6 text-white">
      <div className="w-full max-w-md">
        <p className="text-xs font-semibold tracking-[0.18em] text-zinc-400">PIECE VIEW</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Stremio is saved first: library, continue watching, and the addons on that account. Xperience then fills the home posters and banners.
        </p>
        {stremio?.authKey ? (
          <div className="mt-6">
            <p className="text-sm font-semibold">Xperience posters</p>
            <p className="mt-1 text-sm text-zinc-400">Stremio is already connected{stremio.email ? ` as ${stremio.email}` : ""}. Open the saved profile, or paste its install link.</p>
            <button
              type="button"
              disabled={stremioBusy}
              onClick={() => {
                setStremioBusy(true);
                setNote("");
                void openXperience()
                  .then(() => setNote(""))
                  .catch((err: unknown) => setNote(err instanceof Error ? err.message : "Xperience did not connect."))
                  .finally(() => setStremioBusy(false));
              }}
              className="mt-3 h-11 w-full rounded-xl bg-white text-sm font-semibold text-black disabled:opacity-60"
            >
              {stremioBusy ? "Waiting for Xperience…" : "Open Xperience"}
            </button>
            <form
              className="mt-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (!manifestPaste.trim()) return;
                setStremioBusy(true);
                setNote("");
                void attachManifest(manifestPaste)
                  .then(() => setNote(""))
                  .catch((err: unknown) => setNote(err instanceof Error ? err.message : "That install link did not work."))
                  .finally(() => setStremioBusy(false));
              }}
            >
              <input
                value={manifestPaste}
                onChange={(event) => setManifestPaste(event.target.value)}
                placeholder="https://xperience-app.com/manifest/…/manifest.json"
                className="h-11 w-full rounded-xl border border-white/15 bg-[#141414] px-4 text-sm text-white outline-none"
              />
              <button disabled={stremioBusy || !manifestPaste.trim()} className="mt-2 h-11 w-full rounded-xl border border-white/20 text-sm font-semibold text-white disabled:opacity-60">
                Use install link
              </button>
            </form>
          </div>
        ) : (
        <form onSubmit={(event) => void connectStremio(event)} className="mt-6">
          <p className="text-sm font-semibold">Stremio, then Xperience</p>
          <p className="mt-1 text-sm text-zinc-400">Email and password stay inside Piece View. The account’s addons, library, and continue watching replace whatever was on this device.</p>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Stremio email"
            autoComplete="username"
            className="mt-3 h-11 w-full rounded-xl border border-white/15 bg-[#141414] px-4 text-sm text-white outline-none"
          />
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Stremio password"
            type="password"
            autoComplete="current-password"
            className="mt-2 h-11 w-full rounded-xl border border-white/15 bg-[#141414] px-4 text-sm text-white outline-none"
          />
          <button disabled={stremioBusy} className="mt-3 h-11 w-full rounded-xl bg-white text-sm font-semibold text-black disabled:opacity-60">
            {stremioBusy ? "Connecting…" : "Sign in"}
          </button>
        </form>
        )}
        <form onSubmit={(event) => void (inApp || phone ? connectOAuth(event) : connectToken(event))} className="mt-8 border-t border-white/10 pt-6">
          <p className="text-sm font-semibold">AniList, optional</p>
          {inApp || phone ? (
            <>
              <p className="mt-1 text-sm text-zinc-400">A window opens. Log in and authorize. Piece View reads the token itself.</p>
              <button disabled={busy} className="mt-4 h-12 w-full rounded-xl border border-white/20 text-sm font-semibold text-white disabled:opacity-60">
                {busy ? "Waiting for AniList…" : "Sign in with AniList"}
              </button>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-zinc-400">
                In the browser, AniList shows a token after you authorize. Paste it here. The Windows and iPhone apps read it themselves.
              </p>
              <a
                href="https://anilist.co/api/v2/oauth/authorize?client_id=59459&response_type=token&redirect_uri=https%3A%2F%2Fanilist.co%2Fapi%2Fv2%2Foauth%2Fpin"
                target="_blank"
                rel="noreferrer"
                className="mt-4 flex h-12 w-full items-center justify-center rounded-xl border border-white/20 text-sm font-semibold text-white"
              >
                Sign in with AniList
              </a>
              <label className="mt-4 block text-sm text-zinc-300">
                Token from the AniList page
                <input
                  value={tokenPaste}
                  onChange={(e) => setTokenPaste(e.target.value)}
                  className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-[#141414] px-4 text-white outline-none"
                />
              </label>
              <button disabled={busy || !tokenPaste.trim()} className="mt-4 h-12 w-full rounded-xl border border-white/20 text-sm font-semibold text-white disabled:opacity-60">
                {busy ? "Checking…" : "Connect account"}
              </button>
            </>
          )}
        </form>
        {note ? <p className="mt-3 text-sm text-zinc-300">{note}</p> : null}
      </div>
    </main>
  );
}

function PinGate({ pin, onUnlock }: { pin: string; onUnlock: () => void }) {
  return (
    <form
      className="fixed inset-0 z-50 grid place-items-center bg-bg px-6"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (String(data.get("pin") || "") === pin) onUnlock();
      }}
    >
      <div className="w-full max-w-xs text-center">
        <h1 className="font-display text-3xl text-fg">Piece View</h1>
        <p className="mt-2 text-sm text-muted">Enter the profile PIN.</p>
        <input
          name="pin"
          inputMode="numeric"
          autoComplete="off"
          className="mt-6 h-12 w-full rounded-full border border-line bg-surface text-center text-lg text-fg"
        />
        <button type="submit" className="mt-4 h-11 w-full rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg">
          Unlock
        </button>
      </div>
    </form>
  );
}