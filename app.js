// 엑자일 길잡이 — 액트 가이드 화면을 그리는 코드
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

  const g = () => GAMES[state.game];
  const gs = () => (state.games[state.game] = state.games[state.game] || { act: g().acts[0].id, done: {} });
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
    document.querySelectorAll(".game-switch button").forEach((b) => {
      b.setAttribute("aria-selected", String(b.dataset.game === state.game));
    });
    $("game-title").textContent = g().name + " 액트 가이드";
    $("game-note").textContent = g().note;
    document.title = `엑자일 길잡이 · ${g().short} 액트 가이드`;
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
    const active = nav.querySelector(".active");
    if (active) active.scrollIntoView({ block: "nearest", inline: "nearest" });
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
    const doneAll = Object.keys(gs().done).length;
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

  function render() {
    renderSwitch();
    renderTabs();
    renderSteps();
    renderTracker();
  }

  // 버튼 연결
  document.querySelectorAll(".game-switch button").forEach((b) => {
    b.addEventListener("click", () => { state.game = b.dataset.game; save(); render(); window.scrollTo({ top: 0 }); });
  });
  $("only-rewards").addEventListener("change", (e) => { state.onlyRewards = e.target.checked; save(); render(); });
  $("reset-act").addEventListener("click", () => {
    const act = currentAct();
    if (!confirm(`${act.name} 체크를 모두 지울까요?`)) return;
    act.steps.forEach((_, i) => delete gs().done[stepId(act, i)]);
    save(); render();
  });
  $("reset-all").addEventListener("click", () => {
    if (!confirm(`${g().short}의 모든 체크를 지울까요?`)) return;
    gs().done = {}; save(); render();
  });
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
