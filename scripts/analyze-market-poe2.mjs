// PoE2 지난 리그 시세 분석기
// scripts/fetch-poe2-history.mjs 가 받아 둔 raw/poe2/ 기록을 읽어서
// "시즌 시작 후 D+N에 사서 며칠 뒤에 팔았다면 오른 적이 많은 아이템"을 찾아 data/market-poe2.js로 저장합니다.
// PoE1 분석기(analyze-market.mjs)와 같은 방식이고, 결과 파일 모양도 같아요.
//
// 실행: node scripts/analyze-market-poe2.mjs
// 준비물: raw/poe2/<리그>/... (fetch-poe2-history.mjs), raw/poe2db/autocomplete_us.json·autocomplete_kr.json (poe2db 이름 목록)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW = path.join(ROOT, "raw", "poe2");
const OUT = path.join(ROOT, "data", "market-poe2.js");

const LEAGUES = [ // 최신순
  { name: "Forbidden Rites", ko: "금단의 의식", ver: "0.5.5", dir: "Forbidden_Rites" },
  { name: "Runes of Aldur", ko: "알두르의 룬", ver: "0.5", dir: "Runes_of_Aldur" },
];

// 분석 기준 (리그가 2개뿐이라 두 리그 모두에서 오른 것만 골라요)
const MAX_DAY = 60;
const HOLDS = [1, 2, 3, 4, 5, 6, 7, 14, 21, 28];
const MAX_HOLD = Math.max(...HOLDS);
const BASES = ["divine", "exalted", "chaos"]; // 신성한 오브(기본) / 엑잘티드 오브 / 카오스 오브 기준
const MIN_PRICE_DIV = 0.05; // 사는 날 가격이 신성한 오브 0.05개 이상인 것만
const UP = 0.05;
const MIN_LEAGUES = 2;
const MIN_HIT_RATE = 1;
const MIN_MEDIAN = 0.10;
const KEEP = 30;
// 사는 날·파는 날 모두 실제 거래가 충분히 있었던 경우만 써요 (하루에 1개만 거래된 값은 튀기 쉬워서)
const MIN_UNITS = 5;   // 화폐류: 그날 거래된 개수
const MIN_LISTED = 5;  // 고유 아이템: 그날 매물 수

const TYPE_KO = {
  Currency: "화폐", Fragments: "조각", AbyssalBones: "심연 뼈", UncutGems: "미가공 젬", LineageSupportGems: "혈통 보조 젬",
  Essences: "에센스", SoulCores: "소울 코어", Idols: "우상", Runes: "룬", Omens: "징조", Expedition: "탐험", LiquidEmotions: "액체 감정",
  BreachCatalyst: "균열 촉매", Verisium: "베리시움", PrecursorTablets: "선도자 서판", Ritual: "의식", Delirium: "환영",
  UniqueWeapons: "고유 무기", UniqueArmours: "고유 방어구", UniqueAccessories: "고유 장신구", UniqueFlasks: "고유 플라스크",
  UniqueCharms: "고유 호신부", UniqueJewels: "고유 주얼", UniqueRelics: "고유 유물", UniqueTablets: "고유 서판",
};
function colorOf(type) {
  if (type.startsWith("Unique")) return "unique";
  if (type === "UncutGems" || type === "LineageSupportGems") return "gem";
  if (type === "Fragments") return "normal";
  return "currency";
}

// ───────── 한글 이름 (poe2db 검색 목록) ─────────
const PREFER = { unique: "UniqueItem", gem: "gemitem", currency: "item_currency" };
const ko = (() => {
  try {
    const us = JSON.parse(fs.readFileSync(path.join(ROOT, "raw", "poe2db", "autocomplete_us.json"), "utf8"));
    const kr = JSON.parse(fs.readFileSync(path.join(ROOT, "raw", "poe2db", "autocomplete_kr.json"), "utf8"));
    const slugKo = new Map(kr.map((x) => [x.value, x.label.trim()]));
    const byName = new Map();
    for (const x of us) { const n = x.label.trim(); if (!byName.has(n)) byName.set(n, []); byName.get(n).push({ cls: x.class, slug: x.value }); }
    return (en, color) => {
      const list = byName.get(en);
      if (!list) return null;
      const pick = list.find((x) => x.cls === PREFER[color]) || list[0];
      const k = slugKo.get(pick.slug);
      return k && k !== en ? k : null;
    };
  } catch { console.warn("raw/poe2db 이름 목록이 없어 한글 이름 없이 만듭니다."); return () => null; }
})();

const DAY_MS = 86400000;
const dayIndex = (date, start) => Math.round((Date.parse(date) - Date.parse(start)) / DAY_MS);
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const files = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);
const LEN = MAX_DAY + MAX_HOLD + 1;

// 하루 비어 있는 날은 앞날 값으로 채워요 (기록이 띄엄띄엄인 아이템이 많아서)
function fillGaps(p) { for (let d = 1; d < p.length - 1; d++) if (!p[d] && p[d - 1] && p[d + 1]) p[d] = p[d - 1]; return p; }

function loadLeague(L) {
  const dir = path.join(RAW, L.dir);
  // 신성한 오브 시세: 시즌 시작일과 그날그날 교환비(엑잘티드·카오스 몇 개 = 신성한 오브 1개)
  const div = readJson(path.join(dir, "exchange", "Currency", "divine-orb.json"));
  const start = div.pairs.flatMap((p) => p.history.map((h) => h.timestamp)).sort()[0].slice(0, 10);
  const perDiv = { exalted: new Float64Array(LEN), chaos: new Float64Array(LEN) };
  for (const p of div.pairs) if (perDiv[p.id]) for (const h of p.history) { const d = dayIndex(h.timestamp, start); if (d >= 0 && d < LEN) perDiv[p.id][d] = h.rate; }
  fillGaps(perDiv.exalted); fillGaps(perDiv.chaos);

  const series = new Map(); // 아이템 키 -> { name, base, type, p: 신성한 오브 기준 가격, seen, active }
  // 1) 화폐 거래소 아이템: rate = 그 화폐로 몇 개 (예: 신성한 오브 쌍의 rate = 아이템 1개당 신성한 오브 몇 개)
  for (const type of files(path.join(dir, "exchange"))) {
    const ov = readJson(path.join(dir, "exchange", type, "_overview.json"));
    for (const it of ov.items) {
      if (it.id === "divine") continue;
      const f = path.join(dir, "exchange", type, it.detailsId.replace(/[^a-z0-9-]/gi, "_") + ".json");
      if (!fs.existsSync(f)) continue;
      const det = readJson(f);
      const p = new Float64Array(LEN);
      const vol = new Float64Array(LEN);
      const by = Object.fromEntries(det.pairs.map((x) => [x.id, x.history]));
      for (const pairId of ["divine", "exalted", "chaos"]) {
        for (const h of by[pairId] || []) {
          const d = dayIndex(h.timestamp, start);
          if (d < 0 || d >= LEN) continue;
          vol[d] += h.volumePrimaryValue || 0; // 거래 금액(신성한 오브 기준), 모든 쌍을 더해요
          if (p[d]) continue;
          const v = pairId === "divine" ? h.rate : perDiv[pairId][d] ? h.rate / perDiv[pairId][d] : 0;
          if (v > 0) p[d] = v;
        }
      }
      // 그날 실제로 충분히 거래됐는지: 거래 금액 ÷ 가격 = 거래된 개수
      const ok = new Uint8Array(LEN);
      for (let d = 0; d < LEN; d++) if (p[d] && vol[d] / p[d] >= MIN_UNITS) ok[d] = 1;
      const days = [...p].filter(Boolean).length;
      fillGaps(p);
      series.set(`${type}|${it.name}`, { name: it.name, base: "", type, p, ok, seen: days, active: ok.reduce((a, b) => a + b, 0) });
    }
  }
  // 2) 고유 아이템: value = 신성한 오브 몇 개, daysAgo = 받은 날로부터 며칠 전
  for (const type of files(path.join(dir, "unique"))) {
    const ov = readJson(path.join(dir, "unique", type, "_overview.json"));
    const byId = new Map(ov.lines.map((l) => [String(l.id), l]));
    for (const f of files(path.join(dir, "unique", type))) {
      if (f.startsWith("_")) continue;
      const line = byId.get(f.replace(".json", ""));
      if (!line) continue;
      const { fetchedAt, history } = readJson(path.join(dir, "unique", type, f));
      const p = new Float64Array(LEN);
      const ok = new Uint8Array(LEN);
      let seen = 0, active = 0;
      for (const h of history) {
        const date = new Date(Date.parse(fetchedAt) - h.daysAgo * DAY_MS).toISOString().slice(0, 10);
        const d = dayIndex(date, start);
        if (d < 0 || d >= LEN) continue;
        p[d] = h.value; seen++;
        if ((h.count ?? 0) >= MIN_LISTED) { ok[d] = 1; active++; }
      }
      fillGaps(p);
      const key = `${type}|${line.name}|${line.baseType}`;
      // 같은 이름이 여러 줄(타락 여부 등)이면 매물이 많은 쪽만
      if (series.has(key) && series.get(key).listings >= (line.listingCount ?? 0)) continue;
      series.set(key, { name: line.name, base: line.baseType, type, p, ok, seen, active, listings: line.listingCount ?? 0 });
    }
  }
  console.log(`${L.name}: 시작 ${start}, 아이템 ${series.size}개`);
  return { ...L, start, perDiv, series };
}

const median = (a) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const round = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;

const leagues = LEAGUES.filter((L) => fs.existsSync(path.join(RAW, L.dir))).map(loadLeague);
const keys = new Set();
for (const L of leagues) for (const k of L.series.keys()) keys.add(k);

const items = [];
const itemIndex = new Map();
function itemId(k, s) {
  if (itemIndex.has(k)) return itemIndex.get(k);
  let seen = 0, active = 0;
  for (const L of leagues) { const x = L.series.get(k); if (x) { seen += x.seen; active += x.active; } }
  const color = colorOf(s.type);
  const it = { en: s.name, type: s.type, c: color, liq: round(seen ? active / seen : 0) };
  // "Uncut Skill Gem (Level 20)" 같은 이름은 앞부분만 한글로 바꾸고 레벨을 붙여요
  const lv = s.name.match(/^(.*) \(Level (\d+)\)$/);
  const lvKo = lv && (ko(lv[1], color) || ko(lv[1] + "s", color)); // poe2db에는 "Uncut Skill Gems"처럼 복수형만 한글이 있어요
  const kName = lv ? (lvKo ? `${lvKo} (${lv[2]}레벨)` : null) : ko(s.name, color);
  if (kName) it.ko = kName;
  if (s.base) { it.base = s.base; const kb = ko(s.base, "normal"); if (kb) it.baseKo = kb; }
  itemIndex.set(k, items.length);
  items.push(it);
  return items.length - 1;
}

// 기준 화폐로 바꾼 가격 (신성한 오브 기준 가격 × 그날 교환비)
const inBase = (L, base, pDiv, d) => (base === "divine" ? pDiv : L.perDiv[base][d] ? pDiv * L.perDiv[base][d] : 0);

const lists = {};
for (const base of BASES) {
  lists[base] = [];
  for (const h of HOLDS) {
    const byDay = [];
    for (let d = 0; d < MAX_DAY; d++) {
      const picks = [];
      for (const k of keys) {
        let info = null, n = 0, hits = 0;
        const rets = [], buys = [], per = [];
        for (const L of leagues) {
          const s = L.series.get(k);
          const a = s ? inBase(L, base, s.p[d], d) : 0;
          const b = s ? inBase(L, base, s.p[d + h], d + h) : 0;
          if (s && s.p[d] >= MIN_PRICE_DIV && s.ok[d] && s.ok[d + h] && a > 0 && b > 0) {
            const r = b / a - 1;
            rets.push(r); buys.push(a); per.push(round(r)); n++; if (r > UP) hits++;
            info = info || s;
          } else per.push(null);
        }
        if (n < MIN_LEAGUES || hits / n < MIN_HIT_RATE) continue;
        const med = median(rets);
        if (med < MIN_MEDIAN) continue;
        // 리그가 둘뿐이라 한쪽이 크게 튀면 평균이 부풀어요. 순위는 "두 리그 중 덜 오른 쪽" 기준으로 매겨요.
        picks.push({ k, info, med, score: Math.min(...rets), price: median(buys), per });
      }
      picks.sort((x, y) => y.score - x.score);
      byDay.push(picks.slice(0, KEEP).map((p) => [itemId(p.k, p.info), round(p.med), round(p.price, base === "divine" ? 3 : 1), p.per]));
    }
    lists[base].push(byDay);
  }
  console.log(`${base} 기준: 1일 보유 후보가 있는 날 ${lists[base][0].filter((x) => x.length).length}/${MAX_DAY}`);
}

const out = {
  game: "poe2",
  generated: new Date().toISOString().slice(0, 10),
  source: "poe.ninja (PoE2 리그별 시세 기록), 한글 이름: poe2db.tw",
  leagues: leagues.map((L) => ({ name: L.name, ko: L.ko, ver: L.ver, start: L.start })),
  rule: { minPriceDiv: MIN_PRICE_DIV, up: UP, minLeagues: MIN_LEAGUES, minHitRate: MIN_HIT_RATE, minMedian: MIN_MEDIAN, maxDay: MAX_DAY, holds: HOLDS, bases: BASES },
  typeKo: TYPE_KO,
  items,
  lists,
};
fs.writeFileSync(OUT, "// 자동 생성 파일입니다. scripts/analyze-market-poe2.mjs 를 다시 실행해서 만드세요.\nwindow.MARKET_POE2 = " + JSON.stringify(out) + ";\n");
console.log(`아이템 ${items.length}개, 저장: ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
