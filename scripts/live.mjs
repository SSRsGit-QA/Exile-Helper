// 현재 리그 시세(카오스 ↔ 신성한 오브 교환비)를 poe.ninja에서 받아 data/live-poe1.js로 저장하는 기능입니다.
// poe.ninja는 다른 사이트의 화면에서 직접 읽는 걸 막아 두어서, 이렇게 미리 받아 파일로 저장해 둡니다.
//  - 미리보기 서버(serve.mjs)가 화면을 열 때마다 이 기능을 불러, 받은 지 하루(24시간)가 지났으면 새로 받아요.
//  - 직접 받으려면: node scripts/fetch-live.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LIVE_FILE = path.join(ROOT, "data", "live-poe1.js");
const ASSETS = path.join(ROOT, "assets");
const HEADERS = { "User-Agent": "exile-guide-fan-site (personal, non-commercial)" };

async function get(url, as = "json") {
  const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return as === "json" ? r.json() : Buffer.from(await r.arrayBuffer());
}

// 저장된 파일에서 받은 시각 읽기
function savedAt() {
  try {
    const m = fs.readFileSync(LIVE_FILE, "utf8").match(/"updated":"([^"]+)"/);
    return m ? Date.parse(m[1]) : 0;
  } catch { return 0; }
}

async function download() {
  // 1) 지금 진행 중인 일반(소프트코어) 리그 이름 찾기
  const index = await get("https://poe.ninja/poe1/api/data/index-state");
  const league = index.economyLeagues.find((l) => !/hardcore|standard|ruthless|ssf/i.test(l.name));
  if (!league) throw new Error("진행 중인 리그를 찾지 못했어요.");

  // 2) 화폐 거래소 시세
  const ex = await get(`https://poe.ninja/poe1/api/economy/exchange/current/overview?league=${encodeURIComponent(league.name)}&type=Currency`);
  const divine = ex.lines.find((l) => l.id === "divine");
  if (!divine) throw new Error("신성한 오브 시세를 찾지 못했어요.");

  // 3) 아이콘은 처음 한 번만 게임 공식 이미지 서버에서 받아 assets 폴더에 저장
  fs.mkdirSync(ASSETS, { recursive: true });
  for (const [id, file] of [["chaos", "chaos.png"], ["divine", "divine.png"]]) {
    const dest = path.join(ASSETS, file);
    if (fs.existsSync(dest)) continue;
    const it = ex.core.items.find((x) => x.id === id);
    // 보안: 받은 그림 경로가 "/..." 모양이고 최종 주소가 web.poecdn.com 일 때만 받아요 ("@다른사이트" 같은 값으로 다른 곳에서 받지 않게)
    if (typeof it?.image !== "string" || !it.image.startsWith("/") || it.image.startsWith("//")) continue;
    const imgUrl = new URL(it.image, "https://web.poecdn.com");
    if (imgUrl.protocol !== "https:" || imgUrl.host !== "web.poecdn.com") continue;
    fs.writeFileSync(dest, await get(imgUrl.href, "bin"));
  }

  const out = {
    league: league.name,
    updated: new Date().toISOString(),
    divineInChaos: Math.round(divine.primaryValue * 10) / 10,
    change7d: divine.sparkline?.totalChange ?? null, // 지난 7일 동안 변한 비율(%)
  };
  fs.writeFileSync(LIVE_FILE, "// 자동 생성 파일입니다. scripts/fetch-live.mjs 를 다시 실행해서 만드세요.\nwindow.LIVE_POE1 = " + JSON.stringify(out) + ";\n");
  return out;
}

// maxAgeMs보다 오래됐으면 새로 받기. 여러 요청이 한꺼번에 와도 한 번만 받아요.
let running = null;
export async function updateLive({ maxAgeMs = 24 * 60 * 60 * 1000 } = {}) {
  if (Date.now() - savedAt() < maxAgeMs) return { fresh: false };
  if (!running) running = download().finally(() => { running = null; });
  return { fresh: true, data: await running };
}
