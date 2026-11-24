// 유배자 길잡이를 내 컴퓨터에서 보는 간단한 서버입니다.
// 실행: node serve.mjs  → 브라우저에서 http://localhost:8081
// 화면이 현재 교환비(data/live-poe1.js)를 읽을 때, 받은 지 하루(24시간)가 지났으면 poe.ninja에서 새로 받아요.
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { updateLive, LIVE_FILE } from "./scripts/live.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
const PORT = Number(process.env.PORT) || 8081;

http
  .createServer(async (req, res) => {
    let urlPath;
    try { urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return res.writeHead(400).end(); }
    const file = path.join(ROOT, urlPath.endsWith("/") ? urlPath + "index.html" : urlPath);
    // 사이트 폴더 밖, 숨김 폴더(.git 등), 원본 시세 기록(raw), 분석 프로그램(scripts)은 보여 주지 않아요
    const rel = path.relative(ROOT, file);
    if (rel.startsWith("..") || path.isAbsolute(rel) || rel.split(path.sep).some((p) => p.startsWith(".")) || /^(raw|scripts)([\\/]|$)/.test(rel) || rel === "serve.mjs") {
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
