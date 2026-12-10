import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/settings/playback")({
  component: PlaybackPage,
});

function PlaybackPage() {
  const subLangs = usePiece((s) => s.subLangs);
  const setSubLangs = usePiece((s) => s.setSubLangs);
  const preferSdh = usePiece((s) => s.preferSdh);
  const setPreferSdh = usePiece((s) => s.setPreferSdh);
  const addonTimeout = usePiece((s) => s.addonTimeout);
  const setAddonTimeout = usePiece((s) => s.setAddonTimeout);
  const prefetch = usePiece((s) => s.prefetch);
  const setPrefetch = usePiece((s) => s.setPrefetch);
  const translateKey = usePiece((s) => s.translateKey);
  const setTranslateKey = usePiece((s) => s.setTranslateKey);
  const autoNext = usePiece((s) => s.autoNext);
  const setAutoNext = usePiece((s) => s.setAutoNext);
  const nextDelay = usePiece((s) => s.nextDelay);
  const setNextDelay = usePiece((s) => s.setNextDelay);
  const skipSeconds = usePiece((s) => s.skipSeconds);
  const setSkipSeconds = usePiece((s) => s.setSkipSeconds);
  const autoFullscreen = usePiece((s) => s.autoFullscreen);
  const setAutoFullscreen = usePiece((s) => s.setAutoFullscreen);
  const closeToTray = usePiece((s) => s.closeToTray);
  const setCloseToTray = usePiece((s) => s.setCloseToTray);
  const openAtLogin = usePiece((s) => s.openAtLogin);
  const setOpenAtLogin = usePiece((s) => s.setOpenAtLogin);
  const langs = [
    ["en", "English"],
    ["es", "Español"],
    ["pt", "Português"],
    ["fr", "Français"],
    ["de", "Deutsch"],
    ["it", "Italiano"],
    ["nl", "Nederlands"],
    ["ja", "日本語"],
    ["ko", "한국어"],
    ["zh", "中文"],
    ["ar", "العربية"],
    ["hi", "हिन्दी"],
    ["tr", "Türkçe"],
    ["pl", "Polski"],
    ["ru", "Русский"],
  ];
  function setSlot(index: 0 | 1 | 2, value: string) {
    const next: [string, string, string] = [...subLangs];
    next[index] = value;
    setSubLangs(next);
  }
  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-fg">Playback</h1>
        {(["First", "Second", "Third"] as const).map((label, index) => (
          <label key={label} className="mt-4 block text-sm text-muted">
            {label} subtitle language
            <select
              value={subLangs[index]}
              onChange={(e) => setSlot(index as 0 | 1 | 2, e.target.value)}
              className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg"
            >
              {langs.map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Prefer SDH when it is offered
          <input type="checkbox" checked={preferSdh} onChange={(e) => setPreferSdh(e.target.checked)} />
        </label>
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Next episode when one ends
          <input type="checkbox" checked={autoNext} onChange={(e) => setAutoNext(e.target.checked)} />
        </label>
        <label className="mt-4 block text-sm text-muted">
          Wait {nextDelay}s before the next episode
          <input className="mt-2 w-full" type="range" min={0} max={30} step={5} value={nextDelay} onChange={(e) => setNextDelay(Number(e.target.value))} />
        </label>
        <label className="mt-4 block text-sm text-muted">
          Skip buttons and arrow keys: {skipSeconds}s
          <input className="mt-2 w-full" type="range" min={5} max={30} step={5} value={skipSeconds === 5 || skipSeconds === 15 ? skipSeconds : skipSeconds} onChange={(e) => setSkipSeconds(Number(e.target.value))} />
        </label>
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Full screen when playback starts
          <input type="checkbox" checked={autoFullscreen} onChange={(e) => setAutoFullscreen(e.target.checked)} />
        </label>
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Close the Windows app to the tray
          <input type="checkbox" checked={closeToTray} onChange={(e) => setCloseToTray(e.target.checked)} />
        </label>
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Open Piece View when Windows starts
          <input type="checkbox" checked={openAtLogin} onChange={(e) => setOpenAtLogin(e.target.checked)} />
        </label>
        <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
          Find sources before Play
          <input type="checkbox" checked={prefetch} onChange={(e) => setPrefetch(e.target.checked)} />
        </label>
        <label className="mt-4 block text-sm text-muted">
          Addon timeout {addonTimeout}s
          <input className="mt-2 w-full" type="range" min={8} max={30} value={addonTimeout} onChange={(e) => setAddonTimeout(Number(e.target.value))} />
        </label>
        <label className="mt-4 block text-sm text-muted">
          Translation key
          <input
            type="password"
            value={translateKey}
            autoComplete="off"
            onChange={(e) => setTranslateKey(e.target.value)}
            placeholder="xai-… or sk-…"
            className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none"
          />
        </label>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Translate uses this key on the English subtitle. An xai- key talks to xAI. An sk- key talks to OpenAI. It stays on this device.
        </p>
        <Quality />
        <House />
        <Keys />
      </main>
    </Shell>
  );
}

function Quality() {
  const extra = usePiece((s) => s.extra);
  const setExtra = usePiece((s) => s.setExtra);
  return (
    <div className="mt-6">
      <h2 className="text-lg font-semibold text-fg">Picture and sound</h2>
      <label className="mt-3 block text-sm text-muted">
        When an addon offers more than one file
        <select value={extra.preferQuality} onChange={(event) => setExtra({ preferQuality: event.target.value as typeof extra.preferQuality })} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg">
          <option value="auto">Automatic</option>
          <option value="2160">Prefer 4K</option>
          <option value="1080">Prefer 1080p</option>
          <option value="small">Prefer a smaller file</option>
        </select>
      </label>
      <label className="mt-4 block text-sm text-muted">
        Color
        <select value={extra.visual} onChange={(event) => setExtra({ visual: event.target.value as typeof extra.visual })} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg">
          <option value="original">Original</option>
          <option value="vivid">Vivid</option>
          <option value="cinema">Cinema</option>
        </select>
      </label>
      <label className="mt-4 block text-sm text-muted">
        Eye filter
        <select value={extra.eye} onChange={(event) => setExtra({ eye: event.target.value as typeof extra.eye })} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg">
          <option value="off">Off</option>
          <option value="dim">Dim</option>
          <option value="bw">Black and white</option>
          <option value="grain">Grain</option>
        </select>
      </label>
      <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
        Clock on the picture
        <input type="checkbox" checked={extra.clockOn} onChange={(event) => setExtra({ clockOn: event.target.checked })} />
      </label>
      <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
        Private viewing. Do not save progress
        <input type="checkbox" checked={extra.privateView} onChange={(event) => setExtra({ privateView: event.target.checked })} />
      </label>
      <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
        Keep the Windows window on top
        <input type="checkbox" checked={extra.alwaysOnTop} onChange={(event) => setExtra({ alwaysOnTop: event.target.checked })} />
      </label>
    </div>
  );
}

function House() {
  const extra = usePiece((s) => s.extra);
  const setExtra = usePiece((s) => s.setExtra);
  const fields: { key: "mpvPath" | "castHost" | "clearkey" | "newznabUrl" | "newznabKey" | "sabUrl" | "sabKey" | "nzbUrl" | "nzbUser" | "nzbPass"; label: string; placeholder: string }[] = [
    { key: "mpvPath", label: "MPV program", placeholder: "Leave empty to search Program Files" },
    { key: "castHost", label: "Chromecast address", placeholder: "192.168.1.40" },
    { key: "clearkey", label: "ClearKey", placeholder: "kid:key as hex, or a JSON license" },
    { key: "newznabUrl", label: "Newznab or Prowlarr address", placeholder: "https://indexer.example/api" },
    { key: "newznabKey", label: "Newznab key", placeholder: "API key" },
    { key: "sabUrl", label: "SABnzbd address", placeholder: "http://127.0.0.1:8080" },
    { key: "sabKey", label: "SABnzbd key", placeholder: "API key" },
    { key: "nzbUrl", label: "NZBGet address", placeholder: "http://127.0.0.1:6789" },
    { key: "nzbUser", label: "NZBGet user", placeholder: "nzbget" },
    { key: "nzbPass", label: "NZBGet password", placeholder: "tegbzn6789" },
  ];
  return (
    <div className="mt-6">
      <h2 className="text-lg font-semibold text-fg">Picture services</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        The browser player cannot pass TrueHD or DTS through, and it cannot run SVP. Those open in MPV on the Windows app. If SVP 4 is installed, Piece View uses SVP’s own MPV. Dolby Vision plays its HDR base here, and the full layer in MPV. Piece View does not download MPV, SVP, or a Chromecast app.
      </p>
      <label className="mt-4 block text-sm text-muted">
        Motion
        <select value={extra.motion} onChange={(event) => setExtra({ motion: event.target.value as typeof extra.motion })} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg">
          <option value="off">Off in MPV</option>
          <option value="mpv">MPV smooth motion</option>
          <option value="svp">SVP, if it is installed</option>
        </select>
      </label>
      <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
        TrueHD and DTS passthrough in MPV
        <input type="checkbox" checked={extra.passthrough} onChange={(event) => setExtra({ passthrough: event.target.checked })} />
      </label>
      <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
        Prefer Dolby Vision when an addon offers it
        <input type="checkbox" checked={extra.preferDv} onChange={(event) => setExtra({ preferDv: event.target.checked })} />
      </label>
      <label className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-fg">
        Prefer TrueHD, DTS, or Atmos
        <input type="checkbox" checked={extra.preferHdAudio} onChange={(event) => setExtra({ preferHdAudio: event.target.checked })} />
      </label>
      {fields.map((field) => (
        <label key={field.key} className="mt-4 block text-sm text-muted">
          {field.label}
          <input value={extra[field.key]} onChange={(event) => setExtra({ [field.key]: event.target.value })} placeholder={field.placeholder} autoComplete="off" className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none" />
        </label>
      ))}
      <p className="mt-2 text-sm leading-relaxed text-muted">Discord status needs the desktop app, Discord open, and your own application id below. Live TV recording is the Record button in the player.</p>
    </div>
  );
}

function Keys() {
  const extra = usePiece((s) => s.extra);
  const setExtra = usePiece((s) => s.setExtra);
  const fields: { key: "fanartKey" | "simklClient" | "simklToken" | "mdblistKey" | "discordAppId" | "wyzieKey" | "jellyfinUrl" | "jellyfinToken" | "plexUrl" | "plexToken"; label: string; placeholder: string }[] = [
    { key: "fanartKey", label: "Fanart.tv key", placeholder: "Clearer logos" },
    { key: "simklClient", label: "Simkl client id", placeholder: "From your Simkl app" },
    { key: "simklToken", label: "Simkl access token", placeholder: "Scrobbles what you finish" },
    { key: "mdblistKey", label: "MDBList key", placeholder: "Shows your lists on Home" },
    { key: "discordAppId", label: "Discord application id", placeholder: "Numbers only" },
    { key: "wyzieKey", label: "Wyzie subtitle key", placeholder: "Free key from sub.wyzie.io" },
    { key: "jellyfinUrl", label: "Jellyfin address", placeholder: "https://jellyfin.example" },
    { key: "jellyfinToken", label: "Jellyfin token", placeholder: "API key" },
    { key: "plexUrl", label: "Plex address", placeholder: "http://127.0.0.1:32400" },
    { key: "plexToken", label: "Plex token", placeholder: "X-Plex-Token" },
  ];
  return (
    <div className="mt-6">
      <h2 className="text-lg font-semibold text-fg">Your keys</h2>
      <p className="mt-1 text-sm text-muted">These stay on this device. Empty fields do nothing.</p>
      {fields.map((field) => (
        <label key={field.key} className="mt-4 block text-sm text-muted">
          {field.label}
          <input value={extra[field.key]} onChange={(event) => setExtra({ [field.key]: event.target.value })} placeholder={field.placeholder} autoComplete="off" className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none" />
        </label>
      ))}
    </div>
  );
}
