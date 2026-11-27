// 설치 파일의 SHA-256 지문을 계산해 dist/exile-guide-overlay-setup.exe.sha256 으로 저장하고 화면에 보여 줘요.
// 릴리스를 올릴 때 이 값을 릴리스 설명에 붙여 넣으세요. (npm run dist 가 끝나면 자동으로 실행돼요)
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const exe = path.join(__dirname, "..", "dist", "exile-guide-overlay-setup.exe");
const hash = crypto.createHash("sha256").update(fs.readFileSync(exe)).digest("hex");
const line = `${path.basename(exe)} sha256:${hash}`;
fs.writeFileSync(exe + ".sha256", line + "\n");
console.log(line);
