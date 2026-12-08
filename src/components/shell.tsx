import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { Bookmark, Cast, ChevronLeft, Download, House, Search, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { usePiece } from "@/lib/store";

const items = [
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
  const [clock, setClock] = useState("");

  useEffect(() => {
    void usePiece.persist.rehydrate();
    setReady(true);
    const p = usePiece.getState().profile?.pin;
    if (p) setUnlocked(false);
    const tick = () =>
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, [setReady, setUnlocked]);

  const discover = path === "/discover" || path === "/home";

  return (
    <div className="min-h-screen bg-bg text-fg" style={{ ["--poster-scale" as string]: String(posterScale) }}>
      <Link to="/settings" aria-label="Settings" className="fixed top-3 left-3 z-30 grid h-10 w-10 place-items-center rounded-full bg-bg/70 text-fg md:hidden">
        <Settings size={18} />
      </Link>

      <header className="fixed inset-x-0 top-0 z-30 hidden h-16 items-center gap-3 border-b border-line bg-bg/90 px-5 backdrop-blur-md md:flex">
        <Link to="/settings" aria-label="Settings" className="grid h-10 w-10 place-items-center rounded-full text-fg">
          <Settings size={18} />
        </Link>
        <Link to="/search" aria-label="Search" className="grid h-10 w-10 place-items-center rounded-full text-fg">
          <Search size={18} />
        </Link>
        <nav className="dock mx-auto flex gap-1 rounded-full p-1">
          <TopPill to="/discover" label="Discover" active={path === "/discover"} />
          <TopPill to="/home" label="Home" active={path === "/home"} />
          <TopPill to="/library" label="Library" active={path === "/library"} />
        </nav>
        <Link to="/settings/profile" className="flex items-center gap-2 text-sm text-fg">
          <span className="grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-surface text-xs">
            <Avatar profile={profile} />
          </span>
          {clock}
        </Link>
      </header>

      <div className={discover || path === "/library" ? "md:pt-16" : "md:pt-16"}>{children}</div>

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
          {items.map((item) => (
            <DockLink key={item.to} {...item} active={path === item.to} />
          ))}
        </div>
      </nav>

      {pin && !unlocked ? <PinGate pin={pin} onUnlock={() => setUnlocked(true)} /> : null}
    </div>
  );
}

function TopPill({ to, label, active }: { to: "/discover" | "/home" | "/library"; label: string; active: boolean }) {
  return (
    <Link
      to={to}
      className={`rounded-full px-4 py-1.5 text-sm ${active ? "bg-chip-on font-semibold text-chip-on-fg" : "text-fg"}`}
    >
      {label}
    </Link>
  );
}

function Avatar({ profile }: { profile: { name: string; avatar?: string } | null }) {
  if (profile?.avatar) {
    return <img src={profile.avatar} alt="" className="h-full w-full object-cover" />;
  }
  return <span>{profile?.name?.slice(0, 1).toUpperCase() || "P"}</span>;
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
