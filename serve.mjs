// 유배자 길잡이를 내 컴퓨터에서 보는 간단한 서버입니다.
// 실행: node serve.mjs  → 브라우저에서 http://localhost:8081
// 화면이 현재 교환비(data/live-poe1.js)를 읽을 때, 받은 지 하루(24시간)가 지났으면 poe.ninja에서 새로 받아요.
// 액트 가이드의 "오버레이 띄우기" 버튼을 누르면 overlay 폴더의 데스크톱 앱을 켜 줘요. (내 컴퓨터에서 쓸 때만 있는 기능)
import http from "node:http";
import fs from "node:fs";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { updateLive, LIVE_FILE } from "./scripts/live.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
const PORT = Number(process.env.PORT) || 8081;
const ORIGINS = new Set([`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);

// ───────── 오버레이 앱 켜기 ─────────
const OVERLAY_DIR = path.join(ROOT, "overlay");
function electronExe() {
  // electron 꾸러미가 설치된 곳의 실행 파일 (npm.cmd install 을 해 둬야 있어요)
  try {
    const rel = fs.readFileSync(path.join(OVERLAY_DIR, "node_modules", "electron", "path.txt"), "utf8").trim();
    const exe = path.join(OVERLAY_DIR, "node_modules", "electron", "dist", rel);
    return fs.existsSync(exe) ? exe : null;
  } catch { return null; }
}
function startOverlay() {
  const exe = electronExe();
  if (!exe) return { ok: false, message: "오버레이 앱이 설치돼 있지 않아요 (overlay 폴더에서 npm.cmd install)" };
  // 이미 켜져 있으면 앱이 알아서 기존 창을 보여 주고 새로 켠 건 꺼져요
  const child = spawn(exe, [OVERLAY_DIR], { detached: true, stdio: "ignore", windowsHide: false });
  child.unref();
  return { ok: true };
}
// 내 컴퓨터에서 만든 설치 파일 (overlay 폴더에서 npm.cmd run dist)
const INSTALLER = path.join(OVERLAY_DIR, "dist", "exile-guide-overlay-setup.exe");
// 다른 웹사이트가 몰래 이 주소를 불러 앱을 켜지 못하게: 우리 사이트에서 보낸 요청(출처 확인 + 특별한 머리말)만 받아요
function fromOurPage(req) {
  return ORIGINS.has(req.headers.origin) && req.headers["x-exile-guide"] === "1";
}

http
  .createServer(async (req, res) => {
    // 주소창에 localhost / 127.0.0.1 로 들어온 요청만 받아요.
    // (다른 웹사이트가 자기 주소를 내 컴퓨터로 바꿔치기해서 이 서버를 몰래 읽는 "DNS 리바인딩" 공격을 막아요)
    if (!ORIGINS.has("http://" + (req.headers.host || ""))) return res.writeHead(421).end();
    let urlPath;
    try { urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return res.writeHead(400).end(); }

    if (urlPath === "/api/overlay") {
      // GET: 이 기능을 쓸 수 있는지(내 컴퓨터 서버인지) 알려 줘요 / POST: 앱 켜기
      if (req.method === "GET") return res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify({ available: !!electronExe(), installer: fs.existsSync(INSTALLER) }));
      if (req.method === "POST" && fromOurPage(req)) {
        const r = startOverlay();
        console.log(r.ok ? "오버레이 앱을 켰어요" : r.message);
        return res.writeHead(r.ok ? 200 : 500, { "Content-Type": "application/json" }).end(JSON.stringify(r));
      }
      return res.writeHead(403).end();
    }

    if (urlPath === "/download/overlay" && req.method === "GET") {
      // 오버레이 설치 파일 내려받기 (공개 사이트에서는 GitHub Releases 주소로 바로 가요 — data/site-config.js)
      if (!fs.existsSync(INSTALLER)) return res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("설치 파일이 아직 없어요. overlay 폴더에서 npm.cmd run dist 로 만들어 주세요.");
      res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": fs.statSync(INSTALLER).size, "Content-Disposition": 'attachment; filename="exile-guide-overlay-setup.exe"', "Cache-Control": "no-store" });
      return fs.createReadStream(INSTALLER).pipe(res);
    }

    let file = path.join(ROOT, urlPath.endsWith("/") ? urlPath + "index.html" : urlPath);
    // "/jewel/tree" 처럼 확장자 없는 주소는 "tree.html" 을 찾아요 (GitHub Pages 와 같은 방식)
    if (!path.extname(file) && !fs.existsSync(file) && fs.existsSync(file + ".html")) file += ".html";
    // 사이트 폴더 밖, 숨김 폴더(.git 등), 원본 시세 기록(raw), 분석 프로그램(scripts), 오버레이 앱(overlay),
    // 무궁한 주얼 계산기 원본 코드(timeless — 만든 결과는 jewel 폴더), 개인용 자료(private)는 보여 주지 않아요
    const rel = path.relative(ROOT, file);
    if (rel.startsWith("..") || path.isAbsolute(rel) || rel.split(path.sep).some((p) => p.startsWith(".")) || /^(raw|scripts|overlay|timeless|private)([\\/]|$)/.test(rel) || rel === "serve.mjs") {
      return res.writeHead(404).end("Not found");
    }
    const headers = { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" };
    if (file === LIVE_FILE) {
      headers["Cache-Control"] = "no-store";
      try {
        const r = await updateLive();
        if (r.fresh) console.log(`교환비 새로 받음: 신성한 오브 1개 = ${r.data.divineInChaos} 카오스 (${r.data.league})`);
      } catch (e) {
        console.warn("교환비를 새로 받지 못해 저장된 값을 보여 줘요:", e.message);
      }
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, headers).end(body);
    } catch {
      res.writeHead(404).end("Not found");
    }
  })
  // 127.0.0.1: 이 컴퓨터에서만 접속할 수 있어요 (같은 와이파이의 다른 기기에서는 접속 불가)
  .listen(PORT, "127.0.0.1", () => console.log(`미리보기: http://localhost:${PORT}`));
