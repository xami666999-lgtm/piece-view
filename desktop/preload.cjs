const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("pieceViewDesktop", {
  app: "Piece View",
  onUpdate(callback) {
    const listener = (_event, info) => callback(info);
    ipcRenderer.on("update-available", listener);
    return () => ipcRenderer.removeListener("update-available", listener);
  },
  updateStatus() {
    return ipcRenderer.invoke("update-status");
  },
  installUpdate() {
    return ipcRenderer.invoke("install-update");
  },
  seanime(request) {
    return ipcRenderer.invoke("seanime", request);
  },
  quit() {
    return ipcRenderer.invoke("quit-app");
  },
  anilistOAuth(input) {
    return ipcRenderer.invoke("anilist-oauth", input);
  },
  xperienceSignIn() {
    return ipcRenderer.invoke("xperience-signin");
  },
  stremioBrowser() {
    return ipcRenderer.invoke("stremio-browser");
  },
  mediaHeaders(rows) {
    return ipcRenderer.invoke("media-headers", rows);
  },
  openExternal(url) {
    return ipcRenderer.invoke("open-external", url);
  },
  windowPrefs(prefs) {
    return ipcRenderer.invoke("window-prefs", prefs);
  },
  presence(body) {
    return ipcRenderer.invoke("presence", body);
  },
  magpie() {
    return ipcRenderer.invoke("magpie");
  },
  saveStream(body) {
    return ipcRenderer.invoke("save-stream", body);
  },
  browseServer(body) {
    return ipcRenderer.invoke("browse-server", body);
  },
  introSkip(body) {
    return ipcRenderer.invoke("intro-skip", body);
  },
  playExternal(body) {
    return ipcRenderer.invoke("play-external", body);
  },
  castMedia(body) {
    return ipcRenderer.invoke("cast-media", body);
  },
  fetchText(body) {
    return ipcRenderer.invoke("fetch-text", body);
  },
});
