// PoE2 지난 리그의 날짜별 시세 기록을 poe.ninja에서 받아 raw/poe2/ 에 저장합니다.
// (PoE2는 PoE1처럼 기록 파일을 따로 공개하지 않아서, 아이템마다 기록을 하나씩 받아요)
//  - 하드코어·스탠다드·SSF는 받지 않아요.
//  - 이미 받은 파일은 건너뛰어요. 중간에 멈춰도 다시 실행하면 이어서 받아요.
//  - poe.ninja에 부담을 주지 않도록 요청 사이에 쉬어요.
//
// 실행: node scripts/fetch-poe2-history.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "raw", "poe2");
const LEAGUES = ["Runes of Aldur", "Forbidden Rites"]; // 0.5, 0.5.5
const EXCHANGE_TYPES = ["Currency", "Fragments", "AbyssalBones", "UncutGems", "LineageSupportGems", "Essences", "SoulCores", "Idols", "Runes", "Omens", "Expedition", "LiquidEmotions", "BreachCatalyst", "Verisium", "PrecursorTablets", "Ritual", "Delirium"];
const UNIQUE_TYPES = ["UniqueWeapons", "UniqueArmours", "UniqueAccessories", "UniqueFlasks", "UniqueCharms", "UniqueJewels", "UniqueRelics", "UniqueTablets"];
const MIN_LISTINGS = 10; // 고유 아이템은 매물이 이 정도 이상인 것만 (너무 드문 건 시세가 의미 없어요)
const WAIT_MS = 700;
const HEADERS = { "User-Agent": "exile-guide-fan-site (personal, non-commercial)" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let requests = 0;
async function get(url) {
  for (let tries = 1; ; tries++) {
    await sleep(WAIT_MS);
    requests++;
    const r = await fetch("https://poe.ninja" + url, { headers: HEADERS, signal: AbortSignal.timeout(20000) }).catch((e) => ({ ok: false, status: e.message }));
    if (r.ok) return r.json();
    if (tries >= 3) throw new Error(`${url} → ${r.status}`);
    await sleep(5000 * tries); // 잠깐 쉬었다가 다시
  }
}
const save = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data)); };
const safe = (s) => s.replace(/[^a-z0-9-]/gi, "_");

for (const league of LEAGUES) {
  const dir = path.join(OUT, safe(league));
  const q = `league=${encodeURIComponent(league)}`;
  const fetchedAt = new Date().toISOString().slice(0, 10); // 고유 아이템 기록은 "며칠 전"으로 와서, 받은 날을 같이 저장해요

  // 1) 화폐 거래소에서 거래되는 것들 (화폐, 룬, 에센스 등): 시즌 첫날부터 기록이 있어요
  for (const type of EXCHANGE_TYPES) {
    const ov = await get(`/poe2/api/economy/exchange/current/overview?${q}&type=${type}`).catch((e) => { console.log(`${league} · ${type}: 없음 (${e.message})`); return null; });
    if (!ov?.lines?.length) continue;
    save(path.join(dir, "exchange", type, "_overview.json"), ov);
    for (const it of ov.items || []) {
      const file = path.join(dir, "exchange", type, safe(it.detailsId) + ".json");
      if (fs.existsSync(file)) continue;
      save(file, await get(`/poe2/api/economy/exchange/current/details?${q}&type=${type}&id=${encodeURIComponent(it.detailsId)}`));
    }
    console.log(`${league} · ${type}: ${ov.items.length}개`);
  }

  // 2) 고유 아이템: 매물이 충분한 것만
  for (const type of UNIQUE_TYPES) {
    // 리그에 따라 없는 분류도 있어요 (예: 유물) — 그럴 땐 건너뛰어요
    const ov = await get(`/poe2/api/economy/stash/current/item/overview?${q}&type=${type}`).catch((e) => { console.log(`${league} · ${type}: 없음 (${e.message})`); return null; });
    if (!ov?.lines?.length) continue;
    save(path.join(dir, "unique", type, "_overview.json"), { ...ov, fetchedAt });
    const picks = ov.lines.filter((l) => (l.listingCount ?? 0) >= MIN_LISTINGS);
    for (const l of picks) {
      // 보안: poe.ninja 에서 받은 id 를 그대로 파일 경로·주소에 넣지 않아요 (../ 같은 값으로 다른 폴더에 쓰지 못하게)
      const file = path.join(dir, "unique", type, safe(String(l.id)) + ".json");
      if (fs.existsSync(file)) continue;
      save(file, { fetchedAt, history: await get(`/poe2/api/economy/stash/current/item/history?${q}&type=${type}&id=${encodeURIComponent(l.id)}`) });
    }
    console.log(`${league} · ${type}: ${picks.length}/${ov.lines.length}개`);
  }
}
console.log(`끝. poe.ninja 요청 ${requests}번`);
