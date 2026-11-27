// 유배자 도우미 — 정규식 생성기
// 게임 창고·상인 검색창에 붙여 넣는 검색어(정규식)를 영어·한글 게임용으로 만들어요.
//  - 검색어 규칙: 띄어쓰기로 나뉜 덩어리는 "모두" 맞아야 하고, "a|b"는 "a 또는 b", "!a|b"는 "a도 b도 없음"이에요.
//  - 옵션 목록(지도·경로석·서판)은 data/regex-data.js (scripts/build-regex-data.mjs 가 만듦)
(function () {
  const D = window.REGEX_DATA;
  const $ = (id) => document.getElementById(id);
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // 게임 검색창 글자 수 제한
  const LIMIT = { poe1: 50, poe2: 250 };
  const TABS = {
    poe1: [{ id: "item", name: "아이템" }, { id: "map", name: "지도" }],
    poe2: [{ id: "item", name: "아이템" }, { id: "waystone", name: "경로석" }, { id: "tablet", name: "서판" }],
  };

  // ───────── 숫자 "N 이상"을 정규식으로 (예: 25 → (2[5-9]|[3-9]\d|\d{3,})) ─────────
  // maxDigits: 그 옵션이 가질 수 있는 최대 자릿수 (예: 이동 속도는 두 자리면 충분) — 짧게 만들려고 써요
  function ge(n, maxDigits = 3) {
    n = Math.max(0, Math.floor(Number(n) || 0));
    if (n <= 0) return "\\d+";
    const s = String(n), L = s.length, parts = [];
    const range = (a) => (a === 9 ? "9" : a === 8 ? "[89]" : a === 0 ? "\\d" : `[${a}-9]`);
    // 끝자리 0들은 한 번에 처리해요 (예: 30 → [3-9]\d)
    let k = L - 1;
    while (k > 0 && s[k] === "0") k--;
    for (let i = 0; i <= k; i++) {
      const d = Number(s[i]), pre = s.slice(0, i), rest = "\\d".repeat(L - i - 1);
      if (i === k) parts.push(pre + range(d) + rest);
      else if (d < 9) parts.push(pre + range(d + 1) + rest);
    }
    if (L < maxDigits) parts.push(L + 1 === maxDigits ? "\\d".repeat(maxDigits) : `\\d{${L + 1},${maxDigits}}`);
    // 같은 자리에서 "[3-9]\d" 와 "\d\d" 처럼 겹치는 건 그대로 둬도 결과는 같아요
    return parts.length === 1 ? parts[0] : "(" + parts.join("|") + ")";
  }

  // ───────── 아이템 조건 (영어·한글 문구는 게임 데이터·RePoE에서 확인한 게임 문구) ─────────
  // koCheck: 한글 게임에서 실제로 같은 모양인지 아직 확인하지 못한 것
  // PoE1 검색창은 50자라서 문구를 다른 옵션과 헷갈리지 않는 선에서 최대한 짧게 잘랐어요
  const RES = (key, ko, en) => ({ id: key, name: `${ko} 저항`, unit: "%", def: 30, en: (n) => `${ge(n, 2)}% to ${en} r`, ko: (n) => `${ko} 저항 \\+${ge(n, 2)}` });
  const COMMON = [
    { id: "move", name: "이동 속도", unit: "%", def: 25, en: (n) => `${ge(n, 2)}% increased mov`, ko: (n) => `이동 속도 ${ge(n, 2)}%` },
    { id: "life", name: "생명력 최대치", def: 70, en: (n) => `${ge(n)} to maximum l`, ko: (n) => `생명력 최대치 \\+${ge(n)}` },
    RES("fire", "화염", "fire"), RES("cold", "냉기", "cold"), RES("lightning", "번개", "lightning"), RES("chaos", "카오스", "chaos"),
    { id: "allres", name: "모든 원소 저항", unit: "%", def: 10, en: (n) => `${ge(n, 2)}% to all e`, ko: (n) => `모든 원소 저항 \\+${ge(n, 2)}` },
    { id: "str", name: "힘", def: 30, en: (n) => `${ge(n, 2)} to str`, ko: (n) => `힘 \\+${ge(n, 2)}` },
    { id: "dex", name: "민첩", def: 30, en: (n) => `${ge(n, 2)} to dex`, ko: (n) => `민첩 \\+${ge(n, 2)}` },
    { id: "int", name: "지능", def: 30, en: (n) => `${ge(n, 2)} to int`, ko: (n) => `지능 \\+${ge(n, 2)}` },
  ];
  const ITEM = {
    poe1: [
      ...COMMON,
      { id: "link5", name: "5연결 이상", flag: true, koCheck: true, en: () => "(\\w-){4}\\w", ko: () => "(\\w-){4}\\w" },
      { id: "link6", name: "6연결", flag: true, koCheck: true, en: () => "(\\w-){5}\\w", ko: () => "(\\w-){5}\\w" },
      { id: "rgb", name: "빨강·초록·파랑 연결 (크로마틱 오브 레시피)", flag: true, koCheck: true,
        en: () => "r-g-b|r-b-g|g-r-b|g-b-r|b-r-g|b-g-r", ko: () => "r-g-b|r-b-g|g-r-b|g-b-r|b-r-g|b-g-r" },
    ],
    poe2: [
      ...COMMON,
      { id: "spirit", name: "정신력", def: 30, en: (n) => `${ge(n)} to spi`, ko: (n) => `정신력 \\+${ge(n)}` },
    ],
  };

  // 지도·경로석의 "아이템 수량" 같은 속성 줄 (한글 게임의 속성 이름은 아직 확인하지 못했어요)
  const PROPS = {
    map: [
      { id: "qty", name: "아이템 수량", def: 80, en: (n) => `tity: \\+${ge(n)}%`, ko: (n) => `수량: \\+${ge(n)}%` },
      { id: "rar", name: "아이템 희귀도", def: 50, en: (n) => `rity: \\+${ge(n)}%`, ko: (n) => `희귀도: \\+${ge(n)}%` },
      { id: "pack", name: "몬스터 무리 규모", def: 20, en: (n) => `ze: \\+${ge(n)}%`, ko: (n) => `규모: \\+${ge(n)}%` },
    ],
    waystone: [
      { id: "rar", name: "아이템 희귀도", def: 50, en: (n) => `rity: \\+${ge(n)}%`, ko: (n) => `희귀도: \\+${ge(n)}%` },
      { id: "pack", name: "몬스터 무리 규모", def: 20, en: (n) => `ze: \\+${ge(n)}%`, ko: (n) => `규모: \\+${ge(n)}%` },
    ],
  };

  // 옵션 조각을 정규식 글자로 ("#" 숫자 자리 → \d+)
  const keyRe = (k) => k.replace(/#/g, "\\d+");
  const modId = (m) => m.en.join(" / ");
  const quote = (s) => `"${s}"`;

  // ───────── 상태 ─────────
  let ctx = null; // { game, state, save }
  function tabState() {
    const g = (ctx.state[ctx.game] = ctx.state[ctx.game] || {});
    if (!TABS[ctx.game].some((t) => t.id === g.tab)) g.tab = "item";
    const t = (g[g.tab] = g[g.tab] || {});
    t.ex = t.ex || []; t.inc = t.inc || []; t.conds = t.conds || {}; t.props = t.props || {};
    t.mode = t.mode === "all" ? "all" : "any";
    return { g, t };
  }

  // ───────── 검색어 만들기 ─────────
  function build(lang) {
    const { g, t } = tabState();
    const terms = [];
    const warns = [];
    if (g.tab === "item") {
      const parts = ITEM[ctx.game].filter((c) => t.conds[c.id]?.on).map((c) => c[lang](t.conds[c.id].n ?? c.def));
      if (parts.length) t.mode === "all" ? parts.forEach((p) => terms.push(quote(p))) : terms.push(quote(parts.join("|")));
    } else {
      const pool = D[ctx.game][g.tab];
      const byId = new Map(pool.map((m) => [modId(m), m]));
      const keys = (ids) => ids.map((id) => byId.get(id)).filter(Boolean).map((m) => {
        if (!m[lang + "Key"]) { warns.push(m); return null; }
        return keyRe(m[lang + "Key"]);
      }).filter(Boolean);
      const ex = keys(t.ex), inc = keys(t.inc);
      if (ex.length) terms.push(quote("!" + ex.join("|")));
      if (inc.length) t.mode === "all" ? inc.forEach((k) => terms.push(quote(k))) : terms.push(quote(inc.join("|")));
      for (const p of PROPS[g.tab] || []) if (t.props[p.id]?.on) terms.push(quote(p[lang](t.props[p.id].n ?? p.def)));
    }
    return { text: terms.join(" "), warns };
  }

  function renderOutputs() {
    const limit = LIMIT[ctx.game];
    for (const lang of ["ko", "en"]) {
      const { text } = build(lang);
      const code = $("rx-code-" + lang);
      code.textContent = text || "조건을 고르면 여기에 검색어가 나와요";
      code.classList.toggle("empty", !text);
      const len = $("rx-len-" + lang);
      len.textContent = `${text.length} / ${limit}자`;
      len.classList.toggle("over", text.length > limit);
    }
  }

  // ───────── 화면 ─────────
  function renderTabs() {
    const { g } = tabState();
    const box = $("rx-tabs");
    box.replaceChildren(...TABS[ctx.game].map((t) => {
      const b = el("button", null, t.name);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", String(t.id === g.tab));
      b.addEventListener("click", () => { g.tab = t.id; ctx.save(); render(ctx); });
      return b;
    }));
    $("rx-title").textContent = (ctx.game === "poe1" ? "패스 오브 엑자일 1" : "패스 오브 엑자일 2") + " 정규식 생성기";
    $("rx-hint").textContent = `게임 검색창은 ${LIMIT[ctx.game]}자까지 들어가요.` + (ctx.game === "poe1" ? " PoE1은 짧으니 조건을 조금만 고르세요." : "");
  }

  function modeToggle(t, label) {
    const wrap = el("div", "rx-mode");
    wrap.append(el("span", null, label));
    const seg = el("div", "seg small");
    for (const [v, k] of [["any", "하나라도"], ["all", "모두"]]) {
      const b = el("button", null, k);
      b.type = "button";
      b.setAttribute("aria-selected", String(t.mode === v));
      b.addEventListener("click", () => { t.mode = v; ctx.save(); render(ctx); });
      seg.append(b);
    }
    wrap.append(seg);
    return wrap;
  }

  // 숫자 조건 한 줄 (아이템 조건·지도 속성 공통)
  function condRow(c, store) {
    const st = (store[c.id] = store[c.id] || { on: false, n: c.def });
    const row = el("label", "rx-cond" + (st.on ? " on" : ""));
    const cb = el("input"); cb.type = "checkbox"; cb.checked = st.on;
    cb.addEventListener("change", () => { st.on = cb.checked; ctx.save(); row.classList.toggle("on", st.on); renderOutputs(); });
    row.append(cb, el("span", "rx-cond-name", c.name));
    if (!c.flag) {
      const num = el("input", "rx-num"); num.type = "number"; num.min = "0"; num.value = st.n ?? c.def;
      num.addEventListener("input", () => { st.n = Number(num.value) || 0; if (!st.on) { st.on = true; cb.checked = true; row.classList.add("on"); } ctx.save(); renderOutputs(); });
      row.append(el("span", "rx-ge", "이상"), num);
      if (c.unit) row.append(el("span", "rx-unit", c.unit));
    }
    if (c.koCheck) { const w = el("span", "rx-check", "한글 확인 필요"); w.title = "한글 게임에서 이 줄이 같은 모양인지 아직 확인하지 못했어요"; row.append(w); }
    return row;
  }

  function renderItem(body, t) {
    const sec = el("section", "panel rx-section");
    sec.append(el("h2", null, "찾고 싶은 옵션"), modeToggle(t, "고른 조건이"));
    const grid = el("div", "rx-cond-grid");
    ITEM[ctx.game].forEach((c) => grid.append(condRow(c, t.conds)));
    sec.append(grid);
    sec.append(el("p", "rx-note", "\"하나라도\"는 고른 조건 중 하나만 맞아도, \"모두\"는 전부 맞아야 밝게 표시돼요. 숫자는 그 값 이상을 찾아요."));
    body.append(sec);
  }

  function renderPool(body, t, poolName) {
    const pool = D[ctx.game][poolName];
    // 속성(수량·희귀도 등)
    if (PROPS[poolName]) {
      const sec = el("section", "panel rx-section");
      sec.append(el("h2", null, "속성 최소값"));
      const grid = el("div", "rx-cond-grid");
      PROPS[poolName].forEach((p) => grid.append(condRow({ ...p, unit: "%", koCheck: true }, t.props)));
      sec.append(grid);
      body.append(sec);
    }

    const sec = el("section", "panel rx-section");
    const head = el("div", "rx-pool-head");
    head.append(el("h2", null, `옵션 (${pool.length}개)`), modeToggle(t, "원하는 옵션이"));
    sec.append(head);
    const tools = el("div", "rx-pool-tools");
    const search = el("input", "rx-search"); search.type = "search"; search.placeholder = "옵션 검색 (한글·영어)"; search.value = t.q || "";
    const onlySel = el("label", "toggle"); const os = el("input"); os.type = "checkbox"; os.checked = !!t.onlySel; onlySel.append(os, document.createTextNode(" 고른 것만 보기"));
    tools.append(search, onlySel);
    sec.append(tools);
    const list = el("ul", "rx-mods");
    sec.append(list);
    sec.append(el("p", "rx-note", "피하기: 이 옵션이 있는 것을 어둡게 해요. 원하기: 이 옵션이 있는 것을 밝게 해요. \"비슷한 옵션도 걸림\"은 이 문장을 그대로 품은 다른 옵션도 같이 찾아진다는 뜻이에요."));
    body.append(sec);

    const draw = () => {
      const q = (t.q || "").trim().toLowerCase();
      list.replaceChildren();
      pool.forEach((m) => {
        const id = modId(m);
        const ex = t.ex.includes(id), inc = t.inc.includes(id);
        if (t.onlySel && !ex && !inc) return;
        if (q && !(m.ko.join(" ") + " " + m.en.join(" ")).toLowerCase().includes(q)) return;
        const li = el("li", "rx-mod" + (ex ? " ex" : inc ? " inc" : ""));
        const txt = el("div", "rx-mod-text");
        m.ko.forEach((l) => txt.append(el("span", "rx-ko", l)));
        txt.append(el("span", "rx-en", m.en.join(" / ")));
        const tags = el("div", "rx-mod-tags");
        if (m.uber) tags.append(el("span", "chip item", "17등급"));
        if (m.enShared || m.koShared) { const s = el("span", "chip rx-shared", "비슷한 옵션도 걸림"); s.title = "이 문장을 그대로 품고 있는 다른 옵션도 같이 찾아져요"; tags.append(s); }
        if (!m.enKey || !m.koKey) tags.append(el("span", "chip rx-nokey", !m.enKey && !m.koKey ? "검색 불가" : !m.enKey ? "영어 검색 불가" : "한글 검색 불가"));
        txt.append(tags);
        const btns = el("div", "rx-mod-btns");
        const mk = (label, on, cls, fn) => { const b = el("button", "ghost " + cls + (on ? " on" : ""), label); b.type = "button"; b.addEventListener("click", fn); return b; };
        const toggle = (listName, other) => () => {
          const arr = t[listName], o = t[other];
          if (arr.includes(id)) arr.splice(arr.indexOf(id), 1);
          else { arr.push(id); if (o.includes(id)) o.splice(o.indexOf(id), 1); }
          ctx.save(); draw(); renderOutputs();
        };
        btns.append(mk("피하기", ex, "rx-btn-ex", toggle("ex", "inc")), mk("원하기", inc, "rx-btn-inc", toggle("inc", "ex")));
        li.append(txt, btns);
        list.append(li);
      });
      if (!list.children.length) list.append(el("li", "empty", "맞는 옵션이 없어요."));
    };
    search.addEventListener("input", () => { t.q = search.value; draw(); });
    os.addEventListener("change", () => { t.onlySel = os.checked; ctx.save(); draw(); });
    draw();
  }

  let wired = false;
  function render(c) {
    ctx = c;
    if (!D) return;
    if (!wired) {
      wired = true;
      document.querySelectorAll(".rx-copy").forEach((b) => b.addEventListener("click", async () => {
        const text = build(b.dataset.lang).text;
        if (!text) return;
        try { await navigator.clipboard.writeText(text); b.textContent = "복사됨 ✓"; }
        catch { b.textContent = "복사 실패"; }
        setTimeout(() => (b.textContent = "복사"), 1500);
      }));
      // 실수 방지: 두 번 눌러야 초기화
      const reset = $("rx-reset"); let timer = null;
      reset.addEventListener("click", () => {
        if (!timer) { reset.textContent = "한 번 더 누르면 초기화"; reset.classList.add("armed"); timer = setTimeout(() => { timer = null; reset.textContent = "이 탭 초기화"; reset.classList.remove("armed"); }, 3000); return; }
        clearTimeout(timer); timer = null; reset.textContent = "이 탭 초기화"; reset.classList.remove("armed");
        const { g } = tabState(); g[g.tab] = {}; ctx.save(); render(ctx);
      });
    }
    const { g, t } = tabState();
    renderTabs();
    const body = $("rx-body");
    body.replaceChildren();
    if (g.tab === "item") renderItem(body, t);
    else renderPool(body, t, g.tab);
    renderOutputs();
  }

  window.RegexTool = { render, ge };
})();
