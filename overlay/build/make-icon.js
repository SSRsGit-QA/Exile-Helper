// 설치 파일·앱 아이콘(build/icon.ico)을 만들어요. 원본: ../icon.png (바알 오브, 48×48, 투명 배경)
// 실행: overlay 폴더에서  npx electron build/make-icon.js
// 여러 크기를 PNG 그대로 담은 .ico 를 만들어요 (윈도우가 화면에 맞는 크기를 골라 써요).
const { app, nativeImage } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

app.whenReady().then(() => {
  const src = nativeImage.createFromPath(path.join(__dirname, "..", "icon.png"));
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const pngs = sizes.map((s) => (s === src.getSize().width ? src : src.resize({ width: s, height: s, quality: "best" })).toPNG());
  // ICO 머리말 + 크기별 목록 + PNG 본문
  const head = Buffer.alloc(6); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let offset = 6 + 16 * sizes.length;
  const dir = sizes.map((s, i) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(s >= 256 ? 0 : s, 0); e.writeUInt8(s >= 256 ? 0 : s, 1);
    e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
    e.writeUInt32LE(pngs[i].length, 8); e.writeUInt32LE(offset, 12);
    offset += pngs[i].length;
    return e;
  });
  fs.writeFileSync(path.join(__dirname, "icon.ico"), Buffer.concat([head, ...dir, ...pngs]));
  fs.writeFileSync(path.join(__dirname, "icon.png"), pngs[sizes.indexOf(256)]); // 설치 프로그램용 큰 그림
  console.log("만들었어요: build/icon.ico, build/icon.png");
  app.exit(0);
});
