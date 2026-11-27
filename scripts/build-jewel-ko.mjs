// 무궁한 주얼 계산기(timeless 폴더)의 한글 자료를 만들어 timeless/static/ko/jewel-ko.json 으로 저장합니다.
//  - 패시브 트리 이름·효과(한글): RePoE Korean/passive_skill_trees/Default.min.json (raw/repoe/tree_ko.json)
//  - 효과 문구(한글): RePoE Korean/stat_translations.min.json, passive_skill.min.json, passive_skill_aura.min.json
//      (raw/repoe/st_ko.json, st_ko_passive_skill.json, st_ko_passive_skill_aura.json)
//  - 계산기 원본이 쓰는 영어 문구 목록(어떤 능력치가 필요한지): raw/tj/src/data/embedded/*.json.gz (vilsol/timeless-jewels)
//  - 무궁한 주얼 전용 패시브 이름(영어·한글): 게임 데이터 AlternatePassiveSkills 표 (raw/gamedata/poe1, node scripts/fetch-gamedata.mjs)
//
// 실행: node scripts/build-jewel-ko.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { tablePairs } from "./lib/names-poe1.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "timeless", "static", "ko", "jewel-ko.json");
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(RAW, f), "utf8"));
const readGz = (f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(RAW, "tj", "src", "data", "embedded", f))).toString());

// ───────── 1) 한글 문구 → 계산기가 쓰는 모양으로 바꾸기 ─────────
// RePoE: { ids, Korean: [{ condition:[{min,max,negated}], format:["+#","#","ignore"], index_handlers:[[...]], string:"생명력 최대치 {0}" }] }
// 계산기: { ids, list: [{ conditions:[...], index_handlers:[[...]], string:"생명력 최대치 {0:+d}" }] }
function convert(entry) {
  return {
    ids: entry.ids,
    list: entry.Korean.map((k) => ({
      conditions: (k.condition || []).map((c) => ({ min: c.min, max: c.max, negated: !!c.negated })),
      index_handlers: k.index_handlers || [],
      string: k.string
        .replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1") // [키워드|글자] → 글자
        .replace(/\{(\d+)\}/g, (m, i) => (k.format?.[i] === "+#" ? `{${i}:+d}` : `{${i}}`)),
      format: k.format || [],
    })),
  };
}
const koFiles = ["repoe/st_ko.json", "repoe/st_ko_passive_skill.json", "repoe/st_ko_passive_skill_aura.json"];
const koDescriptors = koFiles.flatMap((f) => readJson(f)).filter((e) => e.Korean?.length).map(convert);

// 계산기가 실제로 쓰는 능력치만 남겨요 (파일 크기를 줄이려고)
const enFiles = ["stat_descriptions.json.gz", "passive_skill_stat_descriptions.json.gz", "passive_skill_aura_stat_descriptions.json.gz"];
const neededIds = new Set(enFiles.flatMap((f) => readGz(f).descriptors.flatMap((d) => d.ids)));
const used = koDescriptors.filter((d) => d.ids.some((id) => neededIds.has(id)));

// ───────── 2) 패시브 트리 이름·효과 (한글) ─────────
const HANDLERS = {
  negate: -1, divide_by_one_hundred: 100, per_minute_to_per_second: 60, milliseconds_to_seconds: 1000, deciseconds_to_seconds: 10,
  times_twenty: 1 / 20, divide_by_one_thousand: 1000, divide_by_twelve: 12, divide_by_six: 6, "30%_of_value": 100 / 30,
  old_leech_percent: 1, old_leech_permyriad: 10000, per_minute_to_per_second_2dp_if_required: 60, milliseconds_to_seconds_2dp_if_required: 1000,
  divide_by_ten_0dp: 10, divide_by_two_0dp: 2, times_one_point_five: 1 / 1.5,
};
const byId = new Map();
for (const d of koDescriptors) for (const id of d.ids) if (!byId.has(id)) byId.set(id, d);

// 효과 하나를 문장으로: 그 문구가 다루는 능력치 값들을 넣어요
function render(desc, values) {
  const entry = desc.list.find((e) => e.conditions.every((c, i) => {
    const v = values[i] ?? 0;
    let ok = (c.min === undefined || v >= c.min) && (c.max === undefined || v <= c.max);
    return c.negated ? !ok : ok;
  }));
  if (!entry) return null;
  return entry.string.replace(/\{(\d+)(?::\+d)?\}/g, (m, i) => {
    let v = values[i] ?? 0;
    for (const h of entry.index_handlers?.[i] || []) v = v / (HANDLERS[h] || 1);
    v = parseFloat(v.toFixed(2));
    return m.includes(":+d") && v > 0 ? `+${v}` : String(v);
  });
}

const treeKo = readJson("repoe/tree_ko.json").passives;
const tree = {};
let lines = 0, missing = 0;
for (const [hash, p] of Object.entries(treeKo)) {
  const stats = p.stats || {};
  const done = new Set();
  const out = [];
  for (const id of Object.keys(stats)) {
    if (done.has(id)) continue;
    const desc = byId.get(id);
    if (!desc) { missing++; continue; }
    desc.ids.forEach((x) => done.add(x));
    const text = render(desc, desc.ids.map((x) => stats[x] ?? 0));
    if (text) { out.push(...text.split("\n")); lines++; }
  }
  tree[hash] = { n: p.name, s: out };
}

// ───────── 3) 무궁한 주얼이 바꿔 놓는 패시브 이름 (영어 → 한글) ─────────
//  ① 영어·한글 패시브 트리에서 같은 패시브의 이름끼리 (예: "Fire Damage" → "화염 피해")
//  ② 게임 데이터 AlternatePassiveSkills 표에서 (예: "Divine Flesh" → "신성한 육체")
const treeEn = readGz("SkillTree.json.gz").nodes;
const altNames = {};
for (const [hash, n] of Object.entries(treeEn)) {
  const k = treeKo[hash];
  if (n.name && k?.name && n.name !== k.name && !altNames[n.name]) altNames[n.name] = k.name;
}
{
  const pairs = tablePairs("poe1", "AlternatePassiveSkills", "Name");
  if (!pairs.size) console.warn("raw/gamedata/poe1 게임 데이터가 없어 일부 이름은 영어로 남아요 (node scripts/fetch-gamedata.mjs)");
  const altSkills = readGz("alternate_passive_skills.json.gz");
  const wanted = new Set(altSkills.map((a) => a.Name).filter(Boolean));
  for (const en of wanted) if (!altNames[en] && pairs.get(en)) altNames[en] = pairs.get(en);
  const miss = [...wanted].filter((n) => !altNames[n]);
  console.log(`무궁한 주얼 패시브 이름 ${wanted.size}개 중 한글 ${wanted.size - miss.length}개` + (miss.length ? ` (영어로 남는 것 예: ${miss.slice(0, 5).join(", ")})` : ""));
}

const json = JSON.stringify({ tree, altNames, descriptors: used.map(({ ids, list }) => ({ ids, list: list.map(({ format, ...rest }) => rest) })) });
// 계산기가 이 문장을 HTML 그대로({@html}) 그리므로, 태그·특수문자가 섞여 들어오면 저장하지 않고 멈춰요
const bad = json.match(/.{0,30}[<>&].{0,30}/);
if (bad) throw new Error(`번역 문장에 <, >, & 가 들어 있어 저장하지 않았어요: ${bad[0]}`);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, json);
console.log(`패시브 ${Object.keys(tree).length}개 (효과 문장 ${lines}줄, 번역 없는 능력치 ${missing}개), 효과 문구 ${used.length}개`);
console.log(`저장: ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
