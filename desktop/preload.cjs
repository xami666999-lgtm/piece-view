const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("pieceViewDesktop", { app: "Piece View" });
