import adapter from '@sveltejs/adapter-static';
import preprocess from 'svelte-preprocess';

// 유배자 도우미용으로 바꾼 부분:
//  - 만든 결과를 사이트의 jewel 폴더(../jewel)에 바로 넣어요
//  - 사이트 안에서는 /jewel 주소에 있어요. 다른 주소 아래에 올릴 때는 BASE_PATH 로 바꿔서 만들면 돼요
//    (예: 사이트가 https://아이디.github.io/poe-guide/ 이면 BASE_PATH=/poe-guide/jewel)
/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: preprocess({
    postcss: true
  }),

  kit: {
    adapter: adapter({
      pages: '../jewel',
      assets: '../jewel',
      fallback: 'index.html'
    }),
    paths: {
      base: process.env.BASE_PATH ?? '/jewel'
    },
    // 보안 설정(CSP): 이 사이트 안의 파일만 쓰게 막아요. 페이지 안 시작 코드는 해시로 허용돼요.
    //  - 계산 엔진(원작자의 WebAssembly)을 돌리려면 'wasm-unsafe-eval' 과, 엔진이 안에서 문자열을 코드로 실행해서 'unsafe-eval' 이 필요해요
    //    (외부 스크립트·페이지 안 임의 코드는 여전히 막혀요. 엔진에 넘기는 값은 게임 데이터와 숫자뿐이에요)
    //  - 화면 일부가 style="..." 을 써서 style-src 에 'unsafe-inline' 을 둬요 (스크립트와 달리 위험이 작아요)
    csp: {
      mode: 'hash',
      directives: {
        'default-src': ['self'],
        'script-src': ['self', 'wasm-unsafe-eval', 'unsafe-eval'],
        'worker-src': ['self'],
        'style-src': ['self', 'unsafe-inline'],
        // 패시브 트리 그림은 GGG 공식 서버(web.poecdn.com)에서 받아요
        'img-src': ['self', 'data:', 'blob:', 'https://web.poecdn.com'],
        'font-src': ['self'],
        // 거래 검색에 쓰는 리그 목록은 poe.watch 에서 받아요
        'connect-src': ['self', 'https://api.poe.watch'],
        'object-src': ['none'],
        'base-uri': ['self'],
        'form-action': ['none']
      }
    }
  }
};

export default config;
