import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { Blocks, Bookmark, Cast, ChevronLeft, Dices, Download, House, Power, Search, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { desktop } from "@/lib/desktop";
import { anilistViewer, loadAnilistProfile } from "@/lib/media.functions";
import { importStremioLibrary } from "@/lib/stremio.functions";
import { usePiece } from "@/lib/store";

const rail = [
  { to: "/discover", label: "Home", icon: House },
  { to: "/search", label: "Search", icon: Search },
  { to: "/shuffle", label: "Shuffle", icon: Dices },
  { to: "/library", label: "Library", icon: Bookmark },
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
  const profile = usePiece((s) => s.profile);
  const ready = usePiece((s) => s.ready);
  const posterScale = usePiece((s) => s.posterScale);
  const setReady = usePiece((s) => s.setReady);
  const pin = profile?.pin;
  const unlocked = usePiece((s) => s.unlocked);
  const setUnlocked = usePiece((s) => s.setUnlocked);
  const [update, setUpdate] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateNote, setUpdateNote] = useState("");

  useEffect(() => {
    let live = true;
    void Promise.resolve(usePiece.persist.rehydrate()).finally(() => {
      if (!live) return;
      setReady(true);
      if (usePiece.getState().profile?.pin) setUnlocked(false);
    });
    const bridge = desktop();
    if (!bridge?.updateStatus) return () => { live = false; };
    void bridge.updateStatus().then((info) => {
      if (info?.version) setUpdate(info.version);
    });
    const off = bridge.onUpdate?.((info) => setUpdate(info.version));
    return () => {
      live = false;
      off?.();
    };
  }, [setReady, setUnlocked]);

  if (!ready) return <div className="min-h-screen bg-black" />;
  if (!profile?.anilistName) {
    return (
      <>
        <AnilistGate />
        {update ? (
          <div className="fixed top-3 right-3 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-white/20 bg-black px-5 py-3 text-sm text-white shadow-2xl">
            <span className="font-semibold">{updating ? `Updating to ${update}…` : `Update ${update} ready`}</span>
            <button
              type="button"
              disabled={updating}
              onClick={() => {
                setUpdating(true);
                void desktop()?.installUpdate?.();
              }}
              className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-black disabled:opacity-60"
            >
              {updating ? "Installing…" : "Update"}
            </button>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-bg text-fg" style={{ ["--poster-scale" as string]: String(posterScale) }}>
      <aside className="group fixed inset-y-0 left-0 z-30 hidden w-[4.75rem] flex-col border-r border-white/10 bg-[#0c0c0c] py-4 transition-[width] duration-200 hover:w-52 md:flex">
        <Link to="/settings/profile" className="mx-3 mb-4 flex items-center gap-3 overflow-hidden">
          <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-surface text-xs text-fg">
            <Avatar profile={profile} />
          </span>
          <span className="hidden truncate text-sm text-fg group-hover:block">{profile?.name || "Profile"}</span>
        </Link>
        <nav className="flex flex-1 flex-col gap-1 px-2">
          {rail.map((item) => (
            <RailLink key={item.to} {...item} active={path === item.to} />
          ))}
        </nav>
        <button
          type="button"
          onClick={() => void desktop()?.quit?.()}
          className="mx-2 flex items-center gap-3 overflow-hidden rounded-2xl px-3 py-2 text-sm text-zinc-400"
        >
          <Power size={18} />
          <span className="hidden group-hover:inline">Exit</span>
        </button>
      </aside>

      <Link to="/settings" aria-label="Settings" className="fixed top-3 left-3 z-30 grid h-10 w-10 place-items-center rounded-full bg-bg/70 text-fg md:hidden">
        <Settings size={18} />
      </Link>

      <div className="md:pl-[4.75rem]">{children}</div>
      {update ? (
        <div className="fixed top-3 right-3 z-40 flex max-w-sm items-center gap-3 rounded-2xl border border-white/20 bg-black px-5 py-3 text-sm text-white shadow-2xl">
          <span className="font-semibold">{updating ? `Updating to ${update}…` : `Update ${update} ready`}</span>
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
            {updating ? "Installing…" : "Update"}
          </button>
        </div>
      ) : null}

      <nav className="fixed inset-x-3 bottom-3 z-30 md:hidden">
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
}: {
  to: "/discover" | "/search" | "/shuffle" | "/library" | "/downloads" | "/settings" | "/settings/addons";
  label: string;
  icon: typeof House;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`flex h-11 items-center gap-3 overflow-hidden rounded-2xl px-3 text-sm ${active ? "bg-accent text-[#04150c]" : "text-zinc-100"}`}
    >
      <Icon size={18} strokeWidth={1.75} />
      <span className="hidden truncate group-hover:inline">{label}</span>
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
  const setStremio = usePiece((s) => s.setStremio);
  const importStremio = usePiece((s) => s.importStremio);
  const client = usePiece((s) => s.anilistClient);
  const setClient = usePiece((s) => s.setAnilistClient);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [stremioBusy, setStremioBusy] = useState(false);
  const [tokenPaste, setTokenPaste] = useState("");
  const inApp = Boolean(desktop()?.anilistOAuth);

  async function finish(token: string) {
    const user = await anilistViewer({ data: { token } });
    if (email && password) {
      const pull = await importStremioLibrary({ data: { email, password } });
      setStremio({ email: pull.email, authKey: pull.authKey });
      importStremio(pull);
      setPassword("");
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
      if (!bridge?.anilistOAuth) throw new Error("Open the Windows app to sign in with the AniList page.");
      const result = await bridge.anilistOAuth({ clientId: client.id, clientSecret: client.secret });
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
    try {
      const pull = await importStremioLibrary({ data: { email, password } });
      setStremio({ email: pull.email, authKey: pull.authKey });
      importStremio(pull);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Stremio sign-in failed.");
    } finally {
      setStremioBusy(false);
    }
  }

  async function openStremio() {
    setStremioBusy(true);
    setNote("");
    try {
      const bridge = desktop();
      if (!bridge?.stremioBrowser) {
        window.open("https://web.stremio.com/", "_blank");
        return;
      }
      const result = await bridge.stremioBrowser();
      if (result?.authKey) {
        setStremio({ email: "Stremio", authKey: result.authKey });
        setNote("Stremio connected.");
      } else {
        setNote("Stremio window closed before sign-in.");
      }
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Stremio sign-in failed.");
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
      <form onSubmit={(event) => void (inApp ? connectOAuth(event) : connectToken(event))} className="w-full max-w-md">
        <p className="text-xs font-semibold tracking-[0.18em] text-zinc-400">PIECE VIEW</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Sign in with AniList</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          This connects your real AniList account. Nothing from the catalogs shows until you add an addon.
        </p>
        {inApp ? (
          <>
            <label className="mt-6 block text-sm text-zinc-300">
              AniList Client ID
              <input
                value={client.id}
                onChange={(e) => setClient({ ...client, id: e.target.value })}
                required
                className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-[#141414] px-4 text-white outline-none"
              />
            </label>
            <label className="mt-4 block text-sm text-zinc-300">
              AniList Client Secret
              <input
                value={client.secret}
                onChange={(e) => setClient({ ...client, secret: e.target.value })}
                type="password"
                required
                className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-[#141414] px-4 text-white outline-none"
              />
            </label>
            <p className="mt-2 text-xs text-zinc-500">
              One-time: create a client at anilist.co/settings/developer. Set the Redirect URL to exactly http://127.0.0.1:48921/callback then paste the Client ID and Secret.
            </p>
            <button disabled={busy} className="mt-4 h-12 w-full rounded-xl bg-white text-sm font-semibold text-black disabled:opacity-60">
              {busy ? "Waiting for AniList…" : "Sign in with AniList"}
            </button>
          </>
        ) : (
          <>
            <p className="mt-4 text-sm text-zinc-400">
              On the website or iPhone, paste the token from the AniList PIN page.
            </p>
            <a
              href="https://anilist.co/api/v2/oauth/authorize?client_id=CLIENT&response_type=token&redirect_uri=https%3A%2F%2Fanilist.co%2Fapi%2Fv2%2Foauth%2Fpin"
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-block text-sm text-white underline"
            >
              Open AniList PIN page (replace CLIENT with your Client ID)
            </a>
            <label className="mt-4 block text-sm text-zinc-300">
              Access token
              <input
                value={tokenPaste}
                onChange={(e) => setTokenPaste(e.target.value)}
                required
                className="mt-2 h-12 w-full rounded-xl border border-white/15 bg-[#141414] px-4 text-white outline-none"
              />
            </label>
            <button disabled={busy} className="mt-4 h-12 w-full rounded-xl bg-white text-sm font-semibold text-black disabled:opacity-60">
              {busy ? "Checking…" : "Connect account"}
            </button>
          </>
        )}
        {note ? <p className="mt-3 text-sm text-zinc-300">{note}</p> : null}
        <div className="mt-8 border-t border-white/10 pt-6">
          <p className="text-sm font-semibold">Stremio, optional</p>
          <p className="mt-1 text-sm text-zinc-400">Bring the library and the episode or film where you left off. This does not replace AniList.</p>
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
          <button type="button" onClick={() => void openStremio()} className="mt-3 h-11 w-full rounded-xl border border-white/20 text-sm font-semibold text-white">
            Open Stremio in browser
          </button>
          <button type="button" onClick={(e) => void connectStremio(e)} disabled={stremioBusy} className="mt-2 h-11 w-full rounded-xl border border-white/20 text-sm font-semibold text-white disabled:opacity-60">
            {stremioBusy ? "Connecting…" : "Sign in with Stremio"}
          </button>
        </div>
      </form>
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