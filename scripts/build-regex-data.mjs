// 정규식 생성기에 쓸 옵션 목록(영어·한글)을 만들어 data/regex-data.js 로 저장합니다.
//  - PoE1 지도 옵션: RePoE(3.30) 게임 데이터 — raw/repoe/mods.json, st_en.json, st_ko.json
//      https://repoe-fork.github.io/mods.min.json, stat_translations.min.json, Korean/stat_translations.min.json
//  - PoE2 경로석·서판 옵션: RePoE PoE2 옵션 목록(raw/repoe/poe2_mods.json) + 게임의 옵션 문구 파일(영어·한글)
//      raw/gamedata/poe2/files/data@statdescriptions@*.csd  (node scripts/fetch-gamedata.mjs 로 받아요)
// 옵션마다 "다른 옵션에는 없는 가장 짧은 글자 조각"을 미리 찾아 둬요. 게임 검색창은 글자 수 제한이 있어서 짧을수록 좋아요.
//
// 실행: node scripts/build-regex-data.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "data", "regex-data.js");
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(RAW, f), "utf8"));

// ───────── 공통: 글자 다듬기와 "겹치지 않는 가장 짧은 조각" 찾기 ─────────
const norm = (s) => s.replace(/\s+/g, " ").trim();
// 정규식에서 특별한 뜻이 있는 글자는 조각에 넣지 않아요 (넣으면 따로 처리해야 해서 길어져요)
// 단 "#"(숫자 자리)이 가운데에 끼는 건 허용해요. 화면에서 정규식으로 만들 때 \d+ (숫자 여러 개)로 바꿔요.
const SPECIAL = /[.+*?()[\]{}|\\^$!"]/;

// 너무 짧은 조각은 아이템 이름 같은 다른 글자에 우연히 걸릴 수 있어서 최소 길이를 둬요 (한글은 한 글자에 뜻이 많아서 2글자)
function shortestUnique(text, others, minLen) {
  const t = text.toLowerCase();
  const pool = others.map((o) => o.toLowerCase());
  for (let len = minLen; len <= t.length; len++) {
    for (let i = 0; i + len <= t.length; i++) {
      const s = t.slice(i, i + len);
      if (SPECIAL.test(s) || /^[ #]|[ #]$/.test(s)) continue;
      if (s.replace(/[ #']/g, "").length < minLen) continue; // 공백·숫자 자리를 빼고도 글자가 충분해야 해요 ("a f" 같은 건 너무 흔해요)
      if (!pool.some((o) => o.includes(s))) return s;
    }
  }
  return null;
}

// 옵션(여러 줄일 수 있음)마다, 그 옵션의 줄 중 하나에서 다른 옵션에는 없는 가장 짧은 조각을 골라요.
// 단, 같은 문장을 통째로 품고 있는 다른 옵션(예: "몬스터가 명중 시 중독" + 다른 효과)은 같이 걸려도 괜찮다고 봐요.
// 그런 옵션이 있으면 shared 에 개수를 적어 두고, 화면에서 "비슷한 옵션도 함께 걸려요"라고 알려 줘요.
function addKeys(mods, lang, noise = []) {
  const low = mods.map((m) => m[lang].map((l) => l.toLowerCase()));
  mods.forEach((m, i) => {
    let best = null, bestShared = 0;
    for (const line of m[lang]) {
      const L = line.toLowerCase();
      const others = [];
      let shared = 0;
      low.forEach((lines, j) => {
        if (j === i) return;
        if (lines.some((o) => o.includes(L))) { shared++; return; } // 같은 문장을 품은 옵션은 비교에서 빼요
        others.push(...lines);
      });
      const k = shortestUnique(line, others.concat(noise), lang === "ko" ? 2 : 3);
      if (k && (!best || shared < bestShared || (shared === bestShared && k.length < best.length))) { best = k; bestShared = shared; }
    }
    m[lang + "Key"] = best; // 못 찾으면 null (화면에서 고를 수 없게 표시)
    if (bestShared) m[lang + "Shared"] = bestShared;
  });
}

// ───────── PoE1 지도 옵션 (RePoE) ─────────
function buildPoe1Maps() {
  const mods = readJson("repoe/mods.json");
  const en = readJson("repoe/st_en.json");
  const ko = readJson("repoe/st_ko.json");
  const idx = new Map();
  en.forEach((e, i) => e.ids.forEach((id) => { if (!idx.has(id)) idx.set(id, i); }));
  const clean = (s) => s.replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1").replace(/\{\d+(:[^}]*)?\}/g, "#");
  const pick = (entry, lang, val) => {
    const arr = entry[lang];
    const c = arr.find((t) => t.condition.every((cd, j) => j > 0 || ((cd.min == null || val >= cd.min) && (cd.max == null || val <= cd.max)))) || arr[0];
    return clean(c.string).split("\n").map(norm);
  };
  const list = Object.entries(mods).filter(([k, v]) => /^Map/.test(k) && v.domain === "area" && ["prefix", "suffix"].includes(v.generation_type)
    && v.spawn_weights.some((w) => w.weight > 0 && (w.tag === "default" || w.tag === "uber_tier_map")));
  const out = new Map();
  for (const [id, v] of list) {
    const m = { en: [], ko: [] };
    const used = new Set();
    for (const s of v.stats) {
      const i = idx.get(s.id);
      if (i == null || used.has(i)) continue; // 화면에 안 보이는 숨은 수치는 번역이 없어요
      used.add(i);
      const val = s.max || s.min;
      m.en.push(...pick(en[i], "English", val));
      m.ko.push(...pick(ko[i], "Korean", val));
    }
    if (!m.en.length) continue;
    const key = m.en.join(" / ");
    const uber = !v.spawn_weights.some((w) => w.tag === "default" && w.weight > 0);
    if (out.has(key)) { if (!uber) out.get(key).uber = false; continue; }
    out.set(key, { id, gt: v.generation_type, uber, ...m });
  }
  const arr = [...out.values()].sort((a, b) => a.en[0].localeCompare(b.en[0]));
  // 지도 아이템에 늘 보이는 다른 줄들 (이 글자와 겹치면 안 돼요)
  addKeys(arr, "en", ["Item Quantity", "Item Rarity", "Monster Pack Size", "Map Tier", "Travel to this Map by using it in a personal Map Device"]);
  addKeys(arr, "ko");
  return arr;
}

// ───────── PoE2 경로석·서판 옵션 (게임 데이터) ─────────
// 게임의 옵션 문구 파일(.csd)을 읽어요. 모양:
//   description
//   	2 stat_a stat_b          ← 이 문구가 다루는 수치들
//   	2                        ← 영어 문구 수
//   		1|# # "{0}% increased ..."   ← 수치마다 조건(범위) + 문구
//   	lang "Korean"
//   	1
//   		# "..."
function parseCsd(file) {
  const b = fs.readFileSync(path.join(RAW, "gamedata", "poe2", "files", file));
  const text = b.toString(b[0] === 0xff && b[1] === 0xfe ? "utf16le" : "utf8").replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^description\b/.test(lines[i].trim())) continue;
    const ids = lines[++i].trim().split(/\s+/).slice(1);
    const d = { ids, English: [], Korean: [] };
    let lang = "English";
    while (i + 1 < lines.length) {
      let l = lines[i + 1].trim();
      const lm = l.match(/^lang "([^"]+)"$/);
      if (lm) { lang = lm[1]; i++; continue; }
      if (!/^\d+$/.test(l)) break;
      const n = Number(l); i++;
      for (let k = 0; k < n; k++) {
        const row = lines[++i].trim();
        const m = row.match(/^(.*?)"(.*)"(.*)$/);
        if (!m) continue;
        const cond = m[1].trim().split(/\s+/).filter(Boolean);
        if (lang === "English" || lang === "Korean") d[lang].push({ cond, str: m[2] });
      }
    }
    out.push(d);
  }
  return out;
}
// 조건 하나 ("#", "1|#", "#|-1", "5", "!0")에 값이 맞는지
function condOk(c, v) {
  if (c === "#") return true;
  if (c.startsWith("!")) return v !== Number(c.slice(1));
  if (c.includes("|")) { const [lo, hi] = c.split("|"); return (lo === "#" || v >= Number(lo)) && (hi === "#" || v <= Number(hi)); }
  return v === Number(c);
}
function buildPoe2(csdFiles, filter, noiseEn, noiseKo) {
  // 앞에 있는 파일이 우선 (서판 문구 파일 → 지도 문구 파일 → 일반 문구 파일)
  const byId = new Map();
  for (const f of csdFiles) for (const d of parseCsd(f)) for (const id of d.ids) if (!byId.has(id)) byId.set(id, d);
  const clean = (s) => norm(s.replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2").replace(/\[([^\]]+)\]/g, "$1")
    .replace(/\{\d*(:[^}]*)?\}/g, "#").replace(/\\n/g, " ")
    .replace(/[+-]?\(?\d+(\.\d+)?(-\d+(\.\d+)?)?\)?/g, "#").replace(/#+/g, "#").replace(/(^| )%/g, "$1#%")); // 글자 속 숫자도 # (예전 자료와 같게)
  const render = (d, lang, vals) => {
    const v = (d[lang].find((e) => e.cond.every((c, j) => condOk(c, vals[j] ?? 0))) || null);
    return v ? v.str.split("\\n").map(clean).filter((s) => s && s !== "ignore") : [];
  };
  const mods = readJson("repoe/poe2_mods.json");
  const out = new Map();
  for (const [id, v] of Object.entries(mods)) {
    if (!filter(v)) continue;
    const m = { en: [], ko: [] };
    const used = new Set();
    for (const s of v.stats) {
      const d = byId.get(s.id);
      if (!d || used.has(d)) continue; // 화면에 안 보이는 숨은 수치는 문구가 없어요
      used.add(d);
      const vals = d.ids.map((x) => { const st = v.stats.find((y) => y.id === x); return st ? st.max || st.min : 0; });
      m.en.push(...render(d, "English", vals));
      m.ko.push(...render(d, "Korean", vals));
    }
    if (!m.en.length || m.en.length !== m.ko.length) continue;
    const key = [...m.en].sort().join(" / ");
    const level = v.required_level || 0;
    if (out.has(key)) { if (level < out.get(key).level) out.get(key).level = level; continue; } // 등급만 다른 같은 옵션은 하나로
    out.set(key, { gt: v.generation_type, level, ...m });
  }
  const arr = [...out.values()].sort((x, y) => x.en[0].localeCompare(y.en[0]));
  addKeys(arr, "en", noiseEn);
  addKeys(arr, "ko", noiseKo);
  return arr;
}
const PRE_SUF = (v) => ["prefix", "suffix"].includes(v.generation_type);
// 경로석: 지역(area) 옵션 전부 (게임 데이터에 출현 정보가 비어 있는 옵션도 경로석에 붙어요)
const isWaystone = (v) => v.domain === "area" && PRE_SUF(v);
const isTablet = (v) => v.domain === "tablet" && PRE_SUF(v);
const CSD = (...names) => names.map((n) => "data@statdescriptions@" + n + ".csd");

const data = {
  generated: new Date().toISOString().slice(0, 10),
  poe1: { map: buildPoe1Maps() },
  poe2: {
    waystone: buildPoe2(CSD("map_stat_descriptions", "endgame_map_stat_descriptions", "stat_descriptions"), isWaystone, ["Waystone Tier", "Item Rarity", "Monster Pack Size", "Revives Available"], []),
    tablet: buildPoe2(CSD("tablet_stat_descriptions", "map_stat_descriptions", "stat_descriptions"), isTablet, ["Uses Remaining"], []),
  },
};
for (const [g, pools] of Object.entries(data)) {
  if (g === "generated") continue;
  for (const [name, arr] of Object.entries(pools)) {
    const miss = arr.filter((m) => !m.enKey || !m.koKey).length;
    console.log(`${g} ${name}: 옵션 ${arr.length}개 (조각을 못 찾은 것 ${miss}개)`);
  }
}
// 날짜 말고 바뀐 내용이 없으면 파일을 그대로 둬요 (매주 자동 갱신 때 쓸데없는 기록이 생기지 않게)
const body = (d) => JSON.stringify({ ...d, generated: "" });
try {
  const old = JSON.parse(fs.readFileSync(OUT, "utf8").match(/window\.REGEX_DATA = (.*);\s*$/s)[1]);
  if (body(old) === body(data)) { console.log("바뀐 내용 없음 — 파일을 그대로 둬요"); process.exit(0); }
} catch { /* 예전 파일이 없거나 모양이 다르면 새로 써요 */ }
fs.writeFileSync(OUT, "// 자동 생성 파일입니다. scripts/build-regex-data.mjs 를 다시 실행해서 만드세요.\nwindow.REGEX_DATA = " + JSON.stringify(data) + ";\n");
console.log(`저장: ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
