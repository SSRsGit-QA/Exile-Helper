// 유배자 도우미 한글판: 화면에 보이는 주얼·정복자 이름
// 한글 이름은 poedb.tw 한국어판과 게임 자료에서 확인한 것만 넣었어요. 확인 못 한 정복자는 영어로 둬요.

export const JEWEL_KO: Record<string, string> = {
  'Glorious Vanity': '찬란한 허영심',
  'Lethal Pride': '치명적인 긍지',
  'Brutal Restraint': '잔인한 속박',
  'Militant Faith': '호전적인 신념',
  'Elegant Hubris': '고상한 오만',
  'Heroic Tragedy': '영웅적인 비극'
};

const CONQUEROR_KO: Record<string, string> = {
  Xibaqua: '지바콰',
  Ahuana: '아후아나',
  Doryani: '도리아니',
  Kaom: '카옴',
  Rakiata: '라키아타',
  Deshret: '데쉬렛',
  Balbala: '발바라',
  Dominus: '도미누스',
  Avarius: '아배리우스',
  Cadiro: '카디로',
  Victario: '빅타리오',
  Chitus: '치투스',
  Vorana: '보라나',
  Uhtred: '우트레드'
};

// "카옴 (Kaom)" 처럼 한글(영어)로. 한글을 모르면 영어만.
export const conquerorLabel = (en: string): string => (CONQUEROR_KO[en] ? `${CONQUEROR_KO[en]} (${en})` : en);
export const jewelLabel = (en: string): string => JEWEL_KO[en] || en;
