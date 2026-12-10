import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { desktop } from "@/lib/desktop";
import { exploreAddons, readManifest, resolveDirectoryAddon, type DirectoryCard } from "@/lib/media.functions";
import { installSeanimeExtension, seanimeExtensions, type SeanimeExtension } from "@/lib/seanime";
import { usePiece } from "@/lib/store";

function healthWord(status?: string) {
  if (status === "ok") return "OK";
  if (status === "slow") return "Slow";
  if (status === "down") return "Down";
  return "";
}

function configureFromManifest(manifestUrl: string) {
  try {
    const url = new URL("configure", manifestUrl);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

export const Route = createFileRoute("/settings/addons")({
  component: AddonsPage,
});

function AddonsPage() {
  const addons = usePiece((s) => s.addons);
  const addAddon = usePiece((s) => s.addAddon);
  const removeAddon = usePiece((s) => s.removeAddon);
  const addonHealth = usePiece((s) => s.addonHealth);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"explore" | "mine">("explore");
  const [cards, setCards] = useState<DirectoryCard[]>([]);
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("popular");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const lastAddon = usePiece((s) => s.lastAddon);
  const seanime = usePiece((s) => s.seanime);
  const setSeanime = usePiece((s) => s.setSeanime);
  const [host, setHost] = useState(seanime?.url || "http://127.0.0.1:43211");
  const [token, setToken] = useState(seanime?.token || "");
  const [manifest, setManifest] = useState("");
  const [extensions, setExtensions] = useState<SeanimeExtension[]>([]);
  const inApp = Boolean(desktop());

  useEffect(() => {
    if (tab !== "explore") return;
    let cancel = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void exploreAddons({ data: { category, sort, page, q: query } })
        .then((rows) => {
          if (!cancel) setCards(rows);
        })
        .catch(() => {
          if (!cancel) setCards([]);
        })
        .finally(() => {
          if (!cancel) setLoading(false);
        });
    }, query ? 250 : 0);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [tab, category, sort, page, query]);

  function openLink(url: string) {
    if (!url.startsWith("https://")) return;
    const bridge = desktop();
    if (bridge?.openExternal) void bridge.openExternal(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  }

  async function configureSlug(slug: string) {
    try {
      const resolved = await resolveDirectoryAddon({ data: { slug } });
      if (!resolved.configureUrl) {
        setNote("That addon installs as-is. There is no configure page.");
        return;
      }
      openLink(resolved.configureUrl);
      setNote("Configure it in the browser, then paste the finished manifest under Installed.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not open configure.");
    }
  }

  async function installSlug(slug: string) {
    setBusy(true);
    setNote("");
    try {
      const resolved = await resolveDirectoryAddon({ data: { slug } });
      const next = await readManifest({ data: { url: resolved.manifestUrl } });
      addAddon({ ...next, configure: resolved.configureUrl || undefined });
      setNote(resolved.configureUrl ? `${next.name} is installed. Configure it if you use a debrid account.` : `${next.name} is installed. Home can use it now.`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not install that addon.");
    } finally {
      setBusy(false);
    }
  }

  function configureInstalled(addon: { configure?: string; manifestUrl: string }) {
    const href = addon.configure?.startsWith("https://") ? addon.configure : configureFromManifest(addon.manifestUrl);
    if (!href) {
      setNote("That addon has no configure page.");
      return;
    }
    openLink(href);
  }

  async function install() {
    const raw = url.trim();
    if (!raw) {
      setNote("Paste a manifest link first.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const next = await readManifest({ data: { url: raw } });
      addAddon(next);
      if (next.base.includes("xperience-app.com") || next.manifestUrl.includes("xperience-app.com")) {
        usePiece.getState().setXperience({ manifestUrl: next.manifestUrl });
      }
      setUrl("");
      setNote(`${next.name} is installed. Home can use it now.`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not install that addon.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <main className="mx-auto max-w-3xl px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Addons</h1>
        <div className="mt-4 flex gap-2">
          {([["explore", "Explore"], ["mine", "Installed"]] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTab(id)} className={`h-9 rounded-full px-4 text-sm ${tab === id ? "bg-white text-black" : "bg-white/10 text-white"}`}>
              {label}
            </button>
          ))}
        </div>
        {tab === "explore" ? (
          <section className="mt-5">
            <p className="text-sm text-muted">From stremio-addons.net. Install adds it here. Configure opens the addon page when it needs a key or a provider list. Paste a finished manifest under Installed.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                ["", "All"],
                ["anime", "Anime"],
                ["subtitles", "Subtitles"],
                ["live tv", "Live TV"],
                ["torrents", "Torrents"],
                ["debrid support", "Debrid"],
                ["metadata", "Metadata"],
              ].map(([id, label]) => (
                <button key={label} type="button" onClick={() => { setCategory(id); setPage(1); }} className={`h-8 rounded-full px-3 text-xs ${category === id ? "bg-white text-black" : "bg-white/10 text-zinc-300"}`}>
                  {label}
                </button>
              ))}
              <select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }} className="h-8 rounded-full border border-white/15 bg-black px-3 text-xs text-white">
                <option value="popular">Popular</option>
                <option value="new">New</option>
                <option value="updatedAt">Updated</option>
              </select>
            </div>
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search the directory" className="mt-3 h-11 w-full rounded-xl border border-white/10 bg-black px-3 text-sm outline-none" />
            <ul className="mt-4 grid gap-3">
              {cards.map((card) => {
                const installed = addons.some((addon) => addon.name.toLowerCase() === card.name.toLowerCase());
                return (
                  <li key={card.slug} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#161616] p-3">
                    <span className="grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-black">
                      {card.logo ? <img src={card.logo} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" /> : <span className="text-[10px] text-zinc-500">Addon</span>}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold text-white">{card.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-zinc-400">{card.description}</p>
                      <p className="mt-1 text-[11px] text-zinc-500">{[card.stars ? `${card.stars} stars` : "", card.version ? `v${card.version}` : "", installed ? "Installed" : ""].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div className="flex shrink-0 flex-col gap-2">
                      <button type="button" disabled={busy || installed} onClick={() => void installSlug(card.slug)} className="h-8 rounded-full bg-white px-3 text-xs font-semibold text-black disabled:opacity-60">{installed ? "Installed" : "Install"}</button>
                      <button type="button" onClick={() => void configureSlug(card.slug)} className="h-8 rounded-full bg-white/10 px-3 text-xs text-white">Configure</button>
                    </div>
                  </li>
                );
              })}
              {!cards.length ? <li className="text-sm text-zinc-500">{loading ? "Loading the directory…" : query ? "No match in these pages. Try a category, or paste the manifest under Installed." : "Nothing in this list yet."}</li> : null}
            </ul>
            {!query ? (
              <div className="mt-3 flex items-center gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="h-8 rounded-full bg-white/10 px-3 text-xs text-white disabled:opacity-40">Previous</button>
                <span className="text-xs text-zinc-500">Page {page}</span>
                <button type="button" disabled={page >= 20} onClick={() => setPage((value) => Math.min(20, value + 1))} className="h-8 rounded-full bg-white/10 px-3 text-xs text-white disabled:opacity-40">Next</button>
              </div>
            ) : null}
          </section>
        ) : null}
        {note ? <p className="mt-3 text-sm text-white">{note}</p> : null}
        {tab === "mine" ? (
        <>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Paste a Stremio manifest or an Xperience install link. Xperience is an addon, not a second login. Playback still uses whatever streams your addons return.
        </p>
        <label className="mt-5 block text-sm text-muted">
          Manifest URL
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void install();
            }}
            placeholder="https://…/manifest.json"
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-sm text-fg outline-none"
          />
        </label>
        <button
          disabled={busy}
          onClick={() => void install()}
          className="mt-4 h-12 w-full rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg disabled:opacity-60"
        >
          {busy ? "Installing…" : "Install"}
        </button>
        <ul className="mt-6 grid gap-3">
          {addons.length ? (
            [...addons].sort((a, b) => Number(b.name === lastAddon) - Number(a.name === lastAddon)).map((addon) => (
              <li key={addon.manifestUrl} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#161616] p-3">
                <span className="grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-black">
                  {addon.logo ? <img src={addon.logo} alt="" referrerPolicy="no-referrer" className="h-full w-full object-contain" /> : <span className="px-1 text-center text-[10px] text-zinc-500">{addon.name.slice(0, 12)}</span>}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-white">{addon.name}{addon.name === lastAddon ? " · last played" : ""}</p>
                  <p className="truncate text-xs text-zinc-500">
                    {addon.manifestUrl}
                    {addonHealth[addon.name] ? ` · ${healthWord(addonHealth[addon.name]?.status)} ${Math.round((addonHealth[addon.name]?.ms || 0) / 100) / 10}s` : ""}
                  </p>
                  {addon.resources.length ? (
                    <p className="mt-1 flex flex-wrap gap-1">
                      {addon.resources.slice(0, 4).map((resource) => (
                        <span key={resource} className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-zinc-400">{resource}</span>
                      ))}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-col gap-2">
                  <button type="button" onClick={() => configureInstalled(addon)} className="h-8 rounded-full bg-white/10 px-3 text-xs text-white">Configure</button>
                  <button type="button" onClick={() => removeAddon(addon.manifestUrl)} className="h-8 rounded-full px-3 text-xs text-zinc-400">Remove</button>
                </div>
              </li>
            ))
          ) : (
            <li className="px-1 py-4 text-sm text-muted">No stream addons yet. Explore has the directory.</li>
          )}
        </ul>

        <h2 className="mt-10 text-lg font-semibold text-fg">Seanime extensions</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Paste the same manifest link you would paste into Seanime. Piece View sends it to the Seanime server on this
          computer and can play what that server returns. It does not run the extension code itself.
        </p>
        {inApp ? null : (
          <p className="mt-3 text-sm text-muted">This works in the Windows app. The website cannot reach Seanime on your computer.</p>
        )}
        <label className="mt-4 block text-sm text-muted">
          Seanime address
          <input
            value={host}
            onChange={(e) => setHost(e.target.value)}
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-sm text-fg outline-none"
          />
        </label>
        <label className="mt-4 block text-sm text-muted">
          Server password, if you set one
          <input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            type="password"
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-sm text-fg outline-none"
          />
        </label>
        <button
          type="button"
          className="mt-4 h-11 w-full rounded-full border border-line text-sm text-fg"
          onClick={() => {
            setSeanime({ url: host.trim(), token: token.trim() });
            void seanimeExtensions(host.trim(), token.trim())
              .then((rows) => {
                setExtensions(rows);
                setNote(rows.length ? `Connected. ${rows.length} extensions on Seanime.` : "Connected. No extensions yet.");
              })
              .catch((err) => setNote(err instanceof Error ? err.message : "Could not reach Seanime."));
          }}
        >
          Connect
        </button>
        <label className="mt-4 block text-sm text-muted">
          Seanime manifest URL
          <input
            value={manifest}
            onChange={(e) => setManifest(e.target.value)}
            placeholder="https://…/manifest.json"
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-sm text-fg outline-none"
          />
        </label>
        <button
          type="button"
          disabled={busy}
          className="mt-4 h-12 w-full rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg disabled:opacity-60"
          onClick={() => {
            setBusy(true);
            const saved = { url: host.trim(), token: token.trim() };
            setSeanime(saved);
            void installSeanimeExtension(saved.url, saved.token, manifest.trim())
              .then((rows) => {
                setExtensions(rows);
                setManifest("");
                setNote("Extension sent to Seanime.");
              })
              .catch((err) => setNote(err instanceof Error ? err.message : "Could not install that extension."))
              .finally(() => setBusy(false));
          }}
        >
          Add Seanime extension
        </button>
        <ul className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
          {extensions.length ? (
            extensions.map((item) => (
              <li key={item.id} className="border-t border-line px-4 py-3 first:border-t-0">
                <p className="text-sm text-fg">{item.name}</p>
                <p className="truncate text-xs text-faint">{item.version || item.id}</p>
              </li>
            ))
          ) : (
            <li className="px-4 py-4 text-sm text-muted">No Seanime extensions listed yet.</li>
          )}
        </ul>
        </>
        ) : null}
      </main>
    </Shell>
  );
}
