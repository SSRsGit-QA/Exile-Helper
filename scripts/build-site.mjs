// 공개용 파일만 골라 dist 폴더에 모읍니다. (분석 프로그램, 원본 시세 기록, 설정 파일은 넣지 않아요)
// 어디에 공개하든 이 dist 폴더만 올리면 돼요.
//  - GitHub Pages: .github/workflows/deploy-pages.yml 이 자동으로 실행
//  - Cloudflare Pages / Netlify: 빌드 명령 "node scripts/build-site.mjs", 출력 폴더 "dist"
//
// 실행: node scripts/build-site.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");

// 공개할 것: 화면 파일 + 자료 + 아이콘 + 글꼴
const PUBLIC = ["index.html", "privacy.html", "style.css", "app.js", "regex.js", "data", "assets", "fonts", "jewel"];

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);
let count = 0;
for (const p of PUBLIC) {
  const src = path.join(ROOT, p);
  if (!fs.existsSync(src)) throw new Error(`공개할 파일이 없어요: ${p}`);
  fs.cpSync(src, path.join(DIST, p), { recursive: true });
}
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : count++));
walk(DIST);
// GitHub Pages가 파일 이름을 바꾸지 않도록
fs.writeFileSync(path.join(DIST, ".nojekyll"), "");
console.log(`dist 폴더에 공개용 파일 ${count}개를 모았어요.`);
