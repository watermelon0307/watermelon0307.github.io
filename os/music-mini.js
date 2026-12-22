/* 餘溫 WARMTH · 小唱機（os/music-mini.js，外殼頁載入；window.WarmthMini）
   離開「音樂」後歌還在放時，要怎麼顯示由你選（localStorage「warmth.music.mini」＝island｜deck｜pill，預設 island，跟以前一樣）：
     island  靈動島（os/island.js）
     deck    小唱機：一台放得下封面的迷你唱盤，播放時唱臂落下、轉盤會轉；可以拖到任何地方，放手貼到最近的一邊
     pill    歌名膠囊（warmth-os.js 的 #wos-mpill），也可以拖
   這裡只負責顯示與按鍵；真正在放的聲音、暫停與下一首都是 WarmthOS.music 的（音樂頁留在背景自己放，或由外殼接著播），
   不碰、也不接管任何播放中的 <audio>。能不能「下一首」看 WarmthOS.music.caps，不能就不放那顆鍵。 */
(() => {
  "use strict";
  if (window.WarmthMini) return;

  const KEY = "warmth.music.mini", POS = "warmth.local.music-mini.pos";   // 位置只屬於這台裝置（warmth.local.* 不跟雲端存檔走）
  const MODES = [
    ["island", "靈動島", "收在畫面最上面，按一下展開"],
    ["deck", "小唱機", "一台會轉的小唱盤，拖到哪裡都可以"],
    ["pill", "歌名膠囊", "封面和歌名排成一條"],
  ];
  const music = () => (window.WarmthOS && window.WarmthOS.music) || null;
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const mode = () => { let v = ""; try { v = localStorage.getItem(KEY) || ""; } catch { v = ""; } return MODES.some((m) => m[0] === v) ? v : "island"; };
  const listeners = new Set();
  function setMode(v) {
    if (!MODES.some((m) => m[0] === v)) return false;
    try { localStorage.setItem(KEY, v); } catch { return false; }
    refresh();
    return true;
  }
  function refresh() {
    try { window.WarmthIsland && window.WarmthIsland.refresh(); } catch { /* 略過 */ }
    try { music() && music().repaint && music().repaint(); } catch { /* 略過 */ }
    paint();
    listeners.forEach((f) => { try { f(mode()); } catch { /* 略過 */ } });
  }

  /* ---------- 位置：貼在左邊或右邊，記「哪一邊＋高度的比例」，轉向或換裝置大小也不會跑出畫面 ---------- */
  function readPos() { try { const o = JSON.parse(localStorage.getItem(POS) || "null"); return o && (o.side === "l" || o.side === "r") && o.y >= 0 && o.y <= 1 ? o : null; } catch { return null; } }
  const safeTop = () => { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--wos-sat")); return Number.isFinite(v) ? v : 0; };
  const bounds = (h) => ({ min: safeTop() + 52, max: Math.max(safeTop() + 52, window.innerHeight - h - 24) });
  function place(box, w, h, dflt) {
    const p = readPos() || dflt, b = bounds(h);
    box.style.top = Math.round(b.min + (b.max - b.min) * p.y) + "px";
    box.style.bottom = "auto"; box.style.right = "auto";
    box.style.left = (p.side === "l" ? 10 : Math.max(10, window.innerWidth - w - 10)) + "px";
    box.setAttribute("data-side", p.side);
  }
  /** 拖曳：超過 6px 才算拖（不然是點）；放手貼到最近的一邊。after() 讓跟著走的東西（停止鍵）重排 */
  function draggable(box, dflt, after) {
    let d = null, moved = false;
    const put = () => { const r = box.getBoundingClientRect(); if (r.width) { place(box, r.width, r.height, dflt); after && after(); } };
    box.style.touchAction = "none";
    box.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      const r = box.getBoundingClientRect();
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height }; moved = false;
    });
    window.addEventListener("pointermove", (e) => {
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      if (!moved) { moved = true; box.classList.add("drag"); try { box.setPointerCapture(d.id); } catch { /* 略過 */ } }
      const b = bounds(d.h);
      box.style.bottom = "auto"; box.style.right = "auto";
      box.style.left = Math.max(4, Math.min(window.innerWidth - d.w - 4, d.l + dx)) + "px";
      box.style.top = Math.max(b.min, Math.min(b.max, d.t + dy)) + "px";
      after && after();
    });
    const up = (e) => {
      if (!d || (e && e.pointerId !== d.id)) return;
      const h = d.h; d = null;
      if (!moved) return;
      box.classList.remove("drag");
      const r = box.getBoundingClientRect(), b = bounds(h);
      const p = { side: r.left + r.width / 2 < window.innerWidth / 2 ? "l" : "r", y: b.max > b.min ? Math.max(0, Math.min(1, (r.top - b.min) / (b.max - b.min))) : 0 };
      try { localStorage.setItem(POS, JSON.stringify(p)); } catch { /* 記不住就下次回預設位置 */ }
      box.classList.add("snap"); place(box, r.width, h, p); after && after();
      setTimeout(() => { box.classList.remove("snap"); moved = false; after && after(); }, 240);
    };
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    box.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    window.addEventListener("resize", put);
    return put;
  }

  /* ---------- 小唱機 ---------- */
  let el = null, put = null, on = false, openTray = false, trayT = 0, lastKey = "";
  const IC = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.8v12.4L18.6 12z" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 6v12M15.5 6v12" stroke-width="3"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 6.2v11.6L15.4 12z" fill="currentColor" stroke="none"/><path d="M17.6 6.4v11.2" stroke-width="2.4"/></svg>',
    open: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 5H19v5.5M19 5l-7.5 7.5M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V14"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>',
    set: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h8M17 8h2M5 16h2M11 16h8"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/></svg>',
  };
  function css() {
    if (document.getElementById("wosMiniCss")) return;
    const st = document.createElement("style");
    st.id = "wosMiniCss";
    st.textContent = `
#wos-mdeck{position:fixed;z-index:10011;width:92px;height:92px;color:var(--wk-ink);font:500 13px/1.35 var(--wk-sans)}
#wos-mdeck[hidden],html:not(.wos-on) #wos-mdeck,html.wos-dreaming #wos-mdeck{display:none}
#wos-mdeck.snap{transition:left .22s cubic-bezier(.22,.78,.22,1),top .22s cubic-bezier(.22,.78,.22,1)}
#wos-mdeck button{font:inherit;color:inherit;border:0;margin:0;padding:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#wos-mdeck svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block}
#wos-mdeck .wmd-body{position:absolute;inset:0;display:block;border-radius:24px;background:linear-gradient(155deg,var(--wk-surface-solid),var(--wk-surface-solid-2,var(--wk-surface-solid)));box-shadow:var(--wk-edge),var(--wk-float-shadow);cursor:grab;-webkit-user-select:none;user-select:none}
#wos-mdeck.drag .wmd-body{cursor:grabbing}
.wmd-plate{position:absolute;left:8px;top:8px;width:76px;height:76px;border-radius:50%;background:conic-gradient(var(--wk-acc) calc(var(--p,0)*1turn),var(--wk-line-2) 0);display:grid;place-items:center}
.wmd-disc{position:relative;width:70px;height:70px;border-radius:50%;overflow:hidden;background:
  conic-gradient(from 20deg,rgba(255,255,255,.16),rgba(255,255,255,0) 12%,rgba(255,255,255,0) 46%,rgba(255,255,255,.14) 54%,rgba(255,255,255,0) 64%,rgba(255,255,255,0) 94%,rgba(255,255,255,.16)),
  repeating-radial-gradient(circle,#1B1A20 0 1.4px,#28262E 1.4px 2.8px)}
.wmd-lb{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:hsl(var(--lh,340) 38% 80%)}
.wmd-lb i{position:absolute;inset:4px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(40,30,50,.22)}.wmd-lb u{position:absolute;left:8px;right:8px;top:9px;height:1.5px;background:rgba(40,30,50,.45)}
.wmd-lb img{width:100%;height:100%;object-fit:cover;display:block}
.wmd-lb::after{content:"";position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2.5px;border-radius:50%;background:var(--wk-surface-solid);box-shadow:0 0 0 1px rgba(0,0,0,.28)}
#wos-mdeck.pl .wmd-disc{animation:wmdspin 5.4s linear infinite}
@keyframes wmdspin{to{transform:rotate(360deg)}}
.wmd-arm{position:absolute;right:7px;top:7px;width:16px;height:16px;transform-origin:8px 8px;transform:rotate(-14deg);transition:transform .5s cubic-bezier(.3,.7,.2,1)}
.wmd-arm::before{content:"";position:absolute;inset:1px;border-radius:50%;background:radial-gradient(circle at 36% 30%,#fff,#C9C4CF 55%,#8E8896);box-shadow:0 1px 3px rgba(0,0,0,.35)}
.wmd-arm::after{content:"";position:absolute;left:6.6px;top:8px;width:2.8px;height:36px;border-radius:2px;background:linear-gradient(#E9E6EC,#A7A1AF 82%,#4B4552 82%);box-shadow:0 1px 2px rgba(0,0,0,.4)}
#wos-mdeck.pl .wmd-arm{transform:rotate(24deg)}
.wmd-tray{position:absolute;top:0;width:212px;height:92px;box-sizing:border-box;padding:10px 6px 4px 14px;border-radius:24px;background:var(--wk-surface-solid);box-shadow:var(--wk-edge),var(--wk-float-shadow);display:flex;flex-direction:column;justify-content:space-between;animation:wmdin .2s ease-out}
.wmd-tray[hidden]{display:none}
#wos-mdeck[data-side=r] .wmd-tray{right:100px}#wos-mdeck[data-side=l] .wmd-tray{left:100px}
@keyframes wmdin{from{opacity:0}to{opacity:1}}
.wmd-tx b,.wmd-tx small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.wmd-tx b{font-weight:600;font-size:14px}.wmd-tx small{color:var(--wk-ink-2);font-size:12px;font-weight:400}
.wmd-ks{display:flex;margin-left:-10px}.wmd-ks button{width:44px;height:42px;border-radius:14px;display:grid;place-items:center;color:var(--wk-ink-2)}
.wmd-ks button[data-k=toggle]{color:var(--wk-ink)}
#wos-mdeck button:focus-visible{outline:2px solid var(--wk-acc);outline-offset:1px}
#wos-mpill.snap{transition:left .22s cubic-bezier(.22,.78,.22,1),top .22s cubic-bezier(.22,.78,.22,1)}
#wos-mset{position:fixed;inset:0;z-index:10040;display:flex;align-items:flex-end;justify-content:center;background:rgba(12,10,18,.42);color:var(--wk-ink);font:400 14px/1.5 var(--wk-sans)}
#wos-mset[hidden]{display:none}
.wms-card{width:min(100%,460px);box-sizing:border-box;margin:0 10px calc(env(safe-area-inset-bottom,0px) + 10px);padding:18px 16px 14px;border-radius:26px;background:var(--wk-surface-solid);box-shadow:var(--wk-edge),var(--wk-float-shadow)}
.wms-card h3{margin:0 4px 2px;font:600 17px/1.35 var(--wk-serif)}.wms-card>p{margin:0 4px 12px;font-size:13px;color:var(--wk-ink-2)}
.wms-op{display:flex;align-items:center;gap:14px;width:100%;min-height:72px;padding:8px 14px 8px 10px;margin:0 0 8px;border:0;border-radius:18px;font:inherit;text-align:left;color:var(--wk-ink);background:var(--wk-surface-2);cursor:pointer}
.wms-op[aria-checked=true]{box-shadow:inset 0 0 0 2px var(--wk-acc)}
.wms-op>span:nth-child(2){flex:1;min-width:0}.wms-op b{display:block;font-size:15px;font-weight:600}.wms-op small{display:block;font-size:12.5px;color:var(--wk-ink-2)}
.wms-pv{position:relative;flex:none;width:64px;height:56px;border-radius:12px;background:var(--wk-bg1);box-shadow:inset 0 0 0 1px var(--wk-line-2);overflow:hidden}
.wms-pv i{position:absolute;display:block;background:var(--wk-ink-2)}
.wms-pv.island i{left:18px;top:6px;width:28px;height:9px;border-radius:5px;background:#17151C}
.wms-pv.deck i{right:6px;bottom:8px;width:24px;height:24px;border-radius:7px;background:radial-gradient(circle,#E5C5CE 0 4px,#24222A 4.5px 9.5px,var(--wk-surface-solid) 10px);box-shadow:0 0 0 1px var(--wk-line-2)}
.wms-pv.pill i{left:7px;bottom:10px;width:40px;height:12px;border-radius:6px;background:linear-gradient(90deg,#24222A 12px,var(--wk-surface-solid) 12px);box-shadow:0 0 0 1px var(--wk-line-2)}
.wms-ck{width:22px;height:22px;flex:none;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--wk-line-2)}.wms-op[aria-checked=true] .wms-ck{box-shadow:inset 0 0 0 7px var(--wk-acc)}
.wms-ok{width:100%;min-height:48px;margin-top:4px;border:0;border-radius:16px;font:600 15px/1 var(--wk-sans);color:var(--wk-btn-ink);background:var(--wk-btn);cursor:pointer}
#wos-mset button:focus-visible{outline:2px solid var(--wk-acc);outline-offset:2px}
@media (min-width:700px){#wos-mset{align-items:center}}
@media (prefers-reduced-motion:reduce){#wos-mdeck.pl .wmd-disc,.wmd-tray{animation:none}.wmd-arm,#wos-mdeck.snap,#wos-mpill.snap{transition:none}}`;
    document.head.appendChild(st);
  }
  function build() {
    if (el || !document.body) return;
    css();
    el = document.createElement("div");
    el.id = "wos-mdeck"; el.hidden = true;
    el.setAttribute("role", "group"); el.setAttribute("aria-label", "小唱機");
    el.innerHTML = '<button type="button" class="wmd-body" aria-expanded="false"><span class="wmd-plate" aria-hidden="true"><span class="wmd-disc"><span class="wmd-lb"></span></span></span><span class="wmd-arm" aria-hidden="true"></span></button>' +
      '<div class="wmd-tray" hidden><div class="wmd-tx"><b></b><small></small></div><div class="wmd-ks"><button type="button" data-k="toggle"></button><button type="button" data-k="next" aria-label="下一首">' + IC.next + '</button><button type="button" data-k="open" aria-label="回到音樂">' + IC.open + '</button><button type="button" data-k="stop" aria-label="停止播放">' + IC.stop + "</button></div></div>";
    document.body.appendChild(el);
    put = draggable(el, { side: "r", y: 0.62 });
    el.addEventListener("click", (e) => {
      const M = music(), k = e.target.closest("[data-k]");
      if (k && M) {
        const n = k.getAttribute("data-k");
        if (n === "toggle" || n === "next") M.control(n);
        else if (n === "open") { tray(false); M.open(); }
        else if (n === "stop") { tray(false); if (M.carrying) M.stopCarry(); else if (M.quit) M.quit(); }
        if (n !== "open" && n !== "stop") tray(true);
        return;
      }
      if (e.target.closest(".wmd-body")) tray(!openTray);
    });
    document.addEventListener("pointerdown", (e) => { if (openTray && !el.contains(e.target)) tray(false); }, true);
    window.addEventListener("blur", () => { if (openTray) tray(false); });   // 點到 App 畫面（iframe）裡面
  }
  function tray(v) {
    openTray = !!v;
    el.querySelector(".wmd-tray").hidden = !openTray;
    el.querySelector(".wmd-body").setAttribute("aria-expanded", String(openTray));
    clearTimeout(trayT);
    if (openTray) trayT = setTimeout(() => { if (!el.contains(document.activeElement) || !document.activeElement.matches(":focus-visible")) tray(false); }, 6000);
  }
  function paint() {
    const M = music(), st = M && M.state, show = !!(st && st.song && !st.open && mode() === "deck");
    if (!show) { if (el && !el.hidden) { tray(false); el.hidden = true; } return; }
    build(); if (!el) return;
    const s = st.song, was = el.hidden;
    el.hidden = false;
    if (was) put();
    el.classList.toggle("pl", !!st.playing);
    const p = st.duration > 0 ? Math.max(0, Math.min(1, st.at / st.duration)) : 0;
    el.style.setProperty("--p", (Math.round(p * 200) / 200).toString());
    const caps = M.caps || [], key = JSON.stringify([s.name, s.artist, s.cover, st.together, st.playing, caps]);
    if (key === lastKey) return;
    lastKey = key;
    const lb = el.querySelector(".wmd-lb"), cv = /^https?:\/\//.test(s.cover || "") ? s.cover : "";
    if (lb.getAttribute("data-c") !== (cv || s.name)) { lb.setAttribute("data-c", cv || s.name); lb.innerHTML = cv ? '<img alt="" draggable="false" referrerpolicy="no-referrer" src="' + esc(cv) + '">' : "<i></i><u></u>"; let h = 0; for (const c of String(s.name || "")) h = (h * 31 + c.codePointAt(0)) % 360; lb.style.setProperty("--lh", String(h)); }
    el.querySelector(".wmd-tx b").textContent = s.name || "";
    el.querySelector(".wmd-tx small").textContent = [s.artist, st.together ? "和 " + st.together + " 一起聽" : ""].filter(Boolean).join(" · ");
    el.querySelector(".wmd-body").setAttribute("aria-label", (st.playing ? "正在播放：" : "暫停中：") + (s.name || "") + (s.artist ? "，" + s.artist : "") + "。點一下看控制鍵，按住可以拖動");
    const t = el.querySelector("[data-k=toggle]");
    t.innerHTML = st.playing ? IC.pause : IC.play; t.setAttribute("aria-label", st.playing ? "暫停" : "播放");
    t.hidden = caps.indexOf("toggle") < 0; el.querySelector("[data-k=next]").hidden = caps.indexOf("next") < 0;
  }

  /* ---------- 選顯示方式 ---------- */
  let sheet = null, back = null;
  function settings() {
    css();
    if (!sheet) {
      sheet = document.createElement("div");
      sheet.id = "wos-mset"; sheet.hidden = true;
      sheet.addEventListener("click", (e) => {
        const o = e.target.closest("[data-mode]");
        if (o) { setMode(o.getAttribute("data-mode")); draw(); const n = sheet.querySelector('[aria-checked="true"]'); if (n) n.focus(); return; }
        if (e.target === sheet || e.target.closest(".wms-ok")) close();
      });
      sheet.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
      document.body.appendChild(sheet);
    }
    const draw = settings.draw = () => {
      const cur = mode();
      sheet.innerHTML = '<div class="wms-card" role="dialog" aria-modal="true" aria-labelledby="wms-t"><h3 id="wms-t">離開音樂後怎麼顯示</h3><p>歌會接著放，這裡選要用什麼樣子提醒你。</p><div role="radiogroup" aria-labelledby="wms-t">' +
        MODES.map((m) => '<button type="button" class="wms-op" role="radio" aria-checked="' + (m[0] === cur) + '" data-mode="' + m[0] + '"><span class="wms-pv ' + m[0] + '" aria-hidden="true"><i></i></span><span><b>' + m[1] + "</b><small>" + m[2] + '</small></span><span class="wms-ck" aria-hidden="true"></span></button>').join("") +
        '</div><button type="button" class="wms-ok">好了</button></div>';
    };
    back = document.activeElement;
    draw(); sheet.hidden = false;
    const f = sheet.querySelector('[aria-checked="true"]'); if (f) f.focus({ preventScroll: true });
  }
  function draw() { if (settings.draw) settings.draw(); }
  function close() { if (sheet) sheet.hidden = true; try { back && back.focus && back.focus({ preventScroll: true }); } catch { /* 略過 */ } }

  let pillPut = null;
  window.WarmthMini = {
    mode, setMode, settings, MODES: MODES.map((m) => ({ id: m[0], name: m[1], note: m[2] })),
    onChange: (f) => { listeners.add(f); return () => listeners.delete(f); },
    /** warmth-os.js 建好歌名膠囊後交過來：可以拖；after 讓停止鍵跟著走 */
    dragPill(pill, after) { css(); pillPut = draggable(pill, { side: "l", y: 0.86 }, after); return pillPut; },
  };
  window.addEventListener("storage", (e) => { if (e.key === KEY || e.key === null) refresh(); });
  (function start(n) {
    const M = music();
    if (!M || !M.on) { if (n < 200) setTimeout(() => start(n + 1), 200); return; }
    if (on) return;
    on = true; M.on(paint); paint();
  })(0);
})();
