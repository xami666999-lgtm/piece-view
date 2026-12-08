import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import http from "node:http";
import { spawn, execFile } from "node:child_process";
import { createWriteStream } from "node:fs";
import { createServer } from "node:net";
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

async function checkForUpdate() {
  if (!app.isPackaged) return null;
  if (pendingUpdate) return pendingUpdate;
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
    const asset = (release.assets || []).find((item) => String(item.name || "").endsWith(".exe"));
    if (!asset?.browser_download_url) return null;
    pendingUpdate = { version: tag.replace(/^v/i, ""), url: asset.browser_download_url, name: asset.name };
    win?.webContents.send("update-available", { version: pendingUpdate.version });
    void autoInstall();
    return { version: pendingUpdate.version };
  } catch (err) {
    console.log("update check error", err);
    return null;
  }
}

async function autoInstall() {
  const update = pendingUpdate;
  if (!update?.url) return;
  try {
    console.log("downloading update", update.version);
    const response = await fetch(update.url, { headers: { "user-agent": "PieceView" } });
    if (!response.ok || !response.body) {
      console.log("download failed", response.status);
      return;
    }
    const file = path.join(app.getPath("temp"), update.name || "PieceView-Setup.exe");
    await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
    console.log("downloaded", file);
    const bat = path.join(app.getPath("temp"), "piece-view-update.bat");
    const exe = process.execPath;
    const content = [
      "@echo off",
      "timeout /t 3 /nobreak >nul",
      `start "" /wait "${file}" /S`,
      `start "" "${exe}"`,
    ].join("\r\n");
    const fs = await import("node:fs/promises");
    await fs.writeFile(bat, content, "utf8");
    const child = spawn("cmd.exe", ["/c", bat], { detached: true, stdio: "ignore", windowsHide: true });
    child.unref();
    console.log("launching installer");
    setTimeout(() => app.quit(), 800);
  } catch (err) {
    console.log("auto install error", err);
    // keep the banner so the user can retry
  }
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
  if (!update?.url) return { ok: false, error: "No update is waiting." };
  try {
    const response = await fetch(update.url, { headers: { "user-agent": "PieceView" } });
    if (!response.ok || !response.body) return { ok: false, error: "The update could not be downloaded." };
    const file = path.join(app.getPath("temp"), update.name || "PieceView-Setup.exe");
    await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
    // Wait for this process to exit, then install silently and relaunch.
    const bat = path.join(app.getPath("temp"), "piece-view-update.bat");
    const exe = process.execPath;
    const content = [
      "@echo off",
      "timeout /t 3 /nobreak >nul",
      `start "" /wait "${file}" /S`,
      `start "" "${exe}"`,
    ].join("\r\n");
    const fs = await import("node:fs/promises");
    await fs.writeFile(bat, content, "utf8");
    const child = spawn("cmd.exe", ["/c", bat], { detached: true, stdio: "ignore", windowsHide: true });
    child.unref();
    setTimeout(() => app.quit(), 300);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The update could not be installed." };
  }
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


ipcMain.handle("anilist-oauth", async (_event, input) => {
  const clientId = String(input?.clientId || "").trim();
  if (!clientId) throw new Error("Add an AniList Client ID first.");
  const auth = new URL("https://anilist.co/api/v2/oauth/authorize");
  auth.searchParams.set("client_id", clientId);
  auth.searchParams.set("response_type", "token");
  auth.searchParams.set("redirect_uri", "https://anilist.co/api/v2/oauth/pin");
  const win = new BrowserWindow({
    width: 480,
    height: 720,
    title: "Sign in with AniList",
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  return new Promise((resolve, reject) => {
    const finish = (token, error) => {
      if (!win.isDestroyed()) win.close();
      if (error) reject(new Error(error));
      else resolve({ token });
    };
    const grab = (url) => {
      if (!url) return;
      const hash = url.split("#")[1] || "";
      const params = new URLSearchParams(hash);
      const token = params.get("access_token");
      if (token) finish(token);
      else if (params.get("error")) finish(null, params.get("error_description") || params.get("error"));
    };
    win.webContents.on("will-redirect", (_e, url) => grab(url));
    win.webContents.on("did-navigate", (_e, url) => grab(url));
    win.on("closed", () => reject(new Error("AniList window closed.")));
    void win.loadURL(auth.toString());
    setTimeout(() => {
      if (!win.isDestroyed()) finish(null, "AniList sign-in timed out.");
    }, 180000);
  });
});

ipcMain.handle("stremio-browser", async () => {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    title: "Sign in with Stremio",
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });
  await win.loadURL("https://web.stremio.com/");
  return new Promise((resolve) => {
    const poll = setInterval(async () => {
      if (win.isDestroyed()) {
        clearInterval(poll);
        resolve({ closed: true });
        return;
      }
      try {
        const raw = await win.webContents.executeJavaScript("localStorage.getItem('auth') || localStorage.getItem('authKey') || ''");
        if (raw) {
          const parsed = typeof raw === "string" && raw.startsWith("{") ? JSON.parse(raw) : { authKey: raw };
          const authKey = parsed.authKey || parsed.auth_key || raw;
          if (authKey && String(authKey).length > 10) {
            clearInterval(poll);
            win.close();
            resolve({ authKey: String(authKey) });
          }
        }
      } catch {
        // still loading
      }
    }, 1000);
    setTimeout(() => {
      clearInterval(poll);
      if (!win.isDestroyed()) win.close();
      resolve({ closed: true });
    }, 180000);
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

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = address && typeof address === "object" ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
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

async function openWindow(url) {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: "#000000",
    title: "Piece View",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(path.dirname(fileURLToPath(import.meta.url)), "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenuBarVisibility(false);
  win.once("ready-to-show", () => win?.show());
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
    try {
      if (process.env.PIECE_DESKTOP_URL) {
        await openWindow(process.env.PIECE_DESKTOP_URL);
        return;
      }
      const port = await freePort();
      startServer(port);
      ensureDesktopShortcut();
      await openWindow(`http://127.0.0.1:${port}/discover`);
      setTimeout(() => void checkForUpdate(), 3000);
      setInterval(() => void checkForUpdate(), 5 * 60 * 1000);
    } catch (error) {
      dialog.showErrorBox("Piece View", error instanceof Error ? error.message : "Could not open Piece View.");
      app.quit();
    }
  });

  app.on("window-all-closed", () => {
    server?.kill();
    app.quit();
  });
  app.on("before-quit", () => {
    server?.kill();
  });
}
