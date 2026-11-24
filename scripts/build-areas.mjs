// 게임 기록 파일의 지역 코드(예: "1_1_2")를 액트 가이드의 장·지역 이름과 짝지어 data/areas-poe1.js 로 저장합니다.
// 오버레이 앱이 "지역에 들어가면 그 단계로 자동으로 넘기기"에 써요.
//  - 지역 코드·이름: RePoE world_areas (raw/repoe/world_areas_en.json, world_areas_ko.json)
//
// 실행: node scripts/build-areas.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "areas-poe1.js");
const toArr = (x) => (Array.isArray(x) ? x : Object.entries(x).map(([id, v]) => ({ id, ...v })));
const en = toArr(JSON.parse(fs.readFileSync(path.join(ROOT, "raw", "repoe", "world_areas_en.json"), "utf8")));
const ko = toArr(JSON.parse(fs.readFileSync(path.join(ROOT, "raw", "repoe", "world_areas_ko.json"), "utf8")));
const koById = new Map(ko.map((a) => [a.id, a.name]));

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "data", "poe1.js"), "utf8"), sandbox);
const guide = sandbox.window.GUIDE_POE1;

// 단계의 지역 이름 펼치기 ("지하실 1층 · 2층" → "지하실 1층", "지하실 2층")
const zonesOf = (s) => {
  const parts = s.zone.split(/→|·/).map((z) => z.trim()).filter(Boolean);
  return parts.map((z, i) => (/^\d+층$/.test(z) && i > 0 ? parts[i - 1].replace(/\s*\d+층$/, "") + " " + z : z));
};
const squash = (s) => (s || "").replace(/\s+/g, "");

const out = {};
for (const act of guide.acts) {
  const actNo = Number(act.id.slice(1));
  // 액트 1~10의 일반 지역 코드는 "1_1_2", "2_6_7_1" 처럼 생겼어요
  const areas = en.filter((a) => a.act === actNo && /^\d_\d+_/.test(a.id));
  for (const a of areas) {
    const name = koById.get(a.id);
    if (a.is_town) { out[a.id] = { act: act.id, town: true, ko: name, en: a.name }; continue; }
    // 이 지역이 나오는 첫 단계 (층을 생략한 경우도 같이)
    const idx = act.steps.findIndex((s) => zonesOf(s).some((z) => squash(z) === squash(name) || squash(z + " 1층") === squash(name)));
    out[a.id] = { act: act.id, step: idx, ko: name, en: a.name };
  }
}
fs.writeFileSync(OUT, "// 자동 생성 파일입니다. scripts/build-areas.mjs 를 다시 실행해서 만드세요.\nwindow.AREAS_POE1 = " + JSON.stringify(out) + ";\n");
const vals = Object.values(out);
console.log(`지역 ${vals.length}곳 (마을 ${vals.filter((v) => v.town).length}곳, 가이드 단계와 짝지은 곳 ${vals.filter((v) => v.step >= 0).length}곳), 저장: ${path.relative(ROOT, OUT)}`);
console.log("단계가 없는 지역(지나가기만 하는 곳 등):", vals.filter((v) => !v.town && v.step < 0).map((v) => v.ko).join(", "));
