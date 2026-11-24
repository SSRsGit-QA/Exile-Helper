// 현재 리그 교환비를 지금 바로 새로 받아 data/live-poe1.js로 저장합니다.
// 실행: node scripts/fetch-live.mjs
import { updateLive } from "./live.mjs";

const { data } = await updateLive({ maxAgeMs: 0 });
console.log(`${data.league}: 신성한 오브 1개 = ${data.divineInChaos} 카오스 (7일 변화 ${data.change7d}%)`);
