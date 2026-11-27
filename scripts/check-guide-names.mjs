// 액트 가이드(data/poe1.js, poe2.js)의 지역 이름이 게임 데이터(WorldAreas)의 한글 이름과 맞는지 확인합니다.
// 패치로 지역 이름이 바뀌면 여기서 알려 줘요. (고치지는 않아요)
// 준비물: raw/gamedata/<게임>/tables/Korean/WorldAreas.json (node scripts/fetch-gamedata.mjs)
// 실행: node scripts/check-guide-names.mjs
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const w = {};
vm.runInNewContext(["poe1", "poe2"].map((g) => fs.readFileSync(path.join(ROOT, "data", g + ".js"), "utf8")).join("\n"), { window: w });

// 단계의 지역 이름 펼치기 ("지하실 1층 · 2층" → 두 지역) — 화면 코드와 같은 규칙
const zonesOf = (s) => {
  const parts = s.zone.split(/→|·/).map((z) => z.trim()).filter(Boolean);
  return parts.map((z, i) => (/^\d+층$/.test(z) && i > 0 ? parts[i - 1].replace(/\s*\d+층$/, "") + " " + z : z));
};

let bad = 0;
for (const [g, G] of [["poe1", w.GUIDE_POE1], ["poe2", w.GUIDE_POE2]]) {
  const file = path.join(ROOT, "raw", "gamedata", g, "tables", "Korean", "WorldAreas.json");
  if (!fs.existsSync(file)) { console.log(`${g}: 게임 데이터가 없어 건너뛰어요`); continue; }
  const names = new Set(JSON.parse(fs.readFileSync(file, "utf8")).map((x) => x.Name.replace(/\s+/g, "")));
  // "부패의 사원"처럼 층으로 나뉜 지역을 묶어 부른 이름도 맞는 걸로 봐요
  const ok = (z) => { const n = z.replace(/\s+/g, ""); return names.has(n) || names.has(n + "1층"); };
  const miss = [];
  let n = 0;
  for (const a of G.acts) {
    if (!ok(a.town)) miss.push(`${a.name} 마을: ${a.town}`);
    for (const s of a.steps) for (const z of zonesOf(s)) { n++; if (!ok(z)) miss.push(`${a.name}: ${z}`); }
  }
  bad += miss.length;
  console.log(`${g}: 지역 ${n}개 확인, 게임 데이터와 다른 이름 ${miss.length}개${miss.length ? " → " + miss.join(" | ") : ""}`);
}
if (bad) console.log("::warning::액트 가이드의 지역 이름 일부가 게임 데이터와 달라요. 패치로 이름이 바뀌었는지 확인해 주세요.");
