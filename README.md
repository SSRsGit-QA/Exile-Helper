# 유배자 길잡이

패스 오브 엑자일 1·2를 도와주는 웹사이트입니다.

## 지금 있는 기능

- **액트 가이드**: 액트별로 지역을 진행 순서대로 보여 주는 체크리스트와, 패시브 포인트·저항 같은 영구 보상 트래커
  - PoE 1: 1장 ~ 10장
  - PoE 2: 1장 ~ 4장 (얼리 액세스 0.5 기준)
  - 체크한 내용은 브라우저에 자동으로 저장됩니다.

## 앞으로 만들 것

- 지난 시즌 시세 분석 (poe.ninja 공개 데이터)
- 이번 시즌 "오늘 사서 내일 팔 후보" 목록

## 내 컴퓨터에서 보기

```
node serve.mjs
```

브라우저에서 http://localhost:8081 을 엽니다.

## 내용 고치기

가이드 내용은 `data/poe1.js`, `data/poe2.js`에 있습니다. 화면 코드는 건드리지 않고 이 두 파일만 고치면 됩니다.

## 출처

지역·퀘스트 이름과 보상 수치는 poedb.tw · poe2db.tw 한국어 데이터를 참고했습니다 (CC BY-NC-SA 3.0).

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
