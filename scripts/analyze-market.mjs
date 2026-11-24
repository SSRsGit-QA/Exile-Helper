// PoE1 지난 시즌 시세 분석기
// poe.ninja 공개 기록(raw/<시즌>/<시즌>.currency.csv, .items.csv)을 읽어서
// "시즌 시작 후 D+N에 사서 며칠 뒤에 팔았다면 오른 적이 많은 아이템"을 찾아 data/market-poe1.js로 저장합니다.
//
// 실행: node --max-old-space-size=8192 scripts/analyze-market.mjs
// 준비물 (raw 폴더는 용량이 커서 저장소에 올리지 않습니다)
//  - raw/<시즌>/<시즌>.currency.csv, <시즌>.items.csv  : https://poe.ninja/poe1/data 의 시즌 zip
//  - raw/poedb/autocomplete_us.json, autocomplete_kr.json : poedb.tw 검색용 이름 목록 (한글 이름·색상 분류)
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW = path.join(ROOT, "raw");
const OUT = path.join(ROOT, "data", "market-poe1.js");

// 비교할 시즌 (최신순). 시즌을 추가하면 여기에 이름을 넣고 raw/<이름>/ 에 파일을 풀어 두세요.
const LEAGUES = ["Mirage", "Keepers", "Mercenaries", "Settlers", "Necropolis", "Affliction"];

// 분석 기준
const MAX_DAY = 60;        // 사는 날: D+0 ~ D+59
const HOLDS = [1, 2, 3, 4, 5, 6, 7, 14, 21, 28]; // 들고 있는 기간(일): 1~7일, 2·3·4주
const MAX_HOLD = Math.max(...HOLDS);
// 기준 화폐: 카오스 오브는 시즌 초에 가치가 크게 떨어져서(D+0→D+1에 신성한 오브 값이 약 2배) 카오스로 재면 상승률이 부풀려져요.
// 그래서 "신성한 오브 기준"(그날그날 신성한 오브 값으로 나눈 가격)으로도 계산해요. 신성한 오브를 그냥 들고 있는 것보다 얼마나 나았는지와 같은 뜻이에요.
const BASES = ["divine", "chaos"];
const MIN_PRICE = 10;      // 사는 날 가격이 이 값(카오스) 이상인 것만 (너무 싼 건 오차가 크고 잘 안 팔림)
const UP = 0.05;           // 파는 날까지 5% 넘게 오르면 "올랐다"로 셈
const MIN_LEAGUES = 4;     // 최소 몇 시즌의 기록이 있어야 하는지
const MIN_HIT_RATE = 0.75; // 오른 시즌 비율
const MIN_MEDIAN = 0.10;   // 오른 폭의 중간값
const KEEP = 30;           // 날짜·기간마다 저장할 후보 수 (화면에서는 걸러서 20개를 보여 줌)

// 거래가 느리거나 종류가 너무 잘게 나뉜 분류는 제외
// 갑충석(Scarab)은 3.30 리그에서 게임에서 삭제된 시스템이라 제외
const SKIP_TYPES = new Set(["BaseType", "Map", "BlightedMap", "BlightRavagedMap", "UniqueMap", "IncursionTemple", "HelmetEnchant", "Unknown", "Scarab"]);
const isRemoved = (name) => /\bScarab\b/i.test(name);

const TYPE_KO = {
  Currency: "화폐", Fragment: "조각", Essence: "에센스", Fossil: "화석", Resonator: "공명기",
  Oil: "성유", DivinationCard: "점술 카드", DeliriumOrb: "환영 오브", Incubator: "인큐베이터", Tattoo: "문신",
  Omen: "징조", Artifact: "유물", Beast: "야수", Invitation: "초대장", Memory: "기억", Coffin: "관", AllflameEmber: "올플레임 잔불",
  KalguuranRune: "칼구르 룬", Vial: "시약", UniqueWeapon: "고유 무기", UniqueArmour: "고유 방어구",
  UniqueAccessory: "고유 장신구", UniqueFlask: "고유 플라스크", UniqueJewel: "고유 주얼", UniqueRelic: "성유물",
  UniqueTincture: "고유 팅크", SkillGem: "스킬 젬", ClusterJewel: "군 주얼",
};

// 화면 색상 분류 (poedb·게임 공식 색상): unique, currency, gem, card, normal, rare
function colorOf(type) {
  if (type.startsWith("Unique")) return "unique";
  if (type === "SkillGem") return "gem";
  if (type === "DivinationCard") return "card";
  if (type === "Beast") return "rare";
  if (["Fragment", "Invitation", "Memory", "ClusterJewel"].includes(type)) return "normal";
  return "currency";
}

// ───────── 한글 이름 (poedb 검색 목록: 영어/한글 목록을 같은 주소(slug)로 연결) ─────────
const PREFER = { unique: "UniqueItem", gem: "gemitem", card: "divination", currency: "item_currency" };
const ko = (() => {
  try {
    const us = JSON.parse(fs.readFileSync(path.join(RAW, "poedb", "autocomplete_us.json"), "utf8"));
    const kr = JSON.parse(fs.readFileSync(path.join(RAW, "poedb", "autocomplete_kr.json"), "utf8"));
    const slugKo = new Map(kr.map((x) => [x.value, x.label.trim()]));
    const byName = new Map(); // 영어 이름 -> [{class, slug}]
    for (const x of us) {
      const n = x.label.trim();
      if (!byName.has(n)) byName.set(n, []);
      byName.get(n).push({ cls: x.class, slug: x.value });
    }
    return (enName, color) => {
      const list = byName.get(enName);
      if (!list) return null;
      const pick = list.find((x) => x.cls === PREFER[color]) || list.find((x) => !x.slug.startsWith("Old_")) || list[0];
      const k = slugKo.get(pick.slug);
      return k && k !== enName ? k : null;
    };
  } catch {
    console.warn("raw/poedb 이름 목록이 없어 한글 이름 없이 만듭니다.");
    return () => null;
  }
})();

// ───────── 시세 기록 읽기 ─────────
const LEN = MAX_DAY + MAX_HOLD + 1;
const dayIndex = (date, start) => Math.round((Date.parse(date) - Date.parse(start)) / 86400000);

async function readCsv(file, onRow) {
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: "utf8" }), crlfDelay: Infinity });
  let first = true;
  for await (const line of rl) {
    if (first) { first = false; continue; }
    if (line) onRow(line.split(";"));
  }
}

async function loadLeague(name) {
  const dir = path.join(RAW, name);
  // key -> { info, p: 가격(신뢰도 높음만), seen: 기록된 날 수, high: 신뢰도 높은 날 수 }
  const series = new Map();
  let start = null;
  const put = (key, info, date, value, conf) => {
    const d = dayIndex(date, start);
    if (d < 0 || d >= LEN) return;
    let s = series.get(key);
    if (!s) { s = { ...info, p: new Float64Array(LEN), seen: 0, high: 0 }; series.set(key, s); }
    s.seen++;
    if (conf === "High") { s.high++; if (!s.p[d]) s.p[d] = value; }
  };

  // 시즌 시작일 = 화폐 기록의 첫 날짜
  await readCsv(path.join(dir, `${name}.currency.csv`), (c) => { if (!start || c[1] < start) start = c[1]; });

  await readCsv(path.join(dir, `${name}.currency.csv`), ([, date, get, pay, value, conf]) => {
    if (pay !== "Chaos Orb" || isRemoved(get)) return;
    put("Currency|" + get, { name: get, type: "Currency", detail: "", base: "" }, date, Number(value), conf);
  });

  await readCsv(path.join(dir, `${name}.items.csv`), ([, date, , type, iname, base, variant, links, value, conf]) => {
    if (SKIP_TYPES.has(type) || isRemoved(iname)) return;
    const key = [type, iname, base, variant, links].join("|");
    const detail = [variant, links].filter(Boolean).join(" · ");
    put(key, { name: iname, type, detail, base: base && base !== iname ? base : "" }, date, Number(value), conf);
  });

  console.log(`${name}: 시작 ${start}, 아이템 ${series.size}개`);
  return { name, start, series };
}

const median = (a) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const round = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;

const leagues = [];
for (const name of LEAGUES) {
  if (!fs.existsSync(path.join(RAW, name))) { console.warn(`건너뜀: raw/${name} 없음`); continue; }
  leagues.push(await loadLeague(name));
}

const keys = new Set();
for (const L of leagues) for (const k of L.series.keys()) keys.add(k);

// ───────── 날짜(d) × 보유 기간(h)별 후보 찾기 ─────────
const items = [];          // 후보에 한 번이라도 나온 아이템 정보
const itemIndex = new Map();
function itemId(k, s) {
  if (itemIndex.has(k)) return itemIndex.get(k);
  let seen = 0, high = 0;
  for (const L of leagues) { const x = L.series.get(k); if (x) { seen += x.seen; high += x.high; } }
  const color = colorOf(s.type);
  const it = { en: s.name, type: s.type, c: color, liq: round(seen ? high / seen : 0) };
  const kName = ko(s.name, color);
  if (kName) it.ko = kName;
  if (s.base) { it.base = s.base; const kb = ko(s.base, "normal"); if (kb) it.baseKo = kb; }
  if (s.detail) it.detail = s.detail;
  itemIndex.set(k, items.length);
  items.push(it);
  return items.length - 1;
}

// 시즌별 신성한 오브 값(카오스) — 신성한 오브 기준 계산에 씀
const divOf = (L) => L.series.get("Currency|Divine Orb")?.p;
for (const L of leagues) if (!divOf(L)) throw new Error(`${L.name}: 신성한 오브 시세가 없어요`);

// lists[기준 화폐][기간 순번][d] = [[아이템 번호, 오른 폭 중간값, 사는 가격(기준 화폐), [시즌별 등락...]], ...]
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
          const a = s?.p[d], b = s?.p[d + h];
          const da = divOf(L)[d], db = divOf(L)[d + h];
          const ok = a >= MIN_PRICE && b > 0 && (base === "chaos" || (da > 0 && db > 0));
          if (ok) {
            const r = base === "chaos" ? b / a - 1 : (b / db) / (a / da) - 1;
            rets.push(r); buys.push(base === "chaos" ? a : a / da); per.push(round(r)); n++; if (r > UP) hits++;
            info = info || s;
          } else per.push(null);
        }
        if (n < MIN_LEAGUES || hits / n < MIN_HIT_RATE) continue;
        const med = median(rets);
        if (med < MIN_MEDIAN) continue;
        picks.push({ k, info, med, score: med * (hits / n), price: median(buys), per });
      }
      picks.sort((x, y) => y.score - x.score);
      byDay.push(picks.slice(0, KEEP).map((p) => [itemId(p.k, p.info), round(p.med), round(p.price, base === "chaos" ? 1 : 3), p.per]));
    }
    lists[base].push(byDay);
    console.log(`${base === "chaos" ? "카오스" : "신성한 오브"} 기준 ${h}일 보유: 후보가 있는 날 ${byDay.filter((x) => x.length).length}/${MAX_DAY}, 첫 주 평균 후보 ${Math.round(byDay.slice(0, 7).reduce((s, x) => s + x.length, 0) / 7)}개`);
  }
}

const out = {
  generated: new Date().toISOString().slice(0, 10),
  source: "poe.ninja 공개 데이터 (CC BY-SA), 한글 이름: poedb.tw",
  leagues: leagues.map((L) => ({ name: L.name, start: L.start })),
  rule: { minPrice: MIN_PRICE, up: UP, minLeagues: MIN_LEAGUES, minHitRate: MIN_HIT_RATE, minMedian: MIN_MEDIAN, maxDay: MAX_DAY, holds: HOLDS, bases: BASES },
  typeKo: TYPE_KO,
  items,
  lists,
};
fs.writeFileSync(OUT, "// 자동 생성 파일입니다. scripts/analyze-market.mjs 를 다시 실행해서 만드세요.\nwindow.MARKET_POE1 = " + JSON.stringify(out) + ";\n");
console.log(`아이템 ${items.length}개, 저장: ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
