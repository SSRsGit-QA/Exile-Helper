// 화면(overlay.js)에서 쓸 수 있는 기능만 골라서 열어 줘요 (컴퓨터의 다른 기능에는 접근할 수 없어요)
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("overlay", {
  getConfig: () => ipcRenderer.invoke("get-config"),
  save: (patch) => ipcRenderer.invoke("save", patch),
  toggleLock: () => ipcRenderer.invoke("toggle-lock"),
  chooseLog: (game) => ipcRenderer.invoke("choose-log", game),
  hide: () => ipcRenderer.invoke("hide"),
  quit: () => ipcRenderer.invoke("quit"),
  onArea: (fn) => ipcRenderer.on("area", (_e, a) => fn(a)),
  onLock: (fn) => ipcRenderer.on("lock", (_e, v) => fn(v)),
  onStep: (fn) => ipcRenderer.on("step", (_e, d) => fn(d)),
  onTimer: (fn) => ipcRenderer.on("timer", () => fn()),
  onLevel: (fn) => ipcRenderer.on("level", (_e, a) => fn(a)),
});
