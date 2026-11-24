// PoE1 액트 지역 레이아웃 그림을 받아 assets/layouts/poe1/ 에 저장하고,
// 액트 가이드의 단계별 지역(한글 이름)과 짝지어 data/layouts-poe1.js 로 저장합니다.
//  - 그림: Engineering Eternity(Treb)가 만든 지역 레이아웃 그림 (JusKillmeQik/PoE-Leveling-Guide 저장소에 있는 것)
//    ※ 그림은 그 사람의 작업물이라, 사이트를 공개하기 전에 허락을 받아야 해요.
//  - 지역 이름 영어↔한글: RePoE world_areas (raw/repoe/world_areas_en.json, world_areas_ko.json)
//
// 실행: node scripts/build-layouts.mjs   (이미 받은 그림은 다시 받지 않아요)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IMG_DIR = path.join(ROOT, "assets", "layouts", "poe1");
const OUT = path.join(ROOT, "data", "layouts-poe1.js");
const REPO = "JusKillmeQik/PoE-Leveling-Guide";
const HEADERS = { "User-Agent": "exile-guide-fan-site (personal, non-commercial)" };

// 1) 그림 목록 받기 (images/Act N/지역이름_Seed_K.jpg)
const tree = await (await fetch(`https://api.github.com/repos/${REPO}/git/trees/main?recursive=1`, { headers: HEADERS })).json();
const files = tree.tree.filter((t) => /^images\/Act \d+\/.+\.(jpg|png)$/i.test(t.path)).map((t) => t.path);
console.log(`그림 ${files.length}장`);

// 2) 받아서 저장 (파일 이름은 영어 소문자·하이픈으로)
const slug = (s) => s.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const byAct = {}; // act번호 -> [{ name: "Toxic Conduits", seed: 1, file: "act8/toxic-conduits-1.jpg" }]
for (const p of files) {
  const m = p.match(/^images\/Act (\d+)\/(.+)_Seed_(\d+)\.(jpg|png)$/i);
  if (!m) continue;
  const [, act, name, seed, ext] = m;
  const rel = `act${act}/${slug(name)}-${seed}.${ext.toLowerCase()}`;
  const dest = path.join(IMG_DIR, rel);
  if (!fs.existsSync(dest)) {
    const r = await fetch(`https://raw.githubusercontent.com/${REPO}/main/${p.split("/").map(encodeURIComponent).join("/")}`, { headers: HEADERS });
    if (!r.ok) { console.warn("못 받음:", p, r.status); continue; }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
    await new Promise((res) => setTimeout(res, 150));
  }
  (byAct[act] = byAct[act] || []).push({ name, seed: Number(seed), file: rel });
}

// 3) 지역 이름 영어↔한글 (같은 순서의 영어판·한글판 목록)
const toArr = (x) => (Array.isArray(x) ? x : Object.entries(x).map(([id, v]) => ({ id, ...v })));
const en = toArr(JSON.parse(fs.readFileSync(path.join(ROOT, "raw", "repoe", "world_areas_en.json"), "utf8")));
const ko = toArr(JSON.parse(fs.readFileSync(path.join(ROOT, "raw", "repoe", "world_areas_ko.json"), "utf8")));
const koById = new Map(ko.map((a) => [a.id, a.name]));
const norm = (s) => s.toLowerCase().replace(/^the /, "").replace(/'/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// 4) 가이드 데이터의 단계 지역 이름 → 그림
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "data", "poe1.js"), "utf8"), sandbox);
const guide = sandbox.window.GUIDE_POE1;
const out = {}; // "a1" -> { "물결 섬": { en, imgs: [...] } }
const missing = [];
for (const act of guide.acts) {
  const actNo = Number(act.id.slice(1));
  const areas = en.filter((a) => a.act === actNo && /^\d+_\d+/.test(a.id) && !a.is_town);
  const imgs = byAct[actNo] || [];
  const map = (out[act.id] = {});
  for (const step of act.steps) {
    // "지하실 1층 · 2층" 처럼 줄여 쓴 건 "지하실 2층"으로 풀어요
    const parts = step.zone.split(/→|·/).map((s) => s.trim()).filter(Boolean);
    const zones = parts.map((z, i) => (/^\d+층$/.test(z) && i > 0 ? parts[i - 1].replace(/\s*\d+층$/, "") + " " + z : z));
    for (const zoneKo of zones) {
      if (map[zoneKo]) continue;
      // 한글 이름 → 영어 이름 (그 장의 지역 중에서). "루나리스 사원"처럼 층을 생략했으면 1층으로 봐요
      const same = (a, name) => (koById.get(a.id) || "").replace(/\s+/g, "") === name.replace(/\s+/g, "");
      const area = areas.find((a) => same(a, zoneKo)) || areas.find((a) => same(a, zoneKo + " 1층"));
      if (!area) { missing.push(`${act.name} ${zoneKo} (지역 이름 없음)`); continue; }
      const found = imgs.filter((i) => norm(i.name) === norm(area.name)).sort((a, b) => a.seed - b.seed);
      if (!found.length) { missing.push(`${act.name} ${zoneKo} = ${area.name} (그림 없음)`); continue; }
      map[zoneKo] = { en: area.name, imgs: found.map((i) => i.file) };
    }
  }
}
fs.writeFileSync(OUT, "// 자동 생성 파일입니다. scripts/build-layouts.mjs 를 다시 실행해서 만드세요.\n// 레이아웃 그림: Engineering Eternity(Treb)\nwindow.LAYOUTS_POE1 = " + JSON.stringify(out) + ";\n");
const count = Object.values(out).reduce((n, m) => n + Object.keys(m).length, 0);
console.log(`그림이 있는 지역 ${count}곳, 저장: ${path.relative(ROOT, OUT)}`);
if (missing.length) console.log("짝을 못 찾은 지역:\n  " + missing.join("\n  "));
