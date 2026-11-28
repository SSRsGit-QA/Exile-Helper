// 유배자 도우미 오버레이 — 화면
// 위: 전체 진행률 · 장별 진행 · 시간(이번 장 / 전체)
// 왼쪽: 지금 장의 단계 목록 (지금 단계엔 설명 · 길 찾기 · 팁)   오른쪽: 맵 레이아웃 그림
// 게임에서 지역에 들어가면(기록 파일의 지역 코드) 그 지역이 나오는 단계로 자동으로 넘어가요.
(function () {
  const GAMES = { poe1: window.GUIDE_POE1, poe2: window.GUIDE_POE2 };
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // 단계의 지역 이름 펼치기 ("지하실 1층 · 2층" → 두 지역)
  const zonesOf = (s) => {
    const parts = s.zone.split(/→|·/).map((z) => z.trim()).filter(Boolean);
    return parts.map((z, i) => (/^\d+층$/.test(z) && i > 0 ? parts[i - 1].replace(/\s*\d+층$/, "") + " " + z : z));
  };

  // ── 지역 코드 → 단계 ──
  // PoE1: areas-poe1.js (게임 자료로 만든 표)
  // PoE2: 지도 링크 표(지역 이름 → 코드)를 거꾸로 써서, 가이드 단계의 지역 이름과 맞춰요
  const AREAS = { poe1: window.AREAS_POE1 || {}, poe2: {} };
  (function buildPoe2Areas() {
    const links = (window.MAPLINKS_POE2 && window.MAPLINKS_POE2.areas) || {};
    const byName = { 강둑: "G1_1", ...links };
    GAMES.poe2.acts.forEach((a) => {
      a.steps.forEach((s, si) => zonesOf(s).forEach((z) => {
        const id = byName[z];
        if (id && !AREAS.poe2[id]) AREAS.poe2[id] = { ko: z, act: a.id, step: si };
      }));
    });
  })();
  // 시간 재기를 자동으로 시작하는 첫 지역 (PoE1 황혼의 해안, PoE2 강둑)
  const FIRST_AREA = { poe1: "1_1_1", poe2: "G1_1" };

  // ── 맵 그림 ──
  const LAYOUTS = window.LAYOUTS_POE1 || {};
  // PoE2 지형 그림은 두 곳에서 찾아요 (둘 다 비어 있으면 "그림 없음")
  //  ① 공개용: data/maps-poe2.js + assets/maps/poe2/  — 직접 구한 그림을 넣는 자리. 설치 파일에도 들어가요
  //  ② 개인용: private/poe2way-maps/  — 내 컴퓨터에서만. 설치 파일·공개 사이트에는 안 들어가요
  const MAPS_POE2 = window.MAPS_POE2 || {};
  const POE2WAY = window.POE2WAY_MAPS || {};
  function mapsFor(gameId, actId, zone) {
    if (gameId === "poe1") {
      const info = (LAYOUTS[actId] || {})[zone];
      return info ? { files: info.imgs.map((f) => "../assets/layouts/poe1/" + f), cap: `${zone} · 모양 ${info.imgs.length}가지` } : null;
    }
    const own = MAPS_POE2[zone];
    if (own) {
      const list = [].concat(own.imgs || own);
      return { files: list.map((f) => "../assets/maps/poe2/" + f), cap: `${zone} · ${own.cap || "지형 예시"}`, svg: list.some((f) => f.endsWith(".svg")) };
    }
    const f = POE2WAY[zone];
    return f ? { files: ["../private/poe2way-maps/" + f], cap: `${zone} · 지형 예시 (POE2WAY)`, svg: true } : null;
  }

  let cfg = null;
  let game = "poe1";
  let here = null; // 지금 있는 지역 { id, ko, town }
  // 레벨 비교: 지역 레벨은 기록의 "Generating level N", 내 레벨은 레벨 업 알림에서 읽어요
  const myLv = { poe1: null, poe2: null };   // 내 레벨 (화면엔 안 보여요, 색 판정에만 써요)
  const myLvGuess = { poe1: true, poe2: true }; // 켜기 전 기록이나 새 캐릭터 추정값이면 true
  let areaLv = null;
  // 화면에서 "보기만" 하는 상태 (진행 위치·시간은 바꾸지 않아요)
  let viewAct = null; // 장 칸을 눌러 다른 장을 보는 중이면 그 장 번호
  let peek = null;    // 단계를 한 번 눌러 펼쳐 본 단계 번호

  const guide = () => GAMES[game];
  const prog = () => {
    const p = (cfg.progress[game] = cfg.progress[game] || { act: 0, step: 0 });
    const acts = guide().acts;
    p.act = Math.max(0, Math.min(acts.length - 1, p.act));
    p.step = Math.max(0, Math.min(acts[p.act].steps.length - 1, p.step));
    return p;
  };
  const save = () => window.overlay.save({ progress: cfg.progress, game, opacity: cfg.opacity, timer: cfg.timer, notes: cfg.notes, builds: cfg.builds });

  // ───────── 틀린 팁 표시 · 한 줄 메모 ─────────
  // 단계마다: { z: 지역 이름, bad: {팁 글: true}, memo: "..." } — 팁은 글 자체로 기억해요(순서가 바뀌어도 안 헷갈리게)
  const noteKey = (act, si) => `${game}:${act.id}:${si}`;
  const noteOf = (act, si) => cfg.notes[noteKey(act, si)];
  function editNote(act, si, fn) {
    const k = noteKey(act, si);
    const n = cfg.notes[k] || { z: act.steps[si].zone, bad: {}, memo: "" };
    fn(n);
    if (!Object.keys(n.bad).length && !n.memo) delete cfg.notes[k]; else cfg.notes[k] = n;
    save();
  }

  // ───────── 빌드 메모장 (BuildGuide) ─────────
  // 게임마다 따로: cfg.builds[game] = { list: [{ name, memos: {장 id: 글} }], sel: 고른 빌드 이름 | null }
  // 메모는 지금 보고 있는 장 것이 나와요. "저장"(또는 Ctrl+S)을 눌러야 저장되고,
  // 저장 전 글은 장을 바꿔도 남아 있어요(앱을 끄면 사라져요).
  const bs = () => (cfg.builds[game] = cfg.builds[game] || { list: [], sel: null });
  const selBuild = () => bs().list.find((b) => b.name === bs().sel) || null;
  const drafts = {}; // "게임:빌드:장 id" → 저장 안 한 글
  let noteShown = null; // 메모장에 지금 띄운 "게임:빌드:장 id"
  let noteAct = null;   // 메모장에 지금 띄운 장
  function renderNote(act) {
    const b = selBuild();
    const box = $("ov-note"), ta = $("ov-note-text");
    $("ov-body").classList.toggle("with-note", !!b);
    box.hidden = !b;
    if (!b) { noteShown = null; return; }
    const key = `${game}:${b.name}:${act.id}`;
    $("ov-note-title").textContent = `${b.name} · ${act.name}`;
    if (key !== noteShown) { // 장·빌드가 바뀔 때만 글을 바꿔 넣어요 (적는 중인 글이 지워지지 않게)
      noteShown = key; noteAct = act;
      ta.value = key in drafts ? drafts[key] : b.memos[act.id] || "";
    }
    const dirty = ta.value !== (b.memos[act.id] || "");
    $("ov-note-state").textContent = dirty ? "저장 안 됨" : "";
    box.classList.toggle("dirty", dirty);
  }
  function saveNote() {
    const b = selBuild();
    if (!b || !noteShown) return;
    const v = $("ov-note-text").value;
    if (v) b.memos[noteAct.id] = v; else delete b.memos[noteAct.id];
    delete drafts[noteShown];
    save(); renderNote(noteAct);
  }
  function renderBuildMenu() {
    const menu = $("ov-bg-menu");
    menu.replaceChildren();
    bs().list.forEach((b) => {
      const row = el("div", "ov-bg-row");
      const it = el("button", "ov-bg-item" + (b.name === bs().sel ? " on" : ""), b.name);
      it.type = "button";
      it.addEventListener("click", () => { bs().sel = b.name; menu.hidden = true; save(); render(); });
      // 삭제: 실수로 지우지 않게 3초 안에 두 번 눌러야 해요 (첫 번째는 경고만)
      const del = el("button", "ov-bg-del", "×");
      del.type = "button"; del.title = "빌드 삭제 (두 번 누르기)";
      let armed = null;
      del.addEventListener("click", () => {
        if (!armed) {
          row.classList.add("arm"); del.textContent = "한 번 더 누르면 삭제";
          armed = setTimeout(() => { armed = null; row.classList.remove("arm"); del.textContent = "×"; }, 3000);
          return;
        }
        clearTimeout(armed);
        bs().list = bs().list.filter((x) => x !== b);
        if (bs().sel === b.name) bs().sel = null;
        for (const k of Object.keys(drafts)) if (k.startsWith(`${game}:${b.name}:`)) delete drafts[k];
        save(); render(); renderBuildMenu();
      });
      row.append(it, del);
      menu.append(row);
    });
    if (!bs().list.length) menu.append(el("div", "ov-bg-empty", "저장된 빌드가 없어요"));
    // 새 빌드: 누르면 이름 적는 칸으로 바뀌어요 (Enter 저장 · Esc 취소)
    const add = el("button", "ov-bg-item add", "+ 새 빌드");
    add.type = "button";
    add.addEventListener("click", () => {
      const inp = el("input", "ov-bg-name");
      inp.type = "text"; inp.maxLength = 40; inp.placeholder = "빌드 이름 입력 후 Enter";
      const msg = el("div", "ov-bg-empty");
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Escape") { renderBuildMenu(); return; }
        if (e.key !== "Enter") return;
        const name = inp.value.trim();
        if (!name) { msg.textContent = "이름을 적어 주세요"; return; }
        if (bs().list.some((b) => b.name === name)) { msg.textContent = "같은 이름의 빌드가 이미 있어요"; return; }
        bs().list.push({ name, memos: {} });
        bs().sel = name;
        menu.hidden = true;
        save(); render();
      });
      add.replaceWith(inp, msg);
      inp.focus();
    });
    menu.append(add);
  }

  // ───────── 시간 재기 ─────────
  // 게임마다 따로: { run, since, acc, actFrom, splits: {장 번호: 걸린 ms}, done }
  //  - acc: 멈춰 있던 동안까지 모은 시간, since: 마지막으로 시작한 시각
  //  - actFrom: 이번 장이 시작된 때의 전체 시간 → 이번 장 시간 = 전체 - actFrom
  //  - 다음 장으로 넘어가면 그 장에 걸린 시간을 splits에 남겨요
  const tm = () => (cfg.timer[game] = cfg.timer[game] || { run: false, since: 0, acc: 0, actFrom: 0, splits: {}, done: false });
  const elapsed = (t = tm()) => t.acc + (t.run ? Date.now() - t.since : 0);
  const started = (t = tm()) => t.run || t.acc > 0;
  function fmt(ms) {
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${m}:${String(ss).padStart(2, "0")}`;
  }
  function timerStart() { const t = tm(); if (t.run || t.done) return; t.run = true; t.since = Date.now(); save(); renderTimer(); }
  function timerPause() { const t = tm(); if (!t.run) return; t.acc = elapsed(t); t.run = false; save(); renderTimer(); }
  function timerToggle() {
    const t = tm();
    if (t.done) return;
    t.run ? timerPause() : timerStart();
  }
  function timerReset() {
    cfg.timer[game] = { run: false, since: 0, acc: 0, actFrom: 0, splits: {}, done: false };
    save(); render();
  }
  // 장이 바뀔 때: 바로 다음 장으로 넘어갈 때만 기록해요
  // (건너뛰거나 되돌아가는 건 시간 기록을 건드리지 않아요)
  function actChanged(from, to) {
    const t = tm();
    if (to !== from + 1 || !started(t) || t.done) return;
    const now = elapsed(t);
    t.splits[from] = now - t.actFrom;
    t.actFrom = now;
  }
  // 마지막 장 마지막 단계에서 "다음"을 누르면 끝
  function finish() {
    const t = tm();
    if (!started(t) || t.done) return;
    const now = elapsed(t);
    t.splits[prog().act] = now - t.actFrom;
    t.acc = now; t.run = false; t.done = true;
    save(); render();
  }

  function renderTimer() {
    const t = tm();
    const box = $("ov-timer");
    box.classList.toggle("paused", started(t) && !t.run && !t.done);
    box.classList.toggle("finished", t.done);
    const now = elapsed(t);
    $("ov-t-all").textContent = fmt(now);
    $("ov-t-go").textContent = t.done ? "완료" : t.run ? "⏸ 멈춤" : started(t) ? "▶ 계속" : "▶ 시작";
    const cur = document.querySelector(".ov-act.cur small");
    if (cur && started(t) && !t.done) cur.textContent = fmt(Math.max(0, now - t.actFrom));
  }

  // 내 레벨과 지역 레벨 비교 → 색과 설명
  // 경험치 손해 없는 안전 범위 = 3 + (내 레벨 ÷ 16, 버림). 지역보다 0~2 낮을 때가 가장 효율적이에요
  function levelState(me, area) {
    if (me == null) return { c: "unk", tip: "내 레벨을 아직 몰라요. 레벨이 한 번 오르면 색으로 알려 줘요." };
    const band = 3 + Math.floor(me / 16);
    const d = me - area; // +면 내가 높음
    const guess = myLvGuess[game] ? "\n(내 레벨은 기록에서 추정한 값이에요)" : "";
    if (d < -band) return { c: "bad", tip: `경험치 손해: 지역보다 ${-d} 낮음 (안전 범위 ±${band} 밖)\n앞 지역에서 조금 더 잡고 오세요.` + guess };
    if (d > band) return { c: "bad", tip: `경험치 손해: 지역보다 ${d} 높음 (안전 범위 ±${band} 밖)\n빨리 다음 지역으로 넘어가도 돼요.` + guess };
    if (d <= 0 && d >= -2) return { c: "good", tip: `좋아요: 지역보다 0~2 낮음 (지금 ${d === 0 ? "같음" : -d + " 낮음"})` + guess };
    if (d > 0) return { c: "ok", tip: `괜찮아요: 지역보다 ${d} 높음 (안전 범위 ±${band} 안)\n경험치는 그대로지만 조금 서둘러도 돼요.` + guess };
    return { c: "ok", tip: `괜찮아요: 지역보다 ${-d} 낮음 (안전 범위 ±${band} 안)\n경험치는 그대로지만 몬스터가 조금 아플 수 있어요.` + guess };
  }
  function levelPill() {
    if (areaLv == null) return null;
    const town = here && here.town;
    const st = town ? { c: "town", tip: "마을에서는 비교하지 않아요." } : levelState(myLv[game], areaLv);
    const pill = el("span", "ov-lv " + st.c, `지역 Lv ${areaLv}`);
    pill.dataset.tip = st.tip;
    return pill;
  }

  function chip(r) {
    const text = r.t === "sp" ? `패시브 +${r.n}` : r.t === "respec" ? `재설계 +${r.n}` : r.text;
    return el("span", "ov-chip " + r.t + (r.bad ? " bad" : ""), text);
  }

  function setPos(act, step) {
    const p = prog();
    if (act !== p.act) actChanged(p.act, act);
    p.act = act; p.step = step;
  }

  // 한 칸 앞으로/뒤로 (장 끝이면 다음 장으로)
  function move(d) {
    const p = prog(), acts = guide().acts;
    let { act, step } = p;
    step += d;
    if (step >= acts[act].steps.length) {
      if (act < acts.length - 1) { act++; step = 0; }
      else { finish(); return; }
    }
    if (step < 0) { if (act > 0) { act--; step = acts[act].steps.length - 1; } else step = 0; }
    setPos(act, step);
    viewAct = null; peek = null;
    save(); render();
  }

  function render() {
    document.querySelectorAll("#ov-game button").forEach((b) => b.classList.toggle("on", b.dataset.game === game));
    const p = prog();
    const acts = guide().acts;
    const act = acts[p.act];
    $("ov-act").textContent = `${game === "poe1" ? "PoE1" : "PoE2"} · ${act.name} · ${act.town}`;

    // ── 진행표 ──
    const total = acts.reduce((n, a) => n + a.steps.length, 0);
    const t = tm();
    const doneSteps = acts.slice(0, p.act).reduce((n, a) => n + a.steps.length, 0) + p.step + (t.done ? 1 : 0);
    const pct = Math.round((doneSteps / total) * 100);
    $("ov-prog-n").textContent = `${pct}% (${doneSteps}/${total})`;
    $("ov-bar").style.width = pct + "%";
    const tabs = $("ov-acts");
    tabs.replaceChildren();
    acts.forEach((a, ai) => {
      const b = el("button", "ov-act" + (ai === p.act && !t.done ? " cur" : "") + (ai < p.act || t.done ? " done" : "") + (ai === viewAct ? " view" : ""));
      b.type = "button";
      const n = ai < p.act || t.done ? a.steps.length : ai === p.act ? p.step : 0;
      const split = t.splits[ai];
      b.append(el("b", null, a.name), el("small", null, split != null ? fmt(split) : `${n}/${a.steps.length}`));
      b.title = (split != null ? `${a.name} 걸린 시간 ${fmt(split)}` : `${a.name} · ${a.town}`) + " (눌러서 내용 보기 — 진행은 그대로)";
      // 장 칸은 그 장의 단계를 "보기"만 해요. 진행 위치·체크·시간은 바뀌지 않아요
      b.addEventListener("click", () => { viewAct = ai === p.act ? null : ai; peek = null; render(); });
      tabs.append(b);
    });
    renderTimer();

    // ── 지금 지역 ──
    const zone = $("ov-zone");
    zone.replaceChildren();
    if (viewAct != null) {
      zone.append(el("span", null, `${acts[viewAct].name} 보는 중 (진행은 ${act.name}) `));
      const back = el("button", "ov-link", "지금 장으로");
      back.addEventListener("click", () => { viewAct = null; peek = null; render(); });
      zone.append(back);
    } else if (here) {
      zone.append(el("span", null, "지금 "), el("strong", null, here.ko || here.id));
      if (here.town) zone.append(el("span", null, " (마을)"));
      const pill = levelPill();
      if (pill) zone.append(pill);
    } else {
      zone.append(el("span", null, "지역에 들어가면 자동으로 따라가요"));
    }

    // ── 단계 목록: 보고 있는 장 전체 (지난 단계는 흐리게, 지금 단계는 자세히) ──
    // 한 번 누르기 = 그 단계 펼쳐 보기(진행은 그대로), 두 번 누르기 = 진행 위치를 그 단계로 옮기기
    const va = viewAct != null ? viewAct : p.act;
    const vact = acts[va];
    renderNote(vact);
    const open = peek != null ? peek : va === p.act ? p.step : -1;
    const list = $("ov-steps");
    list.replaceChildren();
    let curLi = null;
    vact.steps.forEach((s, si) => {
      const state = t.done || va < p.act || (va === p.act && si < p.step) ? "past" : va === p.act && si === p.step ? "cur" : "next";
      const li = el("li", "ov-step " + state + (si === open && state !== "cur" ? " peek" : ""));
      li.title = "한 번: 펼쳐 보기 · 두 번: 여기까지 진행한 걸로 옮기기";
      const head = el("div", "ov-step-head");
      const n = el("span", "ov-step-n"); n.append(el("span", null, String(si + 1)));
      head.append(n, el("span", "ov-step-zone", s.zone));
      if (s.opt) head.append(el("span", "ov-opt", "선택"));
      if (si !== open && noteOf(vact, si)) head.append(el("span", "ov-has-note", "📝"));
      li.append(head);
      if (si === open) {
        li.append(el("p", "ov-step-text", s.text));
        const tips = [...[].concat(s.find || []).map((x) => ["find", "길", x]), ...(s.tips || []).map((x) => ["tip", "팁", x])];
        const note = noteOf(vact, si);
        const stop = (e) => e.stopPropagation(); // 단계 펼치기/옮기기와 섞이지 않게
        if (tips.length) {
          const ul = el("ul", "ov-tips");
          tips.forEach(([c, k, txt]) => {
            const bad = !!(note && note.bad[txt]);
            const tli = el("li", "ov-tip " + c + (bad ? " bad" : ""));
            const flag = el("button", "ov-flag", bad ? "틀림" : "✕");
            flag.type = "button";
            flag.title = bad ? "틀림 표시 지우기" : "이 내용이 게임과 다르면 눌러 표시해 두세요";
            flag.addEventListener("click", (e) => { stop(e); editNote(vact, si, (n) => { if (n.bad[txt]) delete n.bad[txt]; else n.bad[txt] = true; }); render(); });
            flag.addEventListener("dblclick", stop);
            tli.append(el("span", "ov-tip-k", k), el("span", "ov-tip-t", txt), flag);
            ul.append(tli);
          });
          li.append(ul);
        }
        // 한 줄 메모 (잠금 중에는 적힌 메모만 보여요)
        const memo = el("input", "ov-memo");
        memo.type = "text"; memo.maxLength = 120; memo.placeholder = "메모 한 줄 (Enter로 저장)";
        memo.value = (note && note.memo) || "";
        memo.addEventListener("click", stop);
        memo.addEventListener("dblclick", stop);
        memo.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") memo.blur(); if (e.key === "Escape") { memo.value = (noteOf(vact, si) || {}).memo || ""; memo.blur(); } });
        memo.addEventListener("change", () => { editNote(vact, si, (n) => { n.memo = memo.value.trim(); }); render(); });
        li.append(memo);
        if (note && note.memo) li.append(el("p", "ov-memo-show", "📝 " + note.memo));
        curLi = li;
      }
      const rw = (s.r || []).filter((r) => r.t !== "item");
      if (rw.length && (state !== "past" || si === open)) { const box = el("div", "ov-chips"); rw.forEach((r) => box.append(chip(r))); li.append(box); }
      li.addEventListener("click", () => { peek = peek === si ? null : si; render(); });
      li.addEventListener("dblclick", () => {
        if (tm().done) return;
        setPos(va, si); viewAct = null; peek = null; save(); render();
      });
      list.append(li);
    });
    // 지금 단계가 목록 위쪽에 오게 (목록 안에서만 스크롤)
    if (curLi) list.scrollTop = Math.max(0, curLi.offsetTop - list.offsetTop - 30);

    // ── 맵 그림: 지금 있는 지역 그림이 있으면 그걸, 없으면 지금 단계 지역들의 그림 ──
    const maps = $("ov-maps");
    maps.replaceChildren();
    let zones = [];
    let mapAct = act;
    if (peek != null || viewAct != null) { mapAct = vact; zones = open >= 0 ? zonesOf(vact.steps[open]).filter((z) => mapsFor(game, vact.id, z)) : []; }
    else if (here && !here.town && mapsFor(game, act.id, here.ko)) zones = [here.ko];
    else zones = zonesOf(act.steps[p.step]).filter((z) => mapsFor(game, act.id, z));
    maps.classList.toggle("single", zones.length === 1);
    zones.forEach((z) => {
      const m = mapsFor(game, mapAct.id, z);
      const box = el("div", "ov-map");
      const imgs = el("div", "ov-map-imgs n" + Math.min(m.files.length, 4) + (m.svg ? " svg" : ""));
      m.files.forEach((f) => { const img = el("img"); img.src = f; img.alt = z; imgs.append(img); });
      box.append(imgs, el("div", "ov-map-cap", m.cap));
      maps.append(box);
    });
    if (!zones.length) maps.append(el("div", "ov-map-none", game === "poe2" && !Object.keys(POE2WAY).length && !Object.keys(MAPS_POE2).length
      ? "PoE2 지형 그림은 준비 중이에요"
      : "이 단계엔 맵 그림이 없어요"));
  }

  // 게임에서 지역에 들어갔을 때
  function onArea(a) {
    if (a.game !== game) { game = a.game; } // 하고 있는 게임으로 자동 전환
    const t = tm();
    if (a.id === FIRST_AREA[game] && !started(t)) { t.run = true; t.since = Date.now(); } // 첫 지역에서 시간 재기 시작
    const info = (AREAS[game] || {})[a.id];
    viewAct = null; peek = null;
    areaLv = a.level;
    if (a.id === FIRST_AREA[game]) { myLv[game] = 1; myLvGuess[game] = true; }
    here = info ? { id: a.id, ...info } : game === "poe1" ? { id: a.id, ko: a.id } : null;
    if (info && !info.town && info.step >= 0) {
      const p = prog();
      const ai = guide().acts.findIndex((x) => x.id === info.act);
      // 앞으로만 따라가요 (마을이나 이전 지역으로 돌아가도 진행이 되돌아가지 않게)
      if (ai > p.act || (ai === p.act && info.step > p.step)) setPos(ai, info.step);
    }
    save();
    render();
  }

  async function start() {
    cfg = await window.overlay.getConfig();
    cfg.progress = cfg.progress || {};
    cfg.timer = cfg.timer || {};
    cfg.notes = cfg.notes || {};
    cfg.builds = cfg.builds || {};
    game = GAMES[cfg.game] ? cfg.game : "poe1";
    document.documentElement.style.setProperty("--ov-alpha", cfg.opacity);
    $("ov-opacity").value = cfg.opacity;
    const logs = cfg.logs || {};
    const logBox = $("ov-log");
    const showLogs = () => {
      logBox.replaceChildren();
      for (const g of ["poe1", "poe2"]) {
        const b = el("button", "ov-link", `${g === "poe1" ? "PoE1" : "PoE2"} 기록: ${logs[g] ? "연결됨" : "못 찾음 (눌러서 고르기)"}`);
        b.title = logs[g] || "게임 폴더의 logs 안에 있는 Client.txt 또는 KakaoClient.txt";
        b.addEventListener("click", async () => { const f = await window.overlay.chooseLog(g); if (f) { logs[g] = f; showLogs(); } });
        logBox.append(b);
      }
    };
    showLogs();

    document.querySelectorAll("#ov-game button").forEach((b) => b.addEventListener("click", () => { game = b.dataset.game; here = null; viewAct = null; peek = null; save(); render(); }));
    $("ov-prev").addEventListener("click", () => move(-1));
    $("ov-next").addEventListener("click", () => move(1));
    $("ov-lock").addEventListener("click", () => window.overlay.toggleLock());
    $("ov-hide").addEventListener("click", () => window.overlay.hide());
    $("ov-quit").addEventListener("click", () => window.overlay.quit());
    $("ov-opacity").addEventListener("input", (e) => { cfg.opacity = Number(e.target.value); document.documentElement.style.setProperty("--ov-alpha", cfg.opacity); save(); });
    $("ov-t-go").addEventListener("click", timerToggle);
    // BuildGuide 메뉴 · 메모장
    $("ov-bg-btn").addEventListener("click", () => { const m = $("ov-bg-menu"); m.hidden = !m.hidden; if (!m.hidden) renderBuildMenu(); });
    document.addEventListener("mousedown", (e) => { if (!$("ov-bg").contains(e.target)) $("ov-bg-menu").hidden = true; });
    $("ov-note-text").addEventListener("input", (e) => { if (noteShown) drafts[noteShown] = e.target.value; renderNote(noteAct); });
    $("ov-note-text").addEventListener("keydown", (e) => { if (e.ctrlKey && e.key === "s") { e.preventDefault(); saveNote(); } });
    $("ov-note-save").addEventListener("click", saveNote);
    $("ov-note-close").addEventListener("click", () => { bs().sel = null; save(); render(); });
    // 초기화는 실수로 누르지 않게 3초 안에 두 번 눌러야 해요
    let armed = null;
    $("ov-t-reset").addEventListener("click", (e) => {
      const b = e.currentTarget;
      if (armed) { clearTimeout(armed); armed = null; b.classList.remove("arm"); b.textContent = "↺"; timerReset(); return; }
      b.classList.add("arm"); b.textContent = "한 번 더";
      armed = setTimeout(() => { armed = null; b.classList.remove("arm"); b.textContent = "↺"; }, 3000);
    });

    window.overlay.onArea(onArea);
    window.overlay.onStep(move);
    window.overlay.onTimer(timerToggle);
    for (const g of ["poe1", "poe2"]) if (cfg.levels && cfg.levels[g]) myLv[g] = cfg.levels[g];
    window.overlay.onLevel((a) => { myLv[a.game] = a.level; myLvGuess[a.game] = false; if (a.game === game) render(); });
    window.overlay.onLock((locked) => {
      document.body.classList.toggle("locked", locked);
      $("ov-lock").textContent = locked ? "잠김" : "잠금";
    });
    setInterval(renderTimer, 500);
    render();
  }
  start();
})();
