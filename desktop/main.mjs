import { app, BrowserWindow, dialog } from "electron";
import { spawn, execFile } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const START_HTML = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html><head><meta charset="utf-8"><title>Piece View</title></head>
<body style="margin:0;background:#000;color:#f4f4f5;font-family:Segoe UI,sans-serif;display:grid;height:100vh;place-items:center">
<p>Starting Piece View…</p>
</body></html>`)}`;

let server;
let win;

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
