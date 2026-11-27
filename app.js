// 유배자 길잡이 — 화면을 그리는 코드
(function () {
  const GAMES = { poe1: window.GUIDE_POE1, poe2: window.GUIDE_POE2 };
  const KEY = "poe-guide:v1";
  const $ = (id) => document.getElementById(id);

  // 저장된 진행 상황 불러오기 (브라우저 저장소가 막혀 있어도 화면은 동작해요)
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 저장 불가 시 무시 */ }
  }

  const state = load();
  state.game = GAMES[state.game] ? state.game : "poe1";
  state.games = state.games || {};
  state.onlyRewards = !!state.onlyRewards;
  const VIEWS = { guide: "액트 가이드", market: "시세 분석", regex: "정규식", jewel: "무궁한 주얼" };
  if (!VIEWS[state.view]) state.view = "guide";
  // "무궁한 주얼" 안내 화면은 PoE2 전용이에요 (PoE1은 계산기 페이지로 바로 가요)
  if (state.view === "jewel" && state.game !== "poe2") state.view = "guide";

  const g = () => GAMES[state.game];
  const gs = () => {
    const x = (state.games[state.game] = state.games[state.game] || { act: g().acts[0].id, done: {} });
    if (!g().acts.some((a) => a.id === x.act)) x.act = g().acts[0].id; // 없어진 장(예: 막간)이 저장돼 있으면 1장으로
    return x;
  };
  const stepId = (act, i) => act.id + ":" + i;
  const isDone = (act, i) => !!gs().done[stepId(act, i)];

  function chipText(r) {
    if (r.t === "sp") return `패시브 포인트 +${r.n}` + (r.label ? ` · ${r.label}` : "");
    if (r.t === "respec") return `재설계 포인트 +${r.n}`;
    return r.text;
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function renderSwitch() {
    document.querySelectorAll("#game-switch button").forEach((b) => {
      b.setAttribute("aria-selected", String(b.dataset.game === state.game));
    });
    document.querySelectorAll("#view-switch button").forEach((b) => {
      b.setAttribute("aria-selected", String(b.dataset.view === state.view));
    });
    document.querySelector("#view-switch .seg-link")?.setAttribute("aria-selected", String(state.view === "jewel"));
    for (const v of Object.keys(VIEWS)) $("view-" + v).hidden = state.view !== v;
    const menu = VIEWS[state.view];
    $("game-title").textContent = g().name + " 액트 가이드";
    $("game-note").textContent = g().note;
    $("market-title").textContent = g().name + " 시세 분석";
    document.title = `유배자 길잡이 · ${g().short} ${menu}`;
  }

  function actProgress(act) {
    const done = act.steps.filter((_, i) => isDone(act, i)).length;
    return { done, total: act.steps.length };
  }

  function renderTabs() {
    const nav = $("act-tabs");
    nav.replaceChildren();
    g().acts.forEach((act) => {
      const p = actProgress(act);
      const b = el("button", "act-tab");
      b.type = "button";
      if (act.id === gs().act) b.classList.add("active");
      if (p.done === p.total) b.classList.add("done");
      b.append(el("span", "t", act.name), el("span", "c", p.done === p.total ? "완료 ✓" : `${p.done}/${p.total}`));
      b.addEventListener("click", () => { gs().act = act.id; save(); render(); });
      nav.append(b);
    });
    // 선택된 장 버튼이 보이도록 탭 줄만 가로로 움직여요 (페이지는 움직이지 않음)
    const active = nav.querySelector(".active");
    if (active) {
      const left = active.offsetLeft - nav.offsetLeft;
      if (left < nav.scrollLeft || left + active.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = left - 8;
    }
  }

  function currentAct() {
    return g().acts.find((a) => a.id === gs().act) || g().acts[0];
  }

  // ───────── 지역 레이아웃 그림 (PoE1) ─────────
  // 단계의 지역마다 작은 그림을 하나씩 보여 주고, 마우스를 올리면 그 지역의 모양들을 크게 보여 줘요.
  function stepMaps(act, s) {
    const parts = s.zone.split(/→|·/).map((z) => z.trim()).filter(Boolean);
    const zones = parts.map((z, i) => (/^\d+층$/.test(z) && i > 0 ? parts[i - 1].replace(/\s*\d+층$/, "") + " " + z : z));
    if (state.game === "poe2") return poe2MapLinks(zones);
    const L = state.game === "poe1" ? window.LAYOUTS_POE1?.[act.id] : null;
    if (!L) return null;
    const found = zones.filter((z) => L[z]);
    if (!found.length) return null;
    const box = el("div", "step-maps");
    found.forEach((z) => {
      const info = L[z];
      const fig = el("figure", "map-thumb");
      const img = el("img");
      img.src = "assets/layouts/poe1/" + info.imgs[0];
      img.alt = `${z} 레이아웃`;
      img.loading = "lazy";
      fig.append(img, el("figcaption", null, z));
      fig.addEventListener("click", (e) => e.stopPropagation()); // 그림을 눌러도 단계 체크가 바뀌지 않게
      fig.addEventListener("mouseenter", () => showMapPop(fig, z, info));
      fig.addEventListener("mouseleave", hideMapPop);
      box.append(fig);
    });
    return box;
  }

  // PoE2: 지도 그림은 poe2way.com 이 직접 그린 작업물이라 가져오지 않고, 그 지역 지도 페이지로 가는 버튼만 만들어요
  function poe2MapLinks(zones) {
    const M = window.MAPLINKS_POE2;
    const found = M ? zones.filter((z) => M.areas[z]) : [];
    if (!found.length) return null;
    const box = el("div", "step-maps");
    found.forEach((z) => {
      const a = el("a", "map-link");
      a.href = `${M.base}${M.areas[z]}?lang=ko`;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.title = `${z} 지도를 poe2way.com 에서 보기 (새 탭)`;
      a.append(el("span", "map-link-ico", "🗺"), el("span", "map-link-t", "지도 보기 ↗"), el("span", "map-link-z", z));
      a.addEventListener("click", (e) => e.stopPropagation()); // 눌러도 단계 체크가 바뀌지 않게
      box.append(a);
    });
    return box;
  }

  let mapPop = null;
  function showMapPop(anchor, zoneKo, info) {
    if (!mapPop) { mapPop = el("div", "map-pop"); mapPop.setAttribute("aria-hidden", "true"); document.body.append(mapPop); }
    const grid = el("div", "map-pop-grid" + (info.imgs.length > 1 ? " multi" : ""));
    info.imgs.forEach((f, i) => {
      const cell = el("div", "map-pop-cell");
      const img = el("img"); img.src = "assets/layouts/poe1/" + f; img.alt = "";
      cell.append(img);
      if (info.imgs.length > 1) cell.append(el("span", "map-pop-n", `모양 ${i + 1}`));
      grid.append(cell);
    });
    const cap = el("div", "map-pop-cap");
    cap.append(el("strong", null, zoneKo), el("span", null, ` ${info.en}` + (info.imgs.length > 1 ? ` · 나올 수 있는 모양 ${info.imgs.length}가지` : "")));
    mapPop.replaceChildren(grid, cap);
    mapPop.hidden = false;
    // 그림 옆(공간이 모자라면 아래·위)에 붙여요
    const r = anchor.getBoundingClientRect();
    const w = mapPop.offsetWidth, h = mapPop.offsetHeight;
    let left = r.left - w - 12;
    if (left < 8) left = Math.min(window.innerWidth - w - 8, r.left);
    let top = Math.min(window.innerHeight - h - 8, Math.max(8, r.top + r.height / 2 - h / 2));
    if (left === r.left) top = r.bottom + h + 8 < window.innerHeight ? r.bottom + 8 : Math.max(8, r.top - h - 8);
    mapPop.style.left = left + "px";
    mapPop.style.top = top + "px";
  }
  function hideMapPop() { if (mapPop) mapPop.hidden = true; }
  window.addEventListener("scroll", hideMapPop, { passive: true });

  function renderSteps() {
    const act = currentAct();
    $("act-title").textContent = act.name;
    $("act-town").textContent = "마을 · " + act.town;
    $("only-rewards").checked = state.onlyRewards;

    const list = $("steps");
    list.replaceChildren();
    act.steps.forEach((s, i) => {
      const rewards = s.r || [];
      if (state.onlyRewards && !rewards.some((r) => r.t !== "item")) return;
      const li = el("li", "step");
      if (rewards.length) li.classList.add("has-reward");
      if (isDone(act, i)) li.classList.add("done");
      li.tabIndex = 0;
      li.setAttribute("role", "checkbox");
      li.setAttribute("aria-checked", String(isDone(act, i)));

      const check = el("div", "check", isDone(act, i) ? "✓" : String(i + 1));
      const body = el("div", "body");
      const zone = el("div", "zone", s.zone);
      if (s.opt) zone.append(el("span", "badge", "선택"));
      body.append(zone, el("p", "desc", s.text));
      // 길 찾기 · 팁 (data/tips-poe*.js)
      const tipRows = [...[].concat(s.find || []).map((t) => ["find", "길", t]), ...(s.tips || []).map((t) => ["tip", "팁", t])];
      if (tipRows.length) {
        const ul = el("ul", "tips");
        tipRows.forEach(([c, k, t]) => { const tli = el("li", c); tli.append(el("span", "tip-k", k), el("span", null, t)); ul.append(tli); });
        body.append(ul);
      }
      if (rewards.length) {
        const box = el("div", "rewards");
        rewards.forEach((r) => {
          const c = el("span", "chip " + r.t + (r.bad ? " bad" : ""), chipText(r));
          if (r.check) { const w = el("span", "warn", "확인 필요"); w.title = "자료마다 내용이 달라서 게임에서 확인이 필요해요"; c.append(w); }
          box.append(c);
        });
        body.append(box);
      }
      li.append(check, body);
      const maps = stepMaps(act, s);
      if (maps) { li.append(maps); li.classList.add("has-maps"); }
      const toggle = () => {
        const id = stepId(act, i);
        if (gs().done[id]) delete gs().done[id]; else gs().done[id] = true;
        save(); render();
      };
      li.addEventListener("click", toggle);
      li.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(); } });
      list.append(li);
    });
    if (!list.children.length) list.append(el("li", "empty", "이 장에는 영구 보상이 있는 단계가 없어요."));

    const idx = g().acts.indexOf(act);
    $("prev-act").disabled = idx === 0;
    $("next-act").disabled = idx === g().acts.length - 1;
  }

  function renderTracker() {
    const sum = { sp: [0, 0], respec: [0, 0], trial: [0, 0] };
    const gains = [];
    g().acts.forEach((act) => {
      act.steps.forEach((s, i) => {
        const done = isDone(act, i);
        (s.r || []).forEach((r) => {
          if (r.t === "sp" || r.t === "respec") { sum[r.t][1] += r.n; if (done) sum[r.t][0] += r.n; }
          else if (r.t === "trial") { sum.trial[1] += 1; if (done) sum.trial[0] += 1; }
          else if (r.t === "res" || r.t === "stat" || r.t === "choice") gains.push({ text: r.text, bad: r.bad, done, where: act.name });
        });
      });
    });

    const grid = $("stat-grid");
    grid.replaceChildren();
    const box = (cls, k, [a, b]) => {
      const d = el("div", "stat " + cls + (a === b && b > 0 ? " full" : ""));
      const v = el("div", "v", String(a));
      v.append(el("small", null, " / " + b));
      d.append(el("div", "k", k), v);
      grid.append(d);
    };
    box("sp", "패시브 포인트", sum.sp);
    box("", "재설계 포인트", sum.respec);
    box("", "전직 시험", sum.trial);
    const all = g().acts.reduce((n, a) => n + a.steps.length, 0);
    const doneAll = g().acts.reduce((n, a) => n + actProgress(a).done, 0);
    box("", "완료한 단계", [doneAll, all]);

    const ul = $("gain-list");
    ul.replaceChildren();
    gains.forEach((x) => {
      const li = el("li", (x.done ? "got" : "") + (x.bad ? " bad" : ""));
      li.append(el("span", "dot", x.done ? "●" : "○"), el("span", null, x.text), el("span", "where", x.where));
      ul.append(li);
    });

    const pct = all ? Math.round((doneAll / all) * 100) : 0;
    $("overall-bar").style.width = pct + "%";
    $("overall-text").textContent = `${pct}% (${doneAll}/${all})`;
  }

  // ───────── 시세 분석 (PoE1·PoE2 공통) ─────────
  const MARKETS = { poe1: window.MARKET_POE1, poe2: window.MARKET_POE2 };
  const BASE_KO = { divine: "신성한 오브", exalted: "엑잘티드 오브", chaos: "카오스 오브" };
  const DAY = 86400000;
  const SHOW = 20;            // 화면에 보여 줄 후보 수
  const LIQ_MIN = 0.8;        // 이 값보다 낮으면 "거래가 뜸함"

  // 게임마다 따로 기억해요: 시즌 시작일, 보는 날, 기간, 기준 화폐, 체크
  state.markets = state.markets || {};
  if (state.market) { state.markets.poe1 = state.markets.poe1 || state.market; delete state.market; } // 예전 저장값 옮기기
  let M = null;   // 지금 게임의 분석 결과
  let ms = {};    // 지금 게임의 화면 상태
  function useGame() {
    M = MARKETS[state.game] || null;
    ms = state.markets[state.game] = state.markets[state.game] || {};
    if (!M) return;
    if (!M.rule.holds.includes(ms.hold)) ms.hold = 1;
    if (!M.rule.bases.includes(ms.base)) ms.base = "divine";
  }

  const holdLabel = (h) => (h === 1 ? "1일 (다음 날 팔기)" : h % 7 === 0 && h > 7 ? `${h / 7}주 (${h}일)` : `${h}일`);
  const holdShort = (h) => (h === 1 ? "다음 날" : h % 7 === 0 && h > 7 ? `${h / 7}주 뒤` : `${h}일 뒤`);
  const num = (p) => (p < 1 ? p.toFixed(2) : p < 100 ? p.toFixed(1) : Math.round(p).toLocaleString("ko-KR"));
  const fmtPrice = (p) => (ms.base === "chaos" ? `약 ${num(p)}c` : ms.base === "exalted" ? `약 ${num(p)} 엑잘` : `약 ${num(p)} 디바인`);
  const leagueLabel = (l) => (l.ko ? `${l.ko} ${l.ver}` : l.name);

  // 화면을 열어 둔 동안 1시간마다 교환비 파일을 다시 읽어요 (새 값은 하루에 한 번 받아 둠)
  setInterval(() => {
    const s = document.createElement("script");
    s.src = "data/live-poe1.js?t=" + Date.now();
    s.onload = () => { s.remove(); if (state.view === "market") renderRate(); };
    s.onerror = () => s.remove();
    document.body.append(s);
  }, 60 * 60 * 1000);

  // 오른쪽 위: 신성한 오브 1개 = 몇 카오스 (지금은 PoE1만)
  function renderRate() {
    const LIVE = state.game === "poe1" ? window.LIVE_POE1 : null; // 현재 리그 교환비 (scripts/live.mjs 가 만듦)
    const box = $("m-rate");
    // 받아 온 값이 이상하면(숫자가 아니면) 표시하지 않아요 — 화면 전체가 멈추지 않게
    if (!LIVE || !Number.isFinite(LIVE.divineInChaos) || isNaN(Date.parse(LIVE.updated))) { box.hidden = true; return; }
    box.hidden = false;
    $("m-rate-value").textContent = LIVE.divineInChaos.toLocaleString("ko-KR");
    const t = new Date(LIVE.updated);
    const when = `${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
    const sub = $("m-rate-sub");
    sub.replaceChildren(document.createTextNode(`${LIVE.league} 리그 · ${when} 기준`));
    if (LIVE.change7d != null) {
      const ch = el("span", LIVE.change7d >= 0 ? "pos" : "neg", ` · 7일 ${LIVE.change7d >= 0 ? "▲" : "▼"}${Math.abs(Math.round(LIVE.change7d))}%`);
      sub.append(ch);
    }
    box.title = "poe.ninja 화폐 거래소 기준, 신성한 오브 1개를 사는 데 드는 카오스 오브 수";
  }

  function todayDay() {
    if (!ms.start) return null;
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const s0 = new Date(ms.start + "T00:00:00");
    return Math.round((t - s0) / DAY);
  }
  const maxDay = () => M.lists.divine[0].length - 1;
  function clampDay(d) { return Math.max(0, Math.min(maxDay(), d)); }
  const pct = (x) => (x >= 0 ? "+" : "") + Math.round(x * 100) + "%";

  // 이름 보여 주기: 한글 이름(영어 이름). 고유 아이템은 "고유 이름 + 기본 아이템".
  function itemTitle(it) {
    if (it.type === "ClusterJewel") return { main: it.baseKo || it.base || it.en, en: it.en };
    if (it.c === "unique") {
      const k = [it.ko, it.baseKo].filter(Boolean).join(" ");
      return { main: k || it.en, en: k ? it.en : "" };
    }
    return { main: it.ko || it.en, en: it.ko ? it.en : "" };
  }
  const searchText = (it) => [it.ko, it.en, it.baseKo, it.base, it.detail].filter(Boolean).join(" ").toLowerCase();

  // 분석 기준 설명 (게임마다 조금 달라요)
  function ruleLines() {
    const r = M.rule;
    const poe1 = state.game === "poe1";
    const lg = M.leagues.map(leagueLabel).join(", ");
    return [
      poe1
        ? `지난 ${M.leagues.length}개 시즌(${lg})의 하루 단위 시세를 비교했어요. 시즌 첫날을 D+0으로 셌어요.`
        : `PoE2 지난 ${M.leagues.length}개 리그(${lg})의 하루 단위 시세를 비교했어요. 하드코어·스탠다드·SSF는 뺐고, 시즌 첫날을 D+0으로 셌어요.`,
      poe1 ? `사는 날 가격이 ${r.minPrice}카오스 이상이고, 신뢰도가 높은 기록만 썼어요.` : `사는 날 가격이 신성한 오브 ${r.minPriceDiv}개 이상인 것만 봤어요.`,
      "신성한 오브 기준(추천): 그날그날의 신성한 오브 값으로 나눠서 비교해요. \"신성한 오브를 그냥 들고 있었을 때보다 얼마나 더 벌었나\"와 같은 뜻이에요.",
      poe1
        ? "카오스 기준: 카오스 개수로만 비교해요. 카오스는 시즌 초에 가치가 크게 떨어져서(첫날→다음 날 신성한 오브 값이 약 2배) 상승률이 실제보다 크게 보일 수 있어요."
        : "엑잘티드·카오스 기준: 그 화폐 개수로만 비교해요. 엑잘티드 오브는 시즌이 갈수록 가치가 크게 떨어져서 엑잘티드 기준 상승률은 실제보다 크게 보일 수 있어요.",
      r.minLeagues === M.leagues.length && r.minHitRate === 1
        ? `리그가 ${M.leagues.length}개뿐이라, 모든 리그에서 파는 날까지 ${Math.round(r.up * 100)}% 넘게 오른 아이템만 골랐어요.`
        : `최소 ${r.minLeagues}개 시즌에 기록이 있고, 그중 ${Math.round(r.minHitRate * 100)}% 이상의 시즌에서 파는 날까지 ${Math.round(r.up * 100)}% 넘게 오른 아이템만 골랐어요.`,
      poe1
        ? `오른 폭의 중간값이 ${Math.round(r.minMedian * 100)}% 이상인 것만 남기고, "오른 폭 × 오른 시즌 비율"이 큰 순서로 ${SHOW}개까지 보여 줘요.`
        : `오른 폭의 평균이 ${Math.round(r.minMedian * 100)}% 이상인 것만 남기고, 한 리그에서만 크게 튄 아이템이 위로 오지 않도록 "두 리그 중 덜 오른 쪽"이 큰 순서로 ${SHOW}개까지 보여 줘요.`,
      ...(poe1 ? [] : ["사는 날과 파는 날 모두 실제로 충분히 거래된 경우만 썼어요(화폐류는 그날 5개 이상 거래, 고유 아이템은 매물 5개 이상). 하루에 1개만 거래된 값은 크게 튀기 쉬워서예요."]),
      poe1
        ? `"거래가 뜸한 아이템"은 poe.ninja 기록 중 신뢰도가 높은 날(매물이 충분했던 날)이 ${Math.round(LIQ_MIN * 100)}% 미만인 아이템이에요. PoE1 지난 시즌 기록에는 실제 거래량이 없어서 이 값으로 대신 판단해요.`
        : `"거래가 뜸한 아이템"은 기록이 있는 날 중 실제 거래가 있었던 날(고유 아이템은 매물 5개 이상)이 ${Math.round(LIQ_MIN * 100)}% 미만인 아이템이에요.`,
      ...(poe1 ? [] : ["고유 아이템은 0.5 리그 초반(약 60일) 기록이 poe.ninja에 남아 있지 않아서, 시즌 초반 목록에는 주로 화폐류가 나와요."]),
      `한글 이름은 게임 데이터를 따랐어요. 한글 이름을 찾지 못한 아이템은 영어로 보여 줘요.`,
      "거래 수수료, 실제로 팔리는 데 걸리는 시간은 계산에 넣지 않았어요.",
    ];
  }

  // 버튼 연결은 한 번만, 게임이 바뀌면 선택 목록만 다시 채워요
  let marketWired = false;
  let filledFor = null;
  function setupMarket() {
    if (!marketWired) {
      marketWired = true;
      $("m-start").addEventListener("change", (e) => {
        ms.start = e.target.value || null;
        const t = todayDay();
        if (t != null) ms.day = clampDay(t);
        save(); renderMarket();
      });
      $("m-prev").addEventListener("click", () => { ms.day = clampDay(ms.day - 1); save(); renderMarket(); });
      $("m-next").addEventListener("click", () => { ms.day = clampDay(ms.day + 1); save(); renderMarket(); });
      $("m-go-today").addEventListener("click", () => { const t = todayDay(); if (t != null) { ms.day = clampDay(t); save(); renderMarket(); } });
      $("m-hold").addEventListener("change", (e) => { ms.hold = Number(e.target.value); save(); renderMarket(); });
      $("m-base").addEventListener("change", (e) => { ms.base = e.target.value; save(); renderMarket(); });
      $("m-liq").addEventListener("change", (e) => { ms.liq = e.target.checked; save(); renderMarket(); });
      $("m-type").addEventListener("change", () => renderMarket());
      $("m-search").addEventListener("input", () => renderMarket());
    }
    if (filledFor === state.game) return;
    filledFor = state.game;

    const fill = (sel, entries, value) => {
      sel.replaceChildren(...entries.map(([v, k]) => { const o = el("option", null, k); o.value = v; return o; }));
      sel.value = value;
    };
    const types = new Map();
    M.items.forEach((it) => types.set(it.type, M.typeKo[it.type] || it.type));
    fill($("m-type"), [["", "전체"], ...[...types].sort((a, b) => a[1].localeCompare(b[1], "ko"))], "");
    fill($("m-hold"), M.rule.holds.map((h) => [String(h), holdLabel(h)]), String(ms.hold));
    fill($("m-base"), M.rule.bases.map((b) => [b, BASE_KO[b] + (b === "divine" ? " (추천)" : "")]), ms.base);
    $("m-start").value = ms.start || "";
    $("m-liq").checked = !!ms.liq;
    $("m-search").value = "";
    if (ms.day == null) ms.day = todayDay() ?? 1;
    $("m-rule").replaceChildren(...ruleLines().map((t) => el("li", null, t)));
  }

  function renderMarket() {
    useGame();
    const ready = !!M;
    $("market-soon").hidden = ready;
    $("market-main").hidden = !ready;
    const desc = $("market-desc");
    if (ready) {
      // 설명 한 줄 + 기록 기준일은 다음 줄에 따로
      desc.replaceChildren(
        el("span", "m-desc-main", "지난 시즌들의 가격을 참고해서, 구매 후 시간이 지나 팔았을 때 이득볼 가능성이 있는 아이템 목록"),
        el("span", "m-desc-date", `기록 기준일: ${M.generated}`),
      );
    } else {
      desc.textContent = "지난 시즌들의 시세 흐름을 비교해서, 오늘 사서 내일 팔면 이득일 가능성이 높은 아이템을 골라 보여 줄 예정이에요.";
    }
    if (!ready) return;
    setupMarket();
    renderRate();

    const d = clampDay(ms.day ?? 1);
    const h = ms.hold;
    const hi = M.rule.holds.indexOf(h);
    const t = todayDay();
    // 문구 길이가 바뀌어도 옆의 "들고 있는 기간"이 움직이지 않도록 짧게 쓰고, 칸 너비는 CSS로 고정해요
    $("m-today").textContent = t == null ? "시작일을 넣어 주세요" : t < 0 ? "시즌 시작 전" : `오늘은 시즌 D+${t}일`;
    $("m-today").title = t != null && t > maxDay() ? `분석은 D+${maxDay()}에 사는 것까지만 있어요` : "";
    $("m-go-today").disabled = t == null || t < 0;
    $("m-day-label").textContent = `D+${d}에 사서 → D+${d + h}에 팔기`;
    $("m-day-sub").textContent = t === d ? "오늘 기준" : "";
    $("m-prev").disabled = d === 0;
    $("m-next").disabled = d === maxDay();

    const type = $("m-type").value;
    const q = $("m-search").value.trim().toLowerCase();
    const all = M.lists[ms.base][hi][d];
    const rows = all.filter(([i]) => {
      const it = M.items[i];
      return (!type || it.type === type) && (!q || searchText(it).includes(q)) && (!ms.liq || it.liq >= LIQ_MIN);
    }).slice(0, SHOW);
    $("m-count").textContent = all.length ? `조건에 맞는 아이템 중 상위 ${rows.length}개` : "";

    const list = $("m-list");
    list.replaceChildren();
    if (!rows.length) {
      list.append(el("li", "empty", all.length ? "조건에 맞는 아이템이 없어요." : "이 날은 지난 시즌들에서 꾸준히 오른 아이템이 없었어요."));
      return;
    }
    rows.forEach(([i, med, price, per], idx) => {
      const it = M.items[i];
      const nm = itemTitle(it);
      const li = el("li", "m-item");
      const head = el("div", "m-head");
      const title = el("div", "m-name");
      title.append(el("span", "m-rank", String(idx + 1)), el("strong", "ic-" + it.c, nm.main));
      if (nm.en) title.append(el("span", "m-en", "(" + nm.en + ")"));
      if (it.detail) title.append(el("span", "m-sub", it.detail));
      const tags = el("div", "m-tags");
      if (it.liq < LIQ_MIN) { const w = el("span", "chip m-thin", "거래 뜸함"); w.title = "거래가 적었던 날이 많은 아이템이에요"; tags.append(w); }
      tags.append(el("span", "chip item", M.typeKo[it.type] || it.type));
      head.append(title, tags);

      const nums = el("div", "m-nums");
      const box = (k, v, cls) => { const b = el("div", "m-num " + (cls || "")); b.append(el("span", "k", k), el("span", "v", v)); nums.append(b); };
      box(`${holdShort(h)} 오른 폭 · ${BASE_KO[ms.base]} 기준`, pct(med), "up");
      box("사는 가격(중간값)", fmtPrice(price));

      const perBox = el("div", "m-per");
      M.leagues.forEach((l, j) => {
        const v = per[j];
        const c = el("span", "m-league" + (v == null ? " none" : v > M.rule.up ? " pos" : " neg"));
        c.append(el("span", null, leagueLabel(l)), el("b", null, v == null ? "기록 없음" : pct(v)));
        perBox.append(c);
      });
      li.append(head, nums, perBox);
      list.append(li);
    });
  }

  function render() {
    renderSwitch();
    if (state.view === "market") renderMarket();
    else if (state.view === "regex") window.RegexTool?.render({ game: state.game, state: (state.regex = state.regex || {}), save });
    else { renderTabs(); renderSteps(); renderTracker(); }
    measure();
  }

  // 위에 붙는 패널들이 서로 겹치지 않도록 머리(상단 메뉴)와 패널 높이를 재서 알려 줘요
  function measure() {
    const root = document.documentElement.style;
    root.setProperty("--header-h", document.querySelector(".top").offsetHeight + "px");
    const gp = $("guide-panel");
    root.setProperty("--panel-h", (gp && gp.offsetParent ? gp.offsetHeight : 0) + "px");
  }
  window.addEventListener("resize", measure);

  // ───────── 오버레이 띄우기 버튼 (내 컴퓨터 서버로 볼 때만) ─────────
  // 웹페이지는 컴퓨터의 프로그램을 직접 켤 수 없어서, 내 컴퓨터 서버(serve.mjs)에게 부탁해요.
  // 인터넷에 공개된 사이트에서는 이 주소가 없어서 버튼이 나타나지 않아요.
  // "오버레이 받기" 버튼: 공개 사이트는 data/site-config.js 의 주소(GitHub Releases), 내 컴퓨터는 직접 만든 설치 파일
  const dl = $("ov-download");
  const showDownload = (href) => { dl.href = href; dl.hidden = false; };
  const cfgUrl = (window.SITE_CONFIG || {}).overlayDownload;
  if (cfgUrl) showDownload(cfgUrl);
  (async () => {
    const btn = $("ov-launch");
    let st;
    try {
      const r = await fetch("api/overlay", { cache: "no-store" });
      if (!r.ok) return;
      st = await r.json();
    } catch { return; }
    if (!cfgUrl && st.installer) showDownload("download/overlay");
    if (!st.available) return;
    btn.hidden = false;
    const label = btn.innerHTML;
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      let msg = "띄웠어요 ✓";
      try {
        const r = await fetch("api/overlay", { method: "POST", headers: { "X-Exile-Guide": "1" } });
        if (!r.ok) msg = (await r.json().catch(() => ({}))).message || "띄우지 못했어요";
      } catch { msg = "띄우지 못했어요"; }
      btn.textContent = msg;
      setTimeout(() => { btn.innerHTML = label; btn.disabled = false; }, 2500);
    });
  })();

  // 버튼 연결
  document.querySelectorAll("#game-switch button").forEach((b) => {
    b.addEventListener("click", () => {
      state.game = b.dataset.game;
      // PoE2 "무궁한 주얼" 안내 화면에서 PoE1을 누르면 PoE1 계산기로 가요 (돌아오면 액트 가이드부터)
      if (state.view === "jewel" && state.game !== "poe2") {
        state.view = "guide"; save();
        location.href = document.querySelector("#view-switch .seg-link").href;
        return;
      }
      save(); render(); window.scrollTo({ top: 0 });
    });
  });
  document.querySelectorAll("#view-switch button").forEach((b) => {
    b.addEventListener("click", () => { state.view = b.dataset.view; save(); render(); window.scrollTo({ top: 0 }); });
  });

  // "무궁한 주얼": PoE1이면 계산기 페이지로 가고, PoE2면 "작업 예정" 안내 화면을 보여 줘요
  const jewelLink = document.querySelector("#view-switch .seg-link");
  jewelLink?.addEventListener("click", (e) => {
    if (state.game !== "poe2") return; // PoE1: 링크 그대로 jewel/tree 로 이동
    e.preventDefault();
    state.view = "jewel"; save(); render(); window.scrollTo({ top: 0 });
  });
  $("jewel-go-poe1")?.addEventListener("click", () => { location.href = jewelLink.href; });

  // 초기화 버튼: 실수 방지를 위해 한 번 누르면 "한 번 더 누르면 초기화"로 바뀌고, 3초 안에 다시 누르면 실행해요.
  function armedButton(btn, run) {
    const label = btn.textContent;
    let timer = null;
    const disarm = () => { clearTimeout(timer); timer = null; btn.textContent = label; btn.classList.remove("armed"); };
    btn.addEventListener("click", () => {
      if (timer) { disarm(); run(); return; }
      btn.textContent = "한 번 더 누르면 초기화";
      btn.classList.add("armed");
      timer = setTimeout(disarm, 3000);
    });
  }
  $("only-rewards").addEventListener("change", (e) => { state.onlyRewards = e.target.checked; save(); render(); });
  armedButton($("reset-act"), () => {
    const act = currentAct();
    act.steps.forEach((_, i) => delete gs().done[stepId(act, i)]);
    save(); render();
  });
  armedButton($("reset-all"), () => { gs().done = {}; save(); render(); });
  const move = (d) => {
    const acts = g().acts;
    const i = acts.indexOf(currentAct()) + d;
    if (i < 0 || i >= acts.length) return;
    gs().act = acts[i].id; save(); render();
    document.querySelector(".acts").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  $("prev-act").addEventListener("click", () => move(-1));
  $("next-act").addEventListener("click", () => move(1));

  render();

  // ───────── 광고 (data/ads-config.js 에서 켜기 전에는 아무것도 하지 않아요) ─────────
  (function ads() {
    const A = window.ADS_CONFIG;
    if (!A || !A.enabled) return;
    const small = window.matchMedia("(max-width: 760px)").matches;
    let any = false;
    for (const s of A.slots || []) {
      const box = document.querySelector(`.ad-slot[data-slot="${s.slot}"]`);
      const u = small && s.mobile ? s.mobile : s;
      if (!box || !u.unit) continue;
      const ins = document.createElement("ins");
      ins.className = "kakao_ad_area";
      ins.style.display = "none"; // 애드핏 안내서 방식 (광고가 준비되면 애드핏이 보이게 바꿔요)
      ins.dataset.adUnit = u.unit;
      ins.dataset.adWidth = String(u.width);
      ins.dataset.adHeight = String(u.height);
      box.append(ins);
      box.hidden = false;
      any = true;
    }
    if (!any) return;
    const sc = document.createElement("script");
    sc.async = true;
    sc.src = A.script;
    document.body.append(sc);
  })();
})();
