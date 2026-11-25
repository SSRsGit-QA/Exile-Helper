// PoE2 지역 지형 그림을 poe2way.com 지도 페이지에서 받아 private/poe2way-maps/ 에 저장합니다.
// ⚠️ 내 컴퓨터의 오버레이에서 나 혼자 보려고 받는 거예요. poe2way가 만든 작업물이라
//    공개 사이트(dist)나 git 기록에는 넣지 않아요(.gitignore에 private/ 등록). 다른 사람에게 나눠 주지 마세요.
//
// 실행: node scripts/fetch-poe2way-maps.mjs        (이미 받은 지역은 건너뛰어요)
//       node scripts/fetch-poe2way-maps.mjs --all  (전부 다시 받기)
// 사이트에 부담을 주지 않게 한 장 받을 때마다 3초씩 쉬어요.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "private", "poe2way-maps");
const ALL = process.argv.includes("--all");

// 지역 코드 목록은 웹 액트 가이드의 지도 링크 자료에서 가져와요
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "data", "maplinks-poe2.js"), "utf8"), sandbox);
const areas = sandbox.window.MAPLINKS_POE2.areas;
const ids = [...new Set(Object.values(areas))];

fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 페이지 안의 지형 그림(<svg role="img">)을 통째로 꺼내요
function extractSvg(html) {
  const mark = html.indexOf('role="img" aria-labelledby');
  if (mark < 0) return null;
  const start = html.lastIndexOf("<svg", mark);
  const re = /<\/?svg\b/g;
  re.lastIndex = start;
  let depth = 0, m;
  while ((m = re.exec(html))) {
    if (m[0] === "<svg") depth++;
    else if (--depth === 0) return html.slice(start, m.index + 6);
  }
  return null;
}

// 웹페이지용 장식(클릭 버튼 표시, 숨긴 글자)을 빼고 혼자 열리는 그림 파일로 만들어요
function clean(svg) {
  return svg
    .replace(/^<svg /, '<svg xmlns="http://www.w3.org/2000/svg" ')
    .replace(/ (aria-labelledby|aria-label|aria-pressed|aria-hidden|role|tabindex|id)="[^"]*"/g, "")
    .replace(/;?cursor:pointer/g, "")
    .replace(/ style="touch-action:auto"/, "")
    .replace(/<text[^>]*visibility="hidden"[^>]*>[\s\S]*?<\/text>/g, "");
}

const index = {};
let got = 0, skipped = 0, failed = [];
for (const id of ids) {
  const file = path.join(OUT, id + ".svg");
  if (!ALL && fs.existsSync(file)) { index[id] = id + ".svg"; skipped++; continue; }
  try {
    const r = await fetch(`https://www.poe2way.com/maps/${id}?lang=ko`, {
      headers: { "User-Agent": "Mozilla/5.0 (personal overlay; 3s delay)" },
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const svg = extractSvg(await r.text());
    if (!svg) throw new Error("지형 그림 없음");
    fs.writeFileSync(file, clean(svg));
    index[id] = id + ".svg";
    got++;
    console.log(`✓ ${id} (${Math.round(svg.length / 1024)}KB)`);
  } catch (e) {
    failed.push(id);
    console.log(`✗ ${id}: ${e.message}`);
  }
  await wait(3000);
}

// 오버레이가 읽는 목록 (지역 이름 → 그림 파일)
const byName = {};
for (const [name, id] of Object.entries(areas)) if (index[id]) byName[name] = index[id];
fs.writeFileSync(path.join(OUT, "index.js"),
  "// fetch-poe2way-maps.mjs 가 만든 목록이에요. 개인용 — 공개하지 않아요.\nwindow.POE2WAY_MAPS = " + JSON.stringify(byName) + ";\n");
console.log(`\n받음 ${got} · 이미 있음 ${skipped} · 실패 ${failed.length}${failed.length ? " (" + failed.join(", ") + ")" : ""}`);
