// PoE1 영어 이름 → 한글 이름 (게임 데이터 기준)
// 준비물 (node scripts/fetch-gamedata.mjs 로 받아요):
//  - raw/repoe/base_items_{en,ko}.json, uniques_{en,ko}.json, gems_{en,ko}.json : RePoE(게임 데이터 추출본)
//  - raw/gamedata/poe1/tables/{English,Korean}/Words.json, MonsterVarieties.json, AlternatePassiveSkills.json : GGG 업데이트 서버의 게임 데이터
// 화폐·젬·점술 카드·조각 등은 base_items, 변형 젬은 gems, 고유 아이템은 uniques → Words(고유 아이템 이름 목록), 야수는 MonsterVarieties 에서 찾아요.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAW = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "raw");
const read = (f) => JSON.parse(fs.readFileSync(path.join(RAW, f), "utf8"));
const readOpt = (f) => { try { return read(f); } catch { return null; } };

// 게임 데이터 표 두 개(영어·한글)를 같은 줄끼리 이어 영어 → 한글 표로
export function tablePairs(game, table, enCol, koCol = enCol) {
  const en = readOpt(`gamedata/${game}/tables/English/${table}.json`);
  const ko = readOpt(`gamedata/${game}/tables/Korean/${table}.json`);
  const out = new Map();
  if (!en || !ko || en.length !== ko.length) return out;
  en.forEach((row, i) => {
    const e = row[enCol], k = ko[i][koCol];
    if (e && k && e !== k && !out.has(e)) out.set(e, k);
  });
  return out;
}

export function poe1KoNames() {
  const map = new Map(); // 영어 이름 -> { base?: 한글, unique?: 한글 }
  const add = (en, ko, kind) => {
    if (!en || !ko || en === ko) return;
    const e = map.get(en) || {};
    if (!e[kind]) e[kind] = ko;
    map.set(en, e);
  };
  const bEn = read("repoe/base_items_en.json"), bKo = read("repoe/base_items_ko.json");
  for (const [id, it] of Object.entries(bEn)) if (bKo[id]) add(it.name, bKo[id].name, "base");
  const gEn = read("repoe/gems_en.json"), gKo = read("repoe/gems_ko.json");
  for (const [id, g] of Object.entries(gEn)) {
    const k = gKo[id];
    if (!k) continue;
    add(g.display_name, k.display_name, "base");
    if (g.active_skill && k.active_skill) add(g.active_skill.display_name, k.active_skill.display_name, "base");
  }
  const uEn = read("repoe/uniques_en.json"), uKo = read("repoe/uniques_ko.json");
  for (const [k, it] of Object.entries(uEn)) if (uKo[k]) add(it.name, uKo[k].name, "unique");
  // 게임 데이터 표 (Words: 한글은 두 번째 칸 Text2)
  for (const [e, k] of tablePairs("poe1", "Words", "Text", "Text2")) add(e, k, "unique");
  // 영어도 보이는 이름이 Text2 에 있는 경우가 있어요 (예: Text "Will of Chaos" / Text2 "Ambition")
  for (const [e, k] of tablePairs("poe1", "Words", "Text2")) add(e, k, "unique");
  for (const [e, k] of tablePairs("poe1", "MonsterVarieties", "Name")) add(e, k, "base");
  // unique = 고유 아이템으로 찾기 우선, 그 밖에는 일반 아이템 이름
  return (enName, prefer) => {
    const e = map.get(enName);
    if (!e) return null;
    return prefer === "unique" ? e.unique || e.base || null : e.base || e.unique || null;
  };
}
