// PoE2 영어 이름 → 한글 이름 (게임 데이터 기준)
// 준비물: raw/gamedata/poe2/tables/{English,Korean}/BaseItemTypes.json, Words.json (node scripts/fetch-gamedata.mjs)
// 화폐·젬·징조 등은 BaseItemTypes, 고유 아이템 이름은 Words(한글은 두 번째 칸 Text2)에서 찾아요.
import { tablePairs } from "./names-poe1.mjs";

export function poe2KoNames() {
  const base = tablePairs("poe2", "BaseItemTypes", "Name");
  const words = tablePairs("poe2", "Words", "Text", "Text2");
  // 영어도 보이는 이름이 Text2 에 있는 경우가 있어요 (예: Text "Sekhema's Resolve Lightning" / Text2 "Zaida's Longevity")
  for (const [e, k] of tablePairs("poe2", "Words", "Text2")) if (!words.has(e)) words.set(e, k);
  if (!base.size) throw new Error("raw/gamedata/poe2 게임 데이터가 없어요");
  return (enName, prefer) => (prefer === "unique" ? words.get(enName) || base.get(enName) : base.get(enName) || words.get(enName)) || null;
}
