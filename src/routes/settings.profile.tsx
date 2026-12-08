import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/shell";
import { anilistViewer, loadAnilistProfile } from "@/lib/media.functions";
import { desktop } from "@/lib/desktop";
import { importStremioLibrary } from "@/lib/stremio.functions";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const profile = usePiece((s) => s.profile);
  const setProfile = usePiece((s) => s.setProfile);
  const stremio = usePiece((s) => s.stremio);
  const setStremio = usePiece((s) => s.setStremio);
  const importStremio = usePiece((s) => s.importStremio);
  const client = usePiece((s) => s.anilistClient);
  const setClient = usePiece((s) => s.setAnilistClient);
  const [name, setName] = useState(profile?.anilistName || "");
  const [discord, setDiscord] = useState(profile?.discord || "");
  const [pin, setPin] = useState(profile?.pin || "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [tokenPaste, setTokenPaste] = useState("");
  const inApp = Boolean(desktop()?.anilistOAuth);
  const [email, setEmail] = useState(stremio?.email || "");
  const [password, setPassword] = useState("");
  const [stremioNote, setStremioNote] = useState("");
  const [stremioBusy, setStremioBusy] = useState(false);

  async function connectOAuth() {
    setBusy(true);
    setNote("");
    try {
      const bridge = desktop();
      if (!bridge?.anilistOAuth) throw new Error("Open the Windows app to sign in with the AniList page.");
      const result = await bridge.anilistOAuth({ clientId: client.id, clientSecret: client.secret });
      if (result?.token) {
        const user = await anilistViewer({ data: { token: result.token } });
        setProfile({
          name: user.name,
          avatar: user.avatar,
          anilistName: user.name,
          anilistId: user.id,
          anilistToken: result.token,
          discord: discord.trim() || undefined,
          pin: pin.trim() || undefined,
        });
        setName(user.name);
        setNote(`Connected as ${user.name}.`);
      } else {
        setNote("AniList did not return a token.");
      }
    } catch (err) {
      setNote(err instanceof Error ? err.message : "AniList sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function connectToken() {
    setBusy(true);
    setNote("");
    try {
      const user = await anilistViewer({ data: { token: tokenPaste.trim() } });
      setProfile({
        name: user.name,
        avatar: user.avatar,
        anilistName: user.name,
        anilistId: user.id,
        anilistToken: tokenPaste.trim(),
        discord: discord.trim() || undefined,
        pin: pin.trim() || undefined,
      });
      setName(user.name);
      setTokenPaste("");
      setNote(`Connected as ${user.name}.`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "AniList token failed.");
    } finally {
      setBusy(false);
    }
  }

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

  async function pullStremio(authKey?: string) {
    setStremioBusy(true);
    setStremioNote("");
    try {
      const pull = await importStremioLibrary({ data: authKey ? { authKey } : { email, password } });
      setStremio({ email: pull.email, authKey: pull.authKey });
      importStremio(pull);
      setPassword("");
      setStremioNote(
        `Imported ${pull.library.length} library titles and ${pull.progress.length} continue-watching spots. The password was not saved.`,
      );
    } catch (err) {
      setStremioNote(err instanceof Error ? err.message : "Stremio import failed.");
    } finally {
      setStremioBusy(false);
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
          AniList is the account this app uses as your profile. Discord is only a name stored on this device. It does
          not post what you watch.
        </p>
        {profile?.avatar ? (
          <img src={profile.avatar} alt="" className="mt-5 h-16 w-16 rounded-full object-cover" />
        ) : null}
        {inApp ? (
          <>
            <label className="mt-5 block text-sm text-muted">
              AniList Client ID
              <input value={client.id} onChange={(e) => setClient({ ...client, id: e.target.value })} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none" />
            </label>
            <button disabled={busy} onClick={() => void connectOAuth()} className="mt-4 h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-60">
              {busy ? "Waiting for AniList…" : "Sign in with AniList"}
            </button>
            <p className="mt-2 text-xs text-faint">Create a client at anilist.co/settings/developer. Set the Redirect URL to https://anilist.co/api/v2/oauth/pin</p>
            <label className="mt-4 block text-sm text-muted">
              Paste the token from AniList
              <input value={tokenPaste} onChange={(e) => setTokenPaste(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none" />
            </label>
            <button disabled={busy || !tokenPaste.trim()} onClick={() => void connectToken()} className="mt-3 h-12 w-full rounded-full border border-line text-sm font-semibold text-fg disabled:opacity-60">
              {busy ? "Checking…" : "Connect with token"}
            </button>
          </>
        ) : (
          <>
            <label className="mt-5 block text-sm text-muted">
              AniList access token
              <input value={tokenPaste} onChange={(e) => setTokenPaste(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none" />
            </label>
            <button disabled={busy} onClick={() => void connectToken()} className="mt-4 h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-60">
              {busy ? "Checking…" : "Connect with token"}
            </button>
          </>
        )}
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
            Sign out of AniList
          </button>
        ) : null}
        {note ? <p className="mt-3 text-sm text-muted">{note}</p> : null}

        <section id="stremio" className="mt-10 border-t border-line pt-8">
          <h2 className="text-lg font-semibold text-fg">Sign in with Stremio</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Connect your Stremio account. The library and the episode or film where you left off stay linked. The password is not kept on this device.
          </p>
          {stremio ? (
            <div className="mt-4 rounded-2xl border border-line bg-surface px-4 py-3">
              <p className="text-sm text-fg">Connected as {stremio.email}</p>
              <div className="mt-3 flex gap-2">
                <button
                  disabled={stremioBusy}
                  onClick={() => void pullStremio(stremio.authKey)}
                  className="h-10 flex-1 rounded-full border border-line text-sm text-fg disabled:opacity-60"
                >
                  {stremioBusy ? "Syncing…" : "Sync library"}
                </button>
                <button
                  onClick={() => setStremio(null)}
                  className="h-10 flex-1 rounded-full text-sm text-muted"
                >
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <>
              <label className="mt-4 block text-sm text-muted">
                Stremio email
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none"
                />
              </label>
              <label className="mt-4 block text-sm text-muted">
                Stremio password
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type="password"
                  autoComplete="current-password"
                  className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none"
                />
              </label>
              <button
                disabled={stremioBusy}
                onClick={() => void pullStremio()}
                className="mt-5 h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-60"
              >
                {stremioBusy ? "Signing in…" : "Sign in with Stremio"}
              </button>
            </>
          )}
          {stremio ? (
            <button onClick={() => setStremio(null)} className="mt-1 h-11 w-full text-sm text-muted">
              Disconnect Stremio
            </button>
          ) : null}
          {stremioNote ? <p className="mt-3 text-sm text-muted">{stremioNote}</p> : null}
        </section>
      </main>
    </Shell>
  );
}
