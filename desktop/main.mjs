import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, Tray } from "electron";
import http from "node:http";
import { spawn, execFile } from "node:child_process";
import { createWriteStream, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createConnection, createServer } from "node:net";
import tls from "node:tls";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const START_HTML = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html><head><meta charset="utf-8"><title>Piece View</title></head>
<body style="margin:0;background:#000;color:#f4f4f5;font-family:Segoe UI,sans-serif;display:grid;height:100vh;place-items:center">
<p>Starting Piece View…</p>
</body></html>`)}`;

let server;
let win;
let tray = null;
let closeToTray = false;
let pendingUpdate = null;

function newerVersion(latest, current) {
  const parts = (value) => String(value).replace(/^v/i, "").split(".").map((part) => Number.parseInt(part, 10) || 0);
  const next = parts(latest);
  const now = parts(current);
  for (let i = 0; i < 3; i += 1) {
    if ((next[i] || 0) !== (now[i] || 0)) return (next[i] || 0) > (now[i] || 0);
  }
  return false;
}

function pickAsset(assets) {
  const exes = (assets || []).filter((item) => String(item.name || "").toLowerCase().endsWith(".exe") && item.browser_download_url);
  const arm = process.arch === "arm64";
  return exes.find((item) => (arm ? /arm64/i.test(item.name) : !/arm64/i.test(item.name))) || exes.find((item) => !/arm64/i.test(item.name)) || exes[0] || null;
}

async function checkForUpdate() {
  if (!app.isPackaged) return null;
  if (pendingUpdate?.started) return { version: pendingUpdate.version, status: pendingUpdate.status || "downloading" };
  try {
    const response = await fetch("https://api.github.com/repos/xami666999-lgtm/piece-view/releases/latest", {
      headers: { accept: "application/vnd.github+json", "user-agent": "PieceView" },
    });
    if (!response.ok) {
      console.log("update check failed", response.status);
      return null;
    }
    const release = await response.json();
    const tag = String(release.tag_name || "");
    const current = app.getVersion();
    console.log("update check", current, "vs", tag);
    if (!newerVersion(tag, current)) return null;
    const asset = pickAsset(release.assets);
    if (!asset?.browser_download_url) return null;
    pendingUpdate = { version: tag.replace(/^v/i, ""), url: asset.browser_download_url, name: asset.name, status: "ready" };
    win?.webContents.send("update-available", { version: pendingUpdate.version, status: pendingUpdate.status });
    void autoInstall();
    return { version: pendingUpdate.version, status: pendingUpdate.status };
  } catch (err) {
    console.log("update check error", err);
    return null;
  }
}

async function autoInstall() {
  const update = pendingUpdate;
  if (!update?.url || update.started) return Boolean(update?.started);
  update.started = true;
  update.status = "downloading";
  try {
    win?.webContents.send("update-available", { version: update.version, status: "downloading" });
    const response = await fetch(update.url, { headers: { "user-agent": "PieceView" } });
    if (!response.ok || !response.body) {
      update.started = false;
      update.status = "ready";
      win?.webContents.send("update-available", { version: update.version, status: "ready" });
      return false;
    }
    const file = path.join(app.getPath("temp"), update.name || "PieceView-Setup.exe");
    await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
    update.status = "installing";
    win?.webContents.send("update-available", { version: update.version, status: "installing" });
    handoffInstall(file);
    return true;
  } catch (err) {
    update.started = false;
    update.status = "ready";
    win?.webContents.send("update-available", { version: update.version, status: "ready" });
    console.log("update install error", err);
    return false;
  }
}

function handoffInstall(file) {
  const bat = path.join(app.getPath("temp"), "piece-view-update.bat");
  const installed = path.join(process.env.LOCALAPPDATA || "", "Programs", "PieceView", "PieceView.exe");
  const relaunch = process.execPath;
  const content = [
    "@echo off",
    "timeout /t 3 /nobreak >nul",
    "taskkill /F /IM PieceView.exe >nul 2>&1",
    "timeout /t 2 /nobreak >nul",
    `start "" /wait "${file}" /S`,
    "timeout /t 3 /nobreak >nul",
    `if exist "${relaunch}" (start "" "${relaunch}") else if exist "${installed}" (start "" "${installed}")`,
  ].join("\r\n");
  writeFileSync(bat, content);
  const child = spawn("cmd.exe", ["/d", "/c", "start", "", "/min", bat], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();
  setTimeout(() => app.exit(0), 1500);
}

function localSeanimeOrigin(raw) {
  const url = new URL(String(raw || ""));
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Seanime address is not valid.");
  const host = url.hostname.toLowerCase();
  const privateHost =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    /^10\.\d+\.\d+\.\d+$/.test(host) ||
    /^192\.168\.\d+\.\d+$/.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(host);
  if (!privateHost) throw new Error("Seanime has to be on this computer or your home network.");
  return url.origin;
}

ipcMain.handle("quit-app", () => {
  app.quit();
});
ipcMain.handle("update-status", () => checkForUpdate());
ipcMain.handle("install-update", async () => {
  const update = pendingUpdate || (await checkForUpdate());
  if (!update?.url && !pendingUpdate?.url) return { ok: false, error: "No update is waiting." };
  const ok = await autoInstall();
  return ok ? { ok: true } : { ok: false, error: "The update could not be installed." };
});
ipcMain.handle("seanime", async (_event, request) => {
  const origin = localSeanimeOrigin(request?.url);
  const route = String(request?.path || "");
  if (!route.startsWith("/api/v1/extensions/") && !route.startsWith("/api/v1/onlinestream/") && route !== "/api/v1/status") {
    throw new Error("That Seanime request is not allowed.");
  }
  const headers = { accept: "application/json", "content-type": "application/json" };
  if (request?.token) headers["X-Seanime-Token"] = String(request.token);
  const response = await fetch(`${origin}${route}`, {
    method: request?.body === undefined ? "GET" : "POST",
    headers,
    body: request?.body === undefined ? undefined : JSON.stringify(request.body),
    signal: AbortSignal.timeout(20000),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    const message = json && typeof json === "object" && "error" in json ? String(json.error) : `Seanime answered ${response.status}`;
    throw new Error(message);
  }
  if (json && typeof json === "object" && "data" in json) return json.data;
  return json;
});


function tokenFromText(text) {
  const raw = String(text || "");
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const blob = `${raw}\n${decoded}`;
  const marked = blob.match(/access_token=([^&\s"'#<>]+)/i);
  if (marked) {
    try {
      return decodeURIComponent(marked[1]);
    } catch {
      return marked[1];
    }
  }
  if (!/oauth\/pin/i.test(blob)) return "";
  const jwt = blob.match(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/);
  return jwt ? jwt[0] : "";
}

ipcMain.handle("anilist-oauth", async () => {
  const clientId = "59459";
  const auth = new URL("https://anilist.co/api/v2/oauth/authorize");
  auth.searchParams.set("client_id", clientId);
  auth.searchParams.set("response_type", "token");
  auth.searchParams.set("redirect_uri", "https://anilist.co/api/v2/oauth/pin");
  const oauth = new BrowserWindow({
    width: 520,
    height: 760,
    title: "Sign in with AniList",
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  oauth.webContents.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  );
  return new Promise((resolve, reject) => {
    let done = false;
    let timer = null;
    const finish = (token, error) => {
      if (done) return;
      done = true;
      if (timer) clearInterval(timer);
      if (!oauth.isDestroyed()) oauth.close();
      if (error) reject(new Error(error));
      else resolve({ token });
    };
    const grab = (url) => {
      const token = tokenFromText(url);
      if (!token) return false;
      finish(token);
      return true;
    };
    const look = async () => {
      if (done || oauth.isDestroyed()) return;
      if (grab(oauth.webContents.getURL())) return;
      try {
        const href = await oauth.webContents.executeJavaScript("location.href", true);
        grab(String(href || ""));
      } catch {
        // page is still moving
      }
    };
    const catchToken = (event, url) => {
      if (grab(url)) event.preventDefault();
    };
    oauth.webContents.on("will-redirect", catchToken);
    oauth.webContents.on("will-navigate", catchToken);
    oauth.webContents.on("did-navigate", (_event, url) => {
      grab(url);
      void look();
    });
    oauth.webContents.on("did-navigate-in-page", (_event, url) => grab(url));
    oauth.webContents.on("did-fail-load", (_event, _code, _desc, url) => grab(url));
    oauth.webContents.on("did-finish-load", () => void look());
    timer = setInterval(() => void look(), 800);
    oauth.on("closed", () => {
      if (timer) clearInterval(timer);
      if (!done) reject(new Error("AniList window closed."));
    });
    void oauth.loadURL(auth.toString());
    setTimeout(() => finish(null, "AniList sign-in timed out."), 180000);
  });
});

ipcMain.handle("stremio-browser", async () => {
  throw new Error("Stremio connects with email and password inside Piece View.");
});

const XPERIENCE_PROFILE = "7cf7ba69-15c0-421a-a889-89410fe38a3c";

ipcMain.handle("xperience-signin", async () => {
  const oauth = new BrowserWindow({
    width: 980,
    height: 820,
    title: "Sign in with Xperience",
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  oauth.webContents.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  );
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (manifestUrl, error) => {
      if (done) return;
      done = true;
      try {
        if (oauth.webContents.debugger.isAttached()) oauth.webContents.debugger.detach();
      } catch {
        // already detached
      }
      if (!oauth.isDestroyed()) oauth.close();
      if (error) reject(new Error(error));
      else resolve({ manifestUrl });
    };
    const acceptKey = (key) => {
      const clean = String(key || "").trim();
      if (!/^[A-Za-z0-9._~-]{6,200}$/.test(clean)) return false;
      finish(`https://xperience-app.com/manifest/${XPERIENCE_PROFILE}/${encodeURIComponent(clean)}/manifest.json`);
      return true;
    };
    const acceptUrl = (url) => {
      const match = String(url || "").match(/\/manifest\/([0-9a-f-]{36})\/([^/?#]+)\/manifest\.json/i);
      if (!match || match[1].toLowerCase() !== XPERIENCE_PROFILE) return false;
      return acceptKey(decodeURIComponent(match[2]));
    };
    const hook = `(function(){
      if (window.__pvHook) return;
      window.__pvHook = true;
      var orig = window.fetch;
      window.fetch = function() {
        var args = arguments;
        return Promise.resolve(orig.apply(this, args)).then(function(res) {
          try {
            var url = String((args[0] && args[0].url) || args[0] || "");
            if (url.indexOf("manifest-key") !== -1) {
              res.clone().json().then(function(json) {
                if (json && json.key) console.log("PVKEY:" + json.key);
                if (json && json.url) console.log("PVURL:" + json.url);
              }).catch(function(){});
            }
          } catch (e) {}
          return res;
        });
      };
    })();`;
    oauth.webContents.on("console-message", (event, level, message) => {
      const text = typeof message === "string" ? message : String(event?.message || "");
      if (text.startsWith("PVKEY:")) acceptKey(text.slice(6));
      if (text.startsWith("PVURL:")) acceptUrl(text.slice(6));
    });
    const waiting = new Set();
    try {
      oauth.webContents.debugger.attach("1.3");
      oauth.webContents.debugger.on("message", (_event, method, params) => {
        if (method === "Network.responseReceived") {
          const url = params?.response?.url || "";
          if (url.includes(`/api/profile/${XPERIENCE_PROFILE}/manifest-key`) && params.response.status === 200) {
            waiting.add(params.requestId);
          }
          acceptUrl(url);
        }
        if (method === "Network.loadingFinished" && waiting.has(params.requestId)) {
          waiting.delete(params.requestId);
          oauth.webContents.debugger
            .sendCommand("Network.getResponseBody", { requestId: params.requestId })
            .then((body) => {
              const json = JSON.parse(body?.body || "{}");
              acceptKey(json.key || json.data?.key);
              if (json.url) acceptUrl(json.url);
            })
            .catch(() => undefined);
        }
      });
      void oauth.webContents.debugger.sendCommand("Network.enable");
      void oauth.webContents.debugger.sendCommand("Page.enable");
      void oauth.webContents.debugger.sendCommand("Page.addScriptToEvaluateOnNewDocument", { source: hook });
    } catch {
      // the address bar is still watched below
    }
    oauth.webContents.on("dom-ready", () => {
      void oauth.webContents.executeJavaScript(hook).catch(() => undefined);
    });
    const catchUrl = (event, url) => {
      if (acceptUrl(url)) event.preventDefault();
    };
    oauth.webContents.on("will-redirect", catchUrl);
    oauth.webContents.on("will-navigate", catchUrl);
    oauth.webContents.on("did-navigate", (_event, url) => acceptUrl(url));
    oauth.webContents.on("did-navigate-in-page", (_event, url) => acceptUrl(url));
    oauth.on("closed", () => {
      if (!done) reject(new Error("Xperience window closed."));
    });
    void oauth.loadURL(`https://xperience-app.com/sign-in?redirect=/profile/${XPERIENCE_PROFILE}`);
    setTimeout(() => finish(null, "Xperience sign-in timed out."), 180000);
  });
});



function ensureDesktopShortcut() {
  if (process.platform !== "win32" || !app.isPackaged) return;
  const lnk = path.join(app.getPath("desktop"), "Piece View.lnk");
  const exe = process.execPath;
  const work = path.dirname(exe);
  const quote = (value) => value.replace(/'/g, "''");
  const script = [
    "$shell = New-Object -ComObject WScript.Shell",
    `$shortcut = $shell.CreateShortcut('${quote(lnk)}')`,
    `$shortcut.TargetPath = '${quote(exe)}'`,
    `$shortcut.WorkingDirectory = '${quote(work)}'`,
    `$shortcut.IconLocation = '${quote(exe)}'`,
    "$shortcut.Save()",
  ].join("; ");
  execFile("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], { windowsHide: true });
}

const APP_PORT = 47321;

function portFree(port) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => {
      probe.close(() => resolve(true));
    });
  });
}

async function appPort() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (await portFree(APP_PORT)) return APP_PORT;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Piece View is already running.");
}

async function waitFor(url) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { redirect: "manual" });
      if (response.status < 500) return;
    } catch {
      // still booting
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error("Piece View did not start.");
}

function startServer(port) {
  const entry = path.join(process.resourcesPath, "server", "server", "index.mjs");
  server = spawn(process.execPath, [entry], {
    cwd: path.join(process.resourcesPath, "server"),
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      HOST: "127.0.0.1",
      PORT: String(port),
      NITRO_HOST: "127.0.0.1",
      NITRO_PORT: String(port),
    },
    stdio: "inherit",
  });
}

const mediaHeaderRules = [];

function headerBag(value) {
  const out = {};
  if (!value || typeof value !== "object") return out;
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw !== "string" || !/^[A-Za-z0-9-]{1,40}$/.test(key)) continue;
    out[key] = raw.slice(0, 400);
    if (Object.keys(out).length >= 8) break;
  }
  return out;
}

function installMediaSession() {
  const ses = session.defaultSession;
  ses.webRequest.onBeforeSendHeaders({ urls: ["http://*/*", "https://*/*"] }, (details, callback) => {
    const headers = { ...details.requestHeaders };
    const ua = headers["User-Agent"] || "";
    if (/Electron\//i.test(ua)) headers["User-Agent"] = ua.replace(/\sElectron\/[^\s]+/gi, "");
    try {
      const host = new URL(details.url).host;
      const rule = mediaHeaderRules.find((row) => row.host === host);
      if (rule) Object.assign(headers, rule.headers);
    } catch {
      /* a bad url should not block the request */
    }
    callback({ requestHeaders: headers });
  });
  ses.webRequest.onHeadersReceived({ urls: ["https://*/*", "http://*/*"] }, (details, callback) => {
    const responseHeaders = { ...details.responseHeaders };
    let host = "";
    try {
      host = new URL(details.url).host;
    } catch {
      host = "";
    }
    if (host && host !== "127.0.0.1" && host !== "localhost") {
      responseHeaders["access-control-allow-origin"] = ["*"];
      responseHeaders["access-control-allow-headers"] = ["*"];
    }
    callback({ responseHeaders });
  });
}

ipcMain.handle("open-external", (_event, raw) => {
  try {
    const url = new URL(String(raw || ""));
    if (url.protocol !== "https:") return false;
    return shell.openExternal(url.toString()).then(() => true);
  } catch {
    return false;
  }
});

ipcMain.handle("window-prefs", (_event, prefs) => {
  closeToTray = Boolean(prefs?.closeToTray);
  try {
    app.setLoginItemSettings({ openAtLogin: Boolean(prefs?.openAtLogin) });
  } catch {
    /* login items are a desktop setting */
  }
  if (win) win.setAlwaysOnTop(Boolean(prefs?.alwaysOnTop));
  if (closeToTray) ensureTray();
  else if (tray) {
    tray.destroy();
    tray = null;
  }
  return true;
});

function boundsFile() {
  return path.join(app.getPath("userData"), "window.json");
}

function savedBounds() {
  try {
    const raw = JSON.parse(readFileSync(boundsFile(), "utf8"));
    const width = Number(raw.width);
    const height = Number(raw.height);
    if (width >= 960 && height >= 640 && width < 8000 && height < 8000) {
      return { width, height, x: Number(raw.x), y: Number(raw.y) };
    }
  } catch {
    /* first launch */
  }
  return { width: 1280, height: 800 };
}

function rememberBounds() {
  if (!win) return;
  const box = win.getBounds();
  try {
    writeFileSync(boundsFile(), JSON.stringify(box));
  } catch {
    /* the window can still close */
  }
}

ipcMain.handle("presence", async (_event, body) => {
  const appId = String(body?.appId || "").replace(/\D/g, "");
  if (!appId) return false;
  return discordActivity(appId, body?.clear ? null : {
    title: String(body?.title || "Piece View").slice(0, 80),
    state: String(body?.state || "Watching").slice(0, 80),
    paused: Boolean(body?.paused),
    started: Number(body?.started) || Math.floor(Date.now() / 1000),
  });
});

let discordPipe = null;
let discordApp = "";

function discordFrame(client, op, data) {
  const body = Buffer.from(JSON.stringify(data));
  const header = Buffer.alloc(8);
  header.writeInt32LE(op, 0);
  header.writeInt32LE(body.length, 4);
  client.write(Buffer.concat([header, body]));
}

function discordActivity(appId, activity) {
  return new Promise((resolve) => {
    const writeActivity = (client) => {
      if (!activity) {
        discordFrame(client, 1, { cmd: "SET_ACTIVITY", args: { pid: process.pid }, nonce: "clear" });
        setTimeout(() => {
          client.destroy();
          if (discordPipe === client) discordPipe = null;
          resolve(true);
        }, 200);
        return;
      }
      discordFrame(client, 1, {
        cmd: "SET_ACTIVITY",
        nonce: String(Date.now()),
        args: {
          pid: process.pid,
          activity: {
            details: activity.title,
            state: activity.paused ? `Paused · ${activity.state}` : activity.state,
            timestamps: activity.paused ? undefined : { start: activity.started },
            assets: { large_text: "Piece View" },
            instance: false,
          },
        },
      });
      resolve(true);
    };
    if (discordPipe && discordApp === appId && !discordPipe.destroyed) {
      writeActivity(discordPipe);
      return;
    }
    const pipes = process.platform === "win32"
      ? ["\\\\.\\pipe\\discord-ipc-0", "\\\\.\\pipe\\discord-ipc-1", "\\\\.\\pipe\\discord-ipc-2"]
      : [0, 1, 2].map((n) => path.join(process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || "/tmp", `discord-ipc-${n}`));
    let settled = false;
    const fail = () => {
      if (settled) return;
      settled = true;
      resolve(false);
    };
    const tryPipe = (index) => {
      if (index >= pipes.length) return fail();
      const client = createConnection(pipes[index]);
      const timer = setTimeout(() => {
        client.destroy();
        tryPipe(index + 1);
      }, 700);
      client.on("connect", () => {
        clearTimeout(timer);
        discordPipe = client;
        discordApp = appId;
        discordFrame(client, 0, { v: 1, client_id: appId });
        client.once("data", () => {
          if (settled) return;
          settled = true;
          writeActivity(client);
        });
      });
      client.on("error", () => {
        clearTimeout(timer);
        if (discordPipe === client) discordPipe = null;
        tryPipe(index + 1);
      });
      client.on("close", () => {
        if (discordPipe === client) discordPipe = null;
      });
    };
    tryPipe(0);
  });
}

function protoVarint(value) {
  const bytes = [];
  let n = value >>> 0;
  while (n > 127) {
    bytes.push((n & 0x7f) | 0x80);
    n >>>= 7;
  }
  bytes.push(n);
  return Buffer.from(bytes);
}

function protoString(field, value) {
  const bytes = Buffer.from(String(value), "utf8");
  return Buffer.concat([protoVarint((field << 3) | 2), protoVarint(bytes.length), bytes]);
}

function castFrame(source, dest, namespace, payload) {
  const body = Buffer.concat([
    protoVarint(8),
    protoVarint(0),
    protoString(2, source),
    protoString(3, dest),
    protoString(4, namespace),
    protoVarint(40),
    protoVarint(0),
    protoString(6, typeof payload === "string" ? payload : JSON.stringify(payload)),
  ]);
  const frame = Buffer.alloc(4 + body.length);
  frame.writeUInt32BE(body.length, 0);
  body.copy(frame, 4);
  return frame;
}

function castHostOk(raw) {
  const host = String(raw || "").trim();
  if (!/^[a-zA-Z0-9.-]{1,80}$/.test(host)) return "";
  if (host === "169.254.169.254" || host === "metadata.google.internal") return "";
  return host;
}

function castMedia(host, mediaUrl, title, live) {
  return new Promise((resolve) => {
    const socket = tls.connect({ host, port: 8009, rejectUnauthorized: false, servername: host });
    let buf = Buffer.alloc(0);
    let request = 1;
    let transport = "";
    let finished = false;
    const done = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try { socket.destroy(); } catch { /* already closed */ }
      resolve(result);
    };
    const timer = setTimeout(() => done({ ok: false, note: "The Chromecast did not answer." }), 12000);
    const send = (dest, namespace, payload) => socket.write(castFrame("sender-0", dest, namespace, payload));
    socket.on("secureConnect", () => {
      send("receiver-0", "urn:x-cast:com.google.cast.tp.connection", { type: "CONNECT", origin: {} });
      send("receiver-0", "urn:x-cast:com.google.cast.receiver", { type: "LAUNCH", requestId: request++, appId: "CC1AD845" });
    });
    const beat = setInterval(() => {
      try { send("receiver-0", "urn:x-cast:com.google.cast.tp.heartbeat", { type: "PING" }); } catch { /* socket closing */ }
    }, 4000);
    socket.on("close", () => clearInterval(beat));
    socket.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 4) {
        const len = buf.readUInt32BE(0);
        if (len <= 0 || len > 1000000 || buf.length < 4 + len) break;
        const msg = buf.subarray(4, 4 + len).toString("utf8");
        buf = buf.subarray(4 + len);
        const start = msg.indexOf("{");
        const end = msg.lastIndexOf("}");
        if (start < 0 || end <= start) continue;
        let json;
        try { json = JSON.parse(msg.slice(start, end + 1)); } catch { continue; }
        if (json.type === "RECEIVER_STATUS") {
          const apps = json.status?.applications || [];
          const appRow = apps.find((item) => item.appId === "CC1AD845") || apps[0];
          if (appRow?.transportId && appRow.transportId !== transport) {
            transport = appRow.transportId;
            send(transport, "urn:x-cast:com.google.cast.tp.connection", { type: "CONNECT", origin: {} });
            const contentType = /\.m3u8(\?|$)/i.test(mediaUrl) ? "application/x-mpegurl" : /\.mpd(\?|$)/i.test(mediaUrl) ? "application/dash+xml" : "video/mp4";
            send(transport, "urn:x-cast:com.google.cast.media", {
              type: "LOAD",
              requestId: request++,
              sessionId: appRow.sessionId || "",
              media: {
                contentId: mediaUrl,
                contentType,
                streamType: live ? "LIVE" : "BUFFERED",
                metadata: { type: 0, metadataType: 0, title: title || "Piece View" },
              },
            });
          }
        }
        if (json.type === "MEDIA_STATUS") done({ ok: true, note: "Playing on Chromecast." });
        if (json.type === "LOAD_FAILED") done({ ok: false, note: "Chromecast could not open that link." });
      }
    });
    socket.on("error", () => done({ ok: false, note: "Could not reach that Chromecast." }));
  });
}

function mpvBinary(mode, custom) {
  const given = String(custom || "");
  if (given && existsSync(given)) return given;
  const svp = [
    "C:\\Program Files (x86)\\SVP 4\\mpv64\\mpv.exe",
    "C:\\Program Files\\SVP 4\\mpv64\\mpv.exe",
  ];
  if (mode === "svp") return svp.find((item) => existsSync(item)) || "";
  const found = [
    "C:\\Program Files\\mpv\\mpv.exe",
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "mpv", "mpv.exe") : "",
    ...svp,
  ].filter(Boolean).find((item) => existsSync(item));
  return found || "mpv";
}

function guardPlayUrl(raw) {
  const url = String(raw || "");
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("file:")) return url;
  return "";
}

ipcMain.handle("play-external", async (_event, body) => {
  const url = guardPlayUrl(body?.url);
  if (!url) return { ok: false, note: "MPV can open an http or file link." };
  const mode = body?.mode === "svp" ? "svp" : "mpv";
  const binary = mpvBinary(mode, body?.mpvPath);
  if (!binary) return { ok: false, note: "SVP 4 is not installed. Piece View does not download it." };
  const args = [url, "--force-window=immediate", "--keep-open=yes", `--title=${String(body?.name || "Piece View").slice(0, 80)}`, "--vo=gpu-next"];
  const position = Number(body?.position);
  if (position > 3) args.push(`--start=${Math.floor(position)}`);
  if (body?.passthrough) args.push("--audio-spdif=ac3,eac3,dts,dts-hd,truehd", "--audio-exclusive=yes");
  if (body?.dolby) args.push("--target-colorspace-hint=yes", "--hdr-compute-peak=auto");
  if (body?.smooth && mode !== "svp") args.push("--interpolation=yes", "--video-sync=display-resample", "--tscale=oversample");
  return new Promise((resolve) => {
    const child = spawn(binary, args, { detached: true, stdio: "ignore" });
    child.once("error", () => resolve({ ok: false, note: "MPV is not installed. Piece View does not download it." }));
    child.once("spawn", () => {
      child.unref();
      resolve({ ok: true, note: mode === "svp" ? "Opened in SVP’s MPV." : "Opened in MPV." });
    });
  });
});

ipcMain.handle("cast-media", async (_event, body) => {
  const host = castHostOk(body?.host);
  const url = String(body?.url || "");
  if (!host) return { ok: false, note: "Add the Chromecast address in Playback." };
  if (!/^https?:\/\//i.test(url)) return { ok: false, note: "Chromecast can only open an http link." };
  return castMedia(host, url, String(body?.name || "Piece View").slice(0, 80), Boolean(body?.live));
});

ipcMain.handle("fetch-text", async (_event, body) => {
  let url;
  try {
    const parsed = new URL(String(body?.url || ""));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("bad");
    const host = parsed.hostname.toLowerCase();
    if (host === "169.254.169.254" || host === "metadata.google.internal") throw new Error("bad");
    url = parsed.toString();
  } catch {
    return { ok: false, status: 0, text: "" };
  }
  const method = body?.method === "POST" ? "POST" : "GET";
  const headers = {};
  if (body?.headers && typeof body.headers === "object") {
    for (const [key, value] of Object.entries(body.headers)) {
      if (typeof key === "string" && typeof value === "string" && key.length < 40) headers[key] = value.slice(0, 400);
    }
  }
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: method === "POST" ? String(body?.body || "").slice(0, 20000) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const text = (await res.text()).slice(0, 400000);
    return { ok: res.ok, status: res.status, text };
  } catch {
    return { ok: false, status: 0, text: "" };
  }
});

ipcMain.handle("magpie", async () => {
  const roots = [
    process.env.LOCALAPPDATA,
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
  ].filter(Boolean);
  const candidates = roots.flatMap((root) => [path.join(root, "Magpie", "Magpie.exe"), path.join(root, "Magpie.exe")]);
  const file = candidates.find((item) => existsSync(item));
  if (!file) return { ok: false, note: "Magpie is not installed. Piece View does not download it." };
  try {
    spawn(file, [], { detached: true, stdio: "ignore" }).unref();
    win?.show();
    win?.focus();
    win?.setAlwaysOnTop(true);
    return { ok: true, note: "Magpie is open. Use its scale shortcut on this window." };
  } catch {
    return { ok: false, note: "Magpie is installed, but it did not start." };
  }
});

ipcMain.handle("save-stream", async (_event, body) => {
  const url = String(body?.url || "");
  if (!url.startsWith("https://")) return { ok: false, note: "Only a direct https file can be saved." };
  if (/\.m3u8(\?|$)/i.test(url)) return { ok: false, note: "This is a playlist, not one video file." };
  const picked = await dialog.showSaveDialog(win, { defaultPath: `${String(body?.name || "video").replace(/[<>:"/\\|?*]/g, "").slice(0, 80) || "video"}.mp4` });
  if (picked.canceled || !picked.filePath) return { ok: false, note: "Save cancelled." };
  try {
    const res = await fetch(url);
    if (!res.ok || !res.body) return { ok: false, note: "The file did not download." };
    await pipeline(Readable.fromWeb(res.body), createWriteStream(picked.filePath));
    return { ok: true, note: "Saved." };
  } catch {
    return { ok: false, note: "The file did not download." };
  }
});

function serverOrigin(raw) {
  const url = new URL(String(raw || ""));
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Use http or https.");
  return url.origin;
}

ipcMain.handle("browse-server", async (_event, body) => {
  try {
    return await libraryItems(String(body?.kind || ""), String(body?.url || ""), String(body?.token || ""));
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : "That server did not answer.");
  }
});

ipcMain.handle("intro-skip", async (_event, body) => {
  try {
    return await introSkip(String(body?.url || ""), String(body?.token || ""), String(body?.name || ""), Number(body?.season) || 0, Number(body?.episode) || 0);
  } catch {
    return { intro: null, outro: null };
  }
});

function asSeconds(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return n > 100000 ? n / 10000000 : n;
}

async function introSkip(raw, token, name, season, episode) {
  const empty = { intro: null, outro: null };
  const origin = serverOrigin(raw);
  const key = token.trim();
  if (key.length < 4 || name.trim().length < 2) return empty;
  const media = await fetch(`${origin}/Items?SearchTerm=${encodeURIComponent(name)}&IncludeItemTypes=Movie,Episode&Recursive=true&Limit=12&api_key=${encodeURIComponent(key)}`, { headers: { accept: "application/json" } });
  if (!media.ok) return empty;
  const rows = (await media.json())?.Items || [];
  const hit = rows.find((item) => {
    if (episode && item.Type === "Episode") return Number(item.ParentIndexNumber) === (season || 1) && Number(item.IndexNumber) === episode;
    if (!episode) return item.Type === "Movie";
    return false;
  }) || rows[0];
  if (!hit?.Id) return empty;
  const res = await fetch(`${origin}/Episode/${hit.Id}/IntroTimestamps/v1?api_key=${encodeURIComponent(key)}`, { headers: { accept: "application/json" } });
  if (res.ok) {
    const json = await res.json();
    const spanOf = (row) => {
      if (!row || row.Valid === false) return null;
      const start = asSeconds(row.Start);
      const end = asSeconds(row.End);
      if (start == null || end == null || end <= start) return null;
      return { start, end };
    };
    const intro = spanOf(json.Introduction || json.Intro);
    const outro = spanOf(json.Credits);
    if (intro || outro) return { intro, outro };
  }
  const segments = await fetch(`${origin}/MediaSegments/${hit.Id}?api_key=${encodeURIComponent(key)}`, { headers: { accept: "application/json" } });
  if (!segments.ok) return empty;
  const bag = await segments.json();
  const segmentRows = Array.isArray(bag?.Items) ? bag.Items : Array.isArray(bag) ? bag : [];
  const spanType = (type) => {
    const row = segmentRows.find((item) => String(item.Type || "").toLowerCase() === type);
    if (!row) return null;
    const start = asSeconds(row.StartTicks ?? row.Start);
    const end = asSeconds(row.EndTicks ?? row.End);
    if (start == null || end == null || end <= start) return null;
    return { start, end };
  };
  return { intro: spanType("intro"), outro: spanType("outro") || spanType("credits") };
}

async function libraryItems(kind, raw, token) {
  const origin = serverOrigin(raw);
  const key = token.trim();
  if (key.length < 4) throw new Error("Paste the server token.");
  if (kind === "plex") {
    const sections = await fetch(`${origin}/library/sections?X-Plex-Token=${encodeURIComponent(key)}`, { headers: { accept: "application/json" } });
    if (!sections.ok) throw new Error("Plex did not accept that token.");
    const json = await sections.json();
    const dirs = json?.MediaContainer?.Directory || [];
    const first = dirs[0];
    if (!first?.key) return [];
    const all = await fetch(`${origin}/library/sections/${first.key}/all?X-Plex-Token=${encodeURIComponent(key)}`, { headers: { accept: "application/json" } });
    const items = (await all.json())?.MediaContainer?.Metadata || [];
    return items.slice(0, 40).map((item) => {
      const part = item?.Media?.[0]?.Part?.[0]?.key;
      return { name: String(item.title || "Title"), play: part ? `${origin}${part}?X-Plex-Token=${encodeURIComponent(key)}` : "" };
    }).filter((item) => item.play);
  }
  const users = await fetch(`${origin}/Users?api_key=${encodeURIComponent(key)}`, { headers: { accept: "application/json" } });
  if (!users.ok) throw new Error("Jellyfin did not accept that token.");
  const list = await users.json();
  const user = Array.isArray(list) ? list[0]?.Id : "";
  if (!user) return [];
  const media = await fetch(`${origin}/Users/${user}/Items?Recursive=true&IncludeItemTypes=Movie,Episode&Limit=40&api_key=${encodeURIComponent(key)}`, { headers: { accept: "application/json" } });
  const rows = (await media.json())?.Items || [];
  return rows.map((item) => ({
    name: String(item.Name || "Title"),
    play: `${origin}/Videos/${item.Id}/stream.mp4?static=true&api_key=${encodeURIComponent(key)}`,
  }));
}

function ensureTray() {
  if (tray) return;
  try {
    const icon = path.join(path.dirname(fileURLToPath(import.meta.url)), "icon.png");
    tray = new Tray(icon);
    tray.setToolTip("Piece View");
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Open Piece View", click: () => { win?.show(); win?.focus(); } },
        { label: "Quit", click: () => { app.isQuitting = true; app.quit(); } },
      ]),
    );
    tray.on("click", () => {
      win?.show();
      win?.focus();
    });
  } catch {
    tray = null;
  }
}

ipcMain.handle("media-headers", (_event, body) => {
  mediaHeaderRules.length = 0;
  const rows = Array.isArray(body) ? body.slice(0, 8) : [];
  for (const row of rows) {
    try {
      const host = new URL(String(row?.url || "")).host;
      const headers = headerBag(row?.headers);
      if (host && Object.keys(headers).length) mediaHeaderRules.push({ host, headers });
    } catch {
      /* skip a row that is not a url */
    }
  }
  return true;
});

async function openWindow(url) {
  const box = savedBounds();
  win = new BrowserWindow({
    width: box.width,
    height: box.height,
    x: Number.isFinite(box.x) ? box.x : undefined,
    y: Number.isFinite(box.y) ? box.y : undefined,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: "#000000",
    title: "Piece View",
    icon: path.join(path.dirname(fileURLToPath(import.meta.url)), "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(path.dirname(fileURLToPath(import.meta.url)), "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: false,
    },
  });
  win.setMenuBarVisibility(false);
  win.on("resize", rememberBounds);
  win.on("move", rememberBounds);
  win.once("ready-to-show", () => win?.show());
  win.on("close", (event) => {
    if (!closeToTray || app.isQuitting) return;
    event.preventDefault();
    win?.hide();
  });
  await win.loadURL(START_HTML);
  await waitFor(url);
  await win.loadURL(url);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(async () => {
    installMediaSession();
    try {
      if (process.env.PIECE_DESKTOP_URL) {
        await openWindow(process.env.PIECE_DESKTOP_URL);
        return;
      }
      const port = await appPort();
      startServer(port);
      ensureDesktopShortcut();
      await openWindow(`http://127.0.0.1:${port}/discover`);
      setTimeout(() => void checkForUpdate(), 2000);
      setInterval(() => void checkForUpdate(), 2 * 60 * 1000);
      win?.on("focus", () => void checkForUpdate());
    } catch (error) {
      dialog.showErrorBox("Piece View", error instanceof Error ? error.message : "Could not open Piece View.");
      app.quit();
    }
  });

  app.on("window-all-closed", () => {
    if (closeToTray) return;
    server?.kill();
    app.quit();
  });
  app.on("before-quit", () => {
    app.isQuitting = true;
    server?.kill();
  });
}
