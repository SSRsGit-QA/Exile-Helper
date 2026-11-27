// GGG 패치 서버에 최신 패치 번호를 물어봐요 (게임 실행기가 하는 것과 같은 방식).
//   PoE1: patch.pathofexile.com:12995, PoE2: patch.pathofexile2.com:13060
// 대답 안에 "https://.../<버전>/" 주소가 들어 있어서, 거기서 버전만 꺼내요.
import net from "node:net";

const SERVERS = { poe1: ["patch.pathofexile.com", 12995], poe2: ["patch.pathofexile2.com", 13060] };

export function latestPatch(game) {
  const [host, port] = SERVERS[game];
  return new Promise((resolve, reject) => {
    const chunks = [];
    const s = net.connect(port, host, () => s.write(Buffer.from([1, 7])));
    const fail = (e) => { s.destroy(); reject(e); };
    s.setTimeout(15000, () => fail(new Error(`${host} 대답 없음`)));
    s.on("error", fail);
    s.on("data", (d) => {
      chunks.push(d);
      const b = Buffer.concat(chunks);
      // 글자(UTF-16)가 짝수·홀수 어느 위치에서 시작하든 읽어 봐요
      for (const off of [0, 1]) {
        const m = b.subarray(off).toString("utf16le").match(/https?:\/\/[^\u0000]*?\/(\d+\.\d+\.\d+(?:\.\d+)*)\//);
        if (m) { s.destroy(); return resolve(m[1]); }
      }
    });
  });
}
