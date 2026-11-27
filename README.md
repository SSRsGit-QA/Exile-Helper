# 유배자 길잡이

패스 오브 엑자일 1·2를 도와주는 웹사이트입니다.

## 지금 있는 기능

- **액트 가이드**: 액트별로 지역을 진행 순서대로 보여 주는 체크리스트와, 패시브 포인트·저항 같은 영구 보상 트래커
  - PoE 1: 1장 ~ 10장
  - PoE 2: 1장 ~ 4장 (얼리 액세스 0.5 기준)
  - 체크한 내용은 브라우저에 자동으로 저장됩니다.

- **시세 분석 (PoE 1)**: 지난 6개 시즌(Affliction ~ Mirage)의 poe.ninja 시세 기록을 비교해서,
  "시즌 시작 후 같은 날 사서 1일~4주 뒤에 팔았다면" 자주 올랐던 아이템을 날짜별로 상위 20개씩 보여 줍니다.
  - 기본은 신성한 오브 기준으로 계산합니다. 시즌 초 카오스 오브 가치 하락 때문에 카오스 기준 상승률이 부풀려지는 걸 막기 위해서입니다. 카오스 기준으로도 볼 수 있습니다.
  - 아이템 이름은 한글(영어)로, 색은 게임 공식 색(고유·화폐·젬·점술 카드 등)으로 보여 줍니다.
  - 거래가 뜸했던 아이템은 체크 한 번으로 뺄 수 있습니다.
  - 이번 시즌 시작일을 넣으면 오늘이 며칠째인지 자동으로 맞춰 줍니다.
- **시세 분석 (PoE 2)**: 0.5(알두르의 룬)와 0.5.5(금단의 의식) 리그 기록으로 같은 방식의 분석을 보여 줍니다. 리그가 둘뿐이라 두 리그 모두에서 오른 아이템만 고릅니다.
  - 기준 화폐는 신성한 오브(기본) / 엑잘티드 오브 / 카오스 오브 중 고를 수 있습니다.
  - 고유 아이템은 0.5 리그 초반 약 60일 기록이 poe.ninja에 남아 있지 않아 시즌 초반에는 주로 화폐류가 나옵니다.

- **정규식 생성기**: 조건을 고르면 게임의 창고·상인 검색창에 붙여 넣을 검색어를 한글 게임용·영어 게임용으로 만들어 줍니다.
  - PoE 1: 아이템(이동 속도·저항·생명력·능력치·연결 등), 지도(피할 옵션·원하는 옵션, 수량·희귀도·무리 규모)
  - PoE 2: 아이템(PoE1 조건 + 정신력), 경로석, 서판
  - 옵션마다 "다른 옵션에는 없는 가장 짧은 글자 조각"을 미리 찾아 둬서 검색어가 짧아요. 게임 검색창 글자 수 제한은 PoE1 50자, PoE2 250자입니다.
  - 지도·경로석의 한글 속성 이름(아이템 수량 등)과 PoE1 소켓 연결은 한글 게임에서 아직 확인하지 못해 "한글 확인 필요"로 표시해 두었습니다.

## 지역 레이아웃 그림 (PoE1)

액트 가이드의 단계 오른쪽에 지역 레이아웃 그림이 나옵니다. 마우스를 올리면 그 지역에서 나올 수 있는 모양들이 크게 보입니다.

```
node scripts/build-layouts.mjs
```

- 그림: Engineering Eternity(Treb)가 만든 지역 레이아웃 그림 (`JusKillmeQik/PoE-Leveling-Guide` 저장소에 있는 것)을 `assets/layouts/poe1/`에 받습니다.
- **그림은 그 사람의 작업물이라, 사이트를 공개하기 전에 허락을 받아야 합니다.**
- 지역 이름 영어↔한글 짝짓기에는 RePoE의 `world_areas.min.json`, `Korean/world_areas.min.json`을 `raw/repoe/world_areas_en.json`, `world_areas_ko.json`으로 저장해 씁니다.

PoE2는 지도 그림 대신, 단계 오른쪽의 **지도 보기 ↗** 버튼을 누르면 POE2WAY(poe2way.com)의 그 지역 지도 페이지가 새 탭으로 열립니다. POE2WAY 지도는 그 사이트가 직접 그린 작업물이라 가져오지 않고 링크만 겁니다. (지역 이름→지역 코드 목록: `data/maplinks-poe2.js`)

## 게임 데이터 받기 (한글 이름·옵션 문구)

한글 이름과 옵션 문구는 모두 **게임 데이터**에서 가져옵니다.

```
node scripts/fetch-gamedata.mjs
```

- RePoE(https://repoe-fork.github.io, 게임 데이터 추출본): PoE1 아이템·젬·고유 아이템 이름(영어·한글), PoE1 지도 옵션과 문구, PoE2 옵션 목록 → `raw/repoe/`
- GGG 공식 업데이트 서버의 게임 파일: 최신 패치 번호를 패치 서버에 물어본 뒤, [pathofexile-dat](https://github.com/SnosMe/poe-dat-viewer) 도구로 필요한 표(WorldAreas, Words, BaseItemTypes, AlternatePassiveSkills 등)와 PoE2 옵션 문구 파일(`.csd`)만 꺼냅니다 → `raw/gamedata/<게임>/`
- 지역 이름 확인: `node scripts/check-guide-names.mjs` (액트 가이드 지역 이름이 게임 데이터와 다르면 알려 줌)
- GitHub에 올린 뒤에는 `.github/workflows/update-gamedata.yml`이 매주 수요일 자동으로 받아 정규식 자료를 갱신합니다.

## 정규식 데이터 다시 만들기

```
node scripts/build-regex-data.mjs
```

- PoE1 지도 옵션: RePoE의 지도 옵션과 영어·한글 문구 (`raw/repoe/mods.json`, `st_en.json`, `st_ko.json`)
- PoE2 경로석·서판 옵션: RePoE PoE2 옵션 목록(`raw/repoe/poe2_mods.json`) + 게임의 옵션 문구 파일(영어·한글)

## 시세 분석 다시 만들기

1. https://poe.ninja/poe1/data 에서 시즌 zip을 받아 `raw/<시즌 이름>/` 폴더에 `<시즌>.currency.csv`, `<시즌>.items.csv`를 풀어 둡니다. (`raw` 폴더는 용량이 커서 저장소에 올리지 않습니다.)
   한글 이름은 게임 데이터에서 가져오니 먼저 `node scripts/fetch-gamedata.mjs`를 실행해 둡니다.
2. 새 시즌을 넣으려면 `scripts/analyze-market.mjs` 맨 위 `LEAGUES` 목록에 이름을 추가합니다.
3. 아래 명령을 실행하면 `data/market-poe1.js`가 새로 만들어집니다. (몇 분 걸립니다)

```
node --max-old-space-size=8192 scripts/analyze-market.mjs
```

### PoE 2 시세 분석 다시 만들기

PoE2는 기록 파일이 따로 공개되지 않아서 poe.ninja에서 아이템마다 기록을 받습니다. (하드코어·스탠다드·SSF 제외, 요청 사이에 쉬면서 받아서 십몇 분 걸립니다)

```
node scripts/fetch-poe2-history.mjs
node scripts/analyze-market-poe2.mjs
```

한글 이름은 게임 데이터(`raw/gamedata/poe2`)에서 가져옵니다.

## 현재 교환비 자동 갱신

시세 분석 화면 오른쪽 위의 "신성한 오브 1개 = 몇 카오스" 표시는 **하루에 한 번** 새로 받습니다.

- 내 컴퓨터: `node serve.mjs`로 사이트를 켜 두면, 화면을 열 때 받은 지 하루가 지났으면 poe.ninja에서 새로 받습니다.
- GitHub에 올린 뒤: `.github/workflows/update-live.yml`이 매일 한국 시간 오전 9시에 새로 받아 저장합니다.
- 인터넷이 끊겨 있거나 poe.ninja가 응답하지 않으면 마지막으로 받은 값을 그대로 보여 줍니다.
- 지금 바로 받으려면: `node scripts/fetch-live.mjs`

## 공개하기

공개할 곳을 정하면 아래 중 하나만 하면 됩니다. 공개용 파일은 `node scripts/build-site.mjs`가 `dist` 폴더에 모아 줍니다. 분석 프로그램, 원본 시세 기록, 설정 파일은 들어가지 않습니다.

**GitHub Pages (무료, 추천)**
1. 이 저장소를 GitHub에 올립니다.
2. 저장소 → Settings → Pages → Source를 **GitHub Actions**로 바꿉니다.
3. 끝. 코드를 올릴 때와 매일 교환비가 갱신될 때 `.github/workflows/deploy-pages.yml`이 자동으로 다시 공개합니다.

**Cloudflare Pages / Netlify (무료)**
1. 이 저장소를 GitHub에 올리고, 그 서비스에서 저장소를 연결합니다.
2. 빌드 명령: `node scripts/build-site.mjs`, 출력 폴더: `dist`
3. `deploy-pages.yml`은 지워도 됩니다. 교환비 갱신(`update-live.yml`)은 그대로 두면 매일 저장할 때마다 그 서비스가 다시 공개합니다.

**공개 전 확인**
- 저장소를 올리는 GitHub 계정에 2단계 인증을 켜 둡니다.
- poe.ninja가 GitHub 서버의 요청을 막으면 교환비 갱신이 실패할 수 있습니다. 그래도 사이트는 마지막 값으로 정상 동작합니다.

## 앞으로 만들 것

- 이번 시즌 시세를 매일 모아서 "오늘의 후보"와 실제 시세 함께 보여 주기
- PoE 2 시세 기록 모으기 시작
- PoE 2 정식 출시(2026-12-11)에 맞춰 5·6장 액트 가이드 추가

## 액트 가이드 오버레이 (데스크톱 앱)

게임 위에 반투명하게 떠 있는 작은 창으로 액트 가이드를 보여 줍니다. `overlay` 폴더에 있습니다.

```
cd overlay
npm.cmd install
npm.cmd start
```

- `node serve.mjs`로 사이트를 켜서 볼 때는 액트 가이드 제목 오른쪽의 **오버레이 띄우기** 버튼으로도 켤 수 있습니다. (내 컴퓨터에서만 나오는 버튼)
- 위: 전체 진행률·장별 진행(장마다 걸린 시간)·전체 시간 / 왼쪽: 지금 장의 단계 목록(길 찾기·팁·틀린 팁 표시·한 줄 메모) / 오른쪽: 맵 레이아웃 그림
- 게임 기록 파일(카카오판 `KakaoClient.txt`, 스팀·공식판 `Client.txt`)을 지켜보다가 지역에 들어가면 그 단계로 자동으로 넘어가고(앞으로만), 지역 레벨을 내 레벨과 비교한 색으로 보여 줍니다.
- 단축키: `Alt+Shift+L` 잠금(마우스가 창을 통과) / `Alt+Shift+←·→` 이전·다음 단계 / `Alt+Shift+T` 시간 시작·멈춤 / `Alt+Shift+O` 숨기기·보이기
- 게임은 "창 모드" 또는 "테두리 없는 창 모드"여야 위에 보입니다.
- 설정과 진행 위치는 `%APPDATA%\exile-guide-overlay\config.json`에 저장됩니다. (설치판과 개발판이 같은 설정을 씁니다)
- 지역 코드 짝 데이터: `node scripts/build-areas.mjs` (RePoE world_areas 사용)
- PowerShell에서 `npm`이 막히면 `npm.cmd`를 쓰면 됩니다.

### 설치 파일 만들기 (다른 사람에게 나눠 줄 때)

```
cd overlay
npm.cmd run dist
```

- 결과: `overlay/dist/exile-guide-overlay-setup.exe` (약 120MB, Windows용). 사이트의 **오버레이 받기** 버튼이 이 파일을 줍니다.
  - 내 컴퓨터(`node serve.mjs`)에서는 이 파일을 바로 내려받고, 공개 사이트에서는 `data/site-config.js`의 `overlayDownload` 주소(GitHub Releases)로 연결합니다. 주소가 비어 있으면 공개 사이트에서는 버튼이 숨겨집니다.
- 설치판에는 `data/`의 가이드·팁·지역 자료와 `assets/layouts/poe1`, `assets/maps/poe2`가 앱 옆(`resources`)에 같이 들어갑니다. 화면 코드는 개발판과 똑같이 `../data/...`를 읽습니다.
- **poe2way 지형 그림(`private/`)은 설치판에 들어가지 않습니다.** 설치판에서는 "PoE2 지형 그림은 준비 중이에요"로 나옵니다.
  - 직접 구한 그림이 생기면 `assets/maps/poe2/`에 넣고 `data/maps-poe2.js`에 적으면, 개발판·설치판 모두 지금과 같은 방식으로 오른쪽 칸에 나옵니다.
- 코드 서명이 없어서 처음 설치할 때 "Windows의 PC 보호" 창이 뜹니다 (추가 정보 → 실행).
- 아이콘: `overlay/icon.png`(임시: 바알 오브) → `npm.cmd run icon`으로 `build/icon.ico`를 다시 만듭니다.

## 무궁한 주얼 계산기 (PoE1, 한글판)

상단 메뉴의 **무궁한 주얼**을 누르면 열립니다 (`jewel/tree`). [vilsol/timeless-jewels](https://github.com/Vilsol/timeless-jewels)를 한글로 바꾼 것입니다.

- **라이선스: GPL-3.0.** 원본이 GPL-3.0이라 고친 한글판도 같은 조건이고, 소스는 `timeless/` 폴더에 있습니다(원본 LICENSE·THIRD_PARTY_NOTICES 포함). 공개할 때 이 폴더도 같이 공개해야 합니다.
- 계산 엔진(`calculator.wasm`)은 원작자가 배포한 것(원본 커밋 34f834d와 같은 버전)을 그대로 씁니다.
- 한글 자료: `node scripts/build-jewel-ko.mjs` → `timeless/static/ko/jewel-ko.json` (RePoE 한글 패시브 트리·효과 문구, 게임 데이터 AlternatePassiveSkills 표)
- 다시 만들기: `timeless` 폴더에서 `npx pnpm@9.15.9 install` 후 `npx pnpm@9.15.9 build` → 결과가 `jewel/` 폴더에 생깁니다.
- 사이트를 다른 주소 아래에 올릴 때는 `BASE_PATH` 환경 변수로 주소 앞부분을 바꿔서 만듭니다 (예: `/poe-guide/jewel`).
- 일부 정복자·패시브 이름은 공식 한글 표기를 확인하지 못해 영어로 둡니다.
- **새 버전 확인**: `node scripts/check-jewel-update.mjs` — 원본에 새 버전이 나왔는지, 계산 엔진·패시브 트리·화면 코드 중 무엇이 바뀌었는지 알려 줍니다. (지금 쓰는 버전은 `timeless/UPSTREAM.json`) 필요할 때 직접 실행합니다.

## 내 컴퓨터에서 보기

```
node serve.mjs
```

브라우저에서 http://localhost:8081 을 엽니다.

## 내용 고치기

가이드 내용은 `data/poe1.js`, `data/poe2.js`에 있습니다. 화면 코드는 건드리지 않고 이 두 파일만 고치면 됩니다.

## 출처

시세 기록은 poe.ninja 공개 데이터를 분석했습니다 (CC BY-SA). 한글 이름과 옵션 문구는 Grinding Gear Games의 게임 데이터(일부는 RePoE 추출본)를 씁니다. 퀘스트 보상 같은 사실 정보는 poedb.tw · poe2db.tw를 참고해 직접 정리했습니다.

## 광고 (지금은 꺼져 있음)

광고는 아직 싣지 않습니다. 켤 때는 `data/ads-config.js` 맨 위 안내대로 광고 단위 ID 입력 → `index.html` 보안 설정에 광고 주소 허용 → `privacy.html`의 광고 항목 수정 순서로 합니다. 광고 자리는 화면 맨 아래 한 곳(`<div class="ad-slot" data-slot="footer">`)입니다.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
