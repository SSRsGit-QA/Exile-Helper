// 유배자 길잡이 오버레이 — 화면
// 지금 단계와 다음 단계 2개, 지금 지역의 레이아웃 그림을 보여 줘요.
// 게임에서 지역에 들어가면(기록 파일의 지역 코드) 그 지역이 나오는 단계로 자동으로 넘어가요. (지금은 PoE1만)
(function () {
  const GAMES = { poe1: window.GUIDE_POE1, poe2: window.GUIDE_POE2 };
  const LAYOUTS = { poe1: window.LAYOUTS_POE1 || {} };
  const AREAS = { poe1: window.AREAS_POE1 || {} };
  const SHOW_NEXT = 2;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  let cfg = null;
  let game = "poe1";
  let here = null; // 지금 있는 지역 { id, ko, en, town }

  const guide = () => GAMES[game];
  const prog = () => {
    const p = (cfg.progress[game] = cfg.progress[game] || { act: 0, step: 0 });
    const acts = guide().acts;
    p.act = Math.max(0, Math.min(acts.length - 1, p.act));
    p.step = Math.max(0, Math.min(acts[p.act].steps.length - 1, p.step));
    return p;
  };
  const save = () => window.overlay.save({ progress: cfg.progress, game, opacity: cfg.opacity });

  // 단계의 지역 이름 펼치기 ("지하실 1층 · 2층" → 두 지역)
  const zonesOf = (s) => {
    const parts = s.zone.split(/→|·/).map((z) => z.trim()).filter(Boolean);
    return parts.map((z, i) => (/^\d+층$/.test(z) && i > 0 ? parts[i - 1].replace(/\s*\d+층$/, "") + " " + z : z));
  };

  function chip(r) {
    const text = r.t === "sp" ? `패시브 +${r.n}` : r.t === "respec" ? `재설계 +${r.n}` : r.text;
    return el("span", "ov-chip " + r.t + (r.bad ? " bad" : ""), text);
  }

  // 한 칸 앞으로/뒤로 (장 끝이면 다음 장으로)
  function move(d) {
    const p = prog(), acts = guide().acts;
    let { act, step } = p;
    step += d;
    if (step >= acts[act].steps.length) { if (act < acts.length - 1) { act++; step = 0; } else step = acts[act].steps.length - 1; }
    if (step < 0) { if (act > 0) { act--; step = acts[act].steps.length - 1; } else step = 0; }
    p.act = act; p.step = step;
    save(); render();
  }

  function render() {
    document.querySelectorAll("#ov-game button").forEach((b) => b.classList.toggle("on", b.dataset.game === game));
    const p = prog();
    const act = guide().acts[p.act];
    $("ov-act").textContent = `${game === "poe1" ? "PoE1" : "PoE2"} · ${act.name} · ${act.town}`;

    // 지금 지역
    const zone = $("ov-zone");
    zone.replaceChildren();
    if (here) {
      zone.append(el("span", "ov-zone-k", "지금 "), el("strong", null, here.ko || here.id));
      if (here.town) zone.append(el("span", "ov-zone-t", " (마을)"));
    } else {
      zone.append(el("span", "ov-zone-k", game === "poe1" ? "지역에 들어가면 자동으로 따라가요" : "PoE2는 자동 따라가기를 준비 중이에요 (단축키로 넘겨 주세요)"));
    }

    // 지금 단계 + 다음 단계들
    const list = $("ov-steps");
    list.replaceChildren();
    const flat = [];
    guide().acts.forEach((a, ai) => a.steps.forEach((s, si) => flat.push({ ai, si, s, a })));
    const cur = flat.findIndex((x) => x.ai === p.act && x.si === p.step);
    flat.slice(cur, cur + 1 + SHOW_NEXT).forEach((x, i) => {
      const li = el("li", "ov-step" + (i === 0 ? " cur" : ""));
      const head = el("div", "ov-step-head");
      head.append(el("span", "ov-step-n", x.ai === p.act ? String(x.si + 1) : `${x.a.name} ${x.si + 1}`), el("span", "ov-step-zone", x.s.zone));
      if (x.s.opt) head.append(el("span", "ov-opt", "선택"));
      li.append(head);
      if (i === 0) li.append(el("p", "ov-step-text", x.s.text));
      const rw = (x.s.r || []).filter((r) => r.t !== "item");
      if (rw.length) { const box = el("div", "ov-chips"); rw.forEach((r) => box.append(chip(r))); li.append(box); }
      li.addEventListener("click", () => { p.act = x.ai; p.step = x.si; save(); render(); });
      list.append(li);
    });

    // 레이아웃 그림: 지금 있는 지역 그림이 있으면 그걸, 없으면 지금 단계 지역들의 그림
    const maps = $("ov-maps");
    maps.replaceChildren();
    const L = (LAYOUTS[game] || {})[act.id] || {};
    let shown = [];
    if (here && !here.town && L[here.ko]) shown = [[here.ko, L[here.ko]]];
    else shown = zonesOf(act.steps[p.step]).filter((z) => L[z]).map((z) => [z, L[z]]);
    shown.forEach(([z, info]) => {
      const box = el("div", "ov-map");
      const imgs = el("div", "ov-map-imgs n" + Math.min(info.imgs.length, 4));
      info.imgs.forEach((f) => { const img = el("img"); img.src = "../assets/layouts/poe1/" + f; img.alt = ""; imgs.append(img); });
      box.append(imgs, el("div", "ov-map-cap", `${z} · 모양 ${info.imgs.length}가지`));
      maps.append(box);
    });
  }

  // 게임에서 지역에 들어갔을 때
  function onArea(a) {
    if (a.game !== game) { game = a.game; } // 하고 있는 게임으로 자동 전환
    const info = (AREAS[game] || {})[a.id];
    here = info ? { id: a.id, ...info } : { id: a.id, ko: a.id };
    if (info && !info.town && info.step >= 0) {
      const p = prog();
      const ai = guide().acts.findIndex((x) => x.id === info.act);
      // 앞으로만 따라가요 (마을이나 이전 지역으로 돌아가도 진행이 되돌아가지 않게)
      if (ai > p.act || (ai === p.act && info.step > p.step)) { p.act = ai; p.step = info.step; }
      save();
    }
    render();
  }

  async function start() {
    cfg = await window.overlay.getConfig();
    cfg.progress = cfg.progress || {};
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

    document.querySelectorAll("#ov-game button").forEach((b) => b.addEventListener("click", () => { game = b.dataset.game; here = null; save(); render(); }));
    $("ov-prev").addEventListener("click", () => move(-1));
    $("ov-next").addEventListener("click", () => move(1));
    $("ov-lock").addEventListener("click", () => window.overlay.toggleLock());
    $("ov-hide").addEventListener("click", () => window.overlay.hide());
    $("ov-quit").addEventListener("click", () => window.overlay.quit());
    $("ov-opacity").addEventListener("input", (e) => { cfg.opacity = Number(e.target.value); document.documentElement.style.setProperty("--ov-alpha", cfg.opacity); save(); });

    window.overlay.onArea(onArea);
    window.overlay.onStep(move);
    window.overlay.onLock((locked) => {
      document.body.classList.toggle("locked", locked);
      $("ov-lock").textContent = locked ? "잠김" : "잠금";
    });
    render();
  }
  start();
})();
