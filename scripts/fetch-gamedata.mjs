// 게임 데이터(영어·한글 이름과 옵션 문구)를 한 번에 받아 raw/ 에 저장합니다.
//  1) RePoE(게임 데이터 추출본, https://repoe-fork.github.io) — PoE1 아이템·젬·고유 아이템, 지도 옵션, PoE2 옵션 목록
//  2) GGG 공식 업데이트 서버의 게임 파일 — pathofexile-dat 도구로 필요한 표와 옵션 문구 파일만 꺼내요
//     (최신 패치 번호는 GGG 패치 서버에 직접 물어봐요)
//
// 실행: node scripts/fetch-gamedata.mjs            (RePoE + 게임 파일)
//       node scripts/fetch-gamedata.mjs --repoe    (RePoE만)
// 받은 뒤: node scripts/build-regex-data.mjs, analyze-market*.mjs, build-jewel-ko.mjs 로 화면 자료를 다시 만들어요.
// 게임 파일 캐시는 raw/gamedata/<게임>/.cache 에 쌓여요(각 100MB 안팎). 패치 번호가 바뀌면 새로 받아요.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { latestPatch } from "./lib/patch-version.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW = path.join(ROOT, "raw");
const DAT_TOOL = "pathofexile-dat@16.0.1";

// ───────── 1) RePoE ─────────
const REPOE = "https://repoe-fork.github.io/";
const REPOE_FILES = {
  "base_items_en.json": "base_items.min.json", "base_items_ko.json": "Korean/base_items.min.json",
  "uniques_en.json": "uniques.min.json", "uniques_ko.json": "Korean/uniques.min.json",
  "gems_en.json": "gems.min.json", "gems_ko.json": "Korean/gems.min.json",
  "mods.json": "mods.min.json", "st_en.json": "stat_translations.min.json", "st_ko.json": "Korean/stat_translations.min.json",
  "poe2_mods.json": "poe2/mods.min.json",
};
async function fetchRepoe() {
  fs.mkdirSync(path.join(RAW, "repoe"), { recursive: true });
  for (const [out, url] of Object.entries(REPOE_FILES)) {
    const r = await fetch(REPOE + url, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`${url} → ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    JSON.parse(buf.toString("utf8")); // 깨진 파일이면 여기서 멈춰요
    fs.writeFileSync(path.join(RAW, "repoe", out), buf);
    console.log(`RePoE ${url} (${Math.round(buf.length / 1024)} KB)`);
  }
}

// ───────── 2) 게임 파일 (GGG 업데이트 서버) ─────────
const TABLES = {
  poe1: [
    { name: "AlternatePassiveSkills", columns: ["Id", "Name"] },
    { name: "Words", columns: ["Text", "Text2"] },
    { name: "MonsterVarieties", columns: ["Id", "Name"] },
    { name: "WorldAreas", columns: ["Id", "Name"] },
  ],
  poe2: [
    { name: "BaseItemTypes", columns: ["Id", "Name"] },
    { name: "Words", columns: ["Text", "Text2"] },
    { name: "WorldAreas", columns: ["Id", "Name"] },
    { name: "Quest", columns: ["Id", "Name"] },
    { name: "MonsterVarieties", columns: ["Id", "Name"] },
  ],
};
const FILES = {
  poe1: [],
  poe2: ["stat_descriptions", "map_stat_descriptions", "tablet_stat_descriptions", "endgame_map_stat_descriptions"]
    .map((n) => `data/statdescriptions/${n}.csd`),
};
async function fetchGame(game) {
  const patch = await latestPatch(game);
  const dir = path.join(RAW, "gamedata", game);
  fs.mkdirSync(dir, { recursive: true });
  const config = { patch, translations: ["English", "Korean"], tables: TABLES[game], ...(FILES[game].length ? { files: FILES[game] } : {}) };
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(config, null, 2));
  console.log(`${game}: 패치 ${patch} 게임 파일에서 꺼내는 중…`);
  // 내 컴퓨터에 설치해 둔 도구가 있으면 그걸, 없으면 npx 로 받아서 써요
  const local = path.join(RAW, "dat-tool", "node_modules", "pathofexile-dat", "dist", "cli", "run.js");
  const r = fs.existsSync(local)
    ? spawnSync(process.execPath, [local], { cwd: dir, stdio: "inherit" })
    : process.platform === "win32"
      ? spawnSync(`npx --yes ${DAT_TOOL}`, { cwd: dir, stdio: "inherit", shell: true }) // 윈도우는 npx.cmd 라 명령 한 줄로
      : spawnSync("npx", ["--yes", DAT_TOOL], { cwd: dir, stdio: "inherit" });
  if (r.status !== 0) throw new Error(`${game} 게임 파일 꺼내기 실패`);
  fs.writeFileSync(path.join(dir, "VERSION"), patch + "\n");
}

const onlyRepoe = process.argv.includes("--repoe");
await fetchRepoe();
if (!onlyRepoe) for (const g of ["poe1", "poe2"]) await fetchGame(g);
console.log("완료");
