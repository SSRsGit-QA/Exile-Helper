<script lang="ts">
  import '../app.scss';
  import '../wasm_exec.js';
  import { assets } from '$app/paths';
  import { browser } from '$app/environment';
  import { loadSkillTree } from '../lib/skill_tree';
  import { syncWrap } from '../lib/worker';
  import { initializeCrystalline } from '../lib/types';
  import '../lib/perf';

  let wasmLoading = true;

  // eslint-disable-next-line no-undef
  const go = new Go();

  if (browser) {
    // 한글 자료를 계산 엔진과 같이 받아요 (못 받으면 영어로 동작)
    const koPromise = fetch(assets + '/ko/jewel-ko.json')
      .then((r) => (r.ok ? r.json() : undefined))
      .catch(() => undefined);
    Promise.all([fetch(assets + '/calculator.wasm').then((data) => data.arrayBuffer()), koPromise]).then(([data, ko]) => {
      WebAssembly.instantiate(data, go.importObject).then((result) => {
        go.run(result.instance);
        wasmLoading = false;
        initializeCrystalline();
        loadSkillTree(ko);
      });

      syncWrap.boot(data, ko);
    });
  }
</script>

{#if wasmLoading}
  <div class="flex flex-row justify-center h-screen">
    <div class="flex flex-col">
      <div class="py-10 flex flex-col justify-between">
        <div>
          <h1 class="text-white mb-10 text-center">무궁한 주얼 계산기</h1>

          <h2 class="text-center">불러오는 중...</h2>
        </div>
      </div>
    </div>
  </div>
{:else}
  <slot />
{/if}
