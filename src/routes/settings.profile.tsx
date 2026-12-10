import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell, shrinkPhoto } from "@/components/shell";
import { anilistViewer } from "@/lib/media.functions";
import { desktop } from "@/lib/desktop";
import { importStremioLibrary } from "@/lib/stremio.functions";
import { usePiece } from "@/lib/store";

function nativeAnilist() {
  if (typeof window === "undefined") return null;
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean; registerPlugin?: (name: string) => { signIn: () => Promise<{ token?: string }> } } }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  try {
    return cap.registerPlugin?.("AnilistAuth") ?? null;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/settings/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const profile = usePiece((s) => s.profile);
  const setProfile = usePiece((s) => s.setProfile);
  const stremio = usePiece((s) => s.stremio);
  const setStremio = usePiece((s) => s.setStremio);
  const importStremio = usePiece((s) => s.importStremio);
  const [name, setName] = useState(profile?.name || "");
  const [picture, setPicture] = useState(profile?.avatar || "");
  const [discord, setDiscord] = useState(profile?.discord || "");
  const [pin, setPin] = useState(profile?.pin || "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [tokenPaste, setTokenPaste] = useState("");
  const inApp = Boolean(desktop()?.anilistOAuth);
  const [phone, setPhone] = useState(false);
  useEffect(() => setPhone(Boolean(nativeAnilist())), []);
  const [email, setEmail] = useState(stremio?.email || "");
  const [password, setPassword] = useState("");
  const [stremioNote, setStremioNote] = useState("");
  const [stremioBusy, setStremioBusy] = useState(false);
  useEffect(() => {
    setName((current) => current || profile?.name || "");
    setPicture((current) => current || profile?.avatar || "");
    setDiscord((current) => current || profile?.discord || "");
    setPin((current) => current || profile?.pin || "");
  }, [profile?.name, profile?.avatar, profile?.discord, profile?.pin]);

  async function connectOAuth() {
    setBusy(true);
    setNote("");
    try {
      const bridge = desktop();
      const plugin = nativeAnilist();
      const result = bridge?.anilistOAuth ? await bridge.anilistOAuth() : plugin ? await plugin.signIn() : null;
      if (!result) throw new Error("Open the Windows or iPhone app to sign in with the AniList page.");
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

  function saveExtras() {
    const current = usePiece.getState().profile;
    const nextName = name.trim().slice(0, 24) || current?.name || "You";
    const avatar = picture || current?.avatar;
    setProfile({
      ...(current || { name: nextName }),
      name: nextName,
      avatar,
      edited: true,
      discord: discord.trim() || undefined,
      pin: pin.trim() || undefined,
    });
    const watchers = usePiece.getState().watchers;
    const active = watchers.find((row) => row.id === usePiece.getState().watcherId) || watchers[0];
    if (active) {
      usePiece.getState().renameWatcher(active.id, nextName);
      if (avatar) usePiece.getState().paintWatcher(active.id, avatar);
    } else usePiece.getState().addWatcher(nextName, avatar);
    setNote("Name and picture saved on this device.");
  }

  function readPicture(file: File | undefined) {
    if (!file) {
      setNote("Choose a picture.");
      return;
    }
    void shrinkPhoto(file)
      .then((next) => {
        setPicture(next);
        setNote("Picture ready. Press Save name and picture.");
      })
      .catch((err: unknown) => setNote(err instanceof Error ? err.message : "That picture could not be used."));
  }

  async function pullStremio(authKey?: string) {
    setStremioBusy(true);
    setStremioNote("");
    try {
      const pull = await importStremioLibrary({ data: authKey ? { authKey, email: stremio?.email || email } : { email, password } });
      setStremio({ email: pull.email || stremio?.email || email, authKey: pull.authKey });
      importStremio(pull);
      setPassword("");
      setStremioNote(
        `Imported ${pull.library.length} library titles, ${pull.progress.length} continue-watching spots, and ${pull.addons.length} addons. The password was not saved.`,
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
          AniList is optional. Stremio sign-in is enough to open the app. Discord is only a name stored on this device. It does
          not post what you watch.
        </p>
        {picture || profile?.avatar ? (
          <img src={picture || profile?.avatar} alt="" className="mt-5 h-16 w-16 rounded-full object-cover" />
        ) : null}
        <label className="mt-4 block text-sm text-muted">
          Profile picture
          <input type="file" accept="image/*" onChange={(event) => readPicture(event.target.files?.[0])} className="mt-2 block text-sm text-fg" />
        </label>
        {inApp || phone ? (
          <button disabled={busy} onClick={() => void connectOAuth()} className="mt-5 h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-60">
            {busy ? "Waiting for AniList…" : "Sign in with AniList"}
          </button>
        ) : (
          <>
            <a
              href="https://anilist.co/api/v2/oauth/authorize?client_id=59459&response_type=token&redirect_uri=https%3A%2F%2Fanilist.co%2Fapi%2Fv2%2Foauth%2Fpin"
              target="_blank"
              rel="noreferrer"
              className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-white text-sm font-semibold text-black"
            >
              Sign in with AniList
            </a>
            <label className="mt-4 block text-sm text-muted">
              Token from the AniList page
              <input value={tokenPaste} onChange={(e) => setTokenPaste(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none" />
            </label>
            <button disabled={busy || !tokenPaste.trim()} onClick={() => void connectToken()} className="mt-3 h-12 w-full rounded-full border border-line text-sm font-semibold text-fg disabled:opacity-60">
              {busy ? "Checking…" : "Connect with token"}
            </button>
          </>
        )}
        <label className="mt-5 block text-sm text-muted">
          Display name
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
          type="button"
          onClick={saveExtras}
          className="mt-5 h-12 w-full rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg"
        >
          Save name and picture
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
