import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { Bookmark, Calendar, Cast, ChevronLeft, Download, House, Magnet, Power, Puzzle, Search, Settings, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { BootIntro } from "@/components/boot-intro";
import { SetupWizard } from "@/components/setup";
import { desktop } from "@/lib/desktop";
import { anilistViewer, readManifest } from "@/lib/media.functions";
import { parseMagnet, resolveMagnet } from "@/lib/magnet";
import { importStremioLibrary, stremioLogin } from "@/lib/stremio.functions";
import { usePiece } from "@/lib/store";
import { skins } from "@/lib/skins";

const rail = [
  { to: "/discover", label: "Home", icon: House },
  { to: "/search", label: "Discover", icon: Search },
  { to: "/library", label: "Library", icon: Bookmark },
  { to: "/calendar", label: "Calendar", icon: Calendar },
  { to: "/sports", label: "Sports", icon: Trophy },
  { to: "/settings/addons", label: "Addons", icon: Puzzle },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const dock = [
  { to: "/discover", label: "Home", icon: House },
  { to: "/library", label: "Library", icon: Bookmark },
  { to: "/downloads", label: "Downloads", icon: Download },
  { to: "/search", label: "Discover", icon: Search },
  { to: "/remote", label: "Remote", icon: Cast },
] as const;

let shellReadyOnce = false;
let stremioSynced = "";

export function shrinkPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Use a picture file."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("That picture could not be read."));
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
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
        const width = image.width * scale;
        const height = image.height * scale;
        ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      image.onerror = () => reject(new Error("That picture could not be read."));
      image.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function addonLink(text: string) {
  let value = text.trim();
  if (value.startsWith("stremio://")) value = `https://${value.slice("stremio://".length)}`;
  if (!/^https?:\/\//i.test(value)) return "";
  if (/manifest\.json|\/manifest\/|xperience-app\.com/i.test(value)) return value;
  return "";
}

function onAccent(hex: string) {
  const n = hex.replace("#", "");
  if (n.length < 6) return "#111111";
  const r = Number.parseInt(n.slice(0, 2), 16);
  const g = Number.parseInt(n.slice(2, 4), 16);
  const b = Number.parseInt(n.slice(4, 6), 16);
  if (![r, g, b].every((part) => Number.isFinite(part))) return "#111111";
  return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? "#111111" : "#ffffff";
}

export function Shell({ children }: { children: React.ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const router = useRouter();
  const navigate = useNavigate();
  const profile = usePiece((s) => s.profile);
  const textScale = usePiece((s) => s.textScale);
  const closeToTray = usePiece((s) => s.closeToTray);
  const openAtLogin = usePiece((s) => s.openAtLogin);
  const alwaysOnTop = usePiece((s) => s.extra.alwaysOnTop);
  const theme = usePiece((s) => s.extra.theme);
  const setupDone = usePiece((s) => s.setupDone);
  const hideChrome = usePiece((s) => s.extra.hideChrome);
  const customCss = usePiece((s) => s.extra.customCss);
  const kenBurns = usePiece((s) => s.extra.kenBurns);
  const [chromePeek, setChromePeek] = useState(false);
  useEffect(() => {
    const id = skins.some((skin) => skin.id === theme) ? theme : "blank";
    document.documentElement.dataset.skin = id;
    document.documentElement.dataset.ken = kenBurns ? "1" : "";
    const skin = skins.find((item) => item.id === id);
    const root = document.documentElement;
    const ink = skin?.ink;
    if (!ink) return;
    root.style.setProperty("--color-accent", ink.accent);
    root.style.setProperty("--color-bg", ink.bg);
    root.style.setProperty("--color-fg", ink.fg);
    root.style.setProperty("--color-muted", ink.muted);
    root.style.setProperty("--color-faint", ink.faint);
    root.style.setProperty("--color-surface", ink.surface);
    root.style.setProperty("--color-surface-2", ink.surface2);
    root.style.setProperty("--color-line", ink.line);
    root.style.setProperty("--color-chip", ink.chip);
    root.style.setProperty("--color-chip-on", ink.chipOn);
    root.style.setProperty("--color-chip-on-fg", ink.chipOnFg);
    root.style.setProperty("--pv-on-accent", onAccent(ink.accent));
  }, [theme, kenBurns]);
  useEffect(() => {
    const nodeId = "pv-custom-css";
    const css = customCss.replace(/<\/?style/gi, "").replace(/@import/gi, "").replace(/javascript:/gi, "").trim();
    let node = document.getElementById(nodeId);
    if (!css) {
      node?.remove();
      return;
    }
    if (!node) {
      node = document.createElement("style");
      node.id = nodeId;
      document.head.appendChild(node);
    }
    node.textContent = css;
  }, [customCss]);
  useEffect(() => {
    document.documentElement.style.fontSize = `${Math.round((textScale / 100) * 16)}px`;
  }, [textScale]);
  useEffect(() => {
    void desktop()?.windowPrefs?.({ closeToTray, openAtLogin, alwaysOnTop });
  }, [closeToTray, openAtLogin, alwaysOnTop]);
  const stremio = usePiece((s) => s.stremio);
  const ready = usePiece((s) => s.ready);
  const posterScale = usePiece((s) => s.posterScale);
  const setReady = usePiece((s) => s.setReady);
  const pin = profile?.pin;
  const unlocked = usePiece((s) => s.unlocked);
  const setUnlocked = usePiece((s) => s.setUnlocked);
  const [update, setUpdate] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateStatus, setUpdateStatus] = useState("");
  const [railQuery, setRailQuery] = useState("");
  const [pasteNote, setPasteNote] = useState("");
  const [magnetOpen, setMagnetOpen] = useState(false);
  const [magnetText, setMagnetText] = useState("");
  const [who, setWho] = useState("");
  const [whoReady, setWhoReady] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftPic, setDraftPic] = useState("");
  const watchers = usePiece((s) => s.watchers);
  const watcherId = usePiece((s) => s.watcherId);
  const watching = path.startsWith("/watch/");
  const activeWatcher = watchers.find((row) => row.id === watcherId) || watchers[0] || null;

  useEffect(() => {
    if (shellReadyOnce) {
      setReady(true);
      try {
        setWho(sessionStorage.getItem("pv:who") || "");
      } catch {
        setWho("");
      }
      setWhoReady(true);
      return;
    }
    let live = true;
    void Promise.resolve(usePiece.persist.rehydrate()).finally(() => {
      if (!live) return;
      try {
        if (localStorage.getItem("pv:session") !== "22") {
          localStorage.removeItem("pv:auth");
          localStorage.setItem("pv:session", "22");
          const current = usePiece.getState();
          usePiece.setState({
            stremio: null,
            setupDone: false,
            extra: { ...current.extra, theme: "blank" },
          });
        }
      } catch {
        /* ignore a locked store */
      }
      const state = usePiece.getState();
      if (!state.stremio?.authKey) {
        try {
          const saved = JSON.parse(localStorage.getItem("pv:auth") || "null") as { email?: string; authKey?: string } | null;
          const authKey = saved?.authKey || "";
          if (authKey.length >= 8 && authKey.length <= 2000 && !/\s/.test(authKey)) {
            state.setStremio({ email: String(saved?.email || ""), authKey });
          }
        } catch {
          /* ignore a broken backup */
        }
      }
      usePiece.getState().dropFakeProgress();
      shellReadyOnce = true;
      setReady(true);
      if (usePiece.getState().profile?.pin) setUnlocked(false);
      try {
        setWho(sessionStorage.getItem("pv:who") || "");
      } catch {
        setWho("");
      }
      setWhoReady(true);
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
    if (!ready || profile?.name || profile?.edited || !stremio?.email) return;
    const name = stremio.email.split("@")[0] || "Stremio";
    usePiece.getState().setProfile({ ...(profile || { name }), name });
  }, [ready, profile, stremio?.email]);

  useEffect(() => {
    if (!ready || !stremio?.authKey || stremioSynced === stremio.authKey) return;
    stremioSynced = stremio.authKey;
    let cancel = false;
    void importStremioLibrary({ data: { authKey: stremio.authKey, email: stremio.email } })
      .then(async (pull) => {
        if (cancel) return;
        usePiece.getState().importStremio(pull, "sync");
        const found = pull.addons.find((addon) => addon.base.includes("xperience-app.com") || addon.manifestUrl.includes("xperience-app.com"));
        if (found && !usePiece.getState().xperience?.manifestUrl) {
          usePiece.getState().setXperience({ manifestUrl: found.manifestUrl });
        }
        let avatar = pull.avatar || "";
        if (found) {
          try {
            const info = await readManifest({ data: { url: found.manifestUrl } });
            if (info.logo) avatar = info.logo;
          } catch {
            /* keep the Stremio picture */
          }
        }
        if (cancel) return;
        const name = pull.name || usePiece.getState().profile?.name || stremio.email.split("@")[0] || "You";
        const current = usePiece.getState().profile;
        if (!current?.edited) {
          usePiece.getState().setProfile({ ...(current || { name }), name, avatar: avatar || current?.avatar });
        }
        if (!usePiece.getState().watchers.length) usePiece.getState().addWatcher(current?.edited ? current.name : name, avatar);
        else if (avatar && !current?.edited) {
          const first = usePiece.getState().watchers[0];
          if (first && !first.custom) usePiece.getState().paintWatcher(first.id, avatar);
        }
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [ready, stremio?.authKey, stremio?.email]);

  if (!ready) return <div className="min-h-screen bg-black" />;
  if (!setupDone) return <SetupWizard />;

  async function playMagnet(raw: string) {
    const text = raw.trim();
    if (!parseMagnet(text)) {
      setPasteNote("That is not a magnet link.");
      setMagnetOpen(true);
      return;
    }
    setPasteNote("Opening magnet…");
    const result = await resolveMagnet(text);
    if ("error" in result) {
      setPasteNote(result.error);
      setMagnetOpen(true);
      return;
    }
    try {
      sessionStorage.setItem(
        "pv:play",
        JSON.stringify({
          url: result.url,
          infoHash: result.hash,
          magnet: true,
          type: "movie",
          id: result.hash,
          name: result.name,
          resume: 0,
        }),
      );
    } catch {
      setPasteNote("That magnet could not be stored for the player.");
      return;
    }
    setMagnetOpen(false);
    setMagnetText("");
    setRailQuery("");
    setPasteNote("");
    void navigate({ to: "/watch/$type/$id", params: { type: "movie", id: result.hash } });
  }
  return (
    <div
      className="min-h-screen bg-bg text-fg"
      style={{ ["--poster-scale" as string]: String(posterScale) }}
      data-chrome={hideChrome ? (chromePeek ? "peek" : "hide") : "show"}
      onMouseLeave={() => setChromePeek(false)}
    >
      {hideChrome ? <div className="fixed inset-y-0 left-0 z-50 w-3" onMouseEnter={() => setChromePeek(true)} /> : null}
      <BootIntro disabled={watching} />
      <aside className={`pv-chrome fixed top-3 bottom-3 left-3 z-40 hidden w-14 flex-col items-center gap-1 rounded-3xl border border-white/10 bg-black/45 py-3 backdrop-blur-xl md:flex ${watching ? "!hidden" : ""}`}>
        <Link to="/discover" aria-label="Piece View" className="mb-2 grid h-10 w-10 place-items-center">
          <img src="/app-icon.png" alt="" className="h-9 w-9 rounded-lg object-cover" />
        </Link>
        {rail.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            preload="render"
            aria-label={item.label}
            title={item.label}
            className={`grid h-10 w-10 place-items-center rounded-xl ${path === item.to || (item.to !== "/settings" && path.startsWith(item.to)) ? "bg-accent text-black" : "text-zinc-300"}`}
          >
            <item.icon size={18} strokeWidth={1.75} />
          </Link>
        ))}
        <button type="button" aria-label="Exit" onClick={() => void desktop()?.quit?.()} className="mt-auto grid h-10 w-10 place-items-center text-zinc-400">
          <Power size={18} />
        </button>
      </aside>
      <header className={`pv-chrome fixed inset-x-0 top-0 z-20 flex h-14 items-center gap-3 px-3 md:left-20 md:px-5 ${watching || path === "/search" ? "hidden" : ""} ${path === "/discover" ? "pointer-events-none border-transparent bg-transparent" : "border-b border-white/5 bg-bg/80 backdrop-blur"}`}>
        <Link to="/discover" aria-label="Piece View" className="grid h-9 w-9 shrink-0 place-items-center md:hidden">
          <img src="/app-icon.png" alt="" className="h-8 w-8 rounded-lg object-cover" />
        </Link>
        {path === "/search" || path === "/discover" ? null : (
        <form
          className="flex min-w-0 flex-1 items-center md:max-w-xl"
          onSubmit={(event) => {
            event.preventDefault();
            const next = railQuery.trim();
            if (!next) {
              void navigate({ to: "/search" });
              return;
            }
            if (parseMagnet(next)) {
              void playMagnet(next);
              return;
            }
            const link = addonLink(next);
            if (link) {
              setPasteNote("Adding addon…");
              void readManifest({ data: { url: link } })
                .then((info) => {
                  usePiece.getState().addAddon(info);
                  if (info.base.includes("xperience-app.com") || info.manifestUrl.includes("xperience-app.com")) {
                    usePiece.getState().setXperience({ manifestUrl: info.manifestUrl });
                  }
                  setRailQuery("");
                  setPasteNote(`${info.name} added.`);
                  void navigate({ to: "/discover" });
                })
                .catch((err: unknown) => setPasteNote(err instanceof Error ? err.message : "That link did not install."));
              return;
            }
            sessionStorage.setItem("pv:q", next);
            void navigate({ to: "/search" });
          }}
        >
          <label className="flex h-9 w-full items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3">
            <Search size={14} className="shrink-0 text-zinc-400" />
            <input
              value={railQuery}
              onChange={(event) => setRailQuery(event.target.value)}
              onPaste={(event) => {
                const text = event.clipboardData.getData("text");
                if (!parseMagnet(text)) return;
                event.preventDefault();
                void playMagnet(text);
              }}
              placeholder="Search or paste link"
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-500"
            />
          </label>
        </form>
        )}
        <button
          type="button"
          aria-label="Play a magnet link"
          title="Play a magnet link"
          onClick={() => setMagnetOpen((open) => !open)}
          className="pointer-events-auto grid h-8 w-8 shrink-0 place-items-center rounded-full text-zinc-200 hover:bg-white/10"
        >
          <Magnet size={16} />
        </button>
        <button
          type="button"
          aria-label="Edit profile"
          onClick={() => {
            const current = activeWatcher || profile;
            setDraftName(current?.name || "");
            setDraftPic(current?.avatar || "");
            setProfileOpen(true);
          }}
          className={`pointer-events-auto ml-auto grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-white/15 text-xs text-white ${path === "/discover" ? "" : "ml-0"}`}
        >
          <Avatar profile={activeWatcher || profile} />
        </button>
        <button type="button" aria-label="Exit" onClick={() => void desktop()?.quit?.()} className="hidden h-8 w-8 shrink-0 place-items-center text-zinc-400 md:grid">
          <Power size={16} />
        </button>
      </header>
      {magnetOpen && !watching ? (
        <form
          className="pointer-events-auto fixed top-16 right-3 z-50 w-[min(28rem,calc(100vw-1.5rem))] rounded-2xl border border-white/15 bg-black p-3 text-white shadow-2xl"
          onSubmit={(event) => {
            event.preventDefault();
            void playMagnet(magnetText);
          }}
        >
          <p className="text-sm font-semibold">Play a magnet</p>
          <p className="mt-1 text-xs text-zinc-400">Paste a magnet link. It opens in the player.</p>
          <input
            value={magnetText}
            autoFocus
            onChange={(event) => setMagnetText(event.target.value)}
            onPaste={(event) => {
              const text = event.clipboardData.getData("text");
              if (!parseMagnet(text)) return;
              event.preventDefault();
              setMagnetText(text);
              void playMagnet(text);
            }}
            placeholder="magnet:?xt=urn:btih:..."
            className="mt-3 h-10 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-sm outline-none"
          />
          <button type="submit" className="mt-3 h-9 rounded-full bg-white px-4 text-sm font-semibold text-black">Play</button>
        </form>
      ) : null}
      {pasteNote && !watching ? <p className="fixed bottom-40 left-3 z-40 max-w-xs rounded-lg bg-black/90 px-3 py-2 text-xs text-white md:bottom-24 md:left-6">{pasteNote}</p> : null}

      <div className={watching ? "" : path === "/search" || path === "/discover" ? "md:pl-20" : "pt-14 md:pl-20"}>{children}</div>
      {update ? (
        <div className="fixed bottom-24 left-3 z-40 flex max-w-sm items-center gap-3 rounded-2xl border border-white/20 bg-black px-5 py-3 text-sm text-white shadow-2xl md:bottom-6 md:left-6">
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
      {profileOpen ? (
        <ProfileEditor
          name={draftName}
          picture={draftPic}
          onName={setDraftName}
          onPicture={setDraftPic}
          onClose={() => setProfileOpen(false)}
          onSave={() => {
            const next = draftName.trim().slice(0, 24);
            if (!next) return;
            const avatar = draftPic || undefined;
            const current = usePiece.getState().profile;
            usePiece.getState().setProfile({ ...(current || { name: next }), name: next, avatar: avatar || current?.avatar, edited: true });
            const active = usePiece.getState().watchers.find((row) => row.id === usePiece.getState().watcherId) || usePiece.getState().watchers[0];
            if (active) {
              usePiece.setState((state) => ({
                watchers: state.watchers.map((row) => (row.id === active.id ? { ...row, name: next, avatar: avatar || row.avatar, custom: true } : row)),
              }));
            } else usePiece.getState().addWatcher(next, avatar);
            setPasteNote("Name and picture saved.");
            setProfileOpen(false);
          }}
        />
      ) : null}
      {whoReady && !watching && watchers.length && who !== watcherId ? (
        <WhoIsWatching
          onPick={(id) => {
            usePiece.getState().setWatcher(id);
            try {
              sessionStorage.setItem("pv:who", id);
            } catch {
              /* private mode */
            }
            setWho(id);
          }}
        />
      ) : null}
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

function WhoIsWatching({ onPick }: { onPick: (id: string) => void }) {
  const watchers = usePiece((s) => s.watchers);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState("");
  const [name, setName] = useState("");
  const [picture, setPicture] = useState("");

  function readPicture(file: File | undefined) {
    if (!file) return;
    void shrinkPhoto(file).then(setPicture).catch(() => setPicture(""));
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black px-6 text-white">
      <div className="w-full max-w-3xl">
        <h1 className="text-center text-[2.6rem] font-medium tracking-tight">Who's watching?</h1>
        <div className="mt-10 flex flex-wrap items-start justify-center gap-8">
          {watchers.map((row) => (
            <div key={row.id} className="w-28 text-center">
              <button type="button" onClick={() => onPick(row.id)} className="group w-full">
                <span className="mx-auto grid h-28 w-28 overflow-hidden rounded-md bg-[#1c1c1c] text-4xl font-medium outline outline-transparent group-hover:outline-white">
                  {row.avatar ? <img src={row.avatar} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : row.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="mt-3 block truncate text-sm text-zinc-400 group-hover:text-white">{row.name}</span>
              </button>
              <button
                type="button"
                className="mt-1 text-[11px] text-zinc-500 hover:text-white"
                onClick={() => {
                  setEditing(row.id);
                  setName(row.name);
                  setPicture(row.avatar || "");
                  setAdding(false);
                }}
              >
                Edit
              </button>
            </div>
          ))}
          {watchers.length < 5 ? (
            <button type="button" onClick={() => { setAdding((open) => !open); setEditing(""); }} className="w-28 text-center">
              <span className="mx-auto grid h-28 w-28 place-items-center rounded-md border border-dashed border-white/25 text-4xl text-zinc-400">+</span>
              <span className="mt-3 block text-sm text-zinc-400">Add profile</span>
            </button>
          ) : null}
        </div>
        {adding ? (
          <form
            className="mx-auto mt-8 flex max-w-sm gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const next = name.trim();
              if (!next) return;
              usePiece.getState().addWatcher(next, picture || undefined);
              const added = usePiece.getState().watchers.at(-1);
              if (added) usePiece.setState((state) => ({ watchers: state.watchers.map((row) => (row.id === added.id ? { ...row, custom: true } : row)) }));
              setName("");
              setAdding(false);
            }}
          >
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" className="h-11 min-w-0 flex-1 rounded-md bg-[#1c1c1c] px-3 text-sm outline-none" />
            <label className="grid h-11 place-items-center rounded-md bg-[#1c1c1c] px-2 text-[11px] text-zinc-300">
              Photo
              <input type="file" accept="image/*" className="hidden" onChange={(event) => readPicture(event.target.files?.[0])} />
            </label>
            <button className="h-11 rounded-md bg-white px-4 text-sm font-semibold text-black">Add</button>
          </form>
        ) : null}
        {editing ? (
          <form
            className="mx-auto mt-8 max-w-sm"
            onSubmit={(event) => {
              event.preventDefault();
              const next = name.trim();
              if (!next) return;
              usePiece.setState((state) => ({
                watchers: state.watchers.map((row) => (row.id === editing ? { ...row, name: next, avatar: picture || row.avatar, custom: true } : row)),
                profile: state.profile
                  ? { ...state.profile, name: next, avatar: picture || state.profile.avatar, edited: true }
                  : { name: next, avatar: picture || undefined, edited: true },
              }));
              setEditing("");
            }}
          >
            <p className="text-sm text-zinc-300">Edit this profile. The picture stays on this device.</p>
            <div className="mt-3 flex items-center gap-3">
              <span className="grid h-14 w-14 overflow-hidden rounded-md bg-[#1c1c1c] text-lg">
                {picture ? <img src={picture} alt="" className="h-full w-full object-cover" /> : name.slice(0, 1).toUpperCase()}
              </span>
              <label className="text-xs text-zinc-400">
                Picture
                <input type="file" accept="image/*" className="mt-1 block text-xs" onChange={(event) => readPicture(event.target.files?.[0])} />
              </label>
            </div>
            <input value={name} onChange={(event) => setName(event.target.value)} className="mt-3 h-11 w-full rounded-md bg-[#1c1c1c] px-3 text-sm outline-none" />
            <div className="mt-3 flex gap-2">
              <button className="h-11 flex-1 rounded-md bg-white text-sm font-semibold text-black">Save</button>
              <button type="button" className="h-11 flex-1 rounded-md text-sm text-zinc-300" onClick={() => { usePiece.getState().removeWatcher(editing); setEditing(""); }}>Remove</button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}

function ProfileEditor({
  name,
  picture,
  onName,
  onPicture,
  onSave,
  onClose,
}: {
  name: string;
  picture: string;
  onName: (value: string) => void;
  onPicture: (value: string) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  function readPicture(file: File | undefined) {
    if (!file) return;
    void shrinkPhoto(file).then(onPicture).catch(() => undefined);
  }
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/80 px-4">
      <form
        className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#141414] p-5 text-white"
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
      >
        <h2 className="text-lg font-semibold">Edit profile</h2>
        <p className="mt-1 text-sm text-zinc-400">Change the name and the picture. This stays on this device.</p>
        <div className="mt-4 flex items-center gap-3">
          <span className="grid h-16 w-16 overflow-hidden rounded-full bg-white/10 text-xl">
            {picture ? <img src={picture} alt="" className="h-full w-full object-cover" /> : (name || "P").slice(0, 1).toUpperCase()}
          </span>
          <label className="cursor-pointer rounded-full bg-white px-3 py-2 text-sm font-semibold text-black">
            Change picture
            <input type="file" accept="image/*" className="hidden" onChange={(event) => readPicture(event.target.files?.[0])} />
          </label>
        </div>
        <label className="mt-4 block text-sm text-zinc-300">
          Name
          <input value={name} onChange={(event) => onName(event.target.value)} className="mt-2 h-11 w-full rounded-xl bg-black px-3 text-white outline-none" />
        </label>
        <div className="mt-4 flex gap-2">
          <button className="h-11 flex-1 rounded-full bg-white text-sm font-semibold text-black">Save</button>
          <button type="button" onClick={onClose} className="h-11 flex-1 rounded-full text-sm text-zinc-300">Cancel</button>
        </div>
        <Link to="/settings/profile" className="mt-3 block text-center text-xs text-zinc-500">More profile settings</Link>
      </form>
    </div>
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
      className={`grid h-11 w-11 place-items-center rounded-full ${active ? "bg-accent text-black" : "text-fg"}`}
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
  const [stremioBusy, setStremioBusy] = useState(false);
  const [tokenPaste, setTokenPaste] = useState("");
  const [phone, setPhone] = useState(false);
  const inApp = Boolean(desktop()?.anilistOAuth);
  useEffect(() => setPhone(Boolean(nativeAnilist())), []);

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
    if (!email.trim() || !password) {
      setNote("Enter the Stremio email and password.");
      return;
    }
    setStremioBusy(true);
    setNote("");
    try {
      const session = await stremioLogin({ data: { email: email.trim(), password } });
      const name = (session.email.split("@")[0] || "Stremio").slice(0, 40);
      const prev = usePiece.getState().profile;
      setStremio({ email: session.email, authKey: session.authKey });
      setProfile({ ...(prev || { name }), name: prev?.name || name });
      setPassword("");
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
          Sign in again with your Stremio email and password. That refreshes the addons from the account so old copies do not stack on top of the new ones.
        </p>
        <form onSubmit={(event) => void connectStremio(event)} className="mt-6">
          <p className="text-sm font-semibold">Stremio</p>
          <p className="mt-1 text-sm text-zinc-400">The password is not saved. This device keeps the account key so you stay signed in.</p>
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
          <button disabled={stremioBusy} className="mt-3 h-11 w-full rounded-xl bg-[#a050f8] text-sm font-semibold text-white disabled:opacity-60">
            {stremioBusy ? "Connecting…" : "Sign in"}
          </button>
        </form>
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