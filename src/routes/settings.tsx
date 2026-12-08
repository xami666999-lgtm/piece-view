import { createFileRoute, Link } from "@tanstack/react-router";
import { Blocks, ChevronRight, CirclePlay, Download, Globe, Info, Palette, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const profile = usePiece((s) => s.profile);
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
            <Row to="/tv" icon={<Globe size={18} />} label="Live TV" />
            <Row to="/remote" icon={<CirclePlay size={18} />} label="Remote" />
            <Row to="/settings/trakt" icon={<UserRound size={18} />} label="Trakt" />
            <Row to="/settings/profile" icon={<UserRound size={18} />} label="AniList" />
            <Row to="/settings/about" icon={<Info size={18} />} label="About" />
          </Group>
        </div>
      </main>
    </Shell>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="mt-6 mb-2 px-1 text-xs tracking-wide text-faint uppercase">{children}</p>;
}

function Group({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-2xl border border-line bg-surface">{children}</div>;
}

function Row({ to, icon, label }: { to: "/settings/playback" | "/downloads" | "/settings/appearance" | "/settings/addons" | "/settings/profile" | "/settings/about" | "/studio" | "/studio/player" | "/tv" | "/settings/trakt" | "/remote"; icon: ReactNode; label: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 border-t border-line px-4 py-3.5 first:border-t-0">
      <span className="text-fg">{icon}</span>
      <span className="flex-1 text-sm text-fg">{label}</span>
      <ChevronRight size={16} className="text-faint" />
    </Link>
  );
}
