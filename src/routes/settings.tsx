import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Blocks, ChevronRight, CirclePlay, Download, Globe, Info, Palette, UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Shell } from "@/components/shell";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const profile = usePiece((s) => s.profile);
  if (path.startsWith("/settings/")) return <Outlet />;
  return (
    <Shell>
      <main className="px-4 pt-8 pb-32 md:px-8">
        <h1 className="text-center text-3xl font-semibold text-fg">Settings</h1>
        <div className="mx-auto mt-6 max-w-lg">
          <Link to="/settings/profile" className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
            <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-surface-2 text-sm text-fg">
              {profile?.avatar ? <img src={profile.avatar} alt="" className="h-full w-full object-cover" /> : <UserRound size={18} />}
            </span>
            <span className="flex-1 text-sm text-fg">Profiles</span>
            <span className="text-sm text-muted">{profile?.name || "Sign in"}</span>
            <ChevronRight size={16} className="text-faint" />
          </Link>

          <Label>Watch</Label>
          <Group>
            <Row to="/settings/playback" icon={<CirclePlay size={18} />} label="Playback" />
            <Row to="/scout" icon={<CirclePlay size={18} />} label="Scout" />
            <Row to="/calendar" icon={<Globe size={18} />} label="Calendar" />
            <Row to="/sports" icon={<CirclePlay size={18} />} label="Sports" />
            <Row to="/party" icon={<CirclePlay size={18} />} label="Watch party" />
            <Row to="/downloads" icon={<Download size={18} />} label="Downloads" />
          </Group>

          <Label>Screens</Label>
          <Group>
            <Row to="/studio" icon={<Palette size={18} />} label="Home studio" />
            <Row to="/studio/player" icon={<CirclePlay size={18} />} label="Player studio" />
            <Row to="/settings/appearance" icon={<Palette size={18} />} label="Appearance" />
            <Row to="/settings/appearance" icon={<Globe size={18} />} label="Language" />
          </Group>

          <Label>Account and system</Label>
          <Group>
            <Row to="/settings/addons" icon={<Blocks size={18} />} label="Addons" />
            <Row to="/settings/debrid" icon={<Blocks size={18} />} label="Debrid" />
            <Row to="/tv" icon={<Globe size={18} />} label="Live TV" />
            <Row to="/remote" icon={<CirclePlay size={18} />} label="Remote" />
            <Row to="/settings/trakt" icon={<UserRound size={18} />} label="Trakt" />
            <Row to="/settings/profile" icon={<UserRound size={18} />} label="AniList" />
            <Row to="/settings/profile" hash="stremio" icon={<UserRound size={18} />} label="Stremio library" />
            <Row to="/settings/about" icon={<Info size={18} />} label="About" />
          </Group>
          <Backup />
        </div>
      </main>
    </Shell>
  );
}

function Backup() {
  const [note, setNote] = useState("");
  function save() {
    const raw = localStorage.getItem("piece-view");
    if (!raw) {
      setNote("Nothing saved on this device yet.");
      return;
    }
    const blob = new Blob([raw], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "piece-view-backup.json";
    link.click();
    setNote("Backup downloaded. Debrid keys are inside it, so keep the file private.");
  }
  function restore(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || "");
        JSON.parse(text);
        localStorage.setItem("piece-view", text);
        window.location.reload();
      } catch {
        setNote("That file is not a Piece View backup.");
      }
    };
    reader.readAsText(file);
  }
  return (
    <div className="mt-6 rounded-2xl border border-line bg-surface px-4 py-4">
      <p className="text-sm font-medium text-fg">Backup</p>
      <p className="mt-1 text-sm text-muted">Save settings, lists, and keys to a file, or bring them back.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={save} className="h-10 rounded-full bg-chip-on px-4 text-sm font-semibold text-chip-on-fg">
          Save file
        </button>
        <label className="grid h-10 cursor-pointer place-items-center rounded-full bg-chip px-4 text-sm text-fg">
          Restore
          <input type="file" accept="application/json" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) restore(file); }} />
        </label>
      </div>
      {note ? <p className="mt-2 text-xs text-muted">{note}</p> : null}
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="mt-6 mb-2 px-1 text-xs tracking-wide text-faint uppercase">{children}</p>;
}

function Group({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-2xl border border-line bg-surface">{children}</div>;
}

function Row({ to, hash, icon, label }: { to: "/settings/playback" | "/downloads" | "/settings/appearance" | "/settings/addons" | "/settings/debrid" | "/settings/profile" | "/settings/about" | "/studio" | "/studio/player" | "/tv" | "/settings/trakt" | "/remote" | "/scout" | "/calendar" | "/party" | "/sports"; hash?: string; icon: ReactNode; label: string }) {
  return (
    <Link to={to} hash={hash} className="flex items-center gap-3 border-t border-line px-4 py-3.5 first:border-t-0">
      <span className="text-fg">{icon}</span>
      <span className="flex-1 text-sm text-fg">{label}</span>
      <ChevronRight size={16} className="text-faint" />
    </Link>
  );
}
