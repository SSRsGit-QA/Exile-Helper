// 광고 설정 — 지금은 꺼져 있어요 (enabled: false). 꺼져 있으면 화면에 아무것도 나오지 않고 외부 주소도 부르지 않아요.
//
// 광고를 켜는 순서 (카카오 애드핏 기준):
//  1. 애드핏에 사이트를 매체로 등록하고 광고 단위(예: 320x50, 728x90)를 만들어 "광고단위 ID(DAN-...)"를 받아요.
//  2. 아래 enabled 를 true 로, slots 의 unit 에 받은 ID를 적어요.
//  3. index.html 맨 위 보안 설정(Content-Security-Policy)에 애드핏 주소를 허용해요.
//     script-src 에 https://t1.daumcdn.net, frame-src 에 https://*.daum.net https://*.kakao.com,
//     img-src 에 https: (광고 그림) — 정확한 주소는 애드핏 안내서를 다시 확인하세요.
//  4. privacy.html 의 "4. 광고" 항목을 광고 회사·쿠키 안내로 바꿔요.
//  5. 사이트 맨 아래 "지금은 광고나 유료 기능 없이 운영돼요" 문구를 고쳐요.
window.ADS_CONFIG = {
  enabled: false,
  provider: "adfit",
  script: "https://t1.daumcdn.net/kas/static/ba.min.js",
  // slot: index.html 의 <div class="ad-slot" data-slot="..."> 이름, 화면 폭에 따라 큰 광고/작은 광고
  slots: [
    { slot: "footer", unit: "", width: 728, height: 90, mobile: { unit: "", width: 320, height: 50 } },
  ],
};
