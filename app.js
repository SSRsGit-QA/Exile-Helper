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
  state.view = state.view === "market" ? "market" : "guide";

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
    $("view-guide").hidden = state.view !== "guide";
    $("view-market").hidden = state.view !== "market";
    const menu = state.view === "guide" ? "액트 가이드" : "시세 분석";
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

  // ───────── 시세 분석 ─────────
  const M = window.MARKET_POE1;
  const DAY = 86400000;

  // 화면을 열어 둔 동안 1시간마다 교환비 파일을 다시 읽어요 (새 값은 하루에 한 번 받아 둠)
  setInterval(() => {
    const s = document.createElement("script");
    s.src = "data/live-poe1.js?t=" + Date.now();
    s.onload = () => { s.remove(); if (state.view === "market") renderRate(); };
    s.onerror = () => s.remove();
    document.body.append(s);
  }, 60 * 60 * 1000);

  // 오른쪽 위: 신성한 오브 1개 = 몇 카오스
  function renderRate() {
    const LIVE = window.LIVE_POE1; // 현재 리그 교환비 (scripts/live.mjs 가 만듦)
    const box = $("m-rate");
    if (!LIVE) { box.hidden = true; return; }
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
  const SHOW = 20;            // 화면에 보여 줄 후보 수
  const LIQ_MIN = 0.8;        // 이 값보다 낮으면 "거래가 뜸함"
  state.market = state.market || {};
  const ms = state.market;
  // 들고 있는 기간은 분석에 있는 값(1~7일, 2·3·4주) 중 하나, 기준 화폐는 기본 "신성한 오브"
  if (M && !M.rule.holds.includes(ms.hold)) ms.hold = 1;
  if (!["divine", "chaos"].includes(ms.base)) ms.base = "divine";
  const holdLabel = (h) => (h === 1 ? "1일 (다음 날 팔기)" : h % 7 === 0 && h > 7 ? `${h / 7}주 (${h}일)` : `${h}일`);
  const holdShort = (h) => (h === 1 ? "다음 날" : h % 7 === 0 && h > 7 ? `${h / 7}주 뒤` : `${h}일 뒤`);
  const fmtPrice = (p) => (ms.base === "chaos" ? `약 ${p}c` : `약 ${p < 1 ? p.toFixed(2) : p.toFixed(1)} 디바인`);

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

  let marketReady = false;
  function setupMarket() {
    if (marketReady || !M) return;
    marketReady = true;
    const types = new Map();
    M.items.forEach((it) => types.set(it.type, M.typeKo[it.type] || it.type));
    const sel = $("m-type");
    [...types].sort((a, b) => a[1].localeCompare(b[1], "ko")).forEach(([v, k]) => { const o = el("option", null, k); o.value = v; sel.append(o); });

    const hold = $("m-hold");
    M.rule.holds.forEach((h) => { const o = el("option", null, holdLabel(h)); o.value = String(h); hold.append(o); });
    hold.value = String(ms.hold);

    const base = $("m-base");
    base.value = ms.base;
    base.addEventListener("change", () => { ms.base = base.value; save(); renderMarket(); });

    $("m-start").value = ms.start || "";
    $("m-liq").checked = !!ms.liq;
    if (ms.day == null) ms.day = todayDay() ?? 1;
    $("m-start").addEventListener("change", (e) => {
      ms.start = e.target.value || null;
      const t = todayDay();
      if (t != null) ms.day = clampDay(t);
      save(); renderMarket();
    });
    $("m-prev").addEventListener("click", () => { ms.day = clampDay(ms.day - 1); save(); renderMarket(); });
    $("m-next").addEventListener("click", () => { ms.day = clampDay(ms.day + 1); save(); renderMarket(); });
    $("m-go-today").addEventListener("click", () => { const t = todayDay(); if (t != null) { ms.day = clampDay(t); save(); renderMarket(); } });
    hold.addEventListener("change", () => { ms.hold = Number(hold.value); save(); renderMarket(); });
    $("m-liq").addEventListener("change", (e) => { ms.liq = e.target.checked; save(); renderMarket(); });
    sel.addEventListener("change", () => renderMarket());
    $("m-search").addEventListener("input", () => renderMarket());

    const r = M.rule;
    const rule = $("m-rule");
    [
      `지난 ${M.leagues.length}개 시즌(${M.leagues.map((l) => l.name).join(", ")})의 하루 단위 시세를 비교했어요. 시즌 첫날을 D+0으로 셌어요.`,
      `사는 날 가격이 ${r.minPrice}카오스 이상이고, 신뢰도가 높은 기록만 썼어요.`,
      "신성한 오브 기준(추천): 카오스 오브는 시즌 초에 가치가 크게 떨어져요(지난 시즌들에서 첫날→다음 날 신성한 오브 값이 약 2배). 그래서 그날그날의 신성한 오브 값으로 나눠서 비교해요. \"신성한 오브를 그냥 들고 있었을 때보다 얼마나 더 벌었나\"와 같은 뜻이에요.",
      "카오스 기준: 카오스 개수로만 비교해요. 카오스 자체의 가치 하락이 섞여서 상승률이 실제보다 크게 보일 수 있어요.",
      `최소 ${r.minLeagues}개 시즌에 기록이 있고, 그중 ${Math.round(r.minHitRate * 100)}% 이상의 시즌에서 파는 날까지 ${Math.round(r.up * 100)}% 넘게 오른 아이템만 골랐어요.`,
      `오른 폭의 중간값이 ${Math.round(r.minMedian * 100)}% 이상인 것만 남기고, "오른 폭 × 오른 시즌 비율"이 큰 순서로 ${SHOW}개까지 보여 줘요.`,
      `"거래가 뜸한 아이템"은 poe.ninja 기록 중 신뢰도가 높은 날(매물이 충분했던 날)이 ${Math.round(LIQ_MIN * 100)}% 미만인 아이템이에요. 실제 거래량은 공개 기록에 없어서 이 값으로 대신 판단해요.`,
      "아이템 이름과 색상은 poedb.tw의 한국어 데이터를 따랐어요. 한글 이름을 찾지 못한 아이템은 영어로 보여 줘요.",
      "거래 수수료, 실제로 팔리는 데 걸리는 시간은 계산에 넣지 않았어요.",
    ].forEach((t) => rule.append(el("li", null, t)));
  }

  function renderMarket() {
    const poe1 = state.game === "poe1" && !!M;
    $("market-soon").hidden = poe1;
    $("market-main").hidden = !poe1;
    const desc = $("market-desc");
    if (poe1) {
      // 설명 한 줄 + 기록 기준일은 다음 줄에 따로
      desc.replaceChildren(
        el("span", "m-desc-main", "지난 시즌들의 가격을 참고해서, 구매 후 시간이 지나 팔았을 때 이득볼 가능성이 있는 아이템 목록"),
        el("span", "m-desc-date", `기록 기준일: ${M.generated}`),
      );
    } else {
      desc.textContent = "지난 시즌들의 시세 흐름을 비교해서, 오늘 사서 내일 팔면 이득일 가능성이 높은 아이템을 골라 보여 줄 예정이에요.";
    }
    if (!poe1) return;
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
      if (it.liq < LIQ_MIN) { const w = el("span", "chip m-thin", "거래 뜸함"); w.title = "매물이 적었던 날이 많은 아이템이에요"; tags.append(w); }
      tags.append(el("span", "chip item", M.typeKo[it.type] || it.type));
      head.append(title, tags);

      const nums = el("div", "m-nums");
      const box = (k, v, cls) => { const b = el("div", "m-num " + (cls || "")); b.append(el("span", "k", k), el("span", "v", v)); nums.append(b); };
      box(`${holdShort(h)} 오른 폭 · ${ms.base === "chaos" ? "카오스" : "신성한 오브"} 기준`, pct(med), "up");
      box("사는 가격(중간값)", fmtPrice(price));

      const perBox = el("div", "m-per");
      M.leagues.forEach((l, j) => {
        const v = per[j];
        const c = el("span", "m-league" + (v == null ? " none" : v > M.rule.up ? " pos" : " neg"));
        c.append(el("span", null, l.name), el("b", null, v == null ? "기록 없음" : pct(v)));
        perBox.append(c);
      });
      li.append(head, nums, perBox);
      list.append(li);
    });
  }

  function render() {
    renderSwitch();
    if (state.view === "market") { renderMarket(); return; }
    renderTabs();
    renderSteps();
    renderTracker();
  }

  // 버튼 연결
  document.querySelectorAll("#game-switch button").forEach((b) => {
    b.addEventListener("click", () => { state.game = b.dataset.game; save(); render(); window.scrollTo({ top: 0 }); });
  });
  document.querySelectorAll("#view-switch button").forEach((b) => {
    b.addEventListener("click", () => { state.view = b.dataset.view; save(); render(); window.scrollTo({ top: 0 }); });
  });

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
})();
