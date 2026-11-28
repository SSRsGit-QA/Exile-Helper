// 유배자 도우미 오버레이 — 앱 본체 (창 만들기, 단축키, 게임 기록 파일 지켜보기)
// 실행: overlay 폴더에서 npm start  (설치 파일 만들기: npm run dist → dist/exile-guide-overlay-setup.exe)
const { app, BrowserWindow, globalShortcut, ipcMain, dialog, screen } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

// 설치판과 개발판(웹의 "오버레이 띄우기")이 같은 설정 폴더를 쓰도록 이름을 고정해요
// (앱 이름이 한글 "유배자 도우미 오버레이"여도 설정은 예전 폴더 그대로)
app.setPath("userData", path.join(app.getPath("appData"), "exile-guide-overlay"));

// ───────── 설정 저장 (C:\Users\<이름>\AppData\Roaming\exile-guide-overlay\config.json) ─────────
const CONFIG_FILE = () => path.join(app.getPath("userData"), "config.json");
const DEFAULTS = { opacity: 0.85, locked: false, bounds: null, logPaths: {}, progress: {}, game: "poe1", fontScale: 1, timer: {}, notes: {}, builds: {}, layoutV: 2 };
let config = { ...DEFAULTS };
function loadConfig() {
  try { config = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CONFIG_FILE(), "utf8")) }; } catch { config = { ...DEFAULTS }; }
  // 화면 배치가 바뀐 버전(가로 2단): 예전의 좁은 창 크기는 버리고 새 기본 크기로
  if ((config.layoutV || 1) < 2) { config.bounds = null; config.layoutV = 2; }
}
let saveTimer = null;
function saveConfig() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.mkdirSync(path.dirname(CONFIG_FILE()), { recursive: true }); fs.writeFileSync(CONFIG_FILE(), JSON.stringify(config, null, 2)); } catch (e) { console.error("설정 저장 실패", e); }
  }, 300);
}

// ───────── 게임 기록 파일 찾기 ─────────
// 카카오판은 KakaoClient.txt, 스팀·공식판은 Client.txt 를 써요
function findLogs() {
  const found = {};
  const drives = "CDEFGH".split("").map((d) => d + ":\\");
  const rel = [
    ["poe1", "Daum Games\\Path of Exile\\logs\\KakaoClient.txt"],
    ["poe2", "Daum Games\\Path of Exile2\\logs\\KakaoClient.txt"],
    ["poe1", "Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile\\logs\\Client.txt"],
    ["poe2", "Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt"],
    ["poe1", "SteamLibrary\\steamapps\\common\\Path of Exile\\logs\\Client.txt"],
    ["poe2", "SteamLibrary\\steamapps\\common\\Path of Exile 2\\logs\\Client.txt"],
    ["poe1", "Program Files (x86)\\Grinding Gear Games\\Path of Exile\\logs\\Client.txt"],
    ["poe2", "Program Files (x86)\\Grinding Gear Games\\Path of Exile 2\\logs\\Client.txt"],
  ];
  for (const d of drives) for (const [game, r] of rel) {
    if (found[game]) continue;
    const p = d + r;
    try { if (fs.statSync(p).isFile()) found[game] = p; } catch { /* 없음 */ }
  }
  return found;
}

// ───────── 기록 파일 지켜보기 ─────────
// 파일 끝에서부터 새로 붙는 줄만 읽어요 (예전 기록은 다시 읽지 않아요).
// 지역에 들어가면 이런 줄이 남아요: ... Generating level 4 area "1_1_3" with seed 12345
// 채팅 같은 다른 줄은 읽어도 쓰지 않고 버려요.
// 보안: 다른 플레이어가 채팅에 같은 문장을 적어도 속지 않게, 줄 맨 앞의 머리말
//   "2026/11/20 00:32:25 310391468 1186a803 [DEBUG Client 21484] " 바로 뒤에 시스템 문장이 올 때만 인정해요.
//   (채팅은 [INFO Client n] 뒤에 "#채널:", "@From 이름:", "이름:" 이 붙어서 이 모양이 될 수 없어요)
const AREA_RE = /^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2} \d+ [0-9a-f]+ \[DEBUG Client \d+\] Generating level (\d+) area "([^"]+)" with seed \d+\s*$/;
// 내 캐릭터 레벨 업: 한국어판 "○○(직업) 님이 14레벨이 되었습니다." / 영어판 "○○ (Class) is now level 14"
// 위와 같이 머리말 바로 뒤 "] : " 로 시작하는 시스템 알림만 봐요. 캐릭터 이름은 쓰지 않아요.
const LEVEL_RE = /^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2} \d+ [0-9a-f]+ \[INFO Client \d+\] : [^:[\]]+?\([^()]+\) (?:님이 (\d+)레벨이 되었습니다\.|is now level (\d+))\s*$/;
const levelOf = (line) => { const m = line.match(LEVEL_RE); return m ? Number(m[1] || m[2]) : null; };
const lastLevel = {}; // 게임별 마지막으로 본 내 레벨 (오버레이를 켜기 전 기록에서 찾은 값 포함)
// 켤 때: 기록 파일 끝부분(최대 4MB)에서 마지막 레벨 업 줄을 찾아요
function scanLastLevel(game, file) {
  try {
    const size = fs.statSync(file).size;
    const len = Math.min(size, 4 * 1024 * 1024);
    const buf = Buffer.alloc(len);
    const fd = fs.openSync(file, "r");
    try { fs.readSync(fd, buf, 0, len, size - len); } finally { fs.closeSync(fd); }
    const lines = buf.toString("utf8").split(/\r?\n/);
    for (let i = lines.length - 1; i >= 0; i--) { const lv = levelOf(lines[i]); if (lv) { lastLevel[game] = lv; return; } }
  } catch { /* 파일 없음 */ }
}
const watchers = {};
function watchLog(game, file) {
  if (watchers[game]) clearInterval(watchers[game].timer);
  if (!file) return;
  let pos = 0;
  try { pos = fs.statSync(file).size; } catch { /* 아직 없음 */ }
  scanLastLevel(game, file);
  let rest = "";
  const timer = setInterval(() => {
    let size;
    try { size = fs.statSync(file).size; } catch { return; }
    if (size < pos) pos = 0; // 파일이 새로 만들어졌으면 처음부터
    if (size === pos) return;
    const len = Math.min(size - pos, 1024 * 1024);
    const buf = Buffer.alloc(len);
    let fd;
    try { fd = fs.openSync(file, "r"); fs.readSync(fd, buf, 0, len, pos); } catch { return; } finally { if (fd !== undefined) fs.closeSync(fd); }
    pos += len;
    const lines = (rest + buf.toString("utf8")).split(/\r?\n/);
    rest = lines.pop();
    for (const line of lines) {
      const m = line.match(AREA_RE);
      if (m && win) win.webContents.send("area", { game, level: Number(m[1]), id: m[2] });
      const lv = levelOf(line);
      if (lv) { lastLevel[game] = lv; if (win) win.webContents.send("level", { game, level: lv }); }
    }
  }, 1000);
  watchers[game] = { timer, file };
}

// ───────── 창 ─────────
let win = null;
function applyLock() {
  if (!win) return;
  // 잠금: 마우스가 창을 통과해서 게임을 그대로 클릭할 수 있어요
  win.setIgnoreMouseEvents(config.locked, { forward: true });
  win.webContents.send("lock", config.locked);
}

function createWindow() {
  const area = screen.getPrimaryDisplay().workArea;
  const b = config.bounds || { width: 760, height: 480, x: area.x + area.width - 780, y: area.y + 80 };
  win = new BrowserWindow({
    ...b,
    minWidth: 520, minHeight: 300,
    transparent: true, frame: false, hasShadow: false, resizable: true,
    alwaysOnTop: true, skipTaskbar: false, title: "유배자 도우미 오버레이",
    icon: path.join(__dirname, "icon.png"), // 작업 표시줄 아이콘 (임시: 바알 오브)
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  win.setAlwaysOnTop(true, "screen-saver"); // 게임(테두리 없는 창 모드)보다 위에
  win.setVisibleOnAllWorkspaces(true);
  win.loadFile(path.join(__dirname, "overlay.html"));
  win.webContents.on("did-finish-load", applyLock);
  // 외부 주소로 이동하거나 새 창을 여는 건 막아요
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  const remember = () => { if (win && !win.isDestroyed()) { config.bounds = win.getBounds(); saveConfig(); } };
  win.on("moved", remember);
  win.on("resized", remember);
}

function registerShortcuts() {
  const keys = {
    "Alt+Shift+O": () => { if (!win) return; win.isVisible() ? win.hide() : win.showInactive(); },
    "Alt+Shift+L": () => { config.locked = !config.locked; saveConfig(); applyLock(); },
    "Alt+Shift+Right": () => win && win.webContents.send("step", 1),
    "Alt+Shift+Left": () => win && win.webContents.send("step", -1),
    "Alt+Shift+T": () => win && win.webContents.send("timer"),
  };
  for (const [k, fn] of Object.entries(keys)) {
    if (!globalShortcut.register(k, fn)) console.warn("단축키를 쓸 수 없어요(다른 프로그램이 사용 중):", k);
  }
}

// ───────── 화면(overlay.js)과 주고받기 ─────────
ipcMain.handle("get-config", () => ({ ...config, levels: { ...lastLevel }, logs: Object.fromEntries(Object.entries(watchers).map(([g, w]) => [g, w.file])) }));
ipcMain.handle("save", (_e, patch) => {
  const allowed = ["opacity", "progress", "game", "fontScale", "timer", "notes", "builds"]; // 화면에서 바꿀 수 있는 것만
  for (const k of allowed) if (k in patch) config[k] = patch[k];
  saveConfig();
});
ipcMain.handle("toggle-lock", () => { config.locked = !config.locked; saveConfig(); applyLock(); return config.locked; });
ipcMain.handle("choose-log", async (_e, game) => {
  const r = await dialog.showOpenDialog(win, { title: `${game === "poe2" ? "PoE2" : "PoE1"} 게임 기록 파일 고르기 (Client.txt 또는 KakaoClient.txt)`, properties: ["openFile"], filters: [{ name: "게임 기록", extensions: ["txt"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  config.logPaths[game] = r.filePaths[0];
  saveConfig();
  watchLog(game, r.filePaths[0]);
  return r.filePaths[0];
});
ipcMain.handle("quit", () => app.quit());
ipcMain.handle("hide", () => win && win.hide());

// 같은 앱이 두 번 켜지지 않게: 이미 켜져 있으면 새로 켠 쪽은 아무것도 하지 않고 바로 꺼지고,
// 기존 창이 다시 보여요 (웹의 "오버레이 띄우기"를 또 눌렀을 때)
if (!app.requestSingleInstanceLock()) {
  app.exit(0); // 준비되기 전에 바로 끝내요 (단축키 정리 같은 걸 하려다 오류가 나지 않게)
} else {
  app.on("second-instance", () => { if (win) { win.show(); win.moveTop(); } });
  app.whenReady().then(() => {
    loadConfig();
    const auto = findLogs();
    for (const game of ["poe1", "poe2"]) watchLog(game, config.logPaths[game] || auto[game]);
    createWindow();
    registerShortcuts();
  });
  app.on("will-quit", () => { if (app.isReady()) globalShortcut.unregisterAll(); });
  app.on("window-all-closed", () => app.quit());
}
