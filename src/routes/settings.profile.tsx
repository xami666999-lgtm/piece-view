import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { loadAnilistProfile } from "@/lib/media.functions";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const profile = usePiece((s) => s.profile);
  const setProfile = usePiece((s) => s.setProfile);
  const [name, setName] = useState(profile?.anilistName || "");
  const [discord, setDiscord] = useState(profile?.discord || "");
  const [pin, setPin] = useState(profile?.pin || "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function connect() {
    setBusy(true);
    setNote("");
    try {
      const user = await loadAnilistProfile({ data: { name } });
      setProfile({
        name: user.name,
        avatar: user.avatar,
        anilistName: user.name,
        discord: discord.trim() || undefined,
        pin: pin.trim() || undefined,
      });
      setNote(`Signed in as ${user.name}.`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "AniList lookup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Profile</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Your AniList account is the profile. Discord is only a name stored on this device. It does not post what you
          watch.
        </p>
        {profile?.avatar ? (
          <img src={profile.avatar} alt="" className="mt-5 h-16 w-16 rounded-full object-cover" />
        ) : null}
        <label className="mt-5 block text-sm text-muted">
          AniList username
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none"
          />
        </label>
        <label className="mt-4 block text-sm text-muted">
          Discord username
          <input
            value={discord}
            onChange={(e) => setDiscord(e.target.value)}
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none"
          />
        </label>
        <label className="mt-4 block text-sm text-muted">
          PIN, optional
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            inputMode="numeric"
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none"
          />
        </label>
        <button
          disabled={busy}
          onClick={() => void connect()}
          className="mt-5 h-12 w-full rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg disabled:opacity-60"
        >
          {busy ? "Checking…" : "Use this AniList profile"}
        </button>
        {profile ? (
          <button onClick={() => setProfile(null)} className="mt-3 h-11 w-full text-sm text-muted">
            Sign out
          </button>
        ) : null}
        {note ? <p className="mt-3 text-sm text-muted">{note}</p> : null}
      </main>
    </Shell>
  );
}
