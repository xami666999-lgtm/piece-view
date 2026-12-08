import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { Bookmark, Cast, ChevronLeft, Dices, Download, House, Search, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { desktop } from "@/lib/desktop";
import { usePiece } from "@/lib/store";

const rail = [
  { to: "/discover", label: "Home", icon: House },
  { to: "/search", label: "Search", icon: Search },
  { to: "/shuffle", label: "Shuffle", icon: Dices },
  { to: "/library", label: "Library", icon: Bookmark },
  { to: "/downloads", label: "Downloads", icon: Download },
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
  const posterScale = usePiece((s) => s.posterScale);
  const setReady = usePiece((s) => s.setReady);
  const pin = profile?.pin;
  const unlocked = usePiece((s) => s.unlocked);
  const setUnlocked = usePiece((s) => s.setUnlocked);
  const [update, setUpdate] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    void usePiece.persist.rehydrate();
    setReady(true);
    const p = usePiece.getState().profile?.pin;
    if (p) setUnlocked(false);
    const bridge = desktop();
    if (!bridge?.updateStatus) return;
    void bridge.updateStatus().then((info) => {
      if (info?.version) setUpdate(info.version);
    });
    return bridge.onUpdate?.((info) => setUpdate(info.version));
  }, [setReady, setUnlocked]);

  return (
    <div className="min-h-screen bg-bg text-fg" style={{ ["--poster-scale" as string]: String(posterScale) }}>
      <aside className="group fixed inset-y-0 left-0 z-30 hidden w-[4.75rem] flex-col border-r border-line bg-bg/95 py-4 backdrop-blur-md transition-[width] duration-200 hover:w-52 md:flex">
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
        <Link to="/remote" className="mx-2 flex items-center gap-3 overflow-hidden rounded-2xl px-3 py-2 text-sm text-muted">
          <Cast size={18} />
          <span className="hidden group-hover:inline">Remote</span>
        </Link>
      </aside>

      <Link to="/settings" aria-label="Settings" className="fixed top-3 left-3 z-30 grid h-10 w-10 place-items-center rounded-full bg-bg/70 text-fg md:hidden">
        <Settings size={18} />
      </Link>

      <div className="md:pl-[4.75rem]">{children}</div>
      {update ? (
        <div className="fixed top-3 right-3 z-40 flex max-w-sm items-center gap-3 rounded-full border border-line bg-surface px-4 py-2 text-sm text-fg shadow-lg">
          <span>Piece View {update} is ready.</span>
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
  to: "/discover" | "/search" | "/shuffle" | "/library" | "/downloads" | "/settings";
  label: string;
  icon: typeof House;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={`flex h-11 items-center gap-3 overflow-hidden rounded-2xl px-3 text-sm ${active ? "bg-chip-on text-chip-on-fg" : "text-fg"}`}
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
      className={`grid h-11 w-11 place-items-center rounded-full ${active ? "bg-chip-on text-chip-on-fg" : "text-fg"}`}
    >
      <Icon size={20} strokeWidth={1.75} />
    </Link>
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