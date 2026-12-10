import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { readManifest } from "@/lib/media.functions";
import { skins } from "@/lib/skins";
import { stremioLogin } from "@/lib/stremio.functions";
import { usePiece } from "@/lib/store";

const steps = ["Welcome", "Stremio", "Profile", "Theme", "Xperience"] as const;
type Step = (typeof steps)[number];

function shrinkPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("That picture could not be read."));
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not save that picture."));
          return;
        }
        const scale = Math.max(size / image.width, size / image.height);
        ctx.drawImage(image, (size - image.width * scale) / 2, (size - image.height * scale) / 2, image.width * scale, image.height * scale);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      image.onerror = () => reject(new Error("That picture could not be read."));
      image.src = typeof reader.result === "string" ? reader.result : "";
    };
    reader.readAsDataURL(file);
  });
}

export function SetupWizard() {
  const navigate = useNavigate();
  const stremio = usePiece((s) => s.stremio);
  const theme = usePiece((s) => s.extra.theme);
  const setExtra = usePiece((s) => s.setExtra);
  const xperience = usePiece((s) => s.xperience);
  const [step, setStep] = useState<Step>("Welcome");
  const [email, setEmail] = useState(stremio?.email || "");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [picture, setPicture] = useState("");
  const [manifest, setManifest] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const index = steps.indexOf(step);

  function finish() {
    const profileName = name.trim().slice(0, 24) || email.split("@")[0] || "You";
    const current = usePiece.getState().profile;
    usePiece.getState().setProfile({ ...(current || { name: profileName }), name: profileName, avatar: picture || current?.avatar, edited: true });
    if (!usePiece.getState().watchers.length) usePiece.getState().addWatcher(profileName, picture || undefined);
    const watcher = usePiece.getState().watchers.find((row) => row.id === usePiece.getState().watcherId) || usePiece.getState().watchers[0];
    if (watcher) {
      usePiece.getState().setWatcher(watcher.id);
      try {
        sessionStorage.setItem("pv:who", watcher.id);
      } catch {
        /* private mode */
      }
    }
    usePiece.getState().setSetupDone(true);
    void navigate({ to: "/discover", replace: true });
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setNote("Enter the Stremio email and password.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const session = await stremioLogin({ data: { email: email.trim(), password } });
      usePiece.getState().setStremio({ email: session.email, authKey: session.authKey });
      try {
        localStorage.setItem("pv:auth", JSON.stringify({ email: session.email, authKey: session.authKey }));
      } catch {
        /* private mode */
      }
      setPassword("");
      if (!name) setName((session.email.split("@")[0] || "You").slice(0, 24));
      setStep("Profile");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Stremio did not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function addXperience(event: React.FormEvent) {
    event.preventDefault();
    const raw = manifest.trim();
    if (!raw) {
      setNote("Paste the Xperience manifest link.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const next = await readManifest({ data: { url: raw } });
      usePiece.getState().addAddon(next);
      usePiece.getState().setXperience({ manifestUrl: next.manifestUrl });
      usePiece.getState().setExtra({ xpLeads: true });
      setStep("Xperience");
      finish();
    } catch (err) {
      setNote(err instanceof Error ? err.message : "That link did not install.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-black text-white">
      <div className="mx-auto flex min-h-screen w-full max-w-lg flex-col px-6 py-10">
        <p className="text-xs tracking-[0.22em] text-zinc-500">PIECE VIEW</p>
        <div className="mt-6 flex gap-1.5" aria-hidden="true">
          {steps.map((label, i) => (
            <span key={label} className={`h-1 flex-1 rounded-full ${i <= index ? "bg-white" : "bg-white/15"}`} />
          ))}
        </div>
        {step === "Welcome" ? (
          <section className="my-auto py-16">
            <h1 className="text-4xl font-medium tracking-tight">Start clean.</h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-zinc-400">
              Sign in with Stremio, make a profile, pick a look, then add Xperience. Your library stays. The old sign-in on this device was cleared.
            </p>
            <button type="button" onClick={() => setStep("Stremio")} className="mt-8 h-12 rounded-full bg-white px-6 text-sm font-semibold text-black">
              Begin
            </button>
          </section>
        ) : null}
        {step === "Stremio" ? (
          <section className="py-12">
            <h1 className="text-3xl font-medium tracking-tight">Sign in with Stremio</h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">This pulls the addons on that account, including Xperience if it is already there.</p>
            <form onSubmit={(event) => void signIn(event)} className="mt-6 grid gap-3">
              <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="username" placeholder="Email" className="h-12 rounded-xl border border-white/15 bg-white/5 px-4 text-sm outline-none" />
              <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" placeholder="Password" className="h-12 rounded-xl border border-white/15 bg-white/5 px-4 text-sm outline-none" />
              <button disabled={busy} className="h-12 rounded-full bg-white text-sm font-semibold text-black disabled:opacity-60">{busy ? "Signing in…" : "Sign in"}</button>
            </form>
            <button type="button" onClick={() => setStep("Profile")} className="mt-4 text-sm text-zinc-500">Continue without an account</button>
          </section>
        ) : null}
        {step === "Profile" ? (
          <section className="py-12">
            <h1 className="text-3xl font-medium tracking-tight">Who is watching?</h1>
            <p className="mt-3 text-sm text-zinc-400">You can change the name and the picture again from the circle at the top.</p>
            <div className="mt-6 flex items-center gap-4">
              <span className="grid h-20 w-20 overflow-hidden rounded-md bg-zinc-900 text-2xl">
                {picture ? <img src={picture} alt="" className="h-full w-full object-cover" /> : (name || "P").slice(0, 1).toUpperCase()}
              </span>
              <label className="text-sm text-zinc-300">
                Picture
                <input
                  type="file"
                  accept="image/*"
                  className="mt-2 block text-xs"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    void shrinkPhoto(file).then(setPicture).catch(() => setNote("That picture could not be saved."));
                  }}
                />
              </label>
            </div>
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" className="mt-4 h-12 w-full rounded-xl border border-white/15 bg-white/5 px-4 text-sm outline-none" />
            <button type="button" onClick={() => setStep("Theme")} className="mt-4 h-12 rounded-full bg-white px-6 text-sm font-semibold text-black">Next</button>
          </section>
        ) : null}
        {step === "Theme" ? (
          <section className="py-12">
            <h1 className="text-3xl font-medium tracking-tight">Pick a look</h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">Plain is blank. The rest are Jellyfin skin names and community color looks. They recolor this app. AIOStreams CSS is written for a different app, so these are the same palettes, drawn here.</p>
            <div className="mt-5 grid max-h-[50vh] gap-2 overflow-y-auto pr-1">
              {skins.map((skin) => (
                <button key={skin.id} type="button" onClick={() => setExtra({ theme: skin.id })} className={`rounded-2xl border px-4 py-3 text-left ${theme === skin.id ? "border-white bg-white text-black" : "border-white/15 bg-white/5"}`}>
                  <span className="block text-sm font-semibold">{skin.name}</span>
                  <span className={`mt-1 block text-xs ${theme === skin.id ? "text-black/70" : "text-zinc-400"}`}>{skin.group} · {skin.note}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setStep("Xperience")} className="mt-4 h-12 rounded-full bg-white px-6 text-sm font-semibold text-black">Use this look</button>
          </section>
        ) : null}
        {step === "Xperience" ? (
          <section className="py-12">
            <h1 className="text-3xl font-medium tracking-tight">Add Xperience</h1>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">
              {xperience?.manifestUrl ? "Xperience is already on this account. You can finish, or paste a different manifest." : "Paste the Xperience manifest. It leads the home rows."}
            </p>
            <form onSubmit={(event) => void addXperience(event)} className="mt-6 grid gap-3">
              <input value={manifest} onChange={(event) => setManifest(event.target.value)} placeholder="https://…/manifest.json" className="h-12 rounded-xl border border-white/15 bg-white/5 px-4 text-sm outline-none" />
              <button disabled={busy} className="h-12 rounded-full bg-white text-sm font-semibold text-black disabled:opacity-60">{busy ? "Adding…" : "Add and finish"}</button>
            </form>
            <button type="button" onClick={finish} className="mt-4 text-sm text-zinc-500">{xperience ? "Finish" : "Skip for now"}</button>
          </section>
        ) : null}
        {note ? <p className="mt-4 text-sm text-zinc-300">{note}</p> : null}
      </div>
    </div>
  );
}
