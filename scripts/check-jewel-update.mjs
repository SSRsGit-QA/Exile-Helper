// 무궁한 주얼 계산기 원본(vilsol/timeless-jewels)에 새 버전이 나왔는지 확인합니다.
// 우리가 쓰는 버전은 timeless/UPSTREAM.json 에 적혀 있어요. 아무것도 바꾸지 않고 확인만 해요.
//
// 실행: node scripts/check-jewel-update.mjs
//   새 버전이 없으면 "최신이에요", 있으면 무엇이 바뀌었는지(커밋 목록)와 계산 엔진·패시브 트리 변경 여부를 알려 줘요.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mine = JSON.parse(fs.readFileSync(path.join(ROOT, "timeless", "UPSTREAM.json"), "utf8"));
const API = `https://api.github.com/repos/${mine.upstream}`;
const HEADERS = { "User-Agent": "exile-guide-fan-site (personal, non-commercial)", Accept: "application/vnd.github+json" };

async function get(url) {
  const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${url} → ${r.status}${r.status === 403 ? " (GitHub 조회 횟수 제한일 수 있어요. 잠시 뒤 다시 해 보세요)" : ""}`);
  return r.json();
}

const day = (s) => s.slice(0, 10);
const latest = await get(`${API}/commits/${mine.branch}`);
const deploy = (await get(`${API}/commits?sha=gh-pages&per_page=1`))[0];

console.log(`우리 버전   : ${mine.commit.slice(0, 7)} (${day(mine.date)})`);
console.log(`원본 최신   : ${latest.sha.slice(0, 7)} (${day(latest.commit.committer.date)}) ${latest.commit.message.split("\n")[0]}`);
console.log(`원본 배포본 : ${day(deploy.commit.committer.date)} ${deploy.commit.message.split("\n")[0]}`);

if (latest.sha === mine.commit) {
  console.log("\n✅ 최신이에요. 업데이트할 필요가 없어요.");
  process.exitCode = 0;
} else {
  await report();
}

// 무엇이 바뀌었나: 우리 버전 이후의 커밋과 바뀐 파일
async function report() {
const cmp = await get(`${API}/compare/${mine.commit}...${latest.sha}`);
const files = (cmp.files || []).map((f) => f.filename);
const touched = (re) => files.some((f) => re.test(f));
console.log(`\n🔔 새 버전이 있어요: 커밋 ${cmp.total_commits}개, 바뀐 파일 ${files.length}개`);
for (const c of (cmp.commits || []).slice(-10)) console.log(`  - ${day(c.commit.committer.date)} ${c.commit.message.split("\n")[0]}`);
console.log("\n바뀐 부분:");
console.log(`  계산 엔진(Go 코드·게임 자료) : ${touched(/^(calculator|data|random|wasm)\/|\.go$/) ? "바뀜 → calculator.wasm 새로 받기" : "그대로"}`);
console.log(`  패시브 트리 자료             : ${touched(/SkillTree|passive_skills|alternate_/i) ? "바뀜 → 한글 자료 다시 만들기 (node scripts/build-jewel-ko.mjs)" : "그대로"}`);
console.log(`  화면 코드(frontend)          : ${touched(/^frontend\//) ? "바뀜 → 우리 한글 수정과 합쳐야 해요" : "그대로"}`);
const deployFresh = deploy.commit.message.includes(latest.sha);
console.log(`  원본 배포본                  : ${deployFresh ? "최신 버전으로 배포돼 있어요" : "아직 최신 버전으로 배포되지 않았어요 (계산 엔진은 배포 뒤에 받는 게 안전해요)"}`);
console.log(`\n자세히 보기: https://github.com/${mine.upstream}/compare/${mine.commit.slice(0, 7)}...${latest.sha.slice(0, 7)}`);
process.exitCode = 1; // 새 버전이 있으면 1 (예약 작업에서 알아보기 쉽게)
}
