import adapter from '@sveltejs/adapter-static';
import preprocess from 'svelte-preprocess';

// 유배자 길잡이용으로 바꾼 부분:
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
    }
  }
};

export default config;
