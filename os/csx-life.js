/* WARMTH · 擴充組件包「生活手帳／生態療癒」（csx-life.js）
   需要先載入 os/csx-core.js（window.CSX）。這一包登記 11 個桌面組件：

   生活（cat: life）
     todoplus    每日待辦　　勾選動畫、按住把手拖曳排序、行內新增、左滑／按鈕刪除、完成比例環、每天清掉已完成
     vocabflip   單字翻牌　　英／日／韓三套內建詞庫（各 24 詞），3D 翻面、滑動換張、「記住了」印章、今日已看張數
     focusforest 專注森林　　15／25／45／60 分鐘專注，樹從芽長成樹；放棄會枯；完成種進等角小森林
     timetable   課程表　　　週一到週日 × 節次，現在／下一堂倒數，點格子編輯（課名、地點、顏色），可一鍵清空
     scribble    電子便利貼　手寫（筆色、粗細、復原、清空）、打字、12 款 SVG 貼紙（可拖、點兩下移除）、5 種紙色
     sleeplog    睡眠日誌　　「我要睡了／我醒了」一鍵記錄、小睡、手動修改昨晚、近 7 天浮動長條圖與平均
     ledgercard  記帳卡片　　數字鍵快速記收入／支出、8 個分類、今天與本月收支、分類比例條、最近幾筆可刪
     wishlist    願望清單　　名稱、價格、星等、96px 小圖；「買到了」有彩紙慶祝；總金額與達成數
     readprog    閱讀進度　　程序產生的書封與書背、書架、進度環、拖曳進度條、依閱讀速度預估剩餘天數
   生態（cat: eco）
     terrarium   玻璃生態瓶　澆水、五階生長、太久沒澆會垂、四季變化、瓶壁霧氣與水珠
     aquascape   桌面水族館　canvas 水景：六種原創魚群游、餵食、佈置模式（十種裝飾、底砂、燈光）

   共同約定：樣式一律 xl- 前綴；資料都存在 cfg（有上限），逐幀動畫只在 live 模式開、pause／destroy 一定停。 */
(function () {
  'use strict';
  var X = window.CSX; if (!X) return;
  var h = X.h, s = X.s, clamp = X.clamp, p2 = X.p2, icon = X.icon;
  var CSS = [];

  // ══════════ 共用小工具 ══════════
  var I = {
    plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5',
    trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5',
    left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', undo: 'M8 6L3.5 10.5 8 15M3.5 10.5H14a6 6 0 0 1 0 12h-3',
    pen: 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5 4 20zM14.5 6l3.5 3.5', broom: 'M14 3l-4 9M6 12h9l2 9H4l2-9zM9 16v5M12.5 16v5',
    play: 'M8 5.5v13l10.5-6.5z', stop: 'M7 7h10v10H7z', moon: 'M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5',
    drop: 'M12 3.5c3.2 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2.3-6 5.5-10z', leaf: 'M5 19c0-8 5-13.5 14.5-14.5C19 13 14 19 5 19zM5 19l7-7',
    gift: 'M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5c-1.5-3.8-5.5-3.6-5.5-1.5 0 1.2 2 1.5 5.5 1.5zm0 0c1.5-3.8 5.5-3.6 5.5-1.5 0 1.2-2 1.5-5.5 1.5z',
    book: 'M5 4.5h10a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3V4.5zM5 17a3 3 0 0 1 3-3h10', star: 'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.2 6.1L12 17l-5.5 2.9 1.2-6.1-4.5-4.2 6.1-.8z',
    img: 'M4 5h16v14H4zM4 15l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9.5h.01', type: 'M5 6V4.5h14V6M12 4.5v15M9 19.5h6', smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2M9 10h.01M15 10h.01',
    more: 'M6 12h.01M12 12h.01M18 12h.01', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2', flip: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5',
    tree: 'M12 21v-6M12 15c-4 0-6.5-2.3-6.5-5.3A4.5 4.5 0 0 1 9 5.3 3.5 3.5 0 0 1 15.5 6a4.2 4.2 0 0 1 3 4c0 3-2.5 5-6.5 5z', fish: 'M3 12c2.5-4 6-6 10-6 3 0 5.5 2 8 6-2.5 4-5 6-8 6-4 0-7.5-2-10-6zM3 7.5v9M15.5 10.5h.01',
    food: 'M8.5 3h7v4.5h-7zM7 7.5h10M9.5 12h.01M14 13.5h.01M11.5 16.5h.01M15.5 18.5h.01M8.5 20h.01', wand: 'M5 19L15 9M14 5l.8 1.7 1.7.8-1.7.8L14 10l-.8-1.7-1.7-.8 1.7-.8zM19 12l.5 1 1 .5-1 .5-.5 1-.5-1-1-.5 1-.5z',
    cal: 'M5 6h14v14H5zM5 10h14M9 3.5v4M15 3.5v4'
  };
  var WK = '日一二三四五六';
  var uidN = 0;
  function uid() { return Date.now().toString(36).slice(-5) + (uidN++ % 1296).toString(36) + Math.floor(Math.random() * 36).toString(36); }
  function gid() { return 'xlg' + (++uidN) + Math.floor(Math.random() * 1e6).toString(36); }
  function live(ctx) { return ctx.mode === 'live'; }
  function nowMin() { return Math.round(Date.now() / 60000); }
  function dnum(d) { d = d ? new Date(d) : new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); }
  function money(n) { n = Math.round(+n || 0); return (n < 0 ? '−' : '') + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function mns(n) { return n > 0 ? '−' + money(n) : '0'; }
  function pls(n) { return n > 0 ? '+' + money(n) : '0'; }
  function hm(min) { min = Math.max(0, Math.round(min)); return Math.floor(min / 60) + ' 時 ' + p2(min % 60) + ' 分'; }
  function isEnter(e) { return e.key === 'Enter' && !e.isComposing && e.keyCode !== 229; }
  /** 計時器袋：destroy 時一次清掉 */
  function bag() {
    var a = [];
    return { t: function (fn, ms) { var id = setTimeout(function () { var i = a.indexOf(id); if (i >= 0) a.splice(i, 1); fn(); }, ms); a.push(id); return id; }, clear: function () { a.forEach(clearTimeout); a.length = 0; } };
  }
  /** 指標拖曳（pointer capture）；o.start 回傳 false 可取消，回傳的物件會傳給 move／end */
  function drag(el, o, ta) {
    X.hot(el); el.style.touchAction = ta || 'none';
    el.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      var st = o.start ? o.start(e) : {}; if (st === false) return;
      var id = e.pointerId; try { el.setPointerCapture(id); } catch (_) {}
      function mv(ev) { if (ev.pointerId === id && o.move) o.move(ev, st); }
      function up(ev) {
        if (ev.pointerId !== id) return;
        el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
        try { el.releasePointerCapture(id); } catch (_) {}
        if (o.end) o.end(ev, st, ev.type === 'pointercancel');
      }
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
    return el;
  }
  /** rAF 迴圈：start／stop，自動限制 dt */
  function looper(fn, gap) {
    var id = 0, tm = 0, on = false, last = 0;
    function next() { tm = 0; if (on) id = requestAnimationFrame(step); }
    function step(t) { id = 0; if (!on) return; var dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000)); last = t; fn(t / 1000, dt); if (!on) return; if (gap) tm = setTimeout(next, gap); else id = requestAnimationFrame(step); }
    return { start: function () { if (on) return; on = true; last = performance.now(); id = requestAnimationFrame(step); }, stop: function () { on = false; if (id) cancelAnimationFrame(id); if (tm) clearTimeout(tm); id = tm = 0; }, on: function () { return on; } };
  }
  function fitCanvas(cv, w, hh) {
    var d = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.max(1, Math.round(w * d)); cv.height = Math.max(1, Math.round(hh * d));
    cv.style.width = w + 'px'; cv.style.height = hh + 'px';
    var g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return g;
  }
  /** 套上深淺色用的底色變數 */
  function base(el, ctx) {
    el.style.setProperty('--xl-bg', ctx.light ? '#FCFAFF' : '#1B1830');
    el.style.setProperty('--xl-on', X.lum(ctx.color) > 0.42 ? '#1B1630' : '#FFFFFF');
    el.classList.toggle('xl-lt', !!ctx.light);
  }
  /** 蓋在組件上的小表單；回傳 { el, close } */
  function sheet(host, title, kids, onClose) {
    var el = h('div.xl-sheet', h('div.xl-sheet-hd', h('b', title), h('button.csx-ib.xl-sheet-x', { 'aria-label': '關閉', onClick: function () { api.close(); } }, icon(I.x, 13))), h('div.xl-sheet-bd.csx-scroll', kids));
    var api = { el: el, close: function () { if (el.parentNode) el.parentNode.removeChild(el); if (onClose) onClose(); } };
    host.appendChild(el); return api;
  }
  /** 要按兩次才會執行的按鈕（清空、放棄） */
  function arm(btn, T, fn, tip, onArm) {
    var keep = null, tm = 0;
    btn.addEventListener('click', function () {
      if (keep != null) { clearTimeout(tm); btn.classList.remove('xl-arm'); if (btn.__lb) btn.__lb.textContent = keep; keep = null; fn(); return; }
      keep = btn.__lb ? btn.__lb.textContent : ''; btn.classList.add('xl-arm'); if (btn.__lb) btn.__lb.textContent = tip || '再按一次'; if (onArm) onArm();
      tm = T.t(function () { btn.classList.remove('xl-arm'); if (btn.__lb) btn.__lb.textContent = keep; keep = null; }, 2600);
    });
    return btn;
  }
  function lbBtn(cls, ic, text, attrs) { var lb = h('span', text), b = h('button.' + cls, attrs || {}, ic || null, lb); b.__lb = lb; return b; }
  function ringSvg(cls) {
    return s('svg', { viewBox: '0 0 40 40', class: cls || '' }, s('circle', { class: 'tr', cx: 20, cy: 20, r: 16 }), s('circle', { class: 'pg', cx: 20, cy: 20, r: 16, 'stroke-dasharray': '100.53', 'stroke-dashoffset': '100.53' }));
  }
  function setRing(svg, p) { var c = svg.querySelector('.pg'); if (c) c.setAttribute('stroke-dashoffset', (100.53 * (1 - clamp(p, 0, 1))).toFixed(2)); }
  function focusedIn(el) { var a = document.activeElement; return !!(a && a !== document.body && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); }

  CSS.push(
    '.csx{--xl-bg:#1B1830;--xl-on:#1B1630}',
    '@keyframes xl-pop{0%{transform:scale(.6)}60%{transform:scale(1.18)}100%{transform:scale(1)}}',
    '@keyframes xl-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
    '@keyframes xl-fade{from{opacity:0}to{opacity:1}}',
    '.xl-ring{display:block;transform:rotate(-90deg)}.xl-ring circle{fill:none;stroke-width:4;stroke-linecap:round}.xl-ring .tr{stroke:color-mix(in srgb,var(--ink) 14%,transparent)}.xl-ring .pg{stroke:var(--c);transition:stroke-dashoffset .5s cubic-bezier(.3,1.2,.5,1)}',
    '.xl-sheet{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;gap:7px;padding:10px 12px 11px;border-radius:inherit;background:color-mix(in srgb,var(--xl-bg) 94%,transparent);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);animation:xl-in .22s ease-out}',
    '.xl-sheet-hd{display:flex;align-items:center;gap:8px;flex:none;font-size:.9em}.xl-sheet-hd b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.xl-sheet-x{width:24px;height:24px}',
    '.xl-sheet-bd{flex:1;min-height:0;display:flex;flex-direction:column;gap:7px}',
    '.xl-row{display:flex;align-items:center;gap:7px;min-width:0}.xl-row>.csx-in{flex:1}',
    '.xl-lab{flex:none;font-size:.8em;color:var(--ink2);white-space:nowrap}',
    '.xl-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:30px;padding:0 13px;border-radius:15px;font-weight:800;font-size:.9em;white-space:nowrap;background:color-mix(in srgb,var(--ink) 10%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 15%,transparent)}',
    '.xl-btn.pri{background:var(--c);color:var(--xl-on);box-shadow:0 6px 14px -7px var(--c)}',
    '.xl-btn.warn{color:#F0566E}.xl-btn.xl-arm,.csx-ib.xl-arm{background:#F0566E!important;color:#fff!important;box-shadow:none}',
    '.xl-btn.grow{flex:1;min-width:0}',
    '.xl-dots{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.xl-dot{width:20px;height:20px;border-radius:50%;flex:none;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.35)}.xl-dot[aria-pressed="true"]{box-shadow:0 0 0 2px var(--xl-bg),0 0 0 3.6px var(--ink)}'
  );

  // ══════════ 1. 每日待辦 todoplus ══════════
  CSS.push(
    '.xl-td{position:absolute;inset:0;display:flex;flex-direction:column;padding:12px 12px 11px;gap:8px}',
    '.xl-td.side{flex-direction:row;gap:10px;padding:11px 12px}',
    '.xl-td-hd{display:flex;align-items:center;gap:9px;flex:none}',
    '.xl-td.side .xl-td-hd{flex-direction:column;justify-content:center;width:86px;gap:4px;text-align:center}',
    '.xl-td-ring{position:relative;flex:none;width:42px;height:42px}.xl-td.side .xl-td-ring{width:62px;height:62px}.xl-td.tiny .xl-td-ring{width:34px;height:34px}',
    '.xl-td-ring svg{width:100%;height:100%}',
    '.xl-td-ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;letter-spacing:-.02em}.xl-td.side .xl-td-ring b{font-size:15px}.xl-td.tiny .xl-td-ring b{font-size:9.5px}',
    '.xl-td-ring.all b{color:var(--c)}',
    '.xl-td-tt{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.25}.xl-td.side .xl-td-tt{flex:none;width:100%}',
    '.xl-td-tt b{font-size:1.12em;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xl-td-tt span{font-size:.8em;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xl-td-clr{height:24px;padding:0 9px;font-size:.78em;gap:3px}.xl-td.tiny .xl-td-clr span{display:none}.xl-td.tiny .xl-td-clr{padding:0 6px}',
    '.xl-td-main{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;gap:6px}',
    '.xl-td-wrap{flex:1;min-height:0;position:relative;display:flex}',
    '.xl-td-ls{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px;position:relative}',
    '.xl-td-row{position:relative;flex:none;height:34px;border-radius:11px;transition:height .2s,opacity .2s,margin .2s}.xl-td.tiny .xl-td-row,.xl-td.side .xl-td-row{height:30px}',
    '.xl-td-ls.sorting .xl-td-row{transition:transform .18s}',
    '.xl-td-row.drag{z-index:3;transition:none!important}',
    '.xl-td-row.drag .xl-td-fg{box-shadow:0 12px 22px -10px rgba(0,0,0,.55),inset 0 0 0 1.5px var(--c);background:color-mix(in srgb,var(--c) 24%,var(--xl-bg))}',
    '.xl-td-row.out{height:0!important;opacity:0;margin-top:-4px;overflow:hidden}',
    '.xl-td-fg{position:absolute;inset:0;display:flex;align-items:center;padding:0 3px 0 0;border-radius:11px;background:color-mix(in srgb,var(--ink) 7%,transparent);transition:right .2s}',
    '.xl-td-row.sw .xl-td-fg{transition:none}',
    '.xl-td-kill{position:absolute;right:0;top:0;bottom:0;width:44px;border-radius:11px;background:#F0566E;color:#fff;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none}',
    '.xl-td-row.open .xl-td-kill,.xl-td-row.sw .xl-td-kill{opacity:1}.xl-td-row.open .xl-td-kill{pointer-events:auto}',
    '.xl-td-row.open .xl-td-fg{right:50px}',
    '.xl-td-grip{flex:none;width:20px;align-self:stretch;display:flex;align-items:center;justify-content:center;opacity:.38;cursor:grab}.xl-td.tiny .xl-td-grip{width:15px}',
    '.xl-td-chk{flex:none;width:26px;align-self:stretch;display:flex;align-items:center;justify-content:center}',
    '.xl-td-chk i{width:19px;height:19px;border-radius:50%;box-shadow:inset 0 0 0 1.7px color-mix(in srgb,var(--ink) 46%,transparent);display:flex;align-items:center;justify-content:center;transition:background .2s,box-shadow .2s}',
    '.xl-td-chk svg{width:13px;height:13px;fill:none;stroke:var(--xl-on);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:15;stroke-dashoffset:15;transition:stroke-dashoffset .26s .06s}',
    '.xl-td-row.on .xl-td-chk i{background:var(--c);box-shadow:none}.xl-td-row.on.pop .xl-td-chk i{animation:xl-pop .34s}',
    '.xl-td-row.on .xl-td-chk svg{stroke-dashoffset:0}',
    '.xl-td-tx{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;align-self:stretch;display:flex;align-items:center;padding-left:3px}',
    '.xl-td-tx i{font-style:normal;min-width:0;overflow:hidden;text-overflow:ellipsis;background:linear-gradient(currentColor,currentColor) no-repeat 0 54%/0 1.5px;transition:background-size .34s,opacity .3s}',
    '.xl-td-row.on .xl-td-tx i{background-size:100% 1.5px;opacity:.48}',
    '.xl-td-x{flex:none;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.38}',
    '.xl-td-add{display:flex;gap:6px;flex:none;align-items:center}.xl-td-add .csx-ib{width:30px;height:30px}',
    '.xl-td-nil{position:absolute;inset:0;display:none}.xl-td-wrap.nil .xl-td-nil{display:flex}'
  );
  X.reg('todoplus', {
    name: '每日待辦', cat: 'life', size: 'L', mat: 'liquid', desc: '打勾、拖曳排序、左滑刪除，還有完成比例環',
    cfg: { title: '今日待辦', daily: false, day: '', items: [{ id: 'a1', t: '喝八杯水', d: 1 }, { id: 'a2', t: '回覆教授的信', d: 0 }, { id: 'a3', t: '散步二十分鐘', d: 0 }, { id: 'a4', t: '整理書桌', d: 0 }] },
    fields: [['title', 'text', '標題'], ['daily', 'bool', '每天自動清掉已完成']],
    mount: function (el, ctx) {
      var S = { ctx: ctx, rows: {}, k: '', drag: null }, T = bag(), root, list, wrap, ring, ringTx, ringBox, ttl, sub, clr, inp;
      function items() { return Array.isArray(S.ctx.cfg.items) ? S.ctx.cfg.items : []; }
      function save(arr, extra) { S.ctx.set(Object.assign({ items: arr.slice(0, 30) }, extra || {})); }
      function closeAll(except) { Object.keys(S.rows).forEach(function (id) { if (id !== except) S.rows[id].el.classList.remove('open'); }); }
      function mkRow(it) {
        var id = it.id, tx = h('span.xl-td-tx', h('i')), fg = h('div.xl-td-fg'), row = h('div.xl-td-row');
        var grip = h('span.xl-td-grip', { 'aria-label': '拖曳排序' }, s('svg', { viewBox: '0 0 10 16', width: 9, height: 14, fill: 'currentColor' }, [2.5, 7.5].map(function (x) { return [3, 8, 13].map(function (y) { return s('circle', { cx: x, cy: y, r: 1.3 }); }); })));
        var chk = h('button.xl-td-chk', { 'aria-label': '完成', onClick: function () {
          var on = false, arr = items().map(function (o) { if (o.id !== id) return o; on = !o.d; return { id: o.id, t: o.t, d: on ? 1 : 0 }; });
          row.classList.toggle('on', on); row.classList.toggle('pop', on); closeAll(); save(arr);
        } }, h('i', s('svg', { viewBox: '0 0 20 20' }, s('path', { d: 'M5 10.4l3.3 3.3L15 6.6' }))));
        function kill() { row.classList.add('out'); T.t(function () { save(items().filter(function (o) { return o.id !== id; })); }, 190); }
        var del = h('button.xl-td-x', { 'aria-label': '刪除', onClick: kill }, icon(I.x, 12, 2.2));
        var killB = h('button.xl-td-kill', { 'aria-label': '刪除', onClick: kill }, icon(I.trash, 15));
        fg.appendChild(grip); fg.appendChild(chk); fg.appendChild(tx); fg.appendChild(del); row.appendChild(killB); row.appendChild(fg);
        // 左滑露出刪除
        drag(tx, {
          start: function (e) { return { x: e.clientX, y: e.clientY, on: false, open: row.classList.contains('open') }; },
          move: function (e, st) {
            var dx = e.clientX - st.x, dy = e.clientY - st.y;
            if (!st.on) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return; st.on = true; closeAll(id); row.classList.add('sw'); }
            st.v = clamp(dx + (st.open ? -50 : 0), -64, 0); fg.style.right = (-st.v) + 'px';
          },
          end: function (e, st) {
            row.classList.remove('sw'); fg.style.right = '';
            if (st.on) row.classList.toggle('open', st.v < -24); else if (st.open) row.classList.remove('open');
          }
        }, 'pan-y');
        // 按住把手拖曳排序
        drag(grip, {
          start: function (e) {
            var kids = Array.prototype.slice.call(list.children), i = kids.indexOf(row); if (kids.length < 2 || i < 0) return false;
            closeAll(); row.classList.add('drag'); list.classList.add('sorting');
            return (S.drag = { i: i, to: i, y0: e.clientY, sc0: list.scrollTop, kids: kids, rh: kids[1].offsetTop - kids[0].offsetTop });
          },
          move: function (e, st) {
            var r = list.getBoundingClientRect();
            if (e.clientY < r.top + 16) list.scrollTop -= 7; else if (e.clientY > r.bottom - 16) list.scrollTop += 7;
            var dy = clamp(e.clientY - st.y0 + (list.scrollTop - st.sc0), -st.i * st.rh, (st.kids.length - 1 - st.i) * st.rh);
            row.style.transform = 'translateY(' + dy.toFixed(1) + 'px) scale(1.02)';
            var to = st.to = clamp(Math.round(st.i + dy / st.rh), 0, st.kids.length - 1);
            st.kids.forEach(function (k, j) { if (k === row) return; var sh = j > st.i && j <= to ? -st.rh : (j < st.i && j >= to ? st.rh : 0); k.style.transform = sh ? 'translateY(' + sh + 'px)' : ''; });
          },
          end: function (e, st) {
            S.drag = null; list.classList.remove('sorting'); row.classList.remove('drag');
            st.kids.forEach(function (k) { k.style.transform = ''; });
            if (st.to !== st.i) {
              var rest = st.kids.filter(function (k) { return k !== row; }); list.insertBefore(row, rest[st.to] || null);
              var arr = items().slice(), it2 = arr.splice(st.i, 1)[0]; if (it2) { arr.splice(st.to, 0, it2); save(arr); }
            } else paint();
          }
        });
        return { el: row, tx: tx.firstChild };
      }
      function build() {
        var c = S.ctx, side = c.w >= 280 && c.h < 240, tiny = c.w < 230;
        X.clear(el); S.rows = {};
        ring = ringSvg('xl-ring'); ringTx = h('b.csx-num'); ringBox = h('div.xl-td-ring', ring, ringTx);
        ttl = h('b'); sub = h('span');
        clr = lbBtn('xl-btn.xl-td-clr', icon(I.broom, 13), '清掉已完成', { 'aria-label': '清掉已完成', onClick: function () { save(items().filter(function (o) { return !o.d; })); } });
        list = h('div.xl-td-ls.csx-scroll');
        wrap = h('div.xl-td-wrap', list, h('div.xl-td-nil.csx-empty', icon(I.check, 20), h('span', '沒有待辦，寫下第一件事吧')));
        inp = h('input.csx-in', { type: 'text', maxLength: 40, placeholder: '新增待辦…', enterKeyHint: 'done', 'aria-label': '新增待辦', onKeydown: function (e) { if (isEnter(e)) { e.preventDefault(); add(); } } });
        var addB = h('button.csx-ib.pri', { 'aria-label': '新增', onClick: add }, icon(I.plus, 16, 2.4));
        var head = h('div.xl-td-hd', ringBox, h('div.xl-td-tt', ttl, sub), clr);
        root = h('div.xl-td' + (side ? '.side' : '') + (tiny ? '.tiny' : ''), head, h('div.xl-td-main', wrap, h('div.xl-td-add', inp, addB)));
        el.appendChild(root);
      }
      function add() {
        var v = inp.value.trim(); if (!v) return;
        if (items().length >= 30) { S.ctx.toast('最多 30 件，先完成幾件吧'); return; }
        inp.value = ''; S.toEnd = true; save(items().concat([{ id: uid(), t: v.slice(0, 40), d: 0 }]));
      }
      function paint() {
        var c = S.ctx, arr = items(), n = arr.length, done = arr.filter(function (o) { return o.d; }).length, now = new Date();
        base(el, c);
        setRing(ring, n ? done / n : 0); ringTx.textContent = n ? done + '/' + n : '0'; ringBox.classList.toggle('all', n > 0 && done === n);
        ttl.textContent = c.cfg.title || '今日待辦';
        sub.textContent = (now.getMonth() + 1) + ' 月 ' + now.getDate() + ' 日 週' + WK[now.getDay()] + (n && done === n ? ' · 全部完成' : '');
        clr.style.display = done ? '' : 'none';
        wrap.classList.toggle('nil', !n);
        if (S.drag) return;
        var seen = {};
        arr.forEach(function (it, i) {
          var r = S.rows[it.id]; if (!r) r = S.rows[it.id] = mkRow(it);
          seen[it.id] = 1; r.tx.textContent = it.t; r.el.classList.toggle('on', !!it.d); if (!it.d) r.el.classList.remove('pop'); r.el.classList.remove('out');
          if (list.children[i] !== r.el) list.insertBefore(r.el, list.children[i] || null);
        });
        Object.keys(S.rows).forEach(function (id) { if (!seen[id]) { var e2 = S.rows[id].el; if (e2.parentNode) e2.parentNode.removeChild(e2); delete S.rows[id]; } });
        if (S.toEnd) { S.toEnd = false; list.scrollTop = list.scrollHeight; }
      }
      function render() { var c = S.ctx, k = (c.w >= 280 && c.h < 240 ? 's' : 'c') + (c.w < 230 ? 't' : ''); if (k !== S.k) { S.k = k; build(); } paint(); }
      function roll() {
        var c = S.ctx, td = X.dayKey(); if (!live(c) || c.cfg.day === td || S.drag) return;
        var patch = { day: td }; if (c.cfg.daily && c.cfg.day) patch.items = items().filter(function (o) { return !o.d; });
        c.set(patch);
      }
      render();
      return {
        update: function (c) { S.ctx = c; render(); },
        tick: function () { roll(); },
        destroy: function () { T.clear(); }
      };
    }
  });

  // ══════════ 2. 單字翻牌 vocabflip ══════════
  // [單字, 讀音, 中文意思, 例句, 例句翻譯]
  var VOC = {
    en: [
      ['serendipity', '/ˌsɛrənˈdɪpəti/', '意外的美好發現', 'Finding this café was pure serendipity.', '找到這家咖啡店，純屬美好的意外。'],
      ['resilient', '/rɪˈzɪliənt/', '有韌性的', 'Kids are more resilient than we think.', '孩子比我們想的更有韌性。'],
      ['linger', '/ˈlɪŋɡər/', '逗留；久久不散', 'The scent of rain lingered in the air.', '雨的氣味在空氣中久久不散。'],
      ['cozy', '/ˈkoʊzi/', '溫馨舒適的', 'We spent a cozy evening by the window.', '我們在窗邊度過溫馨的夜晚。'],
      ['wander', '/ˈwɑːndər/', '漫步；閒逛', "Let's wander around the old town.", '我們去老城區逛逛吧。'],
      ['gentle', '/ˈdʒɛntl/', '溫柔的', 'She has a gentle voice.', '她的聲音很溫柔。'],
      ['glimpse', '/ɡlɪmps/', '一瞥', 'I caught a glimpse of the sea.', '我瞥見了海。'],
      ['nostalgia', '/nɑːˈstældʒə/', '懷舊；鄉愁', 'The song filled me with nostalgia.', '這首歌讓我滿懷懷念。'],
      ['bloom', '/bluːm/', '開花；綻放', 'The cherry trees bloom in spring.', '櫻花樹在春天綻放。'],
      ['embrace', '/ɪmˈbreɪs/', '擁抱；欣然接受', 'Learn to embrace change.', '學著擁抱改變。'],
      ['whisper', '/ˈwɪspər/', '低語', 'He whispered good night.', '他輕聲說了晚安。'],
      ['cherish', '/ˈtʃɛrɪʃ/', '珍惜', 'I cherish every moment with you.', '我珍惜和你在一起的每一刻。'],
      ['soothe', '/suːð/', '撫慰；緩和', 'Warm tea soothes a sore throat.', '熱茶能舒緩喉嚨痛。'],
      ['ponder', '/ˈpɑːndər/', '沉思', 'She pondered the question for a while.', '她對這個問題沉思了一會兒。'],
      ['radiant', '/ˈreɪdiənt/', '容光煥發的', 'You look radiant today.', '你今天看起來容光煥發。'],
      ['drizzle', '/ˈdrɪzl/', '毛毛雨', 'A light drizzle began to fall.', '開始下起毛毛細雨。'],
      ['sincere', '/sɪnˈsɪr/', '真誠的', 'Please accept my sincere thanks.', '請接受我誠摯的感謝。'],
      ['dawn', '/dɔːn/', '黎明', 'We set off at dawn.', '我們在黎明出發。'],
      ['tranquil', '/ˈtræŋkwɪl/', '寧靜的', 'The lake was tranquil at night.', '夜裡的湖面很寧靜。'],
      ['curious', '/ˈkjʊriəs/', '好奇的', 'Cats are curious about everything.', '貓對什麼都好奇。'],
      ['savor', '/ˈseɪvər/', '細細品味', 'Savor each bite slowly.', '慢慢品味每一口。'],
      ['flicker', '/ˈflɪkər/', '閃爍；搖曳', 'The candle flickered in the wind.', '燭火在風中搖曳。'],
      ['unwind', '/ʌnˈwaɪnd/', '放鬆', 'Music helps me unwind after work.', '音樂幫我在下班後放鬆。'],
      ['ripple', '/ˈrɪpl/', '漣漪', 'A stone made ripples on the pond.', '石頭在池面激起漣漪。']
    ],
    ja: [
      ['木漏れ日', 'こもれび', '從樹葉間灑落的陽光', '木漏れ日の中を歩く。', '走在樹影間灑落的陽光裡。'],
      ['懐かしい', 'なつかしい', '令人懷念的', 'この曲は懐かしいね。', '這首歌好令人懷念呢。'],
      ['一期一会', 'いちごいちえ', '一生一次的相遇', '一期一会を大切にする。', '珍惜每一次難得的相遇。'],
      ['微笑む', 'ほほえむ', '微笑', '彼女は優しく微笑んだ。', '她溫柔地笑了。'],
      ['夕焼け', 'ゆうやけ', '晚霞', '夕焼けがきれいだ。', '晚霞很美。'],
      ['約束', 'やくそく', '約定', '約束を守ってね。', '要遵守約定喔。'],
      ['憧れる', 'あこがれる', '憧憬；嚮往', '海外の生活に憧れる。', '嚮往國外的生活。'],
      ['大丈夫', 'だいじょうぶ', '沒問題；不要緊', 'もう大丈夫だよ。', '已經沒事了喔。'],
      ['頑張る', 'がんばる', '努力；加油', '明日も頑張ろう。', '明天也一起加油吧。'],
      ['寂しい', 'さびしい', '寂寞的', '一人だと少し寂しい。', '一個人的話有點寂寞。'],
      ['優しい', 'やさしい', '溫柔的；體貼的', '彼はとても優しい人だ。', '他是非常溫柔的人。'],
      ['思い出', 'おもいで', '回憶', '夏の思い出を作ろう。', '一起創造夏天的回憶吧。'],
      ['雨宿り', 'あまやどり', '躲雨', '軒下で雨宿りする。', '在屋簷下躲雨。'],
      ['花火', 'はなび', '煙火', '一緒に花火を見に行こう。', '一起去看煙火吧。'],
      ['星空', 'ほしぞら', '星空', '星空を見上げる。', '抬頭仰望星空。'],
      ['温もり', 'ぬくもり', '溫暖；餘溫', '手の温もりを感じる。', '感受到手心的溫度。'],
      ['散歩', 'さんぽ', '散步', '公園を散歩しよう。', '去公園散步吧。'],
      ['眠い', 'ねむい', '想睡的', '今日はすごく眠い。', '今天好睏。'],
      ['待ち合わせ', 'まちあわせ', '約好碰面', '駅で待ち合わせしよう。', '我們約在車站碰面吧。'],
      ['嬉しい', 'うれしい', '開心的', '会えて嬉しい。', '能見到你很開心。'],
      ['物語', 'ものがたり', '故事', 'この物語が好きだ。', '我喜歡這個故事。'],
      ['季節', 'きせつ', '季節', '好きな季節は秋です。', '我喜歡的季節是秋天。'],
      ['忘れ物', 'わすれもの', '忘了帶的東西', '忘れ物はないですか。', '有沒有東西忘了帶？'],
      ['お疲れ様', 'おつかれさま', '辛苦了', '今日もお疲れ様。', '今天也辛苦了。']
    ],
    ko: [
      ['사랑', 'sarang', '愛', '사랑해요.', '我愛你。'],
      ['고마워요', 'gomawoyo', '謝謝', '도와줘서 고마워요.', '謝謝你幫我。'],
      ['괜찮아요', 'gwaenchanayo', '沒關係；還好', '저는 괜찮아요.', '我沒事。'],
      ['보고 싶다', 'bogo sipda', '想念；想見', '너무 보고 싶어요.', '好想你。'],
      ['행복', 'haengbok', '幸福', '행복하세요.', '祝你幸福。'],
      ['친구', 'chingu', '朋友', '우리는 친구예요.', '我們是朋友。'],
      ['하늘', 'haneul', '天空', '하늘이 맑아요.', '天空很晴朗。'],
      ['바다', 'bada', '海', '바다에 가고 싶어요.', '我想去海邊。'],
      ['약속', 'yaksok', '約定', '약속을 지킬게요.', '我會遵守約定。'],
      ['기억', 'gieok', '記憶', '그날을 기억해요.', '我記得那一天。'],
      ['따뜻하다', 'ttatteuthada', '溫暖', '오늘은 날씨가 따뜻해요.', '今天天氣很溫暖。'],
      ['맛있다', 'masitda', '好吃', '이거 정말 맛있어요.', '這個真的很好吃。'],
      ['천천히', 'cheoncheonhi', '慢慢地', '천천히 말해 주세요.', '請慢慢說。'],
      ['같이', 'gachi', '一起', '같이 가요.', '一起走吧。'],
      ['오늘', 'oneul', '今天', '오늘 뭐 해요?', '今天要做什麼？'],
      ['내일', 'naeil', '明天', '내일 만나요.', '明天見。'],
      ['꿈', 'kkum', '夢；夢想', '좋은 꿈 꿔요.', '祝你有個好夢。'],
      ['별', 'byeol', '星星', '별이 많아요.', '星星好多。'],
      ['노래', 'norae', '歌', '이 노래 좋아해요.', '我喜歡這首歌。'],
      ['여행', 'yeohaeng', '旅行', '여행을 가고 싶어요.', '我想去旅行。'],
      ['기다리다', 'gidarida', '等待', '여기서 기다릴게요.', '我在這裡等你。'],
      ['웃다', 'utda', '笑', '많이 웃으세요.', '要多笑喔。'],
      ['수고했어요', 'sugohaesseoyo', '辛苦了', '오늘도 수고했어요.', '今天也辛苦了。'],
      ['잘 자요', 'jal jayo', '晚安', '잘 자요, 좋은 꿈 꿔요.', '晚安，祝好夢。']
    ]
  };
  var VLANG = [['en', '英', 'ENGLISH'], ['ja', '日', '日本語'], ['ko', '韓', '한국어']];
  CSS.push(
    '.xl-vf{position:absolute;inset:0;display:flex;gap:8px;padding:10px}',
    '.xl-vf.col{flex-direction:column;padding:12px}',
    '.xl-vf-stage{position:relative;flex:1;min-width:0;min-height:0;perspective:800px;cursor:pointer}',
    '.xl-vf-mv{position:absolute;inset:0;transition:transform .22s,opacity .22s}',
    '.xl-vf-mv.in-r{animation:xl-vf-r .26s ease-out}.xl-vf-mv.in-l{animation:xl-vf-l .26s ease-out}',
    '@keyframes xl-vf-r{from{opacity:0;transform:translateX(34px) rotate(3deg)}to{opacity:1;transform:none}}',
    '@keyframes xl-vf-l{from{opacity:0;transform:translateX(-34px) rotate(-3deg)}to{opacity:1;transform:none}}',
    '.xl-vf-card{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .55s cubic-bezier(.3,1.25,.4,1)}',
    '.xl-vf-card.flip{transform:rotateY(180deg)}',
    '.xl-vf-f,.xl-vf-b{position:absolute;inset:0;border-radius:16px;-webkit-backface-visibility:hidden;backface-visibility:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:20px 16px 24px;overflow:hidden}',
    '.xl-vf-f{background:repeating-linear-gradient(180deg,transparent 0 21px,color-mix(in srgb,var(--ink) 9%,transparent) 21px 22px),color-mix(in srgb,var(--ink) 7%,transparent);background-position:0 9px,0 0;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 15%,transparent),inset 0 3px 0 color-mix(in srgb,var(--c) 85%,transparent)}',
    '.xl-vf-b{transform:rotateY(180deg);background:linear-gradient(150deg,color-mix(in srgb,var(--c) 82%,#fff),var(--c) 55%,color-mix(in srgb,var(--c) 82%,#3A2A7A));color:var(--xl-on);gap:3px}',
    '.xl-vf-tag{position:absolute;left:11px;top:9px;font-size:9.5px;font-weight:800;letter-spacing:.14em;color:var(--ink2);display:flex;align-items:center;gap:4px;height:18px}',
    '.xl-vf-b .xl-vf-tag{color:inherit;opacity:.62}',
    '.xl-vf-w{font-weight:800;line-height:1.15;letter-spacing:.01em;max-width:100%;overflow-wrap:anywhere}.xl-vf-w.en{font-family:ui-serif,Georgia,"Times New Roman",serif;font-weight:700}',
    '.xl-vf-r{margin-top:5px;font-size:.92em;color:var(--ink2);letter-spacing:.04em}',
    '.xl-vf-m{font-weight:800;line-height:1.2}.xl-vf-ex{font-size:.86em;line-height:1.3;opacity:.92;margin-top:4px;max-width:100%}.xl-vf-et{font-size:.78em;line-height:1.3;opacity:.66;max-width:100%}',
    '.xl-vf-stamp{position:absolute;right:9px;top:8px;width:40px;height:40px;border-radius:50%;border:2px solid #E5484D;color:#E5484D;font-size:10px;font-weight:800;line-height:1.05;display:flex;align-items:center;justify-content:center;text-align:center;transform:rotate(14deg);opacity:.9;z-index:2;pointer-events:none;animation:xl-vf-st .3s cubic-bezier(.3,1.6,.5,1);box-shadow:inset 0 0 0 2px transparent,inset 0 0 0 3px rgba(229,72,77,.5)}',
    '@keyframes xl-vf-st{from{transform:rotate(14deg) scale(2);opacity:0}to{transform:rotate(14deg) scale(1);opacity:.9}}',
    '.xl-vf-nav{position:absolute;left:0;right:0;bottom:4px;display:flex;align-items:center;justify-content:space-between;padding:0 5px;z-index:3;pointer-events:none}',
    '.xl-vf-nav button{pointer-events:auto;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.72}',
    '.xl-vf-nav span{font-size:9.5px;font-weight:700;letter-spacing:.06em;color:var(--ink2)}',
    '.xl-vf.flipped .xl-vf-nav{color:var(--xl-on)}.xl-vf.flipped .xl-vf-nav span{color:inherit;opacity:.66}',
    '.xl-vf-rail{flex:none;width:38px;display:flex;flex-direction:column;align-items:center;gap:4px}',
    '.xl-vf-lg{width:38px;height:23px;border-radius:9px;font-size:11.5px;font-weight:800;background:color-mix(in srgb,var(--ink) 9%,transparent);color:var(--ink2)}',
    '.xl-vf-lg[aria-pressed="true"]{background:var(--c);color:var(--xl-on)}',
    '.xl-vf-know{margin-top:auto;width:38px;height:38px;border-radius:13px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:8.5px;font-weight:800;gap:0;background:color-mix(in srgb,var(--ink) 9%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 14%,transparent)}',
    '.xl-vf-know[aria-pressed="true"]{background:#E5484D;color:#fff;box-shadow:none}',
    '.xl-vf-top{display:flex;align-items:center;gap:6px;flex:none}.xl-vf-top .xl-vf-lg{width:40px;height:25px}.xl-vf-top i{flex:1}',
    '.xl-vf-cnt{font-size:.8em;color:var(--ink2);white-space:nowrap}.xl-vf-cnt b{color:var(--ink);font-size:1.25em}',
    '.xl-vf-bot{display:flex;align-items:center;gap:8px;flex:none}',
    '.xl-vf-bar{flex:none;height:4px;border-radius:2px;background:color-mix(in srgb,var(--ink) 12%,transparent);overflow:hidden}.xl-vf-bar i{display:block;height:100%;border-radius:2px;background:#E5484D;transition:width .4s}',
    '.xl-vf-mini{position:absolute;right:6px;top:6px;z-index:4;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.6}',
    '.xl-vf-mini[aria-pressed="true"]{opacity:0}'
  );
  X.reg('vocabflip', {
    name: '單字翻牌', cat: 'life', size: 'M', mat: 'liquid', desc: '英／日／韓單字卡，點一下翻面看意思與例句',
    cfg: { lang: 'en', idx: 0, shuf: false, known: [], seen: { d: '', ids: [] } },
    fields: [['lang', 'choice', '詞庫', 'xl_lang'], ['shuf', 'bool', '每天打亂順序']],
    opts: { xl_lang: [['en', '英文'], ['ja', '日文'], ['ko', '韓文']] },
    mount: function (el, ctx) {
      var S = { ctx: ctx, flip: false, k: '', shown: '', dir: 0 }, R = {};
      function lang() { return VOC[S.ctx.cfg.lang] ? S.ctx.cfg.lang : 'en'; }
      function deck() { return VOC[lang()]; }
      function order() {
        var n = deck().length, a = [], i, j, t; for (i = 0; i < n; i++) a.push(i);
        if (S.ctx.cfg.shuf) { var r = X.rnd(X.hash(X.dayKey() + lang())); for (i = n - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; } }
        return a;
      }
      function pos() { var n = deck().length; return (((S.ctx.cfg.idx | 0) % n) + n) % n; }
      function wid() { return order()[pos()]; }
      function key(i) { return lang() + i; }
      function known() { return Array.isArray(S.ctx.cfg.known) ? S.ctx.cfg.known : []; }
      function seenIds() {
        var sn = S.ctx.cfg.seen || {}, ids = sn.d === X.dayKey() && Array.isArray(sn.ids) ? sn.ids.slice() : [], k = key(wid());
        if (ids.indexOf(k) < 0) ids.push(k); return ids;
      }
      function go(d) {
        var n = deck().length, ids = seenIds(), np = (pos() + d + n) % n, nk = key(order()[np]);
        if (ids.indexOf(nk) < 0) ids.push(nk);
        S.dir = d; S.flip = false; S.ctx.set({ idx: np, seen: { d: X.dayKey(), ids: ids.slice(-90) } });
      }
      function setLang(l) { if (l === lang()) return; S.dir = 1; S.flip = false; S.ctx.set({ lang: l, idx: 0 }); }
      function toggleKnown() {
        var k = key(wid()), a = known().slice(), i = a.indexOf(k);
        if (i >= 0) a.splice(i, 1); else a.push(k);
        S.ctx.set({ known: a.slice(-80) });
      }
      function flip() { S.flip = !S.flip; R.card.classList.toggle('flip', S.flip); R.root.classList.toggle('flipped', S.flip); }
      function langBtns() {
        return VLANG.map(function (l) { return h('button.xl-vf-lg', { 'data-l': l[0], 'aria-label': l[2], onClick: function () { setLang(l[0]); } }, l[1]); });
      }
      function build() {
        var c = S.ctx, mode = S.k;
        X.clear(el); R = {}; S.shown = '';
        R.card = h('div.xl-vf-card'); R.mv = h('div.xl-vf-mv', R.card);
        R.cnt = h('span.csx-num');
        R.stage = h('div.xl-vf-stage', R.mv,
          h('div.xl-vf-nav', h('button', { 'aria-label': '上一張', onClick: function () { go(-1); } }, icon(I.left, 15, 2.4)), R.cnt, h('button', { 'aria-label': '下一張', onClick: function () { go(1); } }, icon(I.right, 15, 2.4))));
        drag(R.stage, {
          start: function (e) { if (e.target.closest && e.target.closest('button')) return false; R.mv.style.transition = 'none'; return { x: e.clientX, t: Date.now(), dx: 0 }; },
          move: function (e, st) { st.dx = e.clientX - st.x; R.mv.style.transform = 'translateX(' + (st.dx * 0.7).toFixed(1) + 'px) rotate(' + (st.dx * 0.04).toFixed(2) + 'deg)'; R.mv.style.opacity = String(1 - Math.min(0.6, Math.abs(st.dx) / 240)); },
          end: function (e, st, cancel) {
            R.mv.style.transition = ''; R.mv.style.transform = ''; R.mv.style.opacity = '';
            if (cancel) return;
            if (Math.abs(st.dx) > 36) go(st.dx < 0 ? 1 : -1); else if (Math.abs(st.dx) < 7) flip();
          }
        });
        R.today = h('span.xl-vf-cnt');
        R.know = h('button.xl-vf-know', { 'aria-label': '記住了', onClick: toggleKnown }, icon(I.check, 15, 2.6), h('span', '記住'));
        if (mode === 'l') {
          R.bar = h('i'); R.kn = h('span.xl-vf-cnt');
          R.know = lbBtn('xl-btn.grow.xl-vf-kb', icon(I.check, 14, 2.6), '記住了', { onClick: toggleKnown });
          R.root = h('div.xl-vf.col', h('div.xl-vf-top', langBtns(), h('i'), R.today), R.stage, h('div.xl-vf-bar', R.bar),
            h('div.xl-vf-bot', R.kn, h('i', { style: 'flex:1' }), R.know));
        } else if (mode === 'm') {
          R.root = h('div.xl-vf', R.stage, h('div.xl-vf-rail', langBtns(), R.know));
        } else {
          R.know = h('button.xl-vf-mini', { 'aria-label': '記住了', onClick: toggleKnown }, icon(I.check, 14, 2.6));
          R.stage.appendChild(R.know);
          R.root = h('div.xl-vf', R.stage);
        }
        el.appendChild(R.root);
      }
      function paint() {
        var c = S.ctx, d = deck(), i = wid(), w = d[i], k = key(i), isK = known().indexOf(k) >= 0, mode = S.k, L = lang();
        base(el, c);
        if (S.shown !== k) {
          S.shown = k;
          var cw = (mode === 'l' ? c.w - 24 : mode === 'm' ? c.w - 66 : c.w - 20), chh = (mode === 'l' ? c.h - 112 : c.h - 20);
          var unit = L === 'en' ? 0.56 : 1.02, len = Math.max(2, w[0].length), fs = clamp(Math.min(chh * 0.27, (cw - 36) / (len * unit)), 15, 46);
          var mfs = clamp(Math.min(chh * 0.17, (cw - 36) / Math.max(4, w[2].length)), 13, 26), small = chh < 120;
          var tag = VLANG.filter(function (l) { return l[0] === L; })[0];
          var tagF = mode === 's' ? h('button.xl-vf-tag', { 'aria-label': '換詞庫', onClick: function () { var q = VLANG.map(function (l) { return l[0]; }); setLang(q[(q.indexOf(L) + 1) % 3]); } }, tag[2], icon(I.flip, 10, 2.4)) : h('span.xl-vf-tag', tag[2]);
          R.stamp = h('div.xl-vf-stamp', { html: '記住<br>了' });
          var f = h('div.xl-vf-f', tagF, h('div.xl-vf-w' + (L === 'en' ? '.en' : ''), { style: { fontSize: fs.toFixed(1) + 'px' } }, w[0]), h('div.xl-vf-r', w[1]), R.stamp);
          var b = h('div.xl-vf-b', h('span.xl-vf-tag', '中文'), h('div.xl-vf-m', { style: { fontSize: mfs.toFixed(1) + 'px' } }, w[2]), small ? null : h('div.xl-vf-ex', w[3]), small ? null : h('div.xl-vf-et', w[4]));
          X.clear(R.card); R.card.appendChild(f); R.card.appendChild(b);
          R.mv.classList.remove('in-r', 'in-l');
          if (S.dir && live(c) && !X.reduced()) { void R.mv.offsetWidth; R.mv.classList.add(S.dir > 0 ? 'in-r' : 'in-l'); }
          S.dir = 0;
        }
        R.card.classList.toggle('flip', S.flip); R.root.classList.toggle('flipped', S.flip);
        R.stamp.style.display = isK ? '' : 'none';
        R.cnt.textContent = (pos() + 1) + ' / ' + d.length;
        R.know.setAttribute('aria-pressed', String(isK));
        if (R.know.__lb) { R.know.__lb.textContent = isK ? '已記住' : '記住了'; R.know.classList.toggle('pri', !isK); }
        var seen = seenIds().length, kn = known().filter(function (x) { return x.slice(0, 2) === L; }).length;
        X.clear(R.today); R.today.appendChild(document.createTextNode('今日已看 ')); R.today.appendChild(h('b.csx-num', String(seen))); R.today.appendChild(document.createTextNode(' 張'));
        if (R.kn) { R.kn.textContent = '已記住 ' + kn + ' / ' + d.length; R.bar.style.width = (kn / d.length * 100).toFixed(1) + '%'; }
        if (mode === 'm') R.cnt.textContent = '今日 ' + seen + ' 張 · ' + (pos() + 1) + '/' + d.length;
        Array.prototype.forEach.call(el.querySelectorAll('.xl-vf-lg'), function (b2) { b2.setAttribute('aria-pressed', String(b2.getAttribute('data-l') === L)); });
      }
      function render() {
        var c = S.ctx, k = c.h >= 270 && c.w >= 230 ? 'l' : (c.w >= 280 ? 'm' : 's'), kk = k + '|' + c.w + 'x' + c.h;
        if (kk !== S.kk) { S.kk = kk; S.k = k; build(); }
        paint();
      }
      render();
      return { update: function (c) { S.ctx = c; render(); } };
    }
  });

  // ══════════ 3. 專注森林 focusforest ══════════
  var TREES = [
    { k: 'oak', n: '橡樹', leaf: ['#4FB06C', '#7BD488', '#3A8E58'], trunk: '#8A5A3C' },
    { k: 'pine', n: '松樹', leaf: ['#2F8A62', '#46A777', '#236B4C'], trunk: '#7A4E36' },
    { k: 'sakura', n: '櫻花', leaf: ['#FFB3CC', '#FFD6E3', '#F58BB0'], trunk: '#6E4638' },
    { k: 'maple', n: '楓樹', leaf: ['#F2733A', '#FBA845', '#D94A2B'], trunk: '#70442E' },
    { k: 'ginkgo', n: '銀杏', leaf: ['#F2C23E', '#FBE27E', '#DDA52A'], trunk: '#8B6B4A' }
  ];
  /** 程序畫樹：根部在 (0,0)、往上長；g 0→1 從芽到大樹；dead 枯樹 */
  function treeG(sp, g, dead, seed) {
    var T = TREES[sp] || TREES[0], rr = X.rnd(((seed | 0) + 1) * 7919 + sp * 131), G = s('g');
    var cl = dead ? ['#A89C8E', '#BFB4A6', '#8B7F74'] : T.leaf, tk = dead ? '#74675E' : T.trunk;
    function P(d, a) { var e = s('path', Object.assign({ d: d }, a || {})); G.appendChild(e); return e; }
    function C(x, y, r, f, o) { G.appendChild(s('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: Math.max(0.2, r).toFixed(1), fill: f, opacity: o == null ? 1 : o })); }
    function E(x, y, rx, ry, f, rot) { G.appendChild(s('ellipse', { cx: x.toFixed(1), cy: y.toFixed(1), rx: rx.toFixed(1), ry: ry.toFixed(1), fill: f, transform: rot ? 'rotate(' + rot + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')' : null })); }
    g = clamp(g, 0, 1);
    if (g < 0.1) {
      var k = 0.6 + g * 5, y0 = -9 * k, l = 6.5 * k, lc = dead ? '#9A8E80' : '#6CC277';
      P('M0 0V' + y0.toFixed(1), { stroke: dead ? '#8B7F74' : '#55A866', 'stroke-width': 2.2, 'stroke-linecap': 'round', fill: 'none' });
      E(-l * 0.55, y0 - l * 0.3, l * 0.66, l * 0.32, lc, dead ? 50 : 28); E(l * 0.55, y0 - l * 0.3, l * 0.66, l * 0.32, dead ? '#A89C8E' : '#86D48E', dead ? -50 : -28);
      return G;
    }
    var e = (g - 0.1) / 0.9, ee = 1 - Math.pow(1 - e, 1.5), ht = (sp === 1 ? 16 : 20) + ee * (sp === 4 ? 56 : 48), tw = 3 + ee * 5.5, R = 9 + ee * 21, cy = -ht - R * 0.3;
    G.appendChild(s('ellipse', { cx: 0, cy: 0.5, rx: (R * 0.85).toFixed(1), ry: (2 + ee * 2).toFixed(1), fill: '#1B2A1F', opacity: 0.16 }));
    P('M' + (-tw / 2).toFixed(1) + ' 0Q' + (-tw * 0.32).toFixed(1) + ' ' + (-ht * 0.5).toFixed(1) + ' ' + (-tw * 0.2).toFixed(1) + ' ' + (-ht).toFixed(1) + 'L' + (tw * 0.2).toFixed(1) + ' ' + (-ht).toFixed(1) + 'Q' + (tw * 0.32).toFixed(1) + ' ' + (-ht * 0.5).toFixed(1) + ' ' + (tw / 2).toFixed(1) + ' 0Z', { fill: tk });
    function branch(dx, dy, w) { P('M0 ' + (-ht * 0.62).toFixed(1) + 'Q' + (dx * 0.25).toFixed(1) + ' ' + (-ht * 0.86).toFixed(1) + ' ' + dx.toFixed(1) + ' ' + dy.toFixed(1), { stroke: tk, 'stroke-width': w.toFixed(1), 'stroke-linecap': 'round', fill: 'none' }); }
    function blobs(list) {
      list.forEach(function (b) { if (dead && b[4]) return; C(b[0] * R + (rr() - 0.5) * R * 0.08, cy + b[1] * R, b[2] * R * (dead ? 0.7 : 1), cl[b[3]]); });
    }
    if (dead) { branch(-R * 0.6, cy - R * 0.1, tw * 0.4); branch(R * 0.62, cy - R * 0.25, tw * 0.4); branch(R * 0.15, cy - R * 0.7, tw * 0.34); }
    if (sp === 1) {                                           // 松：一層層的三角
      var n = e < 0.3 ? 2 : (e < 0.75 ? 3 : 4), i;
      for (i = 0; i < n; i++) {
        var hw = R * (1.02 - i * 0.2) * (dead ? 0.8 : 1), yb = -ht * 0.42 - i * R * 0.6, hg = R * 1.0, col = cl[[2, 0, 1, 1][i]];
        P('M' + (-hw).toFixed(1) + ' ' + yb.toFixed(1) + 'L0 ' + (yb - hg).toFixed(1) + 'L' + hw.toFixed(1) + ' ' + yb.toFixed(1) + 'Z', { fill: col, stroke: col, 'stroke-width': 3, 'stroke-linejoin': 'round' });
        if (!dead) P('M' + (-hw * 0.5).toFixed(1) + ' ' + (yb - 1).toFixed(1) + 'L' + (-hw * 0.05).toFixed(1) + ' ' + (yb - hg * 0.8).toFixed(1), { stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: 0.16, fill: 'none' });
      }
    } else if (sp === 2) {                                    // 櫻：分岔的枝、雲朵一樣的花
      if (!dead) { branch(-R * 0.55, cy + R * 0.1, tw * 0.42); branch(R * 0.55, cy + R * 0.05, tw * 0.42); }
      blobs([[-0.7, 0.05, 0.5, 2], [0.72, 0, 0.5, 2], [0, -0.32, 0.64, 0], [-0.38, -0.55, 0.42, 1, 1], [0.42, -0.5, 0.42, 1, 1], [0, 0.14, 0.5, 0, 1], [-0.3, -0.1, 0.4, 1, 1]]);
      if (!dead) for (i = 0; i < 9; i++) C((rr() - 0.5) * R * 1.9, cy + (rr() - 0.6) * R * 1.2, 0.9 + ee * 0.9, i % 3 ? '#FFFFFF' : '#F0719E', 0.85);
      if (!dead && e > 0.4) for (i = 0; i < 3; i++) E((rr() - 0.5) * R * 2.2, -rr() * ht * 0.7, 1.6, 0.9, '#FFC2D6', Math.round(rr() * 180));
    } else if (sp === 3) {                                    // 楓：暖色大樹冠＋邊緣的菱形葉
      blobs([[0, 0.26, 0.56, 2], [-0.66, 0.12, 0.5, 2], [0.66, 0.1, 0.52, 2], [-0.05, -0.08, 0.62, 0], [-0.36, -0.58, 0.46, 0, 1], [0.38, -0.56, 0.45, 1, 1], [0, -0.3, 0.5, 1, 1]]);
      if (!dead) for (i = 0; i < 8; i++) { var a = i / 8 * 6.283 + rr(), lx = Math.cos(a) * R * 1.02, ly = cy + Math.sin(a) * R * 0.86, q = 2 + ee * 1.6; P('M' + lx.toFixed(1) + ' ' + (ly - q).toFixed(1) + 'l' + q.toFixed(1) + ' ' + q.toFixed(1) + 'l' + (-q).toFixed(1) + ' ' + q.toFixed(1) + 'l' + (-q).toFixed(1) + ' ' + (-q).toFixed(1) + 'z', { fill: cl[i % 2 ? 2 : 1] }); }
    } else if (sp === 4) {                                    // 銀杏：瘦高的金色樹冠
      var m = dead ? 0.6 : 1;
      E(0, cy + R * 0.2, R * 0.74 * m, R * 0.86 * m, cl[2]); if (!dead) { E(-R * 0.14, cy - R * 0.22, R * 0.6, R * 0.72, cl[0]); E(R * 0.1, cy - R * 0.55, R * 0.42, R * 0.5, cl[1]); }
      if (!dead) for (i = 0; i < 6; i++) { var fx = (rr() - 0.5) * R * 1.1, fy = cy + (rr() - 0.5) * R * 1.3; P('M' + fx.toFixed(1) + ' ' + fy.toFixed(1) + 'l-2 -3.2a3 3 0 0 1 4 0z', { fill: '#FFF2B0', opacity: 0.8 }); }
    } else {                                                  // 橡：圓滾滾的樹冠
      blobs([[0, 0.28, 0.56, 2], [-0.62, 0.12, 0.5, 2], [0.62, 0.1, 0.52, 2], [-0.05, -0.06, 0.62, 0], [-0.34, -0.6, 0.46, 0, 1], [0.36, -0.58, 0.45, 1, 1], [-0.02, -0.34, 0.48, 1, 1]]);
      if (!dead && e > 0.5) for (i = 0; i < 3; i++) C((rr() - 0.5) * R * 1.3, cy + rr() * R * 0.5, 1.3, '#C98A4B');
    }
    if (!dead && sp !== 1) C(-R * 0.3, cy - R * 0.45, R * 0.2, '#FFFFFF', 0.22);
    if (dead) G.setAttribute('transform', 'rotate(5)');
    return G;
  }
  /** 等角小森林：一格一棵 */
  function forestSvg(trees) {
    var n = trees.length, N = n <= 9 ? 3 : n <= 16 ? 4 : n <= 25 ? 5 : n <= 36 ? 6 : 7, show = trees.slice(-N * N), tw = 20, th = 10, W2 = N * tw / 2, i, j;
    var svg = s('svg', { viewBox: (-W2 - 2) + ' -24 ' + (N * tw + 4) + ' ' + (N * th + 24 + 9), preserveAspectRatio: 'xMidYMid meet', class: 'xl-ff-map' });
    svg.appendChild(s('path', { d: 'M' + (-W2) + ' ' + (N * th / 2) + 'L0 ' + (N * th) + 'v7L' + (-W2) + ' ' + (N * th / 2 + 7) + 'z', fill: '#9A6E4C' }));
    svg.appendChild(s('path', { d: 'M' + W2 + ' ' + (N * th / 2) + 'L0 ' + (N * th) + 'v7L' + W2 + ' ' + (N * th / 2 + 7) + 'z', fill: '#77523A' }));
    var cells = [], r = X.rnd(977 + N);
    for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
      var cx = (i - j) * tw / 2, cy = (i + j) * th / 2;
      svg.appendChild(s('path', { d: 'M' + cx + ' ' + cy + 'l10 5l-10 5l-10 -5z', fill: (i + j) % 2 ? '#8FD47C' : '#7FC86E', stroke: '#6FB960', 'stroke-width': 0.3 }));
      cells.push([i, j]);
    }
    for (i = cells.length - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); var t = cells[i]; cells[i] = cells[j]; cells[j] = t; }
    cells.slice(show.length).forEach(function (c) {                 // 空地：小花與草
      var x = (c[0] - c[1]) * tw / 2, y = (c[0] + c[1]) * th / 2 + 5, q = r();
      if (q < 0.3) { svg.appendChild(s('path', { d: 'M' + (x - 2) + ' ' + y + 'l.8 -2.6M' + x + ' ' + (y + 0.6) + 'v-3.4M' + (x + 2) + ' ' + y + 'l-.8 -2.6', stroke: '#4E9F4B', 'stroke-width': 0.7, 'stroke-linecap': 'round', fill: 'none' })); }
      else if (q < 0.5) { svg.appendChild(s('circle', { cx: x + 1.5, cy: y - 0.5, r: 1, fill: q < 0.4 ? '#FFE27A' : '#FFB3CC' })); svg.appendChild(s('circle', { cx: x - 2.5, cy: y + 0.8, r: 0.8, fill: '#FFFFFF' })); }
    });
    show.map(function (tr, q) { return { c: cells[q], t: tr, q: q }; }).sort(function (a, b) { return (a.c[0] + a.c[1]) - (b.c[0] + b.c[1]); }).forEach(function (o) {
      var x = (o.c[0] - o.c[1]) * tw / 2, y = (o.c[0] + o.c[1]) * th / 2 + 5.6, dead = !!o.t[3], sc = dead ? 0.15 : 0.15 + clamp(+o.t[1] || 25, 15, 60) / 60 * 0.085;
      var g = s('g', { transform: 'translate(' + x + ' ' + y + ') scale(' + sc.toFixed(3) + ')' }, treeG(o.t[0] | 0, 1, dead, o.q * 13 + (o.t[1] | 0)));
      svg.appendChild(g);
    });
    return svg;
  }
  CSS.push(
    '.xl-ff{position:absolute;inset:0;display:flex;flex-direction:column;padding:11px 12px;gap:6px}',
    '.xl-ff.rowm{flex-direction:row;align-items:center;gap:10px}',
    '.xl-ff-top{display:flex;align-items:center;gap:12px;flex:none}.xl-ff-top.col{flex-direction:column;gap:6px}',
    '.xl-ff-stage{position:relative;flex:none;border-radius:50%}.xl-ff-stage>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}',
    '.xl-ff-stage .tr{fill:none;stroke:color-mix(in srgb,var(--ink) 14%,transparent);stroke-width:3}',
    '.xl-ff-stage .pg{fill:none;stroke:var(--c);stroke-width:3;stroke-linecap:round;transition:stroke-dashoffset 1s linear}',
    '.xl-ff-sway{transform-origin:50px 78px;animation:xl-ff-sway 5s ease-in-out infinite alternate}',
    '@keyframes xl-ff-sway{from{transform:rotate(-1.6deg)}to{transform:rotate(1.6deg)}}',
    '.xl-paused .xl-ff-sway{animation-play-state:paused}',
    '.xl-ff-ctl{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;align-items:flex-start}.xl-ff-top.col .xl-ff-ctl{align-items:center;flex:none;width:100%}',
    '.xl-ff-ctl.mini{flex-direction:row;align-items:center;justify-content:center;gap:8px}',
    '.xl-ff-time{font-weight:800;line-height:1;letter-spacing:.01em;display:flex;align-items:center;gap:5px}',
    '.xl-ff-time svg{opacity:.5}',
    '.xl-ff-st{font-size:.82em;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
    '.xl-ff-chips{display:flex;gap:4px}.xl-ff-chips button{width:30px;height:24px;border-radius:9px;font-size:11.5px;font-weight:800;background:color-mix(in srgb,var(--ink) 9%,transparent);color:var(--ink2)}',
    '.xl-ff-chips button[aria-pressed="true"]{background:var(--c);color:var(--xl-on)}',
    '.xl-ff-go{align-self:stretch}.xl-ff-top.col .xl-ff-go{align-self:center;min-width:120px}',
    '.xl-ff-mapb{flex:1;min-width:0;min-height:0;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center}',
    '.xl-ff.rowm .xl-ff-mapb{flex:none;align-self:stretch}',
    '.xl-ff-map{flex:1;min-height:0;width:100%;display:block;filter:drop-shadow(0 6px 6px rgba(0,0,0,.25))}',
    '.xl-ff-tip{font-size:.76em;color:var(--ink2);text-align:center;flex:none;white-space:nowrap}'
  );
  X.reg('focusforest', {
    name: '專注森林', cat: 'life', size: 'L', mat: 'liquid', desc: '專注一段時間種下一棵樹，中途放棄樹會枯掉',
    cfg: { mins: '25', sp: 'auto', run: 0, t0: 0, dur: 25, cur: 0, total: 0, trees: [] },
    fields: [['mins', 'choice', '專注時間', 'xl_mins'], ['sp', 'choice', '樹種', 'xl_tree']],
    opts: { xl_mins: [['15', '15 分鐘'], ['25', '25 分鐘'], ['45', '45 分鐘'], ['60', '60 分鐘']], xl_tree: [['auto', '輪流種']].concat(TREES.map(function (t) { return [t.k, t.n]; })) },
    mount: function (el, ctx) {
      var S = { ctx: ctx, kk: '', step: '', fk: '', deadTill: 0, doneTill: 0 }, T = bag(), R = {};
      var DEMO = [[0, 25, '', 0], [1, 45, '', 0], [2, 25, '', 0], [3, 60, '', 0], [4, 25, '', 0], [0, 15, '', 0], [2, 45, '', 0], [1, 0, '', 1], [3, 25, '', 0], [4, 45, '', 0]];
      function cfg() { return S.ctx.cfg; }
      function trees() { var a = Array.isArray(cfg().trees) ? cfg().trees.filter(Array.isArray) : []; return !a.length && S.ctx.mode === 'demo' ? DEMO : a; }
      function mins() { var m = +cfg().mins; return m === 15 || m === 45 || m === 60 ? m : 25; }
      function spIdx() { var k = cfg().sp, i; for (i = 0; i < TREES.length; i++) if (TREES[i].k === k) return i; return trees().length % TREES.length; }
      function running() { return !!cfg().run && cfg().t0 > 0; }
      function durMs() { return clamp(+cfg().dur || 25, 1, 180) * 60000; }
      function prog(now) { return running() ? clamp((now - cfg().t0) / durMs(), 0, 1) : 0; }
      function start() { S.deadTill = 0; S.ctx.set({ run: 1, t0: Date.now(), dur: mins(), cur: spIdx() }); }
      function plant(dead) {
        var c = cfg(), arr = (Array.isArray(c.trees) ? c.trees : []).concat([[c.cur | 0, dead ? 0 : (+c.dur || 25), X.dayKey(), dead ? 1 : 0]]).slice(-60), patch = { run: 0, t0: 0, trees: arr };
        if (!dead) patch.total = (+c.total || 0) + (+c.dur || 25);
        S.ctx.set(patch);
      }
      function giveup() { if (!running()) return; S.deadSp = cfg().cur | 0; S.deadG = Math.max(0.28, prog(Date.now())); S.deadTill = Date.now() + 6000; plant(true); }
      function finish() { var nm = TREES[cfg().cur | 0] ? TREES[cfg().cur | 0].n : '樹', m = +cfg().dur || 25; S.doneTill = Date.now() + 5000; plant(false); S.ctx.toast('專注 ' + m + ' 分鐘完成，種下一棵' + nm); }
      function cycleSp() { if (running()) return; var q = ['auto'].concat(TREES.map(function (t) { return t.k; })), i = q.indexOf(cfg().sp); S.deadTill = 0; S.ctx.set({ sp: q[(i + 1) % q.length] }); }
      function cycleMin() { if (running()) return; var q = [15, 25, 45, 60]; S.ctx.set({ mins: String(q[(q.indexOf(mins()) + 1) % 4]) }); }
      function build() {
        var c = S.ctx, w = c.w, hh = c.h, wide = w >= 290, tall = hh >= 290, mode = wide && tall ? 'l' : wide ? 'm' : tall ? 't' : 's';
        var rs = mode === 'l' ? 118 : mode === 'm' ? clamp(hh - 24, 60, 108) : mode === 't' ? clamp(w - 44, 70, 124) : clamp(Math.min(w - 30, hh - 60), 48, 120);
        X.clear(el); R = {}; S.step = ''; S.fk = ''; S.mode = mode;
        var cid = gid(), sid = gid();
        R.scene = s('g', { 'clip-path': 'url(#' + cid + ')' });
        R.pg = s('circle', { class: 'pg', cx: 50, cy: 50, r: 48.4, 'stroke-dasharray': '304.1', 'stroke-dashoffset': '304.1', transform: 'rotate(-90 50 50)' });
        R.svg = s('svg', { viewBox: '0 0 100 100' }, s('defs', s('clipPath', { id: cid }, s('circle', { cx: 50, cy: 50, r: 45.2 })),
          s('linearGradient', { id: sid, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': '#8FD0FF' }), s('stop', { offset: 1, 'stop-color': '#E6F7FF' }))),
          R.scene, s('circle', { class: 'tr', cx: 50, cy: 50, r: 48.4 }), R.pg);
        R.sid = sid;
        R.stage = h('button.xl-ff-stage', { 'aria-label': '換樹種', style: { width: rs + 'px', height: rs + 'px' }, onClick: cycleSp }, R.svg);
        R.timeTx = h('span.csx-num');
        R.time = h('button.xl-ff-time', { 'aria-label': '換專注時間', style: { fontSize: (mode === 'l' ? 36 : mode === 's' ? clamp(w * 0.14, 17, 26) : 30) + 'px' }, onClick: cycleMin }, R.timeTx);
        R.st = h('div.xl-ff-st');
        var full = mode !== 's';
        R.go = full ? lbBtn('xl-btn.pri.xl-ff-go', icon(I.play, 13, 2.2), '開始專注', { onClick: start }) : h('button.csx-ib.pri', { 'aria-label': '開始專注', onClick: start }, icon(I.play, 14, 2.2));
        R.quit = full ? lbBtn('xl-btn.xl-ff-go', icon(I.stop, 12, 2.2), '放棄') : h('button.csx-ib', { 'aria-label': '放棄' }, icon(I.stop, 13, 2.2));
        arm(R.quit, T, giveup, '再按一次，樹會枯掉', function () { if (!full) S.ctx.toast('再按一次放棄，樹會枯掉'); });
        if (mode === 'l' || mode === 't') {
          R.chips = h('div.xl-ff-chips', [15, 25, 45, 60].map(function (m) { return h('button.csx-num', { 'data-m': m, 'aria-label': m + ' 分鐘', onClick: function () { if (!running()) S.ctx.set({ mins: String(m) }); } }, String(m)); }));
        }
        R.ctl = h('div.xl-ff-ctl' + (full ? '' : '.mini'), R.time, full ? R.st : null, R.chips || null, R.go, R.quit);
        R.map = h('div.xl-ff-mapb'); R.tip = h('div.xl-ff-tip');
        if (mode === 'l') {
          R.stat = h('span.csx-sub');
          R.root = h('div.xl-ff', h('div.csx-hd', icon(I.tree, 15), h('b', '專注森林'), R.stat), h('div.xl-ff-top', R.stage, R.ctl), R.map);
        } else if (mode === 'm') {
          R.map.style.width = '104px';
          R.root = h('div.xl-ff.rowm', R.stage, R.ctl, R.map);
        } else if (mode === 't') {
          R.root = h('div.xl-ff', h('div.xl-ff-top.col', R.stage, R.ctl), R.map);
        } else R.root = h('div.xl-ff', { style: 'justify-content:center' }, h('div.xl-ff-top.col', R.stage, R.ctl));
        el.appendChild(R.root);
      }
      function drawStage(now) {
        var run = running(), g, dead = false, sp, ghost = false;
        if (run) { g = prog(now); sp = cfg().cur | 0; } else if (S.deadTill > now) { g = S.deadG; sp = S.deadSp; dead = true; } else { g = 1; sp = spIdx(); ghost = true; }
        var step = (run ? 'r' : dead ? 'd' : 'g') + sp + ':' + Math.round(g * 90);
        if (step === S.step) return; S.step = step;
        X.clear(R.scene);
        R.scene.appendChild(s('rect', { x: 0, y: 0, width: 100, height: 100, fill: dead ? '#C9CED6' : 'url(#' + R.sid + ')' }));
        if (!dead) {
          R.scene.appendChild(s('circle', { cx: 74, cy: 24, r: 7, fill: '#FFE9A6' }));
          R.scene.appendChild(s('path', { d: 'M14 30a5 5 0 0 1 9.4-2.2A4.2 4.2 0 0 1 29 32H15.5A2 2 0 0 1 14 30z', fill: '#FFFFFF', opacity: 0.9 }));
          R.scene.appendChild(s('path', { d: 'M60 44a3.6 3.6 0 0 1 6.8-1.6A3 3 0 0 1 71 45.4H61A1.5 1.5 0 0 1 60 44z', fill: '#FFFFFF', opacity: 0.7 }));
        }
        R.scene.appendChild(s('ellipse', { cx: 30, cy: 100, rx: 52, ry: 24, fill: dead ? '#A9B59B' : '#95D884' }));
        R.scene.appendChild(s('ellipse', { cx: 62, cy: 104, rx: 60, ry: 27, fill: dead ? '#98A68B' : '#7CC76C' }));
        R.scene.appendChild(s('ellipse', { cx: 50, cy: 79.5, rx: 11, ry: 3, fill: '#8A5E3F', opacity: 0.75 }));
        var tg = s('g', { transform: 'translate(50 78) scale(0.6)', opacity: ghost ? 0.62 : 1 }, treeG(sp, g, dead, 3));
        R.scene.appendChild(s('g', { class: live(S.ctx) && !dead && !X.reduced() ? 'xl-ff-sway' : '' }, tg));
      }
      function paintLive(now) {
        var run = running(), left = run ? Math.max(0, cfg().t0 + durMs() - now) : mins() * 60000, sec = Math.ceil(left / 1000), sp = run ? cfg().cur | 0 : spIdx();
        R.timeTx.textContent = p2(Math.floor(sec / 60)) + ':' + p2(sec % 60);
        R.pg.setAttribute('stroke-dashoffset', (304.1 * (1 - prog(now))).toFixed(1));
        var dead = !run && S.deadTill > now, done = !run && S.doneTill > now;
        R.st.textContent = run ? '專注中 · ' + TREES[sp].n + '正在長大' : dead ? '樹枯掉了…下次再試' : done ? '種好了，休息一下吧' : TREES[sp].n + (cfg().sp === 'auto' || !cfg().sp ? '（輪流種）' : '') + ' · 點樹換樹種';
        drawStage(now);
      }
      function paint() {
        var c = S.ctx, run = running(), tr = trees(), td = X.dayKey(), i;
        base(el, c);
        R.go.style.display = run ? 'none' : ''; R.quit.style.display = run ? '' : 'none';
        if (R.chips) { R.chips.style.display = run ? 'none' : ''; for (i = 0; i < R.chips.children.length; i++) R.chips.children[i].setAttribute('aria-pressed', String(+R.chips.children[i].getAttribute('data-m') === mins())); }
        var ok = tr.filter(function (t) { return !t[3]; }), today = ok.filter(function (t) { return t[2] === td; }).length, total = Math.round(+c.cfg.total || 0) || ok.reduce(function (a, t) { return a + (+t[1] || 0); }, 0);
        if (R.stat) R.stat.textContent = '今日 ' + today + ' 棵 · 累計 ' + total + ' 分';
        var fk = JSON.stringify(tr);
        if (fk !== S.fk) {
          S.fk = fk; X.clear(R.map); R.map.appendChild(forestSvg(tr));
          R.tip.textContent = tr.length ? (S.mode === 'l' ? '森林裡有 ' + ok.length + ' 棵樹' + (tr.length > ok.length ? '，' + (tr.length - ok.length) + ' 棵枯了' : '') : '今日 ' + today + ' · 共 ' + ok.length + ' 棵') : '完成專注，種下第一棵樹';
          R.map.appendChild(R.tip);
        }
        paintLive(Date.now());
      }
      function render() { var c = S.ctx, kk = c.w + 'x' + c.h; if (kk !== S.kk) { S.kk = kk; build(); } paint(); }
      render();
      return {
        update: function (c) { S.ctx = c; render(); },
        tick: function (now) {
          if (running()) { if (now >= cfg().t0 + durMs()) finish(); else paintLive(now); }
          else if ((S.deadTill && now > S.deadTill) || (S.doneTill && now > S.doneTill)) { if (now > S.deadTill) S.deadTill = 0; if (now > S.doneTill) S.doneTill = 0; paintLive(now); }
        },
        pause: function (v) { el.classList.toggle('xl-paused', !!v); },
        destroy: function () { T.clear(); }
      };
    }
  });

  // ══════════ 4. 課程表 timetable ══════════
  var TTC = ['#8FB8FF', '#FF9EBB', '#7FE0C4', '#FFC46B', '#C4B5FD', '#FF9A8A', '#A6DE85', '#7FD6F6'];
  var TTD = '一二三四五六日';
  function ttPeriods(c) {
    var n = clamp((c.n | 0) || 8, 1, 12), m = /^(\d{1,2}):(\d{2})$/.exec(String(c.start || '')), t = m ? clamp(+m[1], 0, 23) * 60 + clamp(+m[2], 0, 59) : 490;
    var len = clamp(+c.len || 50, 20, 180), gap = clamp(+c.gap || 0, 0, 60), noon = clamp(+c.noon || 0, 0, 180), out = [], i;
    for (i = 0; i < n; i++) { if (i === 4) t += noon; out.push([t, t + len]); t += len + gap; }
    return out;
  }
  function ttFmt(m) { return p2(Math.floor(m / 60) % 24) + ':' + p2(m % 60); }
  function ttBlocks(c, d, P) {
    var cells = c.cells && typeof c.cells === 'object' ? c.cells : {}, out = [], prev = null, i, v;
    for (i = 0; i < P.length; i++) {
      v = cells[d + '_' + i];
      if (Array.isArray(v) && v[0]) {
        if (prev && prev.p1 === i - 1 && i !== 4 && prev.name === String(v[0]) && prev.place === String(v[1] || '')) { prev.p1 = i; prev.e = P[i][1]; }
        else { prev = { p0: i, p1: i, name: String(v[0]), place: String(v[1] || ''), col: clamp(v[2] | 0, 0, 7), s: P[i][0], e: P[i][1] }; out.push(prev); }
      } else prev = null;
    }
    return out;
  }
  CSS.push(
    '.xl-tt{position:absolute;inset:0;display:flex;flex-direction:column;padding:11px 12px;gap:7px}',
    '.xl-tt.row{flex-direction:row;gap:10px}',
    '.xl-tt-ban{position:relative;flex:none;display:flex;align-items:center;gap:9px;padding:7px 9px 7px 13px;border-radius:14px;background:color-mix(in srgb,var(--ink) 7%,transparent);min-width:0;overflow:hidden}',
    '.xl-tt-ban::before{content:"";position:absolute;left:5px;top:8px;bottom:8px;width:4px;border-radius:2px;background:var(--bc,var(--c))}',
    '.xl-tt.row .xl-tt-ban{flex-direction:column;align-items:flex-start;justify-content:center;width:132px;gap:3px;padding:9px 9px 9px 16px}',
    '.xl-tt-ban.stack{flex-direction:column;align-items:flex-start;gap:3px;padding:8px 9px 8px 16px}.xl-tt-ban.stack .xl-tt-bi{flex:none}',
    '.xl-tt-ban.solo{flex:1;flex-direction:column;align-items:flex-start;justify-content:center;gap:4px;padding:10px 10px 10px 17px}',
    '.xl-tt-bi{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.25;max-width:100%}',
    '.xl-tt-bi small{font-size:.74em;font-weight:800;letter-spacing:.1em;color:var(--ink2)}',
    '.xl-tt-bi b{font-size:1.16em;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.xl-tt-ban.solo .xl-tt-bi{flex:none}.xl-tt-ban.solo .xl-tt-bi b{font-size:1.4em;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
    '.xl-tt-bi span{font-size:.8em;color:var(--ink2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.xl-tt-cd{flex:none;display:flex;align-items:baseline;gap:3px;white-space:nowrap}.xl-tt-cd b{font-size:1.9em;font-weight:800;line-height:1;letter-spacing:-.01em}.xl-tt-cd span{font-size:.74em;color:var(--ink2)}',
    '.xl-tt-clr{width:24px;height:24px;opacity:.75}',
    '.xl-tt-grid{flex:1;min-height:0;display:grid;gap:2px;position:relative}',
    '.xl-tt-today{border-radius:9px;background:color-mix(in srgb,var(--c) 16%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 40%,transparent);margin:0 -1px;pointer-events:none}',
    '.xl-tt-dh{display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;color:var(--ink2);position:relative;z-index:1}',
    '.xl-tt-dh.on{color:var(--xl-on)}.xl-tt-dh.on::before{content:"";position:absolute;z-index:-1;width:17px;height:17px;border-radius:50%;background:var(--c)}',
    '.xl-tt-ph{display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;gap:1px;color:var(--ink2);min-height:0;overflow:hidden}.xl-tt-ph b{font-size:10px;font-weight:800}.xl-tt-ph span{font-size:7.5px;letter-spacing:-.02em;opacity:.85}',
    '.xl-tt-c{position:relative;z-index:1;min-width:0;min-height:0;overflow:hidden;border-radius:6px;display:flex;flex-direction:column;align-items:stretch;justify-content:center;padding:1px!important;color:#1B1630!important;text-align:center;line-height:1.12;box-shadow:inset 0 -2px 0 rgba(0,0,0,.1)}',
    '.xl-tt-c b{font-size:9.2px;letter-spacing:-.02em;font-weight:800;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--lc,2);word-break:break-all}',
    '.xl-tt-c span{font-size:7.5px;opacity:.68;white-space:nowrap;overflow:hidden;margin-top:1px}',
    '.xl-tt-e{position:relative;z-index:1;border-radius:6px;background:color-mix(in srgb,var(--ink) 4.5%,transparent)!important}',
    '.xl-tt-now{position:relative;z-index:2;pointer-events:none}.xl-tt-now i{position:absolute;left:-2px;right:-2px;height:2px;margin-top:-1px;border-radius:1px;background:#FF5A6E;box-shadow:0 0 0 1px rgba(255,255,255,.5)}.xl-tt-now i::before{content:"";position:absolute;left:-2px;top:-2px;width:6px;height:6px;border-radius:50%;background:#FF5A6E}',
    '.xl-tt-side{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;gap:4px}',
    '.xl-tt-dn{display:flex;align-items:center;gap:4px;flex:none;font-size:.84em;font-weight:800}.xl-tt-dn b{flex:1;text-align:center;white-space:nowrap}.xl-tt-dn button{width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.7}',
    '.xl-tt-ls{flex:1;min-height:0;display:flex;flex-direction:column;gap:3px}',
    '.xl-tt-r{flex:none;display:flex;align-items:center;gap:6px;height:26px;padding:0 8px 0 6px!important;border-radius:9px;text-align:left;background:color-mix(in srgb,var(--ink) 6%,transparent)!important;min-width:0}',
    '.xl-tt-r time{flex:none;font-size:10px;color:var(--ink2);width:30px}.xl-tt-r i{flex:none;width:4px;height:14px;border-radius:2px}',
    '.xl-tt-r b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.92em}.xl-tt-r span{flex:none;max-width:40%;font-size:10px;color:var(--ink2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.xl-tt-r.free{background:none!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 9%,transparent);opacity:.6}.xl-tt-r.free b{font-weight:500;font-size:.82em}',
    '.xl-tt-r.cur{box-shadow:inset 0 0 0 1.5px var(--c)}',
    '.xl-tt-form{display:flex;gap:6px;flex-wrap:wrap}.xl-tt-form .csx-in{flex:1 1 110px}',
    '.xl-tt-step{display:flex;align-items:center;gap:4px;font-size:.84em;white-space:nowrap}.xl-tt-step button{width:22px;height:22px;border-radius:50%;background:color-mix(in srgb,var(--ink) 10%,transparent)!important;display:flex;align-items:center;justify-content:center;font-weight:800}',
    '.xl-sheet.sm .xl-dot{width:15px;height:15px}.xl-sheet.sm .xl-dots{gap:4px}'
  );
  X.reg('timetable', {
    name: '課程表', cat: 'life', size: 'L', mat: 'liquid', desc: '整週課表，告訴你現在這堂、下一堂還有幾分鐘',
    cfg: {
      n: 8, start: '08:10', len: 50, gap: 10, noon: 60, wkend: true,
      cells: {
        '0_0': ['微積分', '理工 201', 0], '0_1': ['微積分', '理工 201', 0], '0_2': ['英文', '語言 305', 1], '0_4': ['程式設計', '電算 B1', 2], '0_5': ['程式設計', '電算 B1', 2],
        '1_1': ['普通物理', '理工 110', 3], '1_2': ['普通物理', '理工 110', 3], '1_5': ['體育', '體育館', 6],
        '2_0': ['微積分', '理工 201', 0], '2_2': ['線性代數', '理工 203', 5], '2_3': ['線性代數', '理工 203', 5], '2_6': ['電影欣賞', '綜合 101', 4],
        '3_2': ['英文', '語言 305', 1], '3_4': ['物理實驗', '實驗 2F', 3], '3_5': ['物理實驗', '實驗 2F', 3], '3_6': ['物理實驗', '實驗 2F', 3],
        '4_1': ['程式設計', '電算 B1', 2], '4_2': ['程式設計', '電算 B1', 2], '4_3': ['國文', '人文 204', 7], '4_6': ['吉他社', '活動中心', 4],
        '5_1': ['咖啡店打工', '巷口', 6], '5_2': ['咖啡店打工', '巷口', 6], '5_3': ['咖啡店打工', '巷口', 6]
      }
    },
    fields: [['n', 'num', '一天幾節', [4, 12]], ['start', 'text', '第一節開始（時:分）'], ['len', 'num', '一節幾分鐘', [20, 180]], ['gap', 'num', '下課幾分鐘', [0, 60]], ['noon', 'num', '午休幾分鐘（第 4 節後）', [0, 180]], ['wkend', 'bool', '顯示週六、週日']],
    mount: function (el, ctx) {
      var S = { ctx: ctx, kk: '', form: null, dv: -1, min: -1 }, T = bag(), R = {};
      function cfg() { return S.ctx.cfg; }
      function today() { return (new Date().getDay() + 6) % 7; }
      function cells() { var c = cfg().cells; return c && typeof c === 'object' && !Array.isArray(c) ? c : {}; }
      function status() {
        var now = new Date(), d = today(), m = now.getHours() * 60 + now.getMinutes(), c = cfg(), P = ttPeriods(c), bl = ttBlocks(c, d, P), i, k;
        for (i = 0; i < bl.length; i++) if (m >= bl[i].s && m < bl[i].e) return { kind: 'now', b: bl[i], left: bl[i].e - m };
        for (i = 0; i < bl.length; i++) if (bl[i].s > m) return { kind: 'next', b: bl[i], left: bl[i].s - m, rest: bl.length - i };
        for (k = 1; k <= 7; k++) { var dd = (d + k) % 7, b2 = ttBlocks(c, dd, P); if (b2.length) return { kind: 'later', b: b2[0], day: dd, k: k }; }
        return { kind: 'none' };
      }
      function openForm(d, p) {
        var c = cfg(), P = ttPeriods(c), bl = ttBlocks(c, d, P), b = bl.filter(function (x) { return p >= x.p0 && p <= x.p1; })[0];
        S.form = b ? { d: d, p: b.p0, p1: b.p1, span: b.p1 - b.p0 + 1, name: b.name, place: b.place, col: b.col, had: true } : { d: d, p: p, p1: p, span: 1, name: '', place: '', col: (d * 3 + p) % 8, had: false };
        showForm();
      }
      function showForm() {
        var f = S.form, c = cfg(), P = ttPeriods(c); if (!f || !P[f.p]) { S.form = null; return; }
        var nm = h('input.csx-in', { type: 'text', maxLength: 12, placeholder: '課名', value: f.name, 'aria-label': '課名', onInput: function () { f.name = nm.value; }, onKeydown: function (e) { if (isEnter(e)) save(); } });
        var pl = h('input.csx-in', { type: 'text', maxLength: 12, placeholder: '地點', value: f.place, 'aria-label': '地點', onInput: function () { f.place = pl.value; }, onKeydown: function (e) { if (isEnter(e)) save(); } });
        var dots = h('div.xl-dots', TTC.map(function (col, i) { return h('button.xl-dot', { style: { background: col }, 'aria-label': '顏色 ' + (i + 1), 'aria-pressed': String(i === f.col), onClick: function () { f.col = i; Array.prototype.forEach.call(dots.children, function (x, j) { x.setAttribute('aria-pressed', String(j === i)); }); } }); }));
        var spTx = h('b.csx-num', String(f.span));
        function stepBy(v) { f.span = clamp(f.span + v, 1, Math.min(4, P.length - f.p)); spTx.textContent = String(f.span); }
        var step = h('div.xl-tt-step', h('button', { 'aria-label': '少一節', onClick: function () { stepBy(-1); } }, '−'), spTx, h('span', '節'), h('button', { 'aria-label': '多一節', onClick: function () { stepBy(1); } }, '+'));
        function wipe(o) { for (var i = f.p; i <= f.p1; i++) delete o[f.d + '_' + i]; }
        function save() {
          var o = Object.assign({}, cells()), name = nm.value.trim().slice(0, 12), i;
          if (f.had) wipe(o);
          if (name) for (i = f.p; i < f.p + f.span && i < P.length; i++) o[f.d + '_' + i] = [name, pl.value.trim().slice(0, 12), f.col];
          S.form = null; R.sheet = null; sh.close(); S.ctx.set({ cells: o });
        }
        var del = f.had ? h('button.csx-ib.xl-btn.warn', { 'aria-label': '刪除這堂', style: 'width:30px;padding:0', onClick: function () { var o = Object.assign({}, cells()); wipe(o); S.form = null; R.sheet = null; sh.close(); S.ctx.set({ cells: o }); } }, icon(I.trash, 14)) : null;
        var sh = sheet(el, '週' + TTD[f.d] + ' 第 ' + (f.p + 1) + ' 節 · ' + ttFmt(P[f.p][0]), [h('div.xl-tt-form', nm, pl), dots, h('div.xl-row', step, h('i', { style: 'flex:1' }), del, h('button.xl-btn.pri', { onClick: save }, '儲存'))], function () { S.form = null; R.sheet = null; });
        if (S.ctx.w < 240) sh.el.classList.add('sm');
        R.sheet = sh;
        if (!f.had && S.ctx.w >= 240) T.t(function () { try { nm.focus(); } catch (_) {} }, 60);
      }
      function clearAll() { S.ctx.set({ cells: {} }); S.ctx.toast('課表清空了'); }
      function build() {
        var c = S.ctx, w = c.w, hh = c.h, mode = w >= 300 && hh >= 290 ? 'grid' : (w >= 300 ? 'row' : (hh >= 260 ? 'col' : 'solo'));
        X.clear(el); R = {}; S.mode = mode; S.gk = ''; S.lk = '';
        R.bSm = h('small'); R.bNm = h('b'); R.bSub = h('span'); R.cdN = h('b.csx-num'); R.cdU = h('span');
        R.cd = h('div.xl-tt-cd', R.cdN, R.cdU);
        R.ban = h('div.xl-tt-ban' + (mode === 'solo' ? '.solo' : mode === 'col' ? '.stack' : ''), h('div.xl-tt-bi', R.bSm, R.bNm, R.bSub), R.cd);
        if (mode === 'grid') {
          R.clr = h('button.csx-ib.xl-tt-clr', { 'aria-label': '清空課表' }, icon(I.trash, 13));
          arm(R.clr, T, clearAll, '', function () { S.ctx.toast('再按一次，清空整份課表'); });
          R.ban.appendChild(R.clr);
          R.grid = h('div.xl-tt-grid');
          R.root = h('div.xl-tt', R.ban, R.grid);
        } else if (mode === 'solo') {
          R.root = h('div.xl-tt', R.ban);
        } else {
          R.dn = h('b'); R.list = h('div.xl-tt-ls.csx-scroll');
          var nav = h('div.xl-tt-dn', h('button', { 'aria-label': '前一天', onClick: function () { S.dv = ((S.dv < 0 ? today() : S.dv) + 6) % 7; paint(); } }, icon(I.left, 13, 2.4)), R.dn, h('button', { 'aria-label': '後一天', onClick: function () { S.dv = ((S.dv < 0 ? today() : S.dv) + 1) % 7; paint(); } }, icon(I.right, 13, 2.4)));
          R.root = h('div.xl-tt' + (mode === 'row' ? '.row' : ''), R.ban, h('div.xl-tt-side', nav, R.list));
        }
        el.appendChild(R.root);
      }
      function paintBan() {
        var st = status(), b = st.b;
        R.ban.style.setProperty('--bc', b ? TTC[b.col] : 'var(--c)');
        if (st.kind === 'none') { R.bSm.textContent = '課表'; R.bNm.textContent = '這週沒有課'; R.bSub.textContent = '點格子排進第一堂'; R.cd.style.display = 'none'; return; }
        R.cd.style.display = '';
        R.bSm.textContent = st.kind === 'now' ? '現在這堂' : st.kind === 'next' ? '下一堂' : (st.k === 1 ? '明天' : '週' + TTD[st.day]) + '第一堂';
        R.bNm.textContent = b.name;
        R.bSub.textContent = (b.place ? b.place + ' · ' : '') + ttFmt(b.s) + '–' + ttFmt(b.e);
        if (st.kind === 'later') { R.cdN.textContent = ttFmt(b.s); R.cdU.textContent = '上課'; }
        else if (st.left > 99) { R.cdN.textContent = ttFmt(st.kind === 'now' ? b.e : b.s); R.cdU.textContent = st.kind === 'now' ? '下課' : '上課'; }
        else { R.cdN.textContent = String(st.left); R.cdU.textContent = st.kind === 'now' ? '分後下課' : '分後上課'; }
      }
      function paintGrid() {
        var c = cfg(), P = ttPeriods(c), D = c.wkend ? 7 : 5, td = today(), noonRow = P.length > 4 && +c.noon > 0, gk = JSON.stringify([c.n, c.start, c.len, c.gap, c.noon, c.wkend, c.cells, td]), d, i;
        function row(i2) { return 2 + i2 + (noonRow && i2 >= 4 ? 1 : 0); }
        if (gk !== S.gk) {
          S.gk = gk; X.clear(R.grid);
          R.grid.style.gridTemplateColumns = '25px repeat(' + D + ',minmax(0,1fr))';
          R.grid.style.gridTemplateRows = '18px ' + P.map(function (_, i2) { return (noonRow && i2 === 4 ? '3px ' : '') + 'minmax(0,1fr)'; }).join(' ');
          if (td < D) R.grid.appendChild(h('div.xl-tt-today', { style: { gridColumn: String(td + 2), gridRow: '1 / -1' } }));
          for (d = 0; d < D; d++) R.grid.appendChild(h('div.xl-tt-dh' + (d === td ? '.on' : ''), { style: { gridColumn: String(d + 2), gridRow: '1' } }, TTD[d]));
          for (i = 0; i < P.length; i++) R.grid.appendChild(h('div.xl-tt-ph', { style: { gridColumn: '1', gridRow: String(row(i)) } }, h('b', String(i + 1)), h('span.csx-num', ttFmt(P[i][0]))));
          for (d = 0; d < D; d++) (function (d2) {
            var cov = {};
            ttBlocks(c, d2, P).forEach(function (b) {
              for (var q = b.p0; q <= b.p1; q++) cov[q] = 1;
              var span = b.p1 - b.p0 + 1;
              R.grid.appendChild(h('button.xl-tt-c', { 'aria-label': '週' + TTD[d2] + ' ' + b.name, style: { gridColumn: String(d2 + 2), gridRow: row(b.p0) + ' / ' + (row(b.p1) + 1), background: TTC[b.col], '--lc': String(span > 1 ? 3 : 2) }, onClick: function () { openForm(d2, b.p0); } }, h('b', b.name), span > 1 && b.place ? h('span', b.place) : null));
            });
            for (var q2 = 0; q2 < P.length; q2++) if (!cov[q2]) (function (p) { R.grid.appendChild(h('button.xl-tt-e', { 'aria-label': '週' + TTD[d2] + '第 ' + (p + 1) + ' 節，新增', style: { gridColumn: String(d2 + 2), gridRow: String(row(p)) }, onClick: function () { openForm(d2, p); } })); })(q2);
          })(d);
          R.now = h('div.xl-tt-now', h('i')); R.grid.appendChild(R.now);
        }
        var nw = new Date(), m = nw.getHours() * 60 + nw.getMinutes(), hit = -1;
        for (i = 0; i < P.length; i++) if (m >= P[i][0] && m <= P[i][1]) { hit = i; break; }
        if (hit < 0 || td >= D) R.now.style.display = 'none';
        else { R.now.style.display = ''; R.now.style.gridColumn = String(td + 2); R.now.style.gridRow = String(row(hit)); R.now.firstChild.style.top = ((m - P[hit][0]) / (P[hit][1] - P[hit][0]) * 100).toFixed(1) + '%'; }
      }
      function paintList() {
        var c = cfg(), P = ttPeriods(c), td = today(), d = S.dv < 0 ? td : S.dv, nw = new Date(), m = nw.getHours() * 60 + nw.getMinutes(), lk = JSON.stringify([c.n, c.start, c.len, c.gap, c.noon, c.cells, d, td, m]);
        R.dn.textContent = (d === td ? '今天 ' : '') + '週' + TTD[d];
        if (lk === S.lk) return; S.lk = lk;
        var bl = ttBlocks(c, d, P), cov = {}, rows = [];
        bl.forEach(function (b) { for (var q = b.p0; q <= b.p1; q++) cov[q] = b; });
        for (var i = 0; i < P.length; i++) {
          var b = cov[i];
          if (b) { if (b.p0 === i) rows.push(h('button.xl-tt-r' + (d === td && m >= b.s && m < b.e ? '.cur' : ''), { onClick: (function (p) { return function () { openForm(d, p); }; })(i) }, h('time.csx-num', ttFmt(b.s)), h('i', { style: { background: TTC[b.col] } }), h('b', b.name), b.place ? h('span', b.place) : null)); }
          else rows.push(h('button.xl-tt-r.free', { 'aria-label': '第 ' + (i + 1) + ' 節，新增', onClick: (function (p) { return function () { openForm(d, p); }; })(i) }, h('time.csx-num', ttFmt(P[i][0])), h('b', '第 ' + (i + 1) + ' 節 · 空堂')));
        }
        X.clear(R.list); rows.forEach(function (r) { R.list.appendChild(r); });
      }
      function paint() {
        base(el, S.ctx);
        paintBan();
        if (S.mode === 'grid') paintGrid(); else if (R.list) paintList();
      }
      function render() {
        var c = S.ctx, kk = c.w + 'x' + c.h;
        if (kk !== S.kk) { if (R.sheet) { R.sheet.close(); } S.kk = kk; build(); }
        paint();
      }
      render();
      return {
        update: function (c) { S.ctx = c; render(); },
        tick: function () { var m = new Date().getMinutes(); if (m !== S.min) { S.min = m; paint(); } },
        destroy: function () { T.clear(); }
      };
    }
  });

  // ══════════ 5. 電子便利貼 scribble ══════════
  // 筆跡：每一筆是一個字串＝筆色碼＋粗細碼＋每點 3 個字元（x、y 各 9 bit，0–511）
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', B64R = {};
  (function () { for (var i = 0; i < 64; i++) B64R[B64[i]] = i; })();
  function scEnc(pts) {
    var o = '', i, v;
    for (i = 0; i < pts.length; i++) { v = (clamp(Math.round(pts[i][0]), 0, 511) << 9) | clamp(Math.round(pts[i][1]), 0, 511); o += B64[(v >> 12) & 63] + B64[(v >> 6) & 63] + B64[v & 63]; }
    return o;
  }
  function scDec(str) {
    var out = [], i, a, b, c;
    for (i = 0; i + 2 < str.length; i += 3) { a = B64R[str[i]]; b = B64R[str[i + 1]]; c = B64R[str[i + 2]]; if (a == null || b == null || c == null) continue; var v = (a << 12) | (b << 6) | c; out.push([v >> 9, v & 511]); }
    return out;
  }
  /** Ramer–Douglas–Peucker 簡化 */
  function rdp(pts, eps) {
    if (pts.length < 3) return pts.slice();
    var keep = [], stack = [[0, pts.length - 1]], i; keep[0] = keep[pts.length - 1] = true;
    while (stack.length) {
      var seg = stack.pop(), a = pts[seg[0]], b = pts[seg[1]], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1, md = 0, mi = -1;
      for (i = seg[0] + 1; i < seg[1]; i++) { var d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / L; if (L === 1 && !dx && !dy) d = Math.sqrt(Math.pow(pts[i][0] - a[0], 2) + Math.pow(pts[i][1] - a[1], 2)); if (d > md) { md = d; mi = i; } }
      if (mi >= 0 && md > eps) { keep[mi] = true; stack.push([seg[0], mi]); stack.push([mi, seg[1]]); }
    }
    return pts.filter(function (_, j) { return keep[j]; });
  }
  var SC_PAPER = [['#FFF4B0', '#FFE27A', '#E3C458'], ['#FFDDE7', '#FFBDD2', '#EA9DB7'], ['#D9EEFF', '#B7DCFF', '#92C0EC'], ['#E0F5CC', '#C4EAA6', '#A2D083'], ['#ECE2FF', '#D8C7FF', '#BAA4EC']];
  var SC_PK = ['yellow', 'pink', 'blue', 'green', 'purple'];
  var SC_PEN = ['#2E2A36', '#E5484D', '#2F6FE0', '#2E9E6A', '#F08A24', '#8A56E8'];
  var SC_W = [1.7, 3.2, 6];
  var SC_STK = [
    ['星星', '<path d="M12 2.6l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17l-5.7 3.1 1.2-6.4L2.8 9.3l6.4-.8z" fill="#FFC83D" stroke="#E8A200" stroke-width="1" stroke-linejoin="round"/><path d="M9.2 9.2l1.6-3" stroke="#FFF3C4" stroke-width="1.2" stroke-linecap="round"/>'],
    ['愛心', '<path d="M12 20.5S3.5 15.4 3.5 9.2A4.6 4.6 0 0 1 12 6.9a4.6 4.6 0 0 1 8.5 2.3c0 6.2-8.5 11.3-8.5 11.3z" fill="#FF6B8B" stroke="#E04468" stroke-width="1" stroke-linejoin="round"/><path d="M7 8.2c.6-1 1.6-1.5 2.6-1.3" stroke="#FFD0DA" stroke-width="1.3" stroke-linecap="round" fill="none"/>'],
    ['小花', '<g fill="#FF9EC4" stroke="#F06FA4" stroke-width=".8"><circle cx="12" cy="6.3" r="3.7"/><circle cx="17.4" cy="10.2" r="3.7"/><circle cx="15.4" cy="16.6" r="3.7"/><circle cx="8.6" cy="16.6" r="3.7"/><circle cx="6.6" cy="10.2" r="3.7"/></g><circle cx="12" cy="12" r="3.1" fill="#FFD84A" stroke="#E9B200" stroke-width=".8"/>'],
    ['雲朵', '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9 5.6 5.6 0 0 1 10.8-1.2 4.8 4.8 0 0 1 .3 10.2z" fill="#FFFFFF" stroke="#9DBFE6" stroke-width="1.1" stroke-linejoin="round"/><path d="M8 15h4" stroke="#CFE2F7" stroke-width="1.2" stroke-linecap="round"/>'],
    ['貓掌', '<g fill="#F4A582" stroke="#D97F5B" stroke-width=".8"><ellipse cx="12" cy="15.6" rx="5" ry="4.2"/><ellipse cx="5.6" cy="10.6" rx="2.1" ry="2.7" transform="rotate(-18 5.6 10.6)"/><ellipse cx="9.6" cy="6.6" rx="2.1" ry="2.8"/><ellipse cx="14.4" cy="6.6" rx="2.1" ry="2.8"/><ellipse cx="18.4" cy="10.6" rx="2.1" ry="2.7" transform="rotate(18 18.4 10.6)"/></g>'],
    ['月亮', '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z" fill="#FFE08A" stroke="#E5B93C" stroke-width="1" stroke-linejoin="round"/><circle cx="9" cy="13" r="1" fill="#F2C95A"/><circle cx="12.5" cy="16.5" r=".8" fill="#F2C95A"/>'],
    ['太陽', '<g stroke="#F59A23" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4M5 5l1.7 1.7M17.3 17.3L19 19M5 19l1.7-1.7M17.3 6.7L19 5"/></g><circle cx="12" cy="12" r="5.2" fill="#FFC53D" stroke="#F59A23" stroke-width="1"/><path d="M10 13.2c.6.8 1.3 1.1 2 1.1s1.4-.3 2-1.1" stroke="#B8650E" stroke-width="1" fill="none" stroke-linecap="round"/>'],
    ['葉子', '<path d="M4.5 19.5c0-8.5 5.3-14 15-15-.5 9.2-5.6 15-15 15z" fill="#7BC97A" stroke="#4E9F4B" stroke-width="1" stroke-linejoin="round"/><path d="M4.5 19.5L15 9M9.5 14.5V10M12.5 11.5h4" stroke="#4E9F4B" stroke-width="1" stroke-linecap="round" fill="none"/>'],
    ['音符', '<path d="M9.5 17.5V5.5l9-2v11.5" stroke="#6A5AE0" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="6.9" cy="17.6" rx="2.9" ry="2.3" fill="#7C6CF0" stroke="#5A49CC" stroke-width=".8"/><ellipse cx="15.9" cy="15.2" rx="2.9" ry="2.3" fill="#7C6CF0" stroke="#5A49CC" stroke-width=".8"/>'],
    ['閃亮', '<path d="M11 2.5c.8 5.2 3.6 8 8.8 8.8-5.2.8-8 3.6-8.8 8.8-.8-5.2-3.6-8-8.8-8.8 5.2-.8 8-3.6 8.8-8.8z" fill="#8FD3FF" stroke="#4FA8E8" stroke-width="1" stroke-linejoin="round"/><path d="M19 15.5c.3 1.8 1.2 2.7 3 3-1.8.3-2.7 1.2-3 3-.3-1.8-1.2-2.7-3-3 1.8-.3 2.7-1.2 3-3z" fill="#C8ECFF" stroke="#4FA8E8" stroke-width=".7" stroke-linejoin="round"/>'],
    ['貓咪', '<path d="M4.3 4.2l4.2 3.3a8.2 8.2 0 0 1 7 0l4.2-3.3v8.6a7.7 7.7 0 0 1-15.4 0z" fill="#FFDDB0" stroke="#D99A52" stroke-width="1" stroke-linejoin="round"/><path d="M8.6 12.2v1.3M15.4 12.2v1.3" stroke="#5B3A1E" stroke-width="1.6" stroke-linecap="round"/><path d="M11 15.2h2l-1 1.1zM12 16.3c-.4.9-1.2 1.2-2 .9M12 16.3c.4.9 1.2 1.2 2 .9" stroke="#C4703E" stroke-width=".9" fill="#F28B82" stroke-linecap="round" stroke-linejoin="round"/>'],
    ['草莓', '<path d="M12 21.2c-4.6-1.9-7.6-6-7.6-9.6 0-2.6 2.1-4.2 4.4-3.4L12 9.3l3.2-1.1c2.3-.8 4.4.8 4.4 3.4 0 3.6-3 7.7-7.6 9.6z" fill="#FF5A6E" stroke="#D93A52" stroke-width="1" stroke-linejoin="round"/><path d="M12 9.3c-2-.2-3.6-1.4-4.4-3.3 1.6-.4 3 0 4.4 1.2 1.4-1.2 2.8-1.6 4.4-1.2-.8 1.9-2.4 3.1-4.4 3.3zM12 7.2V4" fill="#6CC277" stroke="#3F9A52" stroke-width=".9" stroke-linejoin="round" stroke-linecap="round"/><g fill="#FFE9A6"><circle cx="9" cy="13" r=".7"/><circle cx="12" cy="15.3" r=".7"/><circle cx="15" cy="13" r=".7"/><circle cx="10.4" cy="17.4" r=".7"/><circle cx="13.6" cy="17.4" r=".7"/></g>']
  ];
  function stkSvg(i, size) { return s('svg', { viewBox: '0 0 24 24', width: size, height: size, html: (SC_STK[i] || SC_STK[0])[1] }); }
  CSS.push(
    '.xl-sc{position:absolute;inset:0}',
    '.xl-sc-pw{position:absolute;left:8px;right:8px;top:12px;bottom:9px;transform:rotate(-1.4deg);filter:drop-shadow(0 9px 9px rgba(0,0,0,.34)) drop-shadow(0 1px 1px rgba(0,0,0,.2))}',
    '.xl-sc-paper{position:absolute;inset:0;border-radius:3px;background:linear-gradient(172deg,var(--p1),var(--p2) 78%);clip-path:polygon(0 0,100% 0,100% calc(100% - var(--fold)),calc(100% - var(--fold)) 100%,0 100%);overflow:hidden}',
    '.xl-sc-paper::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,.35),rgba(255,255,255,0) 22%);pointer-events:none}',
    '.xl-sc-paper::after{content:"";position:absolute;right:0;bottom:0;width:var(--fold);height:var(--fold);background:linear-gradient(135deg,var(--p3) 0 50%,transparent 50%);border-top-left-radius:5px;box-shadow:-2px -2px 5px rgba(0,0,0,.14);pointer-events:none;z-index:6}',
    '.xl-sc-cv{position:absolute;inset:0;z-index:2;cursor:crosshair}',
    '.xl-sc-ta{position:absolute;inset:0;z-index:1;width:100%;height:100%;resize:none;border:0;outline:0;background:none;color:#3A3340!important;font-family:"Hannotate TC","HanziPen TC","Kaiti TC","BiauKai","DFKai-SB",ui-rounded,inherit!important;line-height:1.4;overflow:hidden;pointer-events:none}',
    '.xl-sc-ta::placeholder{color:rgba(58,51,64,.38)}',
    '.xl-sc.type .xl-sc-ta{z-index:3;pointer-events:auto}.xl-sc.type .xl-sc-cv{pointer-events:none;cursor:default}',
    '.xl-sc-sl{position:absolute;inset:0;z-index:4;pointer-events:none}',
    '.xl-sc-st{position:absolute;pointer-events:auto;cursor:grab;filter:drop-shadow(0 1.5px 1.5px rgba(0,0,0,.22));animation:xl-pop .28s}',
    '.xl-sc-st svg{display:block;pointer-events:none}',
    '.xl-sc.placing .xl-sc-cv{cursor:copy}.xl-sc.placing .xl-sc-sl{display:none}',
    '.xl-sc-tape{position:absolute;left:50%;top:-9px;width:36%;max-width:110px;height:19px;margin-left:-18%;transform:rotate(-2.5deg);background:repeating-linear-gradient(135deg,rgba(255,255,255,.72) 0 5px,rgba(255,176,200,.72) 5px 10px);clip-path:polygon(0 0,3% 16%,0 33%,3% 50%,0 66%,3% 83%,0 100%,100% 100%,97% 83%,100% 66%,97% 50%,100% 33%,97% 16%,100% 0);z-index:7;pointer-events:none}',
    '.xl-sc-pin{position:absolute;left:50%;top:-11px;margin-left:-13px;width:26px;height:30px;z-index:7;pointer-events:none}',
    '.xl-sc-clip{position:absolute;left:11%;top:-13px;width:18px;height:40px;z-index:7;pointer-events:none}',
    '.xl-sc-hd{position:absolute;right:3px;bottom:3px;z-index:9;width:26px;height:26px;border-radius:50%;background:rgba(32,27,48,.82)!important;color:#fff!important;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px -2px rgba(0,0,0,.5)}',
    '.xl-sc-bar{position:absolute;left:4px;right:32px;bottom:3px;z-index:9;height:26px;display:flex;align-items:center;justify-content:space-between;gap:1px;padding:0 5px;border-radius:13px;background:rgba(32,27,48,.86);color:#fff;box-shadow:0 3px 8px -2px rgba(0,0,0,.5);animation:xl-in .18s}',
    '.xl-sc-bar button{flex:none;width:21px;height:21px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff}',
    '.xl-sc-bar button[aria-pressed="true"]{background:rgba(255,255,255,.24)}',
    '.xl-sc-bar .pc{width:15px;height:15px;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.55)}.xl-sc-bar .pc[aria-pressed="true"]{box-shadow:0 0 0 1.5px rgba(32,27,48,1),0 0 0 3px #fff}',
    '.xl-sc-bar .pw i{display:block;border-radius:50%;background:#fff}',
    '.xl-sc-bar .sep{flex:none;width:1px;height:13px;background:rgba(255,255,255,.2);margin:0 2px}',
    '.xl-sc-bar .xl-arm{background:#F0566E!important}',
    '.xl-sc-pick{position:absolute;left:4px;right:4px;bottom:33px;z-index:10;display:grid;grid-template-columns:repeat(6,1fr);gap:2px;padding:5px;border-radius:13px;background:rgba(32,27,48,.9);box-shadow:0 6px 14px -4px rgba(0,0,0,.55);animation:xl-in .18s}',
    '.xl-sc-pick button{display:flex;align-items:center;justify-content:center;aspect-ratio:1;border-radius:8px}.xl-sc-pick button[aria-pressed="true"]{background:rgba(255,255,255,.22)}',
    '.xl-sc-pick svg{width:78%;height:78%;max-width:30px;max-height:30px}'
  );
  X.reg('scribble', {
    name: '電子便利貼', cat: 'life', size: 'S', mat: 'none', desc: '可以手寫、打字、貼貼紙的便利貼',
    cfg: { paper: 'yellow', deco: 'tape', mode: 'draw', text: '今天也要\n好好吃飯', pen: 0, pw: 1, strokes: [], stickers: [[1, 400, 386, -10], [9, 432, 96, 8]] },
    fields: [['paper', 'choice', '紙張顏色', 'xl_paper'], ['deco', 'choice', '固定方式', 'xl_deco'], ['text', 'area', '打字內容']],
    opts: { xl_paper: [['yellow', '鵝黃'], ['pink', '櫻粉'], ['blue', '天藍'], ['green', '薄荷'], ['purple', '薰衣草']], xl_deco: [['tape', '紙膠帶'], ['pin', '圖釘'], ['clip', '迴紋針'], ['none', '不要']] },
    mount: function (el, ctx) {
      var S = { ctx: ctx, kk: '', tools: false, pick: false, place: -1, tap: { i: -1, t: 0 }, stroke: null }, T = bag(), R = {}, ANG = -1.4 * Math.PI / 180;
      function cfg() { return S.ctx.cfg; }
      function strokes() { return Array.isArray(cfg().strokes) ? cfg().strokes.filter(function (x) { return typeof x === 'string' && x.length >= 5; }) : []; }
      function stickers() { return Array.isArray(cfg().stickers) ? cfg().stickers.filter(function (x) { return Array.isArray(x) && x.length >= 3; }) : []; }
      function paperI() { return Math.max(0, SC_PK.indexOf(cfg().paper)); }
      function pen() { return clamp(cfg().pen | 0, 0, SC_PEN.length - 1); }
      function pwI() { return clamp(cfg().pw | 0, 0, 2); }
      function dim() { return { w: Math.max(20, S.ctx.w - 16), h: Math.max(20, S.ctx.h - 21) }; }
      function lw(i) { var d = dim(); return SC_W[i] * Math.max(0.7, Math.min(d.w, d.h) / 150); }
      /** 螢幕座標 → 紙上座標（紙是歪的，要轉回來） */
      function local(e) {
        var r = R.pw.getBoundingClientRect(), d = dim(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), co = Math.cos(ANG), si = Math.sin(ANG);
        return [dx * co + dy * si + d.w / 2, -dx * si + dy * co + d.h / 2];
      }
      function norm(p) { var d = dim(); return [clamp(p[0] / d.w * 511, 0, 511), clamp(p[1] / d.h * 511, 0, 511)]; }
      function drawStroke(g, str) {
        var d = dim(), pts = scDec(str.slice(2)).map(function (p) { return [p[0] / 511 * d.w, p[1] / 511 * d.h]; }), i;
        if (!pts.length) return;
        g.strokeStyle = g.fillStyle = SC_PEN[clamp(+str[0] || 0, 0, SC_PEN.length - 1)]; g.lineWidth = lw(clamp(+str[1] || 0, 0, 2));
        if (pts.length === 1) { g.beginPath(); g.arc(pts[0][0], pts[0][1], g.lineWidth * 0.6, 0, 6.2832); g.fill(); return; }
        g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
        for (i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
        g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]); g.stroke();
      }
      function redraw() {
        var d = dim(), g = R.g; g.clearRect(0, 0, d.w, d.h); g.lineCap = 'round'; g.lineJoin = 'round';
        strokes().forEach(function (st) { drawStroke(g, st); });
      }
      function placeSticker(e) {
        var p = norm(local(e)), arr = stickers().slice();
        if (arr.length >= 12) { S.ctx.toast('最多貼 12 張貼紙'); S.place = -1; paint(); return; }
        arr.push([S.place, Math.round(p[0]), Math.round(p[1]), Math.round((Math.random() - 0.5) * 30)]);
        S.place = -1; S.pick = false; S.ctx.set({ stickers: arr });
      }
      function build() {
        var d = dim(), fold = Math.round(clamp(Math.min(d.w, d.h) * 0.13, 12, 34));
        X.clear(el); R = {};
        R.cv = h('canvas.xl-sc-cv'); R.g = fitCanvas(R.cv, d.w, d.h);
        R.ta = h('textarea.xl-sc-ta', { maxLength: 240, placeholder: '寫點什麼…', 'aria-label': '便利貼內容', spellcheck: false, style: { fontSize: clamp(Math.min(d.w, d.h) * 0.108, 11, 30).toFixed(1) + 'px', padding: Math.round(d.h * 0.13) + 'px ' + Math.round(d.w * 0.1) + 'px ' + Math.round(d.h * 0.08) + 'px' },
          onBlur: function () { if (R.ta.value !== (cfg().text || '')) S.ctx.set({ text: R.ta.value.slice(0, 240) }); } });
        R.sl = h('div.xl-sc-sl');
        R.paper = h('div.xl-sc-paper', { style: { '--fold': fold + 'px' } }, R.ta, R.cv, R.sl);
        R.deco = h('div'); R.pw = h('div.xl-sc-pw', R.paper, R.deco);
        drag(R.cv, {
          start: function (e) {
            if (S.place >= 0) { placeSticker(e); return false; }
            if (strokes().length >= 60) { S.ctx.toast('筆畫滿了，先復原幾筆或清空'); return false; }
            var p = local(e), g = R.g; g.strokeStyle = g.fillStyle = SC_PEN[pen()]; g.lineWidth = lw(pwI()); g.lineCap = 'round'; g.lineJoin = 'round';
            g.beginPath(); g.arc(p[0], p[1], g.lineWidth * 0.5, 0, 6.2832); g.fill();
            return (S.stroke = { pts: [p] });
          },
          move: function (e, st) {
            var p = local(e), q = st.pts[st.pts.length - 1], g = R.g; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 1.6) return;
            g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(p[0], p[1]); g.stroke(); st.pts.push(p);
          },
          end: function (e, st) {
            S.stroke = null;
            var d2 = dim(), pts = rdp(st.pts, Math.max(0.5, Math.min(d2.w, d2.h) * 0.006)), k;
            if (pts.length > 48) { var out = [], stp = (pts.length - 1) / 47; for (k = 0; k < 48; k++) out.push(pts[Math.round(k * stp)]); pts = out; }
            S.ctx.set({ strokes: strokes().concat([String(pen()) + String(pwI()) + scEnc(pts.map(norm))]) });
          }
        });
        // 工具列
        function tb(cls, label, kid, fn) { return h('button' + (cls ? '.' + cls : ''), { 'aria-label': label, onClick: fn }, kid); }
        var big = S.ctx.w >= 300;
        R.bMode = tb('', '手寫／打字', null, function () { S.place = -1; S.pick = false; if (document.activeElement === R.ta) R.ta.blur(); S.ctx.set({ mode: cfg().mode === 'type' ? 'draw' : 'type' }); });
        R.pens = big ? SC_PEN.map(function (c, i) { return tb('pc', '筆色 ' + (i + 1), null, function () { S.ctx.set({ pen: i }); }); }) : [tb('pc', '換筆色', null, function () { S.ctx.set({ pen: (pen() + 1) % SC_PEN.length }); })];
        R.pens.forEach(function (b, i) { if (big) b.style.background = SC_PEN[i]; });
        R.bW = tb('pw', '筆的粗細', h('i'), function () { S.ctx.set({ pw: (pwI() + 1) % 3 }); });
        R.bUndo = tb('', '復原一筆', icon(I.undo, 13, 2.2), function () { var a = strokes(); if (a.length) S.ctx.set({ strokes: a.slice(0, -1) }); });
        R.bStk = tb('', '貼紙', icon(I.smile, 14, 2), function () { S.pick = !S.pick; S.place = -1; paint(); });
        R.bPaper = tb('pc', '換紙張顏色', null, function () { S.ctx.set({ paper: SC_PK[(paperI() + 1) % 5] }); });
        R.bClr = tb('', '清空', icon(I.trash, 13, 2), null);
        arm(R.bClr, T, function () { S.pick = false; S.place = -1; R.ta.value = ''; S.ctx.set({ strokes: [], stickers: [], text: '' }); }, '', function () { S.ctx.toast('再按一次，整張清空'); });
        R.bar = h('div.xl-sc-bar', R.bMode, h('i.sep'), R.pens, R.bW, R.bUndo, h('i.sep'), R.bStk, R.bPaper, R.bClr);
        R.pick = h('div.xl-sc-pick', SC_STK.map(function (sk, i) { return h('button', { 'aria-label': sk[0] + '貼紙', 'data-i': i, onClick: function () { S.place = S.place === i ? -1 : i; if (S.place >= 0) { S.pick = false; S.ctx.toast('點一下便利貼，把' + sk[0] + '貼上去'); } paint(); } }, stkSvg(i, 22)); }));
        R.hd = h('button.xl-sc-hd', { 'aria-label': '工具', onClick: function () { S.tools = !S.tools; if (!S.tools) { S.pick = false; S.place = -1; } paint(); } });
        R.root = h('div.xl-sc', R.pw, R.bar, R.pick, R.hd);
        el.appendChild(R.root);
      }
      function paintStickers() {
        var d = dim(), size = Math.round(clamp(Math.min(d.w, d.h) * 0.2, 22, 64)), arr = stickers();
        X.clear(R.sl);
        arr.forEach(function (st, i) {
          var n = h('div.xl-sc-st', { 'aria-label': (SC_STK[st[0]] || SC_STK[0])[0] + '貼紙', style: { left: (st[1] / 511 * 100).toFixed(2) + '%', top: (st[2] / 511 * 100).toFixed(2) + '%', width: size + 'px', height: size + 'px', margin: (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px', transform: 'rotate(' + (st[3] | 0) + 'deg)' } }, stkSvg(st[0] | 0, size));
          if (S.noPop) n.style.animation = 'none';
          drag(n, {
            start: function (e) { return { x: e.clientX, y: e.clientY, moved: false, p: null }; },
            move: function (e, o) {
              if (!o.moved && Math.abs(e.clientX - o.x) + Math.abs(e.clientY - o.y) < 5) return;
              o.moved = true; o.p = norm(local(e)); n.style.left = (o.p[0] / 511 * 100).toFixed(2) + '%'; n.style.top = (o.p[1] / 511 * 100).toFixed(2) + '%';
            },
            end: function (e, o) {
              var a = stickers().slice(), now = Date.now();
              if (o.moved && o.p) { a[i] = [st[0], Math.round(o.p[0]), Math.round(o.p[1]), st[3] | 0]; S.noPop = true; S.ctx.set({ stickers: a }); return; }
              if (S.tap.i === i && now - S.tap.t < 420) { S.tap = { i: -1, t: 0 }; a.splice(i, 1); S.noPop = true; S.ctx.set({ stickers: a }); }
              else S.tap = { i: i, t: now };
            }
          });
          R.sl.appendChild(n);
        });
        S.noPop = false;
      }
      function paint() {
        var c = cfg(), P = SC_PAPER[paperI()], type = c.mode === 'type', dk = c.deco;
        R.root.classList.toggle('type', type); R.root.classList.toggle('placing', S.place >= 0);
        R.pw.style.setProperty('--p1', P[0]); R.pw.style.setProperty('--p2', P[1]); R.pw.style.setProperty('--p3', P[2]);
        if (R.decoK !== dk) {
          R.decoK = dk; X.clear(R.deco); R.deco.className = '';
          if (dk === 'pin') { R.deco.className = 'xl-sc-pin'; R.deco.appendChild(s('svg', { viewBox: '0 0 26 30', width: 26, height: 30, html: '<ellipse cx="15" cy="24" rx="7" ry="2.6" fill="rgba(0,0,0,.22)"/><path d="M13 14l1.5 10" stroke="#B9BDC9" stroke-width="1.6" stroke-linecap="round"/><circle cx="12.5" cy="10" r="8" fill="#EF4B5A"/><circle cx="12.5" cy="10" r="8" fill="none" stroke="#C7303F" stroke-width="1"/><ellipse cx="9.6" cy="7" rx="3" ry="2" fill="#FFFFFF" opacity=".55" transform="rotate(-30 9.6 7)"/>' })); }
          else if (dk === 'clip') { R.deco.className = 'xl-sc-clip'; R.deco.appendChild(s('svg', { viewBox: '0 0 18 40', width: 18, height: 40, html: '<path d="M5 12v19a4 4 0 0 0 8 0V8a5.5 5.5 0 0 0-11 0v24" fill="none" stroke="#7E8798" stroke-width="2.2" stroke-linecap="round"/><path d="M5 12v19a4 4 0 0 0 8 0V8a5.5 5.5 0 0 0-11 0v24" fill="none" stroke="#DCE2EC" stroke-width="1" stroke-linecap="round"/>' })); }
          else if (dk !== 'none') R.deco.className = 'xl-sc-tape';
        }
        if (document.activeElement !== R.ta) R.ta.value = c.text || '';
        R.ta.readOnly = !type || !live(S.ctx);
        redraw(); paintStickers();
        R.bar.style.display = S.tools ? '' : 'none'; R.pick.style.display = S.tools && S.pick ? '' : 'none';
        X.clear(R.hd); R.hd.appendChild(icon(S.tools ? I.x : I.pen, 13, 2.1));
        X.clear(R.bMode); R.bMode.appendChild(icon(type ? I.type : I.pen, 13, 2.1)); R.bMode.setAttribute('aria-pressed', 'true');
        R.pens.forEach(function (b, i) { if (R.pens.length > 1) b.setAttribute('aria-pressed', String(i === pen())); else b.style.background = SC_PEN[pen()]; });
        var dotW = [4, 7, 11][pwI()]; R.bW.firstChild.style.width = R.bW.firstChild.style.height = dotW + 'px';
        R.bStk.setAttribute('aria-pressed', String(S.pick || S.place >= 0));
        R.bPaper.style.background = P[1];
        Array.prototype.forEach.call(R.pick.children, function (b, i) { b.setAttribute('aria-pressed', String(i === S.place)); });
      }
      function render() { var c = S.ctx, kk = c.w + 'x' + c.h; if (kk !== S.kk) { S.kk = kk; build(); } paint(); }
      render();
      return { update: function (c) { S.ctx = c; if (S.stroke) return; render(); }, destroy: function () { T.clear(); } };
    }
  });

  // ══════════ 6. 睡眠日誌 sleeplog ══════════
  // log：[[就寢, 起床, 是否小睡]]，時間是「從 1970 起算的分鐘數」
  function slWin(k) { var d = new Date(), e = new Date(d.getFullYear(), d.getMonth(), d.getDate() + k, 18, 0, 0).getTime() / 60000; return [e - 1440, e]; }
  function slHM(min) { var d = new Date(min * 60000); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  CSS.push(
    '.xl-sl{position:absolute;inset:0;display:flex;gap:10px;padding:11px 12px}',
    '.xl-sl.col{flex-direction:column;gap:8px}',
    '.xl-sl-pn{position:relative;flex:none;display:flex;flex-direction:column;justify-content:center;gap:3px;min-width:0;border-radius:16px;padding:9px 10px;background:color-mix(in srgb,var(--ink) 6%,transparent);overflow:hidden;transition:background .5s}',
    '.xl-sl.zz .xl-sl-pn,.xl-sl.zz .xl-sl-hero{background:linear-gradient(165deg,#1C2452,#3A2A6E 70%,#5B3A82);color:#F1EEFF;--ink2:rgba(241,238,255,.66)}',
    '.xl-sl-stars{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .6s}.xl-sl.zz .xl-sl-stars{opacity:1}',
    '.xl-sl-stars i{position:absolute;width:2px;height:2px;border-radius:50%;background:#fff;animation:xl-sl-tw 2.6s ease-in-out infinite alternate}',
    '@keyframes xl-sl-tw{from{opacity:.2;transform:scale(.7)}to{opacity:1;transform:scale(1.3)}}',
    '.xl-paused .xl-sl-stars i,.xl-still .xl-sl-stars i{animation:none}',
    '.xl-sl-top{position:relative;display:flex;align-items:center;gap:5px;font-size:.8em;font-weight:800;letter-spacing:.06em;color:var(--ink2)}.xl-sl-top span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xl-sl-ed{width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.7;flex:none}',
    '.xl-sl-big{position:relative;display:flex;align-items:baseline;gap:2px;line-height:1.05;white-space:nowrap}.xl-sl-big b{font-size:2.15em;font-weight:800;letter-spacing:-.01em}.xl-sl-big small{font-size:.8em;color:var(--ink2);margin-right:3px}',
    '.xl-sl-sub{position:relative;font-size:.8em;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xl-sl-btns{position:relative;display:flex;gap:5px;margin-top:5px;align-items:center}.xl-sl-btns .xl-btn{height:28px;padding:0 9px}.xl-sl-nap{flex:none}',
    '.xl-sl-btns .csx-ib{width:28px;height:28px}',
    '.xl-sl-wake{background:linear-gradient(120deg,#FFD27A,#FFA85C)!important;color:#3A2208!important;box-shadow:0 6px 14px -7px #FFA85C!important}',
    '.xl-sl-cb{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;gap:4px}',
    '.xl-sl-ch{display:flex;align-items:center;font-size:.76em;color:var(--ink2);flex:none;white-space:nowrap;gap:6px}.xl-sl-ch b{color:var(--ink);font-size:1.15em}.xl-sl-ch i{flex:1}',
    '.xl-sl-chart{position:relative;flex:1;min-height:0;display:flex;padding-left:14px}',
    '.xl-sl-ax{position:absolute;left:0;right:0;top:0;bottom:15px;pointer-events:none}',
    '.xl-sl-ax i{position:absolute;left:14px;right:0;border-top:1px dashed color-mix(in srgb,var(--ink) 15%,transparent)}.xl-sl-ax em{position:absolute;left:0;width:12px;text-align:right;font-style:normal;font-size:8px;color:var(--ink2);transform:translateY(-50%)}',
    '.xl-sl-col{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center}',
    '.xl-sl-trk{position:relative;flex:1;width:100%;min-height:0}',
    '.xl-sl-bar{position:absolute;left:22%;right:22%;min-height:3px;border-radius:5px;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 70%,#3A2A7A),var(--c));box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}',
    '.xl-sl-bar.nap{left:34%;right:34%;background:#FFC46B;border-radius:3px}',
    '.xl-sl-bar.ghost{background:none;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 16%,transparent);border-radius:5px}',
    '.xl-sl-bar.live{animation:xl-sl-pl 1.6s ease-in-out infinite alternate}@keyframes xl-sl-pl{from{opacity:.45}to{opacity:1}}.xl-paused .xl-sl-bar.live{animation:none}',
    '.xl-sl-trk em{position:absolute;left:-4px;right:-4px;text-align:center;font-style:normal;font-size:8.5px;font-weight:800;transform:translateY(-100%);margin-top:-1px;white-space:nowrap}',
    '.xl-sl-trk em.in{transform:none;margin-top:2px;color:#1B1630;z-index:1}',
    '.xl-sl-dl{flex:none;height:15px;display:flex;align-items:flex-end;justify-content:center;font-size:9.5px;color:var(--ink2);line-height:1}',
    '.xl-sl-dl.on{color:var(--c);font-weight:800}',
    '.xl-sl-hero{position:relative;flex:none;height:112px;border-radius:18px;background:color-mix(in srgb,var(--ink) 6%,transparent);overflow:hidden;transition:background .5s}',
    '.xl-sl-arc{position:absolute;left:0;right:0;bottom:0;width:100%;height:100%}',
    '.xl-sl-arc .tk{fill:none;stroke:color-mix(in srgb,currentColor 22%,transparent);stroke-width:2;stroke-dasharray:2 6;stroke-linecap:round}',
    '.xl-sl-arc .pg{fill:none;stroke:var(--c);stroke-width:4;stroke-linecap:round;transition:stroke-dashoffset .8s}',
    '.xl-sl-mid{position:absolute;left:0;right:0;bottom:9px;display:flex;flex-direction:column;align-items:center;gap:1px}',
    '.xl-sl-mid .xl-sl-top{letter-spacing:.1em}.xl-sl-mid .xl-sl-top span{flex:none}',
    '.xl-sl-hero .xl-sl-ed{position:absolute;right:7px;top:7px}',
    '.xl-sl-stats{display:flex;gap:6px;flex:none}.xl-sl-stats div{flex:1;min-width:0;border-radius:11px;padding:4px 8px;background:color-mix(in srgb,var(--ink) 6%,transparent);line-height:1.2}',
    '.xl-sl-stats small{display:block;font-size:.72em;color:var(--ink2);white-space:nowrap}.xl-sl-stats b{font-size:1.05em;white-space:nowrap}',
    '.xl-sl-time{flex:1;min-width:0;height:32px;padding:0 8px}'
  );
  X.reg('sleeplog', {
    name: '睡眠日誌', cat: 'life', size: 'M', mat: 'liquid', desc: '睡前醒來各按一下，看近 7 天睡得怎麼樣',
    cfg: { goal: 8, bed: 0, napf: 0, log: [] },
    fields: [['goal', 'num', '目標睡眠時數', [4, 12]]],
    mount: function (el, ctx) {
      var S = { ctx: ctx, kk: '', ck: '' }, T = bag(), R = {}, demoLog = null;
      function cfg() { return S.ctx.cfg; }
      function goal() { return clamp(+cfg().goal || 8, 4, 12); }
      function data() {
        var l = (Array.isArray(cfg().log) ? cfg().log : []).filter(function (e) { return Array.isArray(e) && e[1] > e[0]; });
        if (l.length || S.ctx.mode !== 'demo') return l;
        if (!demoLog) { demoLog = []; var r = X.rnd(42); for (var k = -6; k <= 0; k++) { var w = slWin(k), b = w[0] + 300 + Math.round(r() * 100), d = 380 + Math.round(r() * 130); demoLog.push([b, b + d, 0]); if (k === -3 || k === -1) demoLog.push([w[0] + 1160, w[0] + 1195, 1]); } }
        return demoLog;
      }
      function inWin(e, w) { var m = (e[0] + e[1]) / 2; return m >= w[0] && m < w[1]; }
      function lastNight() {
        var l = data().filter(function (e) { return !e[2]; }), w = slWin(0), td = l.filter(function (e) { return inWin(e, w); }).sort(function (a, b) { return (b[1] - b[0]) - (a[1] - a[0]); })[0];
        if (td) return { e: td, today: true };
        var last = l.sort(function (a, b) { return a[1] - b[1]; })[l.length - 1];
        return last ? { e: last, today: false } : null;
      }
      function saveLog(arr, extra) {
        var lim = nowMin() - 110 * 1440;
        arr = arr.filter(function (e) { return e[1] > lim; }).sort(function (a, b) { return a[0] - b[0]; }).slice(-120);
        S.ctx.set(Object.assign({ log: arr }, extra || {}));
      }
      function own() { return (Array.isArray(cfg().log) ? cfg().log : []).filter(function (e) { return Array.isArray(e) && e[1] > e[0]; }); }
      function goSleep(nap) { S.ctx.set({ bed: nowMin(), napf: nap ? 1 : 0 }); }
      function cancel() { S.ctx.set({ bed: 0, napf: 0 }); }
      function wake() {
        var b = +cfg().bed || 0, n = nowMin(), dur = n - b; if (!b) return;
        if (dur < 2) { S.ctx.set({ bed: 0, napf: 0 }); S.ctx.toast('時間太短，這次不記'); return; }
        var end = Math.min(n, b + 960), hr = new Date(b * 60000).getHours(), nap = cfg().napf || (dur < 150 && hr >= 10 && hr < 19) ? 1 : 0;
        saveLog(own().concat([[b, end, nap]]), { bed: 0, napf: 0 });
        S.ctx.toast((nap ? '小睡了 ' : '睡了 ') + hm(end - b) + (dur > 960 ? '（超過 16 小時，請用修改調整）' : ''));
      }
      function openEdit() {
        var ln = lastNight(), has = ln && ln.today && own().indexOf(ln.e) >= 0, g = goal();
        var wm0 = Math.round((23.5 + g) * 60) % 1440, bv = has ? slHM(ln.e[0]) : '23:30', wv = has ? slHM(ln.e[1]) : p2(Math.floor(wm0 / 60)) + ':' + p2(wm0 % 60);
        var bi = h('input.csx-in.xl-sl-time', { type: 'time', value: bv, 'aria-label': '就寢時間' }), wi = h('input.csx-in.xl-sl-time', { type: 'time', value: wv, 'aria-label': '起床時間' });
        function save() {
          var bm = /^(\d{1,2}):(\d{2})/.exec(bi.value || ''), wm = /^(\d{1,2}):(\d{2})/.exec(wi.value || '');
          if (!bm || !wm) { S.ctx.toast('請填好就寢與起床時間'); return; }
          var d = new Date(), w = new Date(d.getFullYear(), d.getMonth(), d.getDate(), +wm[1], +wm[2]).getTime() / 60000, b = new Date(d.getFullYear(), d.getMonth(), d.getDate(), +bm[1], +bm[2]).getTime() / 60000;
          while (b >= w) b -= 1440;
          var arr = own().filter(function (e) { return !has || e !== ln.e; }).concat([[Math.round(b), Math.round(w), 0]]);
          sh.close(); saveLog(arr);
        }
        var del = has ? h('button.xl-btn.warn', { onClick: function () { sh.close(); saveLog(own().filter(function (e) { return e !== ln.e; })); } }, '刪除') : null;
        var sh = sheet(el, '修改昨晚的睡眠', [h('div.xl-row', h('span.xl-lab', '就寢'), bi), h('div.xl-row', h('span.xl-lab', '起床'), wi), h('div.xl-row', h('i', { style: 'flex:1' }), del, h('button.xl-btn.pri', { onClick: save }, '儲存'))], function () { R.sheet = null; });
        R.sheet = sh;
      }
      function build() {
        var c = S.ctx, w = c.w, hh = c.h, mode = w >= 300 && hh >= 290 ? 'l' : w >= 300 ? 'm' : hh >= 290 ? 't' : 's', i;
        X.clear(el); R = {}; S.ck = ''; S.mode = mode;
        R.lab = h('span'); R.big = h('div.xl-sl-big.csx-num'); R.sub = h('div.xl-sl-sub.csx-num');
        R.edit = h('button.xl-sl-ed', { 'aria-label': '修改昨晚', onClick: openEdit }, icon(I.pen, 12, 2));
        R.bSleep = lbBtn('xl-btn.pri.grow', icon(I.moon, 13, 2), '我要睡了', { onClick: function () { goSleep(0); } });
        R.bNap = h('button.xl-btn.xl-sl-nap', { 'aria-label': '小睡一下', onClick: function () { goSleep(1); } }, '小睡');
        R.bWake = lbBtn('xl-btn.grow.xl-sl-wake', icon(I.sun, 14, 2), '我醒了', { onClick: wake });
        R.bCancel = h('button.csx-ib', { 'aria-label': '取消這次記錄', onClick: cancel }, icon(I.x, 12, 2.2));
        R.btns = h('div.xl-sl-btns', R.bSleep, R.bNap, R.bWake, R.bCancel);
        var stars = h('div.xl-sl-stars'), r = X.rnd(7);
        for (i = 0; i < 14; i++) stars.appendChild(h('i', { style: { left: (r() * 96).toFixed(1) + '%', top: (r() * (mode === 'l' ? 60 : 92)).toFixed(1) + '%', animationDelay: (-r() * 3).toFixed(2) + 's', opacity: (0.4 + r() * 0.6).toFixed(2) } }));
        R.chart = h('div.xl-sl-chart'); R.avg = h('b.csx-num');
        var chartBox = h('div.xl-sl-cb', h('div.xl-sl-ch', h('span', '近 7 天'), h('i'), h('span', '平均 '), R.avg), R.chart);
        if (mode === 'l') {
          R.pg = s('path', { class: 'pg', d: 'M26 92A140 140 0 0 1 274 92', 'stroke-dasharray': '304.8', 'stroke-dashoffset': '304.8' });
          R.tBed = s('text', { x: 26, y: 108, 'text-anchor': 'middle', 'font-size': 9, fill: 'currentColor', opacity: 0.7 }); R.tWake = s('text', { x: 274, y: 108, 'text-anchor': 'middle', 'font-size': 9, fill: 'currentColor', opacity: 0.7 });
          var arc = s('svg', { viewBox: '0 0 300 112', class: 'xl-sl-arc', preserveAspectRatio: 'xMidYMax meet' }, s('path', { class: 'tk', d: 'M26 92A140 140 0 0 1 274 92' }), R.pg,
            s('g', { transform: 'translate(26 92)' }, s('circle', { r: 9, fill: '#3A3470' }), s('path', { d: 'M4.2 2.1A5 5 0 1 1 -2.1 -4.2 4 4 0 0 0 4.2 2.1z', fill: '#FFE08A' })),
            s('g', { transform: 'translate(274 92)' }, s('circle', { r: 9, fill: '#FFB75A' }), s('circle', { r: 4.2, fill: '#FFF1C2' })), R.tBed, R.tWake);
          R.stats = h('div.xl-sl-stats');
          R.btns.style.marginTop = '0';
          R.root = h('div.xl-sl.col', h('div.xl-sl-hero', stars, arc, h('div.xl-sl-mid', h('div.xl-sl-top', R.lab), R.big, R.sub), R.edit), chartBox, R.stats, R.btns);
        } else {
          var pn = h('div.xl-sl-pn', stars, h('div.xl-sl-top', icon(I.moon, 12, 2.2), R.lab, R.edit), R.big, R.sub, R.btns);
          if (mode === 'm') { pn.style.width = '138px'; R.root = h('div.xl-sl', pn, chartBox); }
          else if (mode === 't') R.root = h('div.xl-sl.col', pn, chartBox);
          else { pn.style.flex = '1'; R.root = h('div.xl-sl', pn); }
        }
        if (!live(c) || X.reduced()) R.root.classList.add('xl-still');
        el.appendChild(R.root);
      }
      function setBig(min) {
        X.clear(R.big);
        if (min == null) { R.big.appendChild(h('b', '— —')); return; }
        min = Math.max(0, Math.round(min));
        R.big.appendChild(h('b', String(Math.floor(min / 60)))); R.big.appendChild(h('small', '時')); R.big.appendChild(h('b', p2(min % 60))); R.big.appendChild(h('small', '分'));
      }
      function paintTop() {
        var c = cfg(), bed = +c.bed || 0, zz = bed > 0, ln = lastNight(), n = nowMin(), dur = zz ? n - bed : ln ? ln.e[1] - ln.e[0] : null;
        R.root.classList.toggle('zz', zz);
        R.lab.textContent = zz ? (c.napf ? '小睡中' : '睡眠中') : ln ? (ln.today ? '昨晚睡了' : '最近一次') : '睡眠日誌';
        setBig(dur);
        R.sub.textContent = zz ? slHM(bed) + ' 入睡' : ln ? slHM(ln.e[0]) + ' → ' + slHM(ln.e[1]) : '睡前按一下開始記錄';
        R.bSleep.style.display = R.bNap.style.display = zz ? 'none' : ''; R.bWake.style.display = R.bCancel.style.display = zz ? '' : 'none';
        R.edit.style.display = zz ? 'none' : '';
        if (R.pg) {
          R.pg.setAttribute('stroke-dashoffset', (304.8 * (1 - clamp((dur || 0) / (goal() * 60), 0, 1))).toFixed(1));
          R.tBed.textContent = zz ? slHM(bed) : ln ? slHM(ln.e[0]) : ''; R.tWake.textContent = zz ? '' : ln ? slHM(ln.e[1]) : '';
        }
      }
      function paintChart() {
        var c = cfg(), l = data(), bed = +c.bed || 0, n = nowMin(), ck = JSON.stringify([l, bed, X.dayKey(), bed ? Math.floor(n / 10) : 0, goal()]), k;
        if (ck === S.ck) return; S.ck = ck;
        X.clear(R.chart);
        var ax = h('div.xl-sl-ax'); [[20, '0'], [50, '6'], [80, '12']].forEach(function (a) { ax.appendChild(h('i', { style: { top: a[0] + '%' } })); ax.appendChild(h('em', { style: { top: a[0] + '%' } }, a[1])); });
        R.chart.appendChild(ax);
        var sum = 0, cnt = 0, bedS = 0, wakeS = 0, naps = 0;
        for (k = -6; k <= 0; k++) (function (k2) {
          var w = slWin(k2), trk = h('div.xl-sl-trk'), main = 0, any = false, top = 100, big = null;
          l.forEach(function (e) {
            if (!inWin(e, w)) return; any = true;
            var t = clamp((e[0] - w[0] - 120) / 12, 0, 97), hgt = clamp((Math.max(e[1], w[0] + 120) - Math.max(e[0], w[0] + 120)) / 12, 1.5, 100 - t);
            trk.appendChild(h('i.xl-sl-bar' + (e[2] ? '.nap' : ''), { style: { top: t.toFixed(1) + '%', height: hgt.toFixed(1) + '%' } }));
            if (e[2]) naps++; else { main += e[1] - e[0]; top = Math.min(top, t); if (!big || e[1] - e[0] > big[1] - big[0]) big = e; }
          });
          if (bed && bed >= w[0] && bed < w[1]) { var t2 = clamp((bed - w[0] - 120) / 12, 0, 97); trk.appendChild(h('i.xl-sl-bar.live' + (c.napf ? '.nap' : ''), { style: { top: t2.toFixed(1) + '%', height: clamp((n - bed) / 12, 1.5, 100 - t2).toFixed(1) + '%' } })); any = true; }
          if (big) { bedS += big[0] - w[0]; wakeS += big[1] - w[0]; }
          if (main) { sum += main; cnt++; trk.appendChild(h('em.csx-num' + (top < 9 ? '.in' : ''), { style: { top: top.toFixed(1) + '%' } }, (main / 60).toFixed(1))); }
          if (!any) { var gs = 210, gh = goal() * 60; trk.appendChild(h('i.xl-sl-bar.ghost', { style: { top: (gs / 12).toFixed(1) + '%', height: (gh / 12).toFixed(1) + '%' } })); }
          var day = new Date(w[1] * 60000);
          R.chart.appendChild(h('div.xl-sl-col', trk, h('div.xl-sl-dl' + (k2 === 0 ? '.on' : ''), WK[day.getDay()])));
        })(k);
        R.avg.textContent = cnt ? (sum / cnt / 60).toFixed(1) + ' 時' : '—';
        if (R.stats) {
          X.clear(R.stats);
          var w0 = slWin(0)[0], f = function (v) { return cnt ? slHM(w0 + v / cnt) : '—'; };
          [['平均就寢', f(bedS)], ['平均起床', f(wakeS)], ['小睡', naps + ' 次']].forEach(function (a) { R.stats.appendChild(h('div', h('small', a[0]), h('b.csx-num', a[1]))); });
        }
      }
      function paint() { base(el, S.ctx); paintTop(); if (R.chart && S.mode !== 's') paintChart(); }
      function render() { var c = S.ctx, kk = c.w + 'x' + c.h; if (kk !== S.kk) { if (R.sheet) R.sheet.close(); S.kk = kk; build(); } paint(); }
      render();
      return {
        update: function (c) { S.ctx = c; render(); },
        tick: function () { if (+cfg().bed > 0) { paintTop(); if (S.mode !== 's') paintChart(); } else if (S.day !== X.dayKey()) { S.day = X.dayKey(); paint(); } },
        pause: function (v) { el.classList.toggle('xl-paused', !!v); },
        destroy: function () { T.clear(); }
      };
    }
  });

  // ══════════ 7. 記帳卡片 ledgercard ══════════
  // tx：[[時間（分鐘）, 分類 0–7, 金額（支出為負、收入為正）]]
  var LG_CAT = [
    ['餐飲', 'M6.5 3v6.5a2.5 2.5 0 0 0 5 0V3M9 3v18M17.5 21v-7h-3V8.5C14.5 5.5 15.8 3.6 17.5 3z', '#FF9A8A'],
    ['交通', 'M6 16.5V7a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v9.5M5 16.5h14M7.5 16.5V19M16.5 16.5V19M6 11h12M9 14h.01M15 14h.01', '#8FB8FF'],
    ['購物', 'M6 8h12l1 12H5L6 8zM9 8V6.5a3 3 0 0 1 6 0V8', '#FF9EBB'],
    ['娛樂', 'M7 9h10a4 4 0 0 1 4 4v1.2a2.8 2.8 0 0 1-5.2 1.4L15 14H9l-.8 1.6A2.8 2.8 0 0 1 3 14.2V13a4 4 0 0 1 4-4zM8 11v3M6.5 12.5h3M16 11.5h.01M17.5 13.5h.01', '#C4B5FD'],
    ['居家', 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5.5h4V20', '#FFC46B'],
    ['醫療', 'M6 4.5h12a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V6A1.5 1.5 0 0 1 6 4.5zM12 8.5v7M8.5 12h7', '#7FE0C4'],
    ['薪資', 'M4 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8zM4 8a2.5 2.5 0 0 1 2.5-2.5H16M16 14h.01', '#A6DE85'],
    ['其他', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12h.01M12 12h.01M16 12h.01', '#B8C0D0']
  ];
  function lgIcon(i, size) { var c = LG_CAT[i] || LG_CAT[7]; return h('i.xl-lg-ic', { style: { background: c[2], width: size + 'px', height: size + 'px' } }, icon(c[1], Math.round(size * 0.62), 2)); }
  CSS.push(
    '.xl-lg{position:absolute;inset:0;display:flex;flex-direction:column;padding:11px 12px;gap:6px}',
    '.xl-lg.row{flex-direction:row;gap:11px}',
    '.xl-lg-ic{flex:none;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;color:#1B1630;font-style:normal}',
    '.xl-lg-add1{height:25px;padding:0 10px 0 7px;font-size:.82em;gap:2px;flex:none}',
    '.xl-lg-l{flex:none;display:flex;flex-direction:column;justify-content:center;gap:2px;min-width:0}',
    '.xl-lg-r{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;gap:6px}',
    '.xl-lg-hero{display:flex;align-items:flex-end;gap:8px;flex:none}',
    '.xl-lg-k{font-size:.74em;font-weight:800;letter-spacing:.08em;color:var(--ink2);white-space:nowrap}',
    '.xl-lg-bal{display:flex;align-items:baseline;gap:4px;line-height:1.1;white-space:nowrap}.xl-lg-bal small{font-size:.78em;color:var(--ink2);font-weight:700}.xl-lg-bal b{font-size:1.95em;font-weight:800;letter-spacing:-.015em}',
    '.xl-lg-bal.neg b{color:#FF7A8A}',
    '.xl-lg-io{display:flex;gap:10px;flex-wrap:wrap;font-size:.8em;color:var(--ink2);white-space:nowrap;line-height:1.3}.xl-lg-io b{color:var(--ink);font-weight:700}.xl-lg-io .in b,.xl-lg-in{color:#3CC68A!important}',
    '.xl-lt .xl-lg-io .in b,.xl-lt .xl-lg-in{color:#178A58!important}',
    '.xl-lg-td{margin-left:auto;text-align:right;line-height:1.25;font-size:.8em;color:var(--ink2);white-space:nowrap}.xl-lg-td b{display:block;font-size:1.25em;color:var(--ink)}',
    '.xl-lg-bar{flex:none;display:flex;height:9px;border-radius:5px;overflow:hidden;background:color-mix(in srgb,var(--ink) 10%,transparent);gap:1.5px}.xl-lg-bar i{display:block;height:100%;min-width:3px;transition:flex-grow .4s}',
    '.xl-lg-cats{flex:none;display:flex;flex-direction:column;gap:4px}',
    '.xl-lg-cr{display:flex;align-items:center;gap:6px;font-size:.84em;white-space:nowrap}.xl-lg-cr span{flex:none;width:2.4em}.xl-lg-cr u{flex:1;min-width:10px;height:5px;border-radius:3px;background:color-mix(in srgb,var(--ink) 9%,transparent);overflow:hidden;text-decoration:none}.xl-lg-cr u i{display:block;height:100%;border-radius:3px}',
    '.xl-lg-cr em{flex:none;width:2.6em;text-align:right;font-style:normal;color:var(--ink2);font-size:.92em}.xl-lg-cr b{flex:none;min-width:4.2em;text-align:right;font-weight:700}',
    '.xl-lg-leg{flex:none;display:flex;flex-wrap:wrap;gap:2px 9px;font-size:.78em;color:var(--ink2);white-space:nowrap;overflow:hidden;max-height:2.9em}.xl-lg-leg i{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:3px}',
    '.xl-lg-cut{flex:none;border-top:1.5px dashed color-mix(in srgb,var(--ink) 18%,transparent);margin:1px 0}',
    '.xl-lg-rec{flex:1;min-height:0;display:flex;flex-direction:column;gap:3px}',
    '.xl-lg-tx{flex:none;display:flex;align-items:center;gap:7px;height:27px;font-size:.88em;white-space:nowrap}.xl-lg-tx span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.xl-lg-tx span small{color:var(--ink2);margin-left:5px;font-size:.86em}',
    '.xl-lg-tx b{flex:none;font-weight:700}.xl-lg-tx button{flex:none;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.4}',
    '.xl-lg-nil{flex:1;display:flex;align-items:center;justify-content:center;text-align:center;font-size:.82em;color:var(--ink2)}',
    '.xl-lg-sheet{gap:8px}.xl-lg-sheet.rowlay{flex-direction:row;gap:10px}',
    '.xl-lg-a{flex:1;min-width:0;display:flex;flex-direction:column;gap:7px}',
    '.xl-lg-seg{display:flex;border-radius:11px;padding:2px;background:color-mix(in srgb,var(--ink) 9%,transparent)}.xl-lg-seg button{height:22px;padding:0 11px;border-radius:9px;font-size:.82em;font-weight:800;color:var(--ink2)}',
    '.xl-lg-seg button[aria-pressed="true"]{background:var(--ink);color:var(--xl-bg)}',
    '.xl-lg-disp{display:flex;align-items:baseline;gap:6px;white-space:nowrap;line-height:1.1;min-height:30px}.xl-lg-disp span{flex:1;min-width:0;font-size:.84em;color:var(--ink2);overflow:hidden;text-overflow:ellipsis}.xl-lg-disp small{font-size:.8em;color:var(--ink2)}.xl-lg-disp b{font-size:1.9em;font-weight:800;letter-spacing:-.01em}',
    '.xl-lg-disp.shake{animation:xl-lg-sh .3s}@keyframes xl-lg-sh{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}',
    '.xl-lg-cg{display:grid;gap:4px}',
    '.xl-lg-cb{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:3px 0;border-radius:10px;font-size:9.5px;color:var(--ink2);min-width:0}',
    '.xl-lg-cb[aria-pressed="true"]{background:color-mix(in srgb,var(--ink) 12%,transparent);color:var(--ink);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 40%,transparent)}',
    '.xl-lg-kp{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;flex:1;min-height:0}.xl-lg-sheet.rowlay .xl-lg-kp{flex:none;width:136px}',
    '.xl-lg-kp button{border-radius:10px;font-size:1.15em;font-weight:700;background:color-mix(in srgb,var(--ink) 8%,transparent);display:flex;align-items:center;justify-content:center;min-height:24px}',
    '.xl-lg-kp .ok{grid-column:4;grid-row:2 / 5;background:var(--c);color:var(--xl-on);flex-direction:column;gap:2px;font-size:.84em;font-weight:800}',
    '.xl-lg-kp .fn{font-size:.9em;color:var(--ink2)}'
  );
  X.reg('ledgercard', {
    name: '記帳卡片', cat: 'life', size: 'M', mat: 'liquid', desc: '幾秒記一筆，看今天和這個月花去哪',
    cfg: { tx: [] },
    mount: function (el, ctx) {
      var S = { ctx: ctx, kk: '' }, T = bag(), R = {}, demoTx = null;
      function own() { return (Array.isArray(S.ctx.cfg.tx) ? S.ctx.cfg.tx : []).filter(function (e) { return Array.isArray(e) && e.length >= 3 && isFinite(+e[2]) && +e[2] !== 0; }); }
      function tx() {
        var l = own(); if (l.length || S.ctx.mode !== 'demo') return l;
        if (!demoTx) { var n = nowMin(); demoTx = [[n - 4000, 6, 32000], [n - 3000, 4, -6800], [n - 2500, 2, -1290], [n - 1500, 0, -185], [n - 1400, 1, -60], [n - 300, 3, -320], [n - 200, 0, -120], [n - 20, 0, -95]]; }
        return demoTx;
      }
      function stats() {
        var now = new Date(), y = now.getFullYear(), m = now.getMonth(), d = now.getDate(), o = { inc: 0, exp: 0, tInc: 0, tExp: 0, cat: [0, 0, 0, 0, 0, 0, 0, 0], month: m + 1 };
        tx().forEach(function (e) {
          var t = new Date(e[0] * 60000), v = +e[2]; if (t.getFullYear() !== y || t.getMonth() !== m) return;
          if (v > 0) o.inc += v; else { o.exp -= v; o.cat[clamp(e[1] | 0, 0, 7)] -= v; }
          if (t.getDate() === d) { if (v > 0) o.tInc += v; else o.tExp -= v; }
        });
        return o;
      }
      function when(min) {
        var t = new Date(min * 60000), dd = dnum() - dnum(t), hmS = p2(t.getHours()) + ':' + p2(t.getMinutes());
        return dd === 0 ? '今天 ' + hmS : dd === 1 ? '昨天 ' + hmS : (t.getMonth() + 1) + '/' + t.getDate();
      }
      function push(cat, v) {
        var lim = nowMin() - 100 * 1440, arr = own().filter(function (e) { return e[0] > lim; }).concat([[nowMin(), cat, v]]).slice(-150);
        S.ctx.set({ tx: arr });
      }
      function openAdd() {
        if (R.sheet) return;
        var c = S.ctx, keypad = c.h >= 300 || (c.w >= 300 && c.h >= 160), rowlay = keypad && c.h < 300, labels = c.h >= 300, cols = c.w >= 300 && c.h >= 300 ? 8 : 4;
        var A = { type: -1, cat: 0, amt: 0 }, nm = h('span'), num = h('b.csx-num'), disp = h('div.xl-lg-disp', nm, h('small', 'NT$'), num), inp = null;
        var bE = h('button', { onClick: function () { A.type = -1; if (A.cat === 6) A.cat = 0; upd(); } }, '支出'), bI = h('button', { onClick: function () { A.type = 1; if (A.cat !== 6 && A.cat !== 7) A.cat = 6; upd(); } }, '收入');
        var cg = h('div.xl-lg-cg', { style: { gridTemplateColumns: 'repeat(' + cols + ',minmax(0,1fr))' } }, LG_CAT.map(function (ct, i) {
          return h('button.xl-lg-cb', { 'aria-label': ct[0], onClick: function () { A.cat = i; if (i === 6) A.type = 1; else if (i !== 7) A.type = -1; upd(); } }, lgIcon(i, labels ? 26 : 24), labels ? h('span', ct[0]) : null);
        }));
        function upd() {
          nm.textContent = (A.type > 0 ? '收入 · ' : '支出 · ') + LG_CAT[A.cat][0]; num.textContent = money(A.amt);
          bE.setAttribute('aria-pressed', String(A.type < 0)); bI.setAttribute('aria-pressed', String(A.type > 0));
          Array.prototype.forEach.call(cg.children, function (b, i) { b.setAttribute('aria-pressed', String(i === A.cat)); });
        }
        function close() { if (sh.parentNode) sh.parentNode.removeChild(sh); R.sheet = null; }
        function ok() {
          var v = inp ? Math.round(+String(inp.value).replace(/[^\d.]/g, '') || 0) : A.amt;
          if (!(v > 0)) { disp.classList.remove('shake'); void disp.offsetWidth; disp.classList.add('shake'); if (inp) S.ctx.toast('先輸入金額'); return; }
          close(); push(A.cat, A.type * Math.min(v, 9999999));
        }
        function key(k) {
          var v = A.amt; if (k === 'del') v = Math.floor(v / 10); else if (k === 'c') v = 0; else if (k === '00') v = v * 100; else v = v * 10 + k;
          if (v <= 9999999) A.amt = v; upd();
        }
        var head = h('div.xl-row', h('div.xl-lg-seg', bE, bI), h('i', { style: 'flex:1' }), h('button.csx-ib.xl-sheet-x', { 'aria-label': '關閉', onClick: close }, icon(I.x, 13)));
        var a = h('div.xl-lg-a', head), sh;
        if (keypad) {
          a.appendChild(disp); a.appendChild(cg);
          var kp = h('div.xl-lg-kp', [1, 2, 3, 'del', 4, 5, 6, 'ok', 7, 8, 9, 'c', 0, '00'].map(function (k) {
            if (k === 'ok') return h('button.ok', { 'aria-label': '記下', onClick: ok }, icon(I.check, 16, 2.6), h('span', '記下'));
            if (k === 'del') return h('button.fn', { 'aria-label': '倒退', onClick: function () { key('del'); } }, icon('M9 6h10a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 18H9l-5.5-6zM12 9.5l5 5M17 9.5l-5 5', 16, 2));
            if (k === 'c') return h('button.fn', { 'aria-label': '歸零', onClick: function () { key('c'); } }, 'C');
            return h('button.csx-num', { onClick: function () { key(k); } }, String(k));
          }));
          sh = h('div.xl-sheet.xl-lg-sheet' + (rowlay ? '.rowlay' : ''), a, kp);
          if (!rowlay) a.style.flex = 'none';
        } else {
          inp = h('input.csx-in', { type: 'text', inputmode: 'numeric', maxLength: 8, placeholder: '金額（NT$）', 'aria-label': '金額', onKeydown: function (e) { if (isEnter(e)) ok(); } });
          a.appendChild(h('div.xl-row', inp)); a.appendChild(cg); a.appendChild(h('button.xl-btn.pri', { onClick: ok }, icon(I.check, 14, 2.6), '記下'));
          a.classList.add('csx-scroll'); a.style.gap = '6px';
          sh = h('div.xl-sheet.xl-lg-sheet', a);
        }
        el.appendChild(sh); R.sheet = sh; upd();
      }
      function build() {
        var c = S.ctx, w = c.w, hh = c.h, mode = w >= 300 && hh >= 290 ? 'l' : w >= 300 ? 'm' : hh >= 290 ? 't' : 's';
        X.clear(el); R = {}; S.mode = mode;
        R.balN = h('b.csx-num'); R.bal = h('div.xl-lg-bal', h('small', 'NT$'), R.balN);
        R.io = h('div.xl-lg-io'); R.td = h('div.xl-lg-td'); R.bar = h('div.xl-lg-bar'); R.rec = h('div.xl-lg-rec.csx-scroll'); R.k = h('div.xl-lg-k');
        R.addB = lbBtn('xl-btn.pri.xl-lg-add1', icon(I.plus, 13, 2.6), '記一筆', { onClick: openAdd });
        if (mode === 'l' || mode === 't') {
          R.cats = h('div.xl-lg-cats'); R.ttl = h('b');
          R.root = h('div.xl-lg', h('div.csx-hd', icon('M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4zM9 8h6M9 12h6', 15), R.ttl, R.addB),
            h('div.xl-lg-hero', h('div', { style: 'min-width:0' }, R.k, R.bal), mode === 'l' ? R.td : null), R.io, R.bar, R.cats, h('div.xl-lg-cut'), R.rec);
        } else if (mode === 'm') {
          R.leg = h('div.xl-lg-leg'); R.td.style.cssText = 'margin:0;text-align:left'; R.addB.style.marginTop = '5px'; R.addB.style.alignSelf = 'flex-start';
          R.root = h('div.xl-lg.row', h('div.xl-lg-l', { style: 'width:136px' }, R.k, R.bal, R.io, R.addB), h('div.xl-lg-r', R.bar, R.leg, h('div.xl-lg-cut'), R.rec));
        } else {
          R.addB.style.alignSelf = 'flex-start'; R.addB.style.marginTop = '4px';
          R.root = h('div.xl-lg', { style: 'justify-content:center;gap:3px' }, R.k, R.bal, R.io, R.addB);
        }
        el.appendChild(R.root);
      }
      function paint() {
        var c = S.ctx, st = stats(), bal = st.inc - st.exp, mode = S.mode, list = tx(), i;
        base(el, c);
        R.k.textContent = st.month + ' 月結餘'; if (R.ttl) R.ttl.textContent = '記帳';
        R.balN.textContent = money(bal); R.bal.classList.toggle('neg', bal < 0);
        var len = money(bal).length; R.balN.style.fontSize = len > 9 ? '1.35em' : len > 7 ? '1.6em' : '';
        X.clear(R.io);
        if (mode === 's') R.io.appendChild(h('span', '今天 ', h('b.csx-num', mns(st.tExp))));
        else { R.io.appendChild(h('span.in', '收入 ', h('b.csx-num', pls(st.inc)))); R.io.appendChild(h('span', '支出 ', h('b.csx-num', mns(st.exp)))); if (mode === 'm' || mode === 't') R.io.appendChild(h('span', '今天 ', h('b.csx-num', mns(st.tExp)))); }
        X.clear(R.td); R.td.appendChild(document.createTextNode('今天支出')); R.td.appendChild(h('b.csx-num', mns(st.tExp)));
        if (st.tInc) R.td.appendChild(h('span.xl-lg-in.csx-num', '+' + money(st.tInc)));
        var order = st.cat.map(function (v, i2) { return [i2, v]; }).filter(function (a) { return a[1] > 0; }).sort(function (a, b) { return b[1] - a[1]; });
        X.clear(R.bar); order.forEach(function (a) { R.bar.appendChild(h('i', { title: LG_CAT[a[0]][0], style: { flex: a[1] + ' 0 0', background: LG_CAT[a[0]][2] } })); });
        if (R.cats) {
          X.clear(R.cats);
          order.slice(0, c.h >= 340 ? 4 : 3).forEach(function (a) {
            var pct = Math.round(a[1] / st.exp * 100);
            R.cats.appendChild(h('div.xl-lg-cr', lgIcon(a[0], 18), h('span', LG_CAT[a[0]][0]), h('u', h('i', { style: { width: pct + '%', background: LG_CAT[a[0]][2] } })), h('em.csx-num', pct + '%'), c.w >= 300 ? h('b.csx-num', money(a[1])) : null));
          });
          if (!order.length) R.cats.appendChild(h('div.csx-sub', '這個月還沒有支出'));
        }
        if (R.leg) { X.clear(R.leg); order.slice(0, 4).forEach(function (a) { R.leg.appendChild(h('span', h('i', { style: { background: LG_CAT[a[0]][2] } }), LG_CAT[a[0]][0] + ' ' + Math.round(a[1] / st.exp * 100) + '%')); }); if (!order.length) R.leg.appendChild(h('span', '這個月還沒有支出')); }
        if (mode !== 's') {
          X.clear(R.rec);
          var mine = own(), recent = list.slice().sort(function (a, b) { return b[0] - a[0]; }).slice(0, 12);
          recent.forEach(function (e) {
            var v = +e[2], ci = clamp(e[1] | 0, 0, 7);
            R.rec.appendChild(h('div.xl-lg-tx', lgIcon(ci, 20), h('span', LG_CAT[ci][0], h('small.csx-num', when(e[0]))), h('b.csx-num' + (v > 0 ? '.xl-lg-in' : ''), (v > 0 ? '+' : '−') + money(Math.abs(v))),
              h('button', { 'aria-label': '刪除這筆', onClick: function () { var k = mine.indexOf(e); if (k >= 0) { var arr = mine.slice(); arr.splice(k, 1); S.ctx.set({ tx: arr }); } } }, icon(I.x, 11, 2.4))));
          });
          if (!recent.length) R.rec.appendChild(h('div.xl-lg-nil', '還沒有紀錄，按「記一筆」開始'));
        }
        void i;
      }
      function render() { var c = S.ctx, kk = c.w + 'x' + c.h; if (kk !== S.kk) { if (R.sheet && R.sheet.parentNode) R.sheet.parentNode.removeChild(R.sheet); S.kk = kk; build(); } paint(); }
      render();
      return {
        update: function (c) { S.ctx = c; render(); },
        tick: function () { var d = X.dayKey(); if (d !== S.day) { S.day = d; paint(); } },
        destroy: function () { T.clear(); }
      };
    }
  });

  // ══════════ 8. 願望清單 wishlist ══════════
  CSS.push(
    '.xl-wl{position:absolute;inset:0;display:flex;flex-direction:column;padding:11px 12px;gap:7px}',
    '.xl-wl.row{flex-direction:row;gap:10px}',
    '.xl-wl-sum{flex:none;display:flex;flex-direction:column;gap:3px;padding:8px 11px;border-radius:14px;background:linear-gradient(120deg,color-mix(in srgb,var(--c) 26%,transparent),color-mix(in srgb,var(--c) 8%,transparent));min-width:0}',
    '.xl-wl.row .xl-wl-sum{width:118px;justify-content:center;gap:4px;padding:9px 10px}',
    '.xl-wl-sum small{font-size:.74em;font-weight:800;letter-spacing:.08em;color:var(--ink2);white-space:nowrap}',
    '.xl-wl-amt{display:flex;align-items:baseline;gap:4px;white-space:nowrap;line-height:1.1}.xl-wl-amt i{font-style:normal;font-size:.76em;color:var(--ink2);font-weight:700}.xl-wl-amt b{font-size:1.7em;font-weight:800;letter-spacing:-.015em}',
    '.xl-wl-sum.one{flex-direction:row;align-items:baseline;gap:6px;padding:6px 10px}.xl-wl-sum.one .xl-wl-amt b{font-size:1.2em}',
    '.xl-wl-pb{height:5px;border-radius:3px;background:color-mix(in srgb,var(--ink) 12%,transparent);overflow:hidden}.xl-wl-pb i{display:block;height:100%;border-radius:3px;background:var(--c);transition:width .5s}',
    '.xl-wl-ft{display:flex;justify-content:space-between;gap:6px;font-size:.76em;color:var(--ink2);white-space:nowrap}',
    '.xl-wl-ls{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;gap:5px}',
    '.xl-wl-row{position:relative;flex:none;display:flex;align-items:center;gap:4px;height:52px;border-radius:14px;background:color-mix(in srgb,var(--ink) 6%,transparent);padding-right:7px;transition:opacity .3s}',
    '.xl-wl.tiny .xl-wl-row{height:38px}',
    '.xl-wl-main{flex:1;min-width:0;align-self:stretch;display:flex;align-items:center;gap:9px;padding:0 0 0 7px;text-align:left}',
    '.xl-wl-th{position:relative;flex:none;width:38px;height:38px;border-radius:9px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:16px;color:rgba(40,30,60,.75);box-shadow:0 0 0 2px #fff,0 3px 7px -2px rgba(0,0,0,.45);transform:rotate(-3deg)}',
    '.xl-wl-row:nth-child(even) .xl-wl-th{transform:rotate(2.5deg)}',
    '.xl-wl.tiny .xl-wl-th{width:26px;height:26px;font-size:12px;border-radius:7px}',
    '.xl-wl-th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
    '.xl-wl-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;line-height:1.2}',
    '.xl-wl-tx b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800}',
    '.xl-wl-meta{display:flex;align-items:center;gap:6px;white-space:nowrap}',
    '.xl-wl-stars{display:inline-flex;gap:1px;color:#FFC83D}.xl-wl-stars svg{fill:currentColor;stroke:none}.xl-wl-stars .off{color:color-mix(in srgb,var(--ink) 20%,transparent)}',
    '.xl-wl-price{position:relative;font-size:.8em;font-weight:700;padding:1px 7px 1px 12px;border-radius:4px 8px 8px 4px;background:color-mix(in srgb,var(--ink) 10%,transparent)}.xl-wl-price::before{content:"";position:absolute;left:4px;top:50%;width:4px;height:4px;margin-top:-2px;border-radius:50%;background:var(--xl-bg);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 30%,transparent)}',
    '.xl-wl.tiny .xl-wl-stars{display:none}',
    '.xl-wl-got{flex:none;width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1.6px color-mix(in srgb,var(--ink) 30%,transparent);color:color-mix(in srgb,var(--ink) 45%,transparent);transition:background .25s,color .25s}',
    '.xl-wl.tiny .xl-wl-got{width:26px;height:26px}',
    '.xl-wl-row.got .xl-wl-got{background:#FF6B8B;color:#fff;box-shadow:0 5px 12px -5px #FF6B8B;animation:xl-pop .4s}',
    '.xl-wl-row.got .xl-wl-main{opacity:.55}.xl-wl-row.got .xl-wl-tx b{text-decoration:line-through;text-decoration-thickness:1.5px}',
    '.xl-wl-row.got .xl-wl-th::after{content:"GET";position:absolute;inset:auto 0 0 0;background:#FF6B8B;color:#fff;font-size:8px;font-weight:800;letter-spacing:.08em;text-align:center;line-height:12px}',
    '.xl-wl-new{flex:none;height:34px;border-radius:12px;display:flex;align-items:center;justify-content:center;gap:5px;font-size:.88em;font-weight:700;color:var(--ink2);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 20%,transparent);border-radius:12px;background-image:none}',
    '.xl-wl-conf{position:absolute;z-index:30;width:0;height:0;pointer-events:none}',
    '.xl-wl-conf i{position:absolute;left:-3px;top:-3px;width:6px;height:9px;border-radius:1.5px;animation:xl-wl-cf .95s cubic-bezier(.15,.7,.3,1) forwards}',
    '@keyframes xl-wl-cf{0%{transform:translate(0,0) rotate(0) scale(.4);opacity:1}70%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rt)) scale(1);opacity:0}}',
    '.xl-wl-f1{display:flex;gap:8px;align-items:stretch}.xl-wl-f1>div{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}',
    '.xl-wl-pic{position:relative;flex:none;width:66px;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:9.5px;color:var(--ink2);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 20%,transparent)}',
    '.xl-wl-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
    '.xl-wl-sp{display:flex;gap:2px}.xl-wl-sp button{width:26px;height:26px;display:flex;align-items:center;justify-content:center;color:color-mix(in srgb,var(--ink) 22%,transparent)}.xl-wl-sp button.on{color:#FFC83D}.xl-wl-sp svg{fill:currentColor;stroke:none}'
  );
  X.reg('wishlist', {
    name: '願望清單', cat: 'life', size: 'L', mat: 'liquid', desc: '收藏想買的東西，買到了就打勾慶祝',
    cfg: { items: [{ id: 'w1', n: '降噪藍牙耳機', p: 3290, s: 3, got: 0, img: '' }, { id: 'w2', n: '拍立得相機', p: 4500, s: 2, got: 0, img: '' }, { id: 'w3', n: '香氛蠟燭', p: 680, s: 1, got: 1, img: '' }] },
    mount: function (el, ctx) {
      var S = { ctx: ctx, kk: '', hold: false }, T = bag(), R = {};
      function items() { return (Array.isArray(S.ctx.cfg.items) ? S.ctx.cfg.items : []).filter(function (o) { return o && typeof o === 'object' && o.id; }); }
      function save(arr) { S.ctx.set({ items: arr.slice(0, 20) }); }
      function thumb(it) {
        var hue = X.hash(it.n || '?') % 360, t = h('span.xl-wl-th', { style: { background: 'linear-gradient(140deg,hsl(' + hue + ' 75% 82%),hsl(' + ((hue + 45) % 360) + ' 70% 68%))' } }, String(it.n || '?').slice(0, 1));
        if (it.img) { var im = new Image(); im.alt = ''; im.draggable = false; im.onerror = function () { if (im.parentNode) im.parentNode.removeChild(im); }; im.src = it.img; t.appendChild(im); }
        return t;
      }
      function stars(n) { return h('span.xl-wl-stars', [1, 2, 3].map(function (i) { var sv = icon(I.star, 11); if (i > n) sv.setAttribute('class', 'off'); return sv; })); }
      function confetti(btn) {
        if (X.reduced()) return;
        var a = el.getBoundingClientRect(), b = btn.getBoundingClientRect(), box = h('div.xl-wl-conf', { style: { left: (b.left + b.width / 2 - a.left) + 'px', top: (b.top + b.height / 2 - a.top) + 'px' } }), cols = ['#FF6B8B', '#FFC83D', '#7FE0C4', '#8FB8FF', '#C4B5FD', '#FF9A8A'], i;
        for (i = 0; i < 16; i++) { var ang = Math.random() * 6.283, dist = 34 + Math.random() * 52; box.appendChild(h('i', { style: { background: cols[i % cols.length], '--dx': (Math.cos(ang) * dist).toFixed(0) + 'px', '--dy': (Math.sin(ang) * dist - 22).toFixed(0) + 'px', '--rt': Math.round(Math.random() * 540 - 270) + 'deg', animationDelay: (Math.random() * 0.08).toFixed(2) + 's' } })); }
        el.appendChild(box); T.t(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 1150);
      }
      function pickImg(cb) {
        var inp = h('input', { type: 'file', accept: 'image/*', style: 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none', 'aria-hidden': 'true', tabIndex: -1 });
        inp.addEventListener('change', function () {
          var f = inp.files && inp.files[0]; if (inp.parentNode) inp.parentNode.removeChild(inp); if (!f) return;
          var url = URL.createObjectURL(f), im = new Image();
          im.onload = function () {
            var cv = document.createElement('canvas'); cv.width = cv.height = 96;
            var g = cv.getContext('2d'), m = Math.min(im.naturalWidth, im.naturalHeight);
            g.fillStyle = '#fff'; g.fillRect(0, 0, 96, 96); g.drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, 0, 0, 96, 96);
            URL.revokeObjectURL(url); var out = ''; try { out = cv.toDataURL('image/jpeg', 0.72); } catch (_) {} cb(out);
          };
          im.onerror = function () { URL.revokeObjectURL(url); S.ctx.toast('這張圖讀不出來'); };
          im.src = url;
        });
        el.appendChild(inp); inp.click();
      }
      function openForm(it) {
        if (R.sheet) return;
        if (!it && items().length >= 20) { S.ctx.toast('最多 20 個願望，先實現幾個吧'); return; }
        var F = it ? { n: it.n || '', p: +it.p || 0, s: clamp(it.s | 0, 1, 3), img: it.img || '' } : { n: '', p: 0, s: 2, img: '' };
        var nm = h('input.csx-in', { type: 'text', maxLength: 20, placeholder: '想要什麼？', value: F.n, 'aria-label': '名稱' });
        var pr = h('input.csx-in', { type: 'text', inputmode: 'numeric', maxLength: 8, placeholder: '價格（NT$）', value: F.p ? String(F.p) : '', 'aria-label': '價格', onKeydown: function (e) { if (isEnter(e)) ok(); } });
        var pic = h('button.xl-wl-pic', { 'aria-label': '選一張小圖', onClick: function () { if (F.img) { F.img = ''; drawPic(); } else pickImg(function (d) { if (d) { F.img = d; drawPic(); } }); } });
        function drawPic() { X.clear(pic); if (F.img) { var im = new Image(); im.alt = ''; im.src = F.img; pic.appendChild(im); pic.appendChild(h('span', { style: 'position:absolute;right:3px;top:3px;width:16px;height:16px;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;display:flex;align-items:center;justify-content:center' }, icon(I.x, 10, 2.6))); } else { pic.appendChild(icon(I.img, 20, 1.7)); pic.appendChild(h('span', '加小圖')); } }
        drawPic();
        var sp = h('div.xl-wl-sp', [1, 2, 3].map(function (i) { return h('button', { 'aria-label': i + ' 顆星', onClick: function () { F.s = i; drawSp(); } }, icon(I.star, 18)); }));
        function drawSp() { Array.prototype.forEach.call(sp.children, function (b, i) { b.classList.toggle('on', i < F.s); }); }
        drawSp();
        function ok() {
          var n = nm.value.trim().slice(0, 20), p = clamp(Math.round(+String(pr.value).replace(/[^\d.]/g, '') || 0), 0, 9999999);
          if (!n) { S.ctx.toast('幫願望取個名字'); return; }
          var arr = items().slice();
          if (it) arr = arr.map(function (o) { return o.id === it.id ? { id: o.id, n: n, p: p, s: F.s, got: o.got ? 1 : 0, img: F.img } : o; });
          else arr.push({ id: uid(), n: n, p: p, s: F.s, got: 0, img: F.img });
          sh.close(); save(arr);
        }
        var del = it ? h('button.xl-btn.warn', { onClick: function () { sh.close(); save(items().filter(function (o) { return o.id !== it.id; })); } }, '刪除') : null;
        var sh = sheet(el, it ? '編輯願望' : '新增願望', [h('div.xl-wl-f1', pic, h('div', nm, pr)), h('div.xl-row', h('span.xl-lab', '想要程度'), sp), h('div.xl-row', h('i', { style: 'flex:1' }), del, h('button.xl-btn.pri', { onClick: ok }, '儲存'))], function () { R.sheet = null; });
        R.sheet = sh;
      }
      function build() {
        var c = S.ctx, w = c.w, hh = c.h, mode = w >= 300 && hh < 260 ? 'm' : (w < 240 || hh < 260 ? 's' : 'l'), tiny = w < 240 || hh < 260;
        X.clear(el); R = {}; S.mode = mode;
        R.amt = h('b.csx-num'); R.pb = h('i'); R.cnt = h('span'); R.tot = h('span.csx-num'); R.list = h('div.xl-wl-ls.csx-scroll');
        var amt = h('div.xl-wl-amt', h('i', 'NT$'), R.amt);
        if (mode === 'l') {
          R.hd = h('span.csx-sub');
          R.root = h('div.xl-wl', h('div.csx-hd', icon(I.gift, 15), h('b', '願望清單'), R.hd), h('div.xl-wl-sum', h('small', '離全部實現還差'), amt, h('div.xl-wl-pb', R.pb), h('div.xl-wl-ft', R.cnt, R.tot)), R.list);
        } else if (mode === 'm') {
          R.root = h('div.xl-wl.row.tiny', h('div.xl-wl-sum', h('small', '願望還差'), amt, h('div.xl-wl-pb', R.pb), h('div.xl-wl-ft', R.cnt)), R.list);
        } else {
          R.root = h('div.xl-wl' + (tiny ? '.tiny' : ''), h('div.xl-wl-sum.one', h('small', '還差'), amt), R.list);
        }
        el.appendChild(R.root);
      }
      function paint() {
        var c = S.ctx, arr = items(), tot = 0, gotV = 0, gotN = 0;
        base(el, c);
        arr.forEach(function (o) { var p = +o.p || 0; tot += p; if (o.got) { gotV += p; gotN++; } });
        R.amt.textContent = money(tot - gotV); var len = money(tot - gotV).length; R.amt.style.fontSize = S.mode === 'm' && len > 6 ? '1.3em' : '';
        R.pb.style.width = (tot ? gotV / tot * 100 : (arr.length ? gotN / arr.length * 100 : 0)).toFixed(1) + '%';
        R.cnt.textContent = '已達成 ' + gotN + ' / ' + arr.length; R.tot.textContent = '總額 NT$ ' + money(tot);
        if (R.hd) R.hd.textContent = arr.length + ' / 20';
        if (S.hold) return;
        X.clear(R.list);
        var order = arr.map(function (o, i) { return [o, i]; }).sort(function (a, b) { return (a[0].got ? 1 : 0) - (b[0].got ? 1 : 0) || (a[0].got ? 0 : (b[0].s | 0) - (a[0].s | 0)) || a[1] - b[1]; });
        order.forEach(function (q) {
          var it = q[0], row = h('div.xl-wl-row' + (it.got ? '.got' : ''));
          var got = h('button.xl-wl-got', { 'aria-label': it.got ? '還沒買到' : '買到了', 'aria-pressed': String(!!it.got), onClick: function () {
            var on = !it.got, next = items().map(function (o) { return o.id === it.id ? Object.assign({}, o, { got: on ? 1 : 0 }) : o; });
            if (!on) { save(next); return; }
            row.classList.add('got'); confetti(got); S.hold = true; S.ctx.toast('買到「' + it.n + '」了，恭喜');
            T.t(function () { S.hold = false; save(next); }, 620);
          } }, icon(I.check, 15, 2.8));
          row.appendChild(h('button.xl-wl-main', { 'aria-label': '編輯 ' + it.n, onClick: function () { openForm(it); } }, thumb(it), h('span.xl-wl-tx', h('b', it.n), h('span.xl-wl-meta', stars(clamp(it.s | 0, 1, 3)), h('span.xl-wl-price.csx-num', 'NT$ ' + money(it.p))))));
          row.appendChild(got); R.list.appendChild(row);
        });
        if (arr.length < 20) R.list.appendChild(h('button.xl-wl-new', { onClick: function () { openForm(null); } }, icon(I.plus, 14, 2.4), arr.length ? '新增願望' : '許下第一個願望'));
      }
      function render() { var c = S.ctx, kk = c.w + 'x' + c.h; if (kk !== S.kk) { if (R.sheet) R.sheet.close(); S.kk = kk; build(); } paint(); }
      render();
      return { update: function (c) { S.ctx = c; render(); }, destroy: function () { T.clear(); } };
    }
  });

  // ══════════ 9. 閱讀進度 readprog ══════════
  // 書封配色：[底色1, 底色2, 點綴, 書名牌]
  var RP_PAL = [['#2F4B7C', '#4B6CB0', '#F4C26B', '#FFF6E0'], ['#7A3B4E', '#A8556A', '#F6D6A8', '#FFF3E6'], ['#2E6B5B', '#4B9480', '#F2E2A0', '#F3FFF4'], ['#E9D8B4', '#D9BF8A', '#B5523B', '#3A2A1E'], ['#3B3552', '#5E5486', '#F29CB6', '#F6F0FF'],
    ['#C9573F', '#E07A55', '#FFE3B0', '#FFF6EA'], ['#D7E6EE', '#B2CEDD', '#34556B', '#22394A'], ['#F3C9CF', '#E9A6B2', '#7A3550', '#4A1F31'], ['#1F2A38', '#34475C', '#7FE0C4', '#E8FFF8'], ['#F1E3A6', '#E3C96A', '#4F6B3A', '#33401F']];
  function rpLook(b) { var hs = X.hash(String(b.t || '') + '|' + String(b.a || '')); return { pal: RP_PAL[hs % RP_PAL.length], pat: (hs >>> 5) % 6, hs: hs }; }
  /** 直排文字：中日韓一字一行疊起來（不靠字體的直排度量），純英數就整串轉 90 度 */
  function vtx(el, str) {
    str = String(str || '');
    if (/[\u2E80-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/.test(str)) { el.classList.add('xl-vt'); Array.from(str).forEach(function (ch) { if (ch !== ' ') el.appendChild(h('i', ch)); }); }
    else { el.classList.add('xl-vr'); el.textContent = str; }
    return el;
  }
  /** 程序書封：依書名決定配色與紋樣，書名直排在書名牌上 */
  function rpCover(b, w, hh) {
    var L = rpLook(b), P = L.pal, id = gid(), svg = s('svg', { viewBox: '0 0 60 86', preserveAspectRatio: 'none', width: '100%', height: '100%' }), i;
    svg.appendChild(s('defs', s('linearGradient', { id: id, x1: 0, y1: 0, x2: 1, y2: 1 }, s('stop', { offset: 0, 'stop-color': P[1] }), s('stop', { offset: 1, 'stop-color': P[0] }))));
    svg.appendChild(s('rect', { width: 60, height: 86, fill: 'url(#' + id + ')' }));
    var A = P[2];
    if (L.pat === 0) { svg.appendChild(s('circle', { cx: 41, cy: 30, r: 11, fill: A })); svg.appendChild(s('path', { d: 'M0 62Q16 46 32 58T60 52V86H0z', fill: A, opacity: 0.45 })); svg.appendChild(s('path', { d: 'M0 72Q20 58 38 70T60 66V86H0z', fill: P[0], opacity: 0.7 })); }
    else if (L.pat === 1) { for (i = -2; i < 8; i++) svg.appendChild(s('path', { d: 'M' + (i * 12) + ' 86L' + (i * 12 + 40) + ' 0', stroke: A, 'stroke-width': 3.5, opacity: 0.32 })); }
    else if (L.pat === 2) { for (i = 0; i < 35; i++) svg.appendChild(s('circle', { cx: 30 + (i % 5) * 6.5, cy: 10 + Math.floor(i / 5) * 10.5, r: 1.7 + ((L.hs >> (i % 13)) & 1) * 1.1, fill: A, opacity: 0.55 })); }
    else if (L.pat === 3) { for (i = 0; i < 5; i++) svg.appendChild(s('path', { d: 'M0 ' + (40 + i * 10) + 'q7.5 -7 15 0t15 0t15 0t15 0', fill: 'none', stroke: A, 'stroke-width': 2, opacity: 0.5 })); svg.appendChild(s('circle', { cx: 44, cy: 20, r: 7, fill: A, opacity: 0.85 })); }
    else if (L.pat === 4) { svg.appendChild(s('circle', { cx: 34, cy: 62, r: 25, fill: A, opacity: 0.5 })); svg.appendChild(s('circle', { cx: 45, cy: 22, r: 6.5, fill: A })); svg.appendChild(s('circle', { cx: 34, cy: 62, r: 14, fill: P[0], opacity: 0.5 })); }
    else { svg.appendChild(s('path', { d: 'M22 86L42 44L60 76V86z', fill: A, opacity: 0.55 })); svg.appendChild(s('path', { d: 'M0 86L26 54L48 86z', fill: A, opacity: 0.8 })); svg.appendChild(s('circle', { cx: 46, cy: 22, r: 5, fill: A, opacity: 0.9 })); }
    svg.appendChild(s('rect', { x: 2.5, y: 2.5, width: 55, height: 81, fill: 'none', stroke: P[3], 'stroke-width': 0.6, opacity: 0.35 }));
    var fs = clamp(w * 0.145, 8, 17);
    return h('div.xl-rp-cv', { style: { width: w + 'px', height: hh + 'px' } }, svg, vtx(h('div.xl-rp-ct', { style: { background: P[3], color: P[0], fontSize: fs.toFixed(1) + 'px' } }), String(b.t || '未命名')), b.pg >= b.tot && b.tot > 0 ? h('div.xl-rp-fin', '讀完') : null);
  }
  CSS.push(
    '.xl-rp{position:absolute;inset:0;display:flex;flex-direction:column;padding:11px 12px;gap:7px}',
    '.xl-rp.row{flex-direction:row;gap:11px}',
    '.xl-rp-top{display:flex;gap:11px;flex:none;min-width:0}.xl-rp-top.col{flex-direction:column;align-items:center;gap:7px}',
    '.xl-rp-cvb{position:relative;flex:none;align-self:center}',
    '.xl-rp-cv{position:relative;border-radius:2px 5px 5px 2px;overflow:hidden;box-shadow:0 10px 16px -8px rgba(0,0,0,.6),0 1px 2px rgba(0,0,0,.3);display:block}',
    '.xl-rp-cv svg{display:block;position:absolute;inset:0}',
    '.xl-rp-cv::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.28),rgba(255,255,255,.18) 5%,rgba(0,0,0,.06) 9%,transparent 16%);pointer-events:none}',
    '.xl-vt{display:flex;flex-direction:column;align-items:center;overflow:hidden}.xl-vt i{display:block;flex:none;font-style:normal;line-height:1.14}',
    '.xl-vr{writing-mode:vertical-rl;-webkit-writing-mode:vertical-rl;white-space:nowrap;overflow:hidden;line-height:1.15}',
    '.xl-rp-ct{position:absolute;left:13%;top:8%;max-height:80%;padding:.45em .3em;font-weight:800;border-radius:1.5px;box-shadow:0 1px 2px rgba(0,0,0,.2)}',
    '.xl-rp-fin{position:absolute;right:-22px;top:9px;width:76px;text-align:center;transform:rotate(40deg);background:#E5484D;color:#fff;font-size:9px;font-weight:800;letter-spacing:.14em;line-height:15px;box-shadow:0 1px 3px rgba(0,0,0,.3)}',
    '.xl-rp-badge{position:absolute;right:-9px;bottom:-7px;border-radius:50%;background:var(--xl-bg);box-shadow:0 3px 8px -2px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center}',
    '.xl-rp-badge svg{position:absolute;inset:2px;width:calc(100% - 4px);height:calc(100% - 4px)}.xl-rp-badge b{position:relative;font-size:10px;font-weight:800;letter-spacing:-.03em}',
    '.xl-rp-info{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;gap:3px}',
    '.xl-rp-t{font-size:1.1em;font-weight:800;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xl-rp-t.two{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}',
    '.xl-rp-a{font-size:.8em;color:var(--ink2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.xl-rp-pct{font-size:2em;font-weight:800;line-height:1;letter-spacing:-.02em}.xl-rp-pct small{font-size:.45em;color:var(--ink2);margin-left:2px}',
    '.xl-rp-pg{display:inline-flex;align-items:center;gap:5px;align-self:flex-start;font-size:.88em;font-weight:700;white-space:nowrap;padding:1px 8px 1px 0}.xl-rp-pg svg{opacity:.5}.xl-rp-pg small{color:var(--ink2);font-weight:500}',
    '.xl-rp-est{font-size:.78em;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xl-rp-br{display:flex;align-items:center;gap:6px;flex:none}.xl-rp-br>button{flex:none;width:24px;height:24px;border-radius:50%;background:color-mix(in srgb,var(--ink) 10%,transparent);font-weight:800;display:flex;align-items:center;justify-content:center}',
    '.xl-rp-bar{position:relative;flex:1;min-width:30px;height:20px;cursor:pointer}',
    '.xl-rp-bar u{position:absolute;left:0;right:0;top:7px;height:6px;border-radius:3px;background:color-mix(in srgb,var(--ink) 13%,transparent);overflow:hidden}.xl-rp-bar u i{display:block;height:100%;background:var(--c);border-radius:3px}',
    '.xl-rp-bar em{position:absolute;top:3px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(0,0,0,.4),inset 0 0 0 3px var(--c)}',
    '.xl-rp-shelf{position:relative;flex:1;min-height:34px;min-width:0;display:flex;align-items:flex-end;gap:2px;padding:0 5px 6px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}.xl-rp-shelf::-webkit-scrollbar{display:none}',
    '.xl-rp-shelf::after{content:"";position:absolute;left:0;right:0;bottom:0;height:6px;border-radius:2px;background:linear-gradient(180deg,#C89B6C,#9A6E44);box-shadow:0 4px 6px -2px rgba(0,0,0,.45);pointer-events:none}',
    '.xl-rp-sp{position:relative;flex:none;border-radius:2px 2px 1px 1px;overflow:hidden;display:flex;align-items:center;justify-content:center;transition:transform .2s;box-shadow:inset -2px 0 3px rgba(0,0,0,.22),inset 1.5px 0 0 rgba(255,255,255,.2)}',
    '.xl-rp-sp::before,.xl-rp-sp::after{content:"";position:absolute;left:0;right:0;height:2px;background:var(--ac);opacity:.85}.xl-rp-sp::before{top:9%}.xl-rp-sp::after{bottom:9%}',
    '.xl-rp-sp span{font-size:8.5px;font-weight:800;max-height:74%}',
    '.xl-rp-sp.cur{transform:translateY(-5px);box-shadow:inset -2px 0 3px rgba(0,0,0,.22),0 0 0 1.5px var(--c)}',
    '.xl-rp-sp.fin i{position:absolute;top:0;right:2px;width:4px;height:11px;background:#E5484D;clip-path:polygon(0 0,100% 0,100% 100%,50% 72%,0 100%)}',
    '.xl-rp-plus{flex:none;width:20px;border-radius:3px;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 22%,transparent);color:var(--ink2);margin-left:3px}',
    '.xl-rp-nil{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:var(--ink2);font-size:.9em}'
  );
  X.reg('readprog', {
    name: '閱讀進度', cat: 'life', size: 'M', mat: 'liquid', desc: '小書架：記下讀到第幾頁，預估還要幾天讀完',
    cfg: { cur: 'b1', books: [{ id: 'b1', t: '小王子', a: '聖修伯里', pg: 61, tot: 128, log: [[20420, 20], [20423, 61]] }, { id: 'b2', t: '被討厭的勇氣', a: '岸見一郎', pg: 96, tot: 304, log: [] }, { id: 'b3', t: '湖濱散記', a: '梭羅', pg: 352, tot: 352, log: [] }, { id: 'b4', t: '月亮與六便士', a: '毛姆', pg: 0, tot: 288, log: [] }] },
    mount: function (el, ctx) {
      var S = { ctx: ctx, kk: '', dragPg: null }, T = bag(), R = {};
      function books() { return (Array.isArray(S.ctx.cfg.books) ? S.ctx.cfg.books : []).filter(function (o) { return o && typeof o === 'object' && o.id; }); }
      function cur() { var b = books(), id = S.ctx.cfg.cur; return b.filter(function (x) { return x.id === id; })[0] || b.filter(function (x) { return x.pg < x.tot; })[0] || b[0] || null; }
      function est(b) {
        if (!b || !(b.tot > 0)) return '';
        if (b.pg >= b.tot) return '讀完了，真棒';
        var lg = (Array.isArray(b.log) ? b.log : []).filter(Array.isArray), last = lg[lg.length - 1];
        if (!last || lg.length < 2) return b.pg > 0 ? '再記錄幾天就能預估' : '還沒開始讀';
        var first = lg.filter(function (e) { return last[0] - e[0] <= 14; })[0], span = Math.max(1, last[0] - first[0]), sp = (last[1] - first[1]) / span;
        if (!(sp > 0)) return '再記錄幾天就能預估';
        var days = Math.ceil((b.tot - b.pg) / sp);
        return '一天約 ' + Math.max(1, Math.round(sp)) + ' 頁 · 還要 ' + days + ' 天';
      }
      function commit(id, pg) {
        var done = false, name = '';
        var arr = books().map(function (o) {
          if (o.id !== id) return o;
          pg = clamp(Math.round(pg), 0, o.tot); var lg = (Array.isArray(o.log) ? o.log : []).filter(Array.isArray).map(function (e) { return [e[0], e[1]]; }), dn = dnum(), last = lg[lg.length - 1];
          if (last && last[0] === dn) last[1] = pg; else { if (!lg.length && o.pg > 0 && o.pg !== pg) lg.push([dn - 1, o.pg]); lg.push([dn, pg]); }
          done = pg >= o.tot && o.pg < o.tot; name = o.t;
          return { id: o.id, t: o.t, a: o.a, pg: pg, tot: o.tot, log: lg.slice(-8) };
        });
        S.ctx.set({ books: arr });
        if (done) S.ctx.toast('讀完《' + name + '》了');
      }
      function openForm(b) {
        if (R.sheet) return;
        if (!b && books().length >= 12) { S.ctx.toast('書架最多放 12 本'); return; }
        var t = h('input.csx-in', { type: 'text', maxLength: 24, placeholder: '書名', value: b ? b.t : '', 'aria-label': '書名' });
        var a = h('input.csx-in', { type: 'text', maxLength: 16, placeholder: '作者（可不填）', value: b ? b.a || '' : '', 'aria-label': '作者' });
        var pg = h('input.csx-in', { type: 'text', inputmode: 'numeric', maxLength: 5, placeholder: '讀到', value: b ? String(b.pg) : '', 'aria-label': '目前頁數' });
        var tot = h('input.csx-in', { type: 'text', inputmode: 'numeric', maxLength: 5, placeholder: '總頁數', value: b ? String(b.tot) : '', 'aria-label': '總頁數', onKeydown: function (e) { if (isEnter(e)) ok(); } });
        function ok() {
          var name = t.value.trim().slice(0, 24), tt = clamp(Math.round(+tot.value || 0), 0, 99999), pp = clamp(Math.round(+pg.value || 0), 0, tt || 99999);
          if (!name) { S.ctx.toast('請填書名'); return; }
          if (!(tt > 0)) { S.ctx.toast('請填總頁數'); return; }
          sh.close();
          if (b) {
            var same = pp === b.pg;
            S.ctx.set({ books: books().map(function (o) { return o.id === b.id ? { id: o.id, t: name, a: a.value.trim().slice(0, 16), pg: Math.min(o.pg, tt), tot: tt, log: o.log || [] } : o; }) });
            if (!same) T.t(function () { commit(b.id, pp); }, 30);
          } else {
            var id = uid(); S.ctx.set({ cur: id, books: books().concat([{ id: id, t: name, a: a.value.trim().slice(0, 16), pg: pp, tot: tt, log: pp > 0 ? [[dnum(), pp]] : [] }]).slice(0, 12) });
          }
        }
        var del = b ? h('button.xl-btn.warn', { onClick: function () { sh.close(); S.ctx.set({ books: books().filter(function (o) { return o.id !== b.id; }) }); } }, '刪除') : null;
        var sh = sheet(el, b ? '編輯這本書' : '放一本書上架', [h('div.xl-row', t), h('div.xl-row', a), h('div.xl-row', pg, h('span.xl-lab', '／'), tot, h('span.xl-lab', '頁')), h('div.xl-row', h('i', { style: 'flex:1' }), del, h('button.xl-btn.pri', { onClick: ok }, '儲存'))], function () { R.sheet = null; });
        R.sheet = sh;
      }
      function build() {
        var c = S.ctx, w = c.w, hh = c.h, mode = w >= 300 && hh >= 290 ? 'l' : w >= 300 ? 'm' : hh >= 290 ? 't' : 's';
        X.clear(el); R = {}; S.mode = mode; S.ck = '';
        R.cw = mode === 'l' ? 106 : mode === 'm' ? 84 : mode === 't' ? 96 : clamp(Math.round((hh - 62) * 0.69), 40, 70); R.chh = Math.round(R.cw * 1.45);
        R.cvb = h('button.xl-rp-cvb', { 'aria-label': '換下一本', onClick: function () { var b = books(), i = b.indexOf(cur()); if (b.length > 1) S.ctx.set({ cur: b[(i + 1) % b.length].id }); } });
        R.t = h('div.xl-rp-t' + (mode === 'l' || mode === 's' ? '.two' : '')); R.a = h('div.xl-rp-a'); R.est = h('div.xl-rp-est');
        R.pgT = h('span.csx-num'); R.pg = h('button.xl-rp-pg', { 'aria-label': '修改頁數', onClick: function () { var b = cur(); if (b) openForm(b); } }, R.pgT, icon(I.pen, 11, 2));
        R.fill = h('i'); R.knob = h('em'); R.bar = h('div.xl-rp-bar', { 'aria-label': '拖曳調整進度' }, h('u', R.fill), R.knob);
        drag(R.bar, {
          start: function (e) { var b = cur(); if (!b) return false; var st = { id: b.id, tot: b.tot }; S.dragPg = pgAt(e, b.tot); paintCur(); return st; },
          move: function (e, st) { S.dragPg = pgAt(e, st.tot); paintCur(); },
          end: function (e, st, cancel) { var v = S.dragPg; S.dragPg = null; if (cancel || v == null) { paintCur(); return; } commit(st.id, v); }
        });
        function pgAt(e, tot) { var r = R.bar.getBoundingClientRect(); return Math.round(clamp((e.clientX - r.left - 4) / Math.max(1, r.width - 8), 0, 1) * tot); }
        function stepB(v) { return h('button', { 'aria-label': v > 0 ? '多一頁' : '少一頁', onClick: function () { var b = cur(); if (b) commit(b.id, b.pg + v); } }, v > 0 ? '+' : '−'); }
        R.shelf = h('div.xl-rp-shelf'); X.hot(R.shelf);
        var br = h('div.xl-rp-br', mode === 'l' ? stepB(-1) : null, R.bar, mode === 'l' ? stepB(1) : null);
        if (mode === 'l') {
          R.pct = h('div.xl-rp-pct.csx-num'); R.stat = h('span.csx-sub');
          R.root = h('div.xl-rp', h('div.csx-hd', icon(I.book, 15), h('b', '閱讀進度'), R.stat), h('div.xl-rp-top', R.cvb, h('div.xl-rp-info', { style: 'justify-content:center;gap:5px' }, R.t, R.a, R.pct, R.pg, R.est)), br, R.shelf);
        } else if (mode === 'm') {
          R.root = h('div.xl-rp.row', R.cvb, h('div.xl-rp-info', R.t, R.a, h('div.xl-row', R.pg, h('i', { style: 'flex:1' }), R.est), br, R.shelf));
          R.est.style.textAlign = 'right';
        } else if (mode === 't') {
          R.root = h('div.xl-rp', h('div.xl-rp-top.col', R.cvb, h('div.xl-rp-info', { style: 'flex:none;width:100%;align-items:center;text-align:center' }, R.t, R.a, R.pg)), br, R.est, R.shelf);
          R.pg.style.alignSelf = 'center'; R.est.style.textAlign = 'center';
        } else {
          R.root = h('div.xl-rp', h('div.xl-rp-top', R.cvb, h('div.xl-rp-info', { style: 'justify-content:center' }, R.t, R.pg)), br, R.est);
        }
        R.main = R.root; R.nil = h('div.xl-rp-nil', icon(I.book, 26, 1.6), h('span', '書架空空的'), h('button.xl-btn.pri', { onClick: function () { openForm(null); } }, icon(I.plus, 13, 2.4), '放一本書'));
        R.nil.style.cssText = 'position:absolute;inset:0;display:none;background:none';
        el.appendChild(R.root); el.appendChild(R.nil);
      }
      function paintCur() {
        var b = cur(); if (!b) return;
        var pg = S.dragPg != null ? S.dragPg : b.pg, p = b.tot > 0 ? clamp(pg / b.tot, 0, 1) : 0;
        X.clear(R.pgT); R.pgT.appendChild(document.createTextNode(String(pg))); R.pgT.appendChild(h('small', ' / ' + b.tot + ' 頁'));
        R.fill.style.width = (p * 100).toFixed(1) + '%'; R.knob.style.left = 'calc(4px + (100% - 8px) * ' + p.toFixed(4) + ')';
        if (R.ring) setRing(R.ring, p); if (R.ringT) R.ringT.textContent = Math.round(p * 100) + '%';
        if (R.pct) { X.clear(R.pct); R.pct.appendChild(document.createTextNode(String(Math.round(p * 100)))); R.pct.appendChild(h('small', '%')); }
      }
      function paint() {
        var c = S.ctx, bs = books(), b = cur(), mode = S.mode;
        base(el, c);
        R.root.style.visibility = b ? '' : 'hidden'; R.nil.style.display = b ? 'none' : 'flex';
        if (!b) return;
        var ck = b.id + '|' + b.t + '|' + b.a + '|' + (b.pg >= b.tot);
        if (ck !== S.ck) {
          S.ck = ck; X.clear(R.cvb); R.cvb.appendChild(rpCover(b, R.cw, R.chh));
          var bs2 = mode === 'l' ? 44 : mode === 's' ? 30 : 36; R.ring = ringSvg('xl-ring'); R.ringT = h('b.csx-num');
          R.cvb.appendChild(h('div.xl-rp-badge', { style: { width: bs2 + 'px', height: bs2 + 'px' } }, R.ring, R.ringT)); R.ringT.style.fontSize = (bs2 < 34 ? 8.5 : 10) + 'px';
        }
        R.t.textContent = b.t; R.a.textContent = b.a || '';
        R.est.textContent = est(b);
        paintCur();
        if (R.stat) R.stat.textContent = '在讀 ' + bs.filter(function (x) { return x.pg > 0 && x.pg < x.tot; }).length + ' · 讀完 ' + bs.filter(function (x) { return x.tot > 0 && x.pg >= x.tot; }).length;
        if (mode !== 's') {
          var sh = R.shelf.clientHeight || (mode === 'l' ? 96 : 50), maxH = Math.max(30, sh - 12);
          X.clear(R.shelf);
          bs.forEach(function (x) {
            var L = rpLook(x), P = L.pal, wd = 14 + clamp(Math.round((x.tot || 200) / 80), 0, 8), ht = Math.round(maxH * (0.8 + (L.hs % 21) / 100));
            R.shelf.appendChild(h('button.xl-rp-sp' + (x.id === b.id ? '.cur' : '') + (x.tot > 0 && x.pg >= x.tot ? '.fin' : ''), { 'aria-label': x.t, title: x.t, style: { width: wd + 'px', height: ht + 'px', background: 'linear-gradient(90deg,' + P[0] + ',' + P[1] + ')', color: P[3], '--ac': P[2] }, onClick: function () { if (x.id !== b.id) S.ctx.set({ cur: x.id }); else openForm(x); } }, vtx(h('span'), x.t), h('i')));
          });
          if (bs.length < 12) R.shelf.appendChild(h('button.xl-rp-plus', { 'aria-label': '放一本書上架', style: { height: Math.round(maxH * 0.72) + 'px' }, onClick: function () { openForm(null); } }, icon(I.plus, 12, 2.6)));
        }
      }
      function render() { var c = S.ctx, kk = c.w + 'x' + c.h; if (kk !== S.kk) { if (R.sheet) R.sheet.close(); S.kk = kk; build(); } if (S.dragPg != null) return; paint(); }
      render();
      // 書架高度要等版面排好才量得到，掛上去後再畫一次
      T.t(function () { if (el.isConnected) paint(); }, 60);
      return { update: function (c) { S.ctx = c; render(); }, destroy: function () { T.clear(); } };
    }
  });

  // ══════════ 10. 玻璃生態瓶 terrarium ══════════
  var TR_TH = [0, 2, 5, 9, 14], TR_STAGE = ['發芽', '幼苗', '小株', '成株', '繁茂'];
  var TR_S = {
    spring: { n: '春', fern: '#7CCB6A', leaf: ['#8FD67A', '#6FC06A', '#A9E08C'], moss: ['#7DBB56', '#96CF66', '#69A84B'] },
    summer: { n: '夏', fern: '#48A45A', leaf: ['#3F9E58', '#57B565', '#2F8A4E'], moss: ['#5FA648', '#79BD58', '#4E9440'] },
    autumn: { n: '秋', fern: '#B5A548', leaf: ['#E8833A', '#F2A93B', '#D2542D'], moss: ['#9AAA4A', '#B2BC58', '#869A40'] },
    winter: { n: '冬', fern: '#6F9F84', leaf: ['#9DB8A6', '#B9CDBF', '#86A592'], moss: ['#7FA58A', '#98B9A0', '#6C947A'] }
  };
  function trSeason(k) {
    if (TR_S[k]) return k;
    var m = new Date().getMonth() + 1; return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
  }
  CSS.push(
    '.xl-tr{position:absolute;inset:0}.xl-tr>svg{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:visible}',
    '.xl-tr-sw{transform-box:fill-box;transform-origin:50% 100%;animation:xl-tr-sway 4.8s ease-in-out infinite alternate}',
    '.xl-tr-sw.b{animation-duration:6.2s;animation-delay:-2s}',
    '@keyframes xl-tr-sway{from{transform:rotate(-1.4deg)}to{transform:rotate(1.4deg)}}',
    '.xl-tr-grow{transform-box:fill-box;transform-origin:50% 100%;animation:xl-tr-grow .9s cubic-bezier(.3,1.4,.5,1)}',
    '@keyframes xl-tr-grow{0%{transform:scale(.9,.82)}60%{transform:scale(1.02,1.05)}100%{transform:none}}',
    '.xl-tr-fl{animation:xl-tr-fall var(--du,9s) linear infinite;animation-delay:var(--dl,0s)}',
    '@keyframes xl-tr-fall{0%{transform:translate(0,0) rotate(0deg);opacity:0}8%{opacity:.95}88%{opacity:.95}100%{transform:translate(var(--dx,0),var(--dy,60px)) rotate(var(--rt,90deg));opacity:0}}',
    '.xl-tr-fog{animation:xl-tr-fog 17s ease-in-out infinite}@keyframes xl-tr-fog{0%,100%{opacity:var(--o0,.05)}50%{opacity:var(--o1,.3)}}',
    '.xl-tr-glow{animation:xl-tr-glow 3.4s ease-in-out infinite;animation-delay:var(--dl,0s)}@keyframes xl-tr-glow{0%,100%{opacity:.12;transform:translate(0,0)}50%{opacity:1;transform:translate(var(--dx,4px),var(--dy,-5px))}}',
    '.xl-tr-slide{animation:xl-tr-slide var(--du,11s) ease-in infinite;animation-delay:var(--dl,0s)}@keyframes xl-tr-slide{0%,62%{transform:translateY(0);opacity:.9}96%{opacity:.7}100%{transform:translateY(var(--ty,30px));opacity:0}}',
    '.xl-tr-drop{animation:xl-tr-drop .62s cubic-bezier(.5,0,.9,.6) both;animation-delay:var(--dl,0s)}@keyframes xl-tr-drop{0%{transform:translateY(0);opacity:0}12%{opacity:1}92%{opacity:1}100%{transform:translateY(var(--ty,80px));opacity:0}}',
    '.xl-tr-ring{transform-box:fill-box;transform-origin:50% 50%;animation:xl-tr-ring .55s ease-out both;animation-delay:var(--dl,0s)}@keyframes xl-tr-ring{0%{transform:scale(.15);opacity:0}20%{opacity:.9}100%{transform:scale(1);opacity:0}}',
    '.xl-tr.xl-still *{animation:none!important}.xl-tr.xl-paused *{animation-play-state:paused!important}',
    '.xl-tr-water{position:absolute;right:5px;bottom:5px;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#8FDBFF,#3D97E8);color:#fff;box-shadow:0 6px 12px -4px rgba(30,110,200,.7),inset 0 1px 0 rgba(255,255,255,.6);z-index:3}',
    '.xl-tr-water.sm{width:28px;height:28px;right:3px;bottom:3px}',
    '.xl-tr-water.dry{animation:xl-tr-pulse 1.6s ease-in-out infinite}@keyframes xl-tr-pulse{0%,100%{box-shadow:0 6px 12px -4px rgba(30,110,200,.7),0 0 0 0 rgba(120,200,255,.6)}50%{box-shadow:0 6px 12px -4px rgba(30,110,200,.7),0 0 0 7px rgba(120,200,255,0)}}',
    '.xl-tr-water.done{background:linear-gradient(160deg,#B9C7D6,#8C9DB0);box-shadow:0 5px 10px -5px rgba(0,0,0,.5)}'
  );
  X.reg('terrarium', {
    name: '玻璃生態瓶', cat: 'eco', size: 'T', mat: 'none', desc: '每天澆一次水，看瓶子裡的小植物跟著季節長大',
    cfg: { days: 0, last: '', season: 'auto', name: '' },
    fields: [['name', 'text', '吊牌上的名字'], ['season', 'choice', '季節', 'xl_season']],
    opts: { xl_season: [['auto', '跟著月份'], ['spring', '春'], ['summer', '夏'], ['autumn', '秋'], ['winter', '冬']] },
    mount: function (el, ctx) {
      var S = { ctx: ctx, busy: false, grow: false }, T = bag(), R = {};
      function cfg() { return S.ctx.cfg; }
      function days() { var d = Math.max(0, cfg().days | 0); return !d && S.ctx.mode === 'demo' ? 10 : d; }
      function dry() { var l = X.parseDay(cfg().last); if (!l) return days() > 0 ? 3 : 0; return Math.max(0, dnum() - dnum(l)); }
      function growth() { var d = days(), i; for (i = TR_TH.length - 1; i >= 0; i--) if (d >= TR_TH[i]) return i >= 4 ? 4 : i + (d - TR_TH[i]) / (TR_TH[i + 1] - TR_TH[i]); return 0; }
      function geo() {
        var W = S.ctx.w, H = S.ctx.h, pad = 8, corkH = clamp(H * 0.075, 12, 26), neckW = clamp(W * 0.46, 46, 150), neckH = clamp(H * 0.045, 7, 18);
        var top = pad + corkH * 0.55, by0 = top + neckH, bx0 = pad, bx1 = W - pad, by1 = H - pad - 3, bw = bx1 - bx0, bh = by1 - by0;
        var r = Math.min(bw * 0.3, bh * 0.28, 48), sh = Math.min(bh * 0.22, bw * 0.34), cx = W / 2, n2 = neckW / 2;
        var path = 'M' + (cx - n2) + ' ' + top + 'L' + (cx - n2) + ' ' + by0 + 'C' + (cx - n2) + ' ' + (by0 + sh * 0.55) + ' ' + bx0 + ' ' + (by0 + sh * 0.45) + ' ' + bx0 + ' ' + (by0 + sh) +
          'L' + bx0 + ' ' + (by1 - r) + 'Q' + bx0 + ' ' + by1 + ' ' + (bx0 + r) + ' ' + by1 + 'L' + (bx1 - r) + ' ' + by1 + 'Q' + bx1 + ' ' + by1 + ' ' + bx1 + ' ' + (by1 - r) +
          'L' + bx1 + ' ' + (by0 + sh) + 'C' + bx1 + ' ' + (by0 + sh * 0.45) + ' ' + (cx + n2) + ' ' + (by0 + sh * 0.55) + ' ' + (cx + n2) + ' ' + by0 + 'L' + (cx + n2) + ' ' + top + 'Z';
        return { W: W, H: H, pad: pad, corkH: corkH, neckW: neckW, neckH: neckH, top: top, by0: by0, bx0: bx0, bx1: bx1, by1: by1, bw: bw, bh: bh, r: r, sh: sh, cx: cx, path: path, gy: by1 - bh * 0.25, u: clamp(Math.min(W, H) / 170, 0.7, 2.2) };
      }
      function f1(v) { return (+v).toFixed(1); }
      function fern(g, x, y, Hf, G, wilt, col, r) {
        var n = 3 + Math.round(G * 1.3), i, j, stem = X.mix(col, '#2B4A2E', 0.35);
        for (i = 0; i < n; i++) {
          var u = n === 1 ? 0.5 : i / (n - 1), ang = (u - 0.5) * 2 * (0.9 + wilt * 0.4) + (r() - 0.5) * 0.18, len = Hf * (0.5 + 0.5 * (1 - Math.abs(u - 0.5) * 1.2)) * (0.85 + r() * 0.3);
          var tx = x + Math.sin(ang) * len, ty = y - Math.cos(ang) * len * (1 - wilt * 0.4) + wilt * len * 0.22, qx = x + Math.sin(ang) * len * 0.22, qy = y - len * (0.78 - wilt * 0.22);
          var d1 = '', d2 = '', m = Math.max(4, Math.round(len / 5));
          for (j = 1; j <= m; j++) {
            var t = 0.16 + 0.82 * j / m, a = 1 - t, px = a * a * x + 2 * a * t * qx + t * t * tx, py = a * a * y + 2 * a * t * qy + t * t * ty;
            var dx = 2 * a * (qx - x) + 2 * t * (tx - qx), dy = 2 * a * (qy - y) + 2 * t * (ty - qy), L = Math.sqrt(dx * dx + dy * dy) || 1; dx /= L; dy /= L;
            var ll = (1 - t * 0.72) * len * 0.2 + 1.4, seg = 'M' + f1(px) + ' ' + f1(py) + 'l' + f1(-dy * ll + dx * ll * 0.4) + ' ' + f1(dx * ll + dy * ll * 0.4 + wilt * ll * 0.5) + 'M' + f1(px) + ' ' + f1(py) + 'l' + f1(dy * ll + dx * ll * 0.4) + ' ' + f1(-dx * ll + dy * ll * 0.4 + wilt * ll * 0.5);
            if (t < 0.6) d1 += seg; else d2 += seg;
          }
          g.appendChild(s('path', { d: 'M' + f1(x) + ' ' + f1(y) + 'Q' + f1(qx) + ' ' + f1(qy) + ' ' + f1(tx) + ' ' + f1(ty), fill: 'none', stroke: stem, 'stroke-width': 1.2, 'stroke-linecap': 'round' }));
          g.appendChild(s('path', { d: d1, fill: 'none', stroke: i % 2 ? col : X.mix(col, '#FFFFFF', 0.14), 'stroke-width': 2.5, 'stroke-linecap': 'round' }));
          if (d2) g.appendChild(s('path', { d: d2, fill: 'none', stroke: X.mix(col, '#FFFFFF', 0.2), 'stroke-width': 1.7, 'stroke-linecap': 'round' }));
        }
      }
      function shrub(g, x, y, Hs, G, wilt, P, season, r, floor, lo, hi) {
        var leaf = P.leaf.map(function (c) { return wilt ? X.mix(c, '#A39A6A', wilt * 0.5) : c; }), bark = '#7A5236', i, k;
        if (G < 0.7) {
          var hh2 = Hs * (0.5 + G * 0.6);
          g.appendChild(s('path', { d: 'M' + f1(x) + ' ' + f1(y) + 'q' + f1(wilt * 5) + ' ' + f1(-hh2 * 0.6) + ' ' + f1(wilt * 7) + ' ' + f1(-hh2), fill: 'none', stroke: '#6DB866', 'stroke-width': 1.8, 'stroke-linecap': 'round' }));
          [[-1, leaf[0]], [1, leaf[2]]].forEach(function (q) { var lx = x + wilt * 7 + q[0] * hh2 * 0.3, ly = y - hh2 - hh2 * 0.1 + wilt * 4; g.appendChild(s('ellipse', { cx: f1(lx), cy: f1(ly), rx: f1(hh2 * 0.36), ry: f1(hh2 * 0.17), fill: q[1], transform: 'rotate(' + (q[0] * (-28 + wilt * 50)) + ' ' + f1(lx) + ' ' + f1(ly) + ')' })); });
          return;
        }
        var cr = Math.min(Hs * (0.125 + G * 0.012), (hi - lo) * 0.115), pad2 = cr * 1.25;
        var tw = 1.6 + G * 0.85, topx = clamp(x + Hs * (0.07 + wilt * 0.16), lo + pad2, hi - pad2), topy = y - Hs * 0.7, qx = x - Hs * 0.1, qy = y - Hs * 0.42;
        function at(t) { var a = 1 - t; return [a * a * x + 2 * a * t * qx + t * t * topx, a * a * y + 2 * a * t * qy + t * t * topy]; }
        g.appendChild(s('path', { d: 'M' + f1(x) + ' ' + f1(y) + 'Q' + f1(qx) + ' ' + f1(qy) + ' ' + f1(topx) + ' ' + f1(topy), fill: 'none', stroke: bark, 'stroke-width': f1(tw), 'stroke-linecap': 'round' }));
        var tips = [[topx, topy, 1.25]], nb = Math.min(5, 1 + Math.round(G));
        for (i = 0; i < nb; i++) {
          var p = at(0.34 + 0.5 * i / nb + r() * 0.06), dir = i % 2 ? 1 : -1, bl = Math.min(Hs * (0.2 + r() * 0.14), (hi - lo) * 0.24), bx = clamp(p[0] + dir * bl * 0.95, lo + pad2, hi - pad2), by = p[1] - bl * (0.5 - wilt * 0.55);
          g.appendChild(s('path', { d: 'M' + f1(p[0]) + ' ' + f1(p[1]) + 'Q' + f1(p[0] + dir * bl * 0.5) + ' ' + f1(p[1] - bl * 0.1) + ' ' + f1(bx) + ' ' + f1(by), fill: 'none', stroke: bark, 'stroke-width': f1(tw * 0.55), 'stroke-linecap': 'round' }));
          tips.push([bx, by, 1]);
        }
        tips.forEach(function (tp, ti) {
          var bare = season === 'winter' && ti % 3 === 1, rad = cr * tp[2] * (season === 'winter' ? 0.72 : season === 'summer' ? 1.12 : 1), ox = tp[0], oy = tp[1] + wilt * cr * 0.5;
          if (bare) { for (k = 0; k < 3; k++) g.appendChild(s('circle', { cx: f1(ox + (r() - 0.5) * cr), cy: f1(oy + (r() - 0.5) * cr * 0.6), r: 1.1, fill: '#FFFFFF', opacity: 0.85 })); return; }
          g.appendChild(s('circle', { cx: f1(ox - rad * 0.55), cy: f1(oy + rad * 0.28), r: f1(rad * 0.72), fill: leaf[2] }));
          g.appendChild(s('circle', { cx: f1(ox + rad * 0.58), cy: f1(oy + rad * 0.22), r: f1(rad * 0.74), fill: leaf[0] }));
          g.appendChild(s('circle', { cx: f1(ox), cy: f1(oy - rad * 0.3), r: f1(rad * 0.86), fill: leaf[ti % 2 ? 0 : 1] }));
          g.appendChild(s('circle', { cx: f1(ox - rad * 0.25), cy: f1(oy - rad * 0.55), r: f1(rad * 0.3), fill: '#FFFFFF', opacity: 0.18 }));
          if (season === 'spring' && !wilt) for (k = 0; k < 3; k++) { var fx = ox + (r() - 0.5) * rad * 1.6, fy = oy + (r() - 0.6) * rad * 1.2; g.appendChild(s('circle', { cx: f1(fx), cy: f1(fy), r: f1(1.5 + cr * 0.07), fill: k % 2 ? '#FFC2D6' : '#FFFFFF' })); g.appendChild(s('circle', { cx: f1(fx), cy: f1(fy), r: 0.7, fill: '#F7C948' })); }
          if (season === 'winter') g.appendChild(s('path', { d: 'M' + f1(ox - rad * 0.7) + ' ' + f1(oy - rad * 0.55) + 'q' + f1(rad * 0.7) + ' ' + f1(-rad * 0.75) + ' ' + f1(rad * 1.4) + ' 0q' + f1(-rad * 0.7) + ' ' + f1(rad * 0.3) + ' ' + f1(-rad * 1.4) + ' 0z', fill: '#FFFFFF', opacity: 0.9 }));
        });
        if (season === 'autumn') for (i = 0; i < 5; i++) { var gx = x + (r() - 0.5) * Hs * 0.9, gy2 = floor + 1 + r() * 3; g.appendChild(s('ellipse', { cx: f1(gx), cy: f1(gy2), rx: 2.6, ry: 1.3, fill: P.leaf[i % 3], transform: 'rotate(' + Math.round(r() * 180) + ' ' + f1(gx) + ' ' + f1(gy2) + ')' })); }
      }
      function draw() {
        var c = S.ctx, G0 = geo(), g = G0, lt = c.light, season = trSeason(cfg().season), P = TR_S[season], Gr = growth(), dd = dry(), wilt = dd >= 6 ? 1 : dd >= 3 ? 0.5 : 0, wet = dd === 0 && cfg().last ? 1 : dd === 1 ? 0.55 : dd === 2 ? 0.25 : 0;
        var r = X.rnd(X.hash('tr' + c.id) % 9973 + 11), u = g.u, cid = gid(), gl = gid(), ck = gid(), bl = gid(), i;
        var anim = live(c) && !X.reduced();
        X.clear(el); R = {};
        var svg = s('svg', { viewBox: '0 0 ' + g.W + ' ' + g.H, 'aria-hidden': 'true' });
        svg.appendChild(s('defs',
          s('clipPath', { id: cid }, s('path', { d: g.path })),
          s('linearGradient', { id: gl, x1: 0, y1: 0, x2: 1, y2: 0 }, s('stop', { offset: 0, 'stop-color': '#FFFFFF', 'stop-opacity': lt ? 0.5 : 0.2 }), s('stop', { offset: 0.3, 'stop-color': lt ? '#D3EAF8' : '#CFEFFF', 'stop-opacity': lt ? 0.42 : 0.05 }), s('stop', { offset: 0.75, 'stop-color': lt ? '#D3EAF8' : '#CFEFFF', 'stop-opacity': lt ? 0.46 : 0.07 }), s('stop', { offset: 1, 'stop-color': '#FFFFFF', 'stop-opacity': lt ? 0.55 : 0.18 })),
          s('linearGradient', { id: ck, x1: 0, y1: 0, x2: 1, y2: 0 }, s('stop', { offset: 0, 'stop-color': '#B98B5A' }), s('stop', { offset: 0.45, 'stop-color': '#D9B383' }), s('stop', { offset: 1, 'stop-color': '#A1764A' })),
          s('filter', { id: bl, x: '-30%', y: '-30%', width: '160%', height: '160%' }, s('feGaussianBlur', { stdDeviation: f1(5 * u) }))));
        svg.appendChild(s('ellipse', { cx: g.cx, cy: g.by1 + 2, rx: f1(g.bw * 0.44), ry: 5, fill: '#000000', opacity: lt ? 0.16 : 0.34, filter: 'url(#' + bl + ')' }));
        svg.appendChild(s('path', { d: g.path, fill: 'url(#' + gl + ')' }));
        var IN = s('g', { 'clip-path': 'url(#' + cid + ')' }); svg.appendChild(IN);
        // 背景微光
        IN.appendChild(s('ellipse', { cx: g.cx, cy: f1(g.gy - g.bh * 0.2), rx: f1(g.bw * 0.5), ry: f1(g.bh * 0.34), fill: season === 'winter' ? '#DDEBFF' : season === 'autumn' ? '#FFE2B8' : '#E9FFD8', opacity: lt ? 0.3 : 0.1, filter: 'url(#' + bl + ')' }));
        // 土層：排水石、炭、土
        var soil = X.mix('#93694C', '#5A3B2B', wet), gy = g.gy, hill = 5 * u;
        IN.appendChild(s('path', { d: 'M' + (g.bx0 - 2) + ' ' + f1(gy + 2) + 'Q' + f1(g.cx - g.bw * 0.2) + ' ' + f1(gy - hill) + ' ' + g.cx + ' ' + f1(gy - hill * 0.4) + 'T' + (g.bx1 + 2) + ' ' + f1(gy + 1) + 'V' + (g.by1 + 2) + 'H' + (g.bx0 - 2) + 'Z', fill: soil }));
        for (i = 0; i < 26; i++) IN.appendChild(s('circle', { cx: f1(g.bx0 + r() * g.bw), cy: f1(gy + 5 + r() * (g.by1 - gy - g.bh * 0.1)), r: f1(0.6 + r() * 1.1), fill: i % 3 ? X.mix(soil, '#000000', 0.25) : X.mix(soil, '#FFFFFF', 0.22) }));
        var pebY = g.by1 - g.bh * 0.085;
        IN.appendChild(s('path', { d: 'M' + (g.bx0 - 2) + ' ' + f1(pebY - 2.5) + 'q' + f1(g.bw * 0.25) + ' 3 ' + f1(g.bw * 0.5) + ' 0t' + f1(g.bw * 0.5 + 4) + ' 0V' + (g.by1 + 2) + 'H' + (g.bx0 - 2) + 'Z', fill: '#2F2A2A' }));
        IN.appendChild(s('rect', { x: g.bx0 - 2, y: f1(pebY), width: g.bw + 4, height: f1(g.by1 - pebY + 2), fill: '#8E867B' }));
        for (i = 0; i < Math.round(g.bw / 6.5); i++) { var px = g.bx0 + (i + 0.5) * 6.5 + (r() - 0.5) * 3, py = pebY + 3 + r() * (g.by1 - pebY - 5); IN.appendChild(s('ellipse', { cx: f1(px), cy: f1(py), rx: f1(2.6 + r() * 2.2), ry: f1(2 + r() * 1.4), fill: ['#B8B0A4', '#9C9488', '#CFC8BC', '#7F776C'][i % 4] })); }
        if (wet > 0.5) IN.appendChild(s('path', { d: 'M' + f1(g.bx0 + g.bw * 0.2) + ' ' + f1(gy + 1) + 'q' + f1(g.bw * 0.3) + ' ' + f1(-hill) + ' ' + f1(g.bw * 0.6) + ' 0', fill: 'none', stroke: '#BFE6FF', 'stroke-width': 1.2, opacity: 0.35, 'stroke-linecap': 'round' }));
        // 石頭
        function rock(x, y, sz, tone) {
          IN.appendChild(s('path', { d: 'M' + f1(x - sz) + ' ' + f1(y + 2) + 'l' + f1(sz * 0.25) + ' ' + f1(-sz * 0.75) + 'l' + f1(sz * 0.7) + ' ' + f1(-sz * 0.35) + 'l' + f1(sz * 0.75) + ' ' + f1(sz * 0.3) + 'l' + f1(sz * 0.3) + ' ' + f1(sz * 0.8) + 'z', fill: tone, stroke: tone, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
          IN.appendChild(s('path', { d: 'M' + f1(x - sz * 0.72) + ' ' + f1(y - sz * 0.7) + 'l' + f1(sz * 0.68) + ' ' + f1(-sz * 0.34) + 'l' + f1(sz * 0.3) + ' ' + f1(sz * 0.5) + 'l' + f1(-sz * 0.8) + ' ' + f1(sz * 0.22) + 'z', fill: '#FFFFFF', opacity: 0.2 }));
          if (season === 'winter') IN.appendChild(s('path', { d: 'M' + f1(x - sz * 0.8) + ' ' + f1(y - sz * 0.62) + 'l' + f1(sz * 0.74) + ' ' + f1(-sz * 0.42) + 'l' + f1(sz * 0.78) + ' ' + f1(sz * 0.3) + 'q' + f1(-sz * 0.7) + ' ' + f1(sz * 0.16) + ' ' + f1(-sz * 1.52) + ' ' + f1(sz * 0.12) + 'z', fill: '#FFFFFF', stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
        }
        rock(g.cx + g.bw * 0.31, gy + 1, 9 * u, '#8D8A93'); rock(g.cx - g.bw * 0.37, gy + 2, 5.5 * u, '#A29E9A');
        // 苔蘚
        [0.1, 0.3, 0.52, 0.72, 0.9].forEach(function (q, k2) {
          var mx = g.bx0 + g.bw * q + (r() - 0.5) * 6, my = gy - hill * (1 - Math.abs(q - 0.4) * 1.6) * 0.5 + 2, rx = (12 + r() * 9) * u, ry = (4.5 + r() * 3) * u;
          IN.appendChild(s('ellipse', { cx: f1(mx), cy: f1(my), rx: f1(rx), ry: f1(ry), fill: P.moss[k2 % 3] }));
          for (var z = 0; z < 6; z++) IN.appendChild(s('circle', { cx: f1(mx + (r() - 0.5) * rx * 1.5), cy: f1(my - r() * ry * 0.7), r: f1(0.8 + r() * 0.8), fill: X.mix(P.moss[k2 % 3], '#FFFFFF', 0.28) }));
          if (season === 'winter' && k2 % 2 === 0) IN.appendChild(s('ellipse', { cx: f1(mx), cy: f1(my - ry * 0.55), rx: f1(rx * 0.7), ry: f1(ry * 0.42), fill: '#FFFFFF', opacity: 0.92 }));
        });
        // 植物
        var avail = gy - (g.by0 + g.sh * 0.75), hMax = avail * (0.26 + 0.7 * Gr / 4), fernCol = wilt ? X.mix(P.fern, '#A8A05E', wilt * 0.55) : P.fern;
        var gA = s('g', { class: anim ? 'xl-tr-sw' : '' }), gB = s('g', { class: anim ? 'xl-tr-sw b' : '' });
        fern(gA, g.cx - g.bw * 0.2, gy + 1, hMax * 0.74, Gr, wilt, fernCol, r);
        shrub(gB, g.cx + g.bw * 0.1, gy, hMax, Gr, wilt, P, season, r, gy, g.bx0 + 3, g.bx1 - 3);
        var plants = s('g', { class: S.grow && anim ? 'xl-tr-grow' : '' }, gA, gB); S.grow = false;
        IN.appendChild(plants);
        // 小草與季節小物
        var tufts = '', nT = 4 + Math.round(Gr);
        for (i = 0; i < nT; i++) { var gx = g.bx0 + g.bw * (0.08 + 0.84 * r()), bl2 = (5 + r() * 6 + Gr * 1.4) * u * (1 - wilt * 0.3); for (var b = -1; b <= 1; b++) tufts += 'M' + f1(gx + b * 1.6) + ' ' + f1(gy + 2) + 'q' + f1(b * 1.5 + wilt * 3) + ' ' + f1(-bl2 * 0.6) + ' ' + f1(b * 3.4 + wilt * 5) + ' ' + f1(-bl2 * (b ? 0.8 : 1)); }
        IN.appendChild(s('path', { d: tufts, fill: 'none', stroke: X.mix(fernCol, '#FFFFFF', 0.1), 'stroke-width': 1.3, 'stroke-linecap': 'round' }));
        if (season === 'autumn' && Gr >= 1) [[0.5, 1], [0.58, 0.7]].forEach(function (q) { var mx = g.bx0 + g.bw * q[0], sz = 4.2 * u * q[1]; IN.appendChild(s('rect', { x: f1(mx - sz * 0.22), y: f1(gy - sz * 1.1), width: f1(sz * 0.44), height: f1(sz * 1.3), rx: 1, fill: '#F4E9D8' })); IN.appendChild(s('path', { d: 'M' + f1(mx - sz) + ' ' + f1(gy - sz) + 'a' + f1(sz) + ' ' + f1(sz * 0.9) + ' 0 0 1 ' + f1(sz * 2) + ' 0z', fill: '#D9534F' })); IN.appendChild(s('circle', { cx: f1(mx - sz * 0.35), cy: f1(gy - sz * 1.4), r: f1(sz * 0.16), fill: '#FFFFFF' })); IN.appendChild(s('circle', { cx: f1(mx + sz * 0.4), cy: f1(gy - sz * 1.25), r: f1(sz * 0.13), fill: '#FFFFFF' })); });
        if (season === 'spring') for (i = 0; i < 4; i++) { var fx = g.bx0 + g.bw * (0.12 + r() * 0.76), fy = gy - 1 - r() * 2; IN.appendChild(s('path', { d: 'M' + f1(fx) + ' ' + f1(fy + 3) + 'v' + f1(-5 * u), stroke: '#5EAE5C', 'stroke-width': 1 })); IN.appendChild(s('circle', { cx: f1(fx), cy: f1(fy - 5 * u + 2), r: f1(1.8 * u), fill: ['#FFD1E0', '#FFF1A8', '#FFFFFF', '#D9C8FF'][i] })); IN.appendChild(s('circle', { cx: f1(fx), cy: f1(fy - 5 * u + 2), r: f1(0.7 * u), fill: '#F2B63A' })); }
        // 會動的季節效果
        var FX = s('g'); IN.appendChild(FX);
        var airTop = g.by0 + g.sh * 0.5, airH = gy - airTop;
        function faller(node, x, du, dl, dx, rt) { node.setAttribute('class', 'xl-tr-fl'); node.setAttribute('style', '--du:' + du + 's;--dl:' + dl + 's;--dx:' + dx + 'px;--dy:' + f1(airH * 0.95) + 'px;--rt:' + rt + 'deg'); FX.appendChild(s('g', { transform: 'translate(' + f1(x) + ' ' + f1(anim ? airTop : airTop + r() * airH * 0.8) + ')' }, node)); }
        if (season === 'winter') for (i = 0; i < 11; i++) faller(s('circle', { r: f1(0.9 + r() * 1.1), fill: '#FFFFFF', opacity: 0.9 }), g.bx0 + 8 + r() * (g.bw - 16), f1(7 + r() * 6), f1(-r() * 12), Math.round((r() - 0.5) * 16), 0);
        if (season === 'autumn') for (i = 0; i < 3; i++) faller(s('ellipse', { rx: 3, ry: 1.5, fill: P.leaf[i % 3], opacity: 0.95 }), g.cx + (r() - 0.3) * g.bw * 0.5, f1(8 + r() * 4), f1(-r() * 10), Math.round((r() - 0.5) * 30), 300);
        if (season === 'spring') for (i = 0; i < 3; i++) faller(s('ellipse', { rx: 2.2, ry: 1.2, fill: '#FFC8DA', opacity: 0.95 }), g.cx + (r() - 0.3) * g.bw * 0.5, f1(9 + r() * 4), f1(-r() * 11), Math.round((r() - 0.5) * 34), 220);
        if (season === 'summer') for (i = 0; i < 3; i++) FX.appendChild(s('circle', { class: 'xl-tr-glow', cx: f1(g.bx0 + g.bw * (0.2 + r() * 0.6)), cy: f1(airTop + airH * (0.25 + r() * 0.55)), r: f1(1.5 * u), fill: '#F6FF9A', style: '--dl:' + f1(-r() * 3) + 's;--dx:' + Math.round((r() - 0.5) * 12) + 'px;--dy:' + Math.round(-3 - r() * 6) + 'px;filter:drop-shadow(0 0 3px #E8FF6A)' }));
        R.rain = s('g'); IN.appendChild(R.rain);
        // 玻璃：霧氣、水珠、結霜、高光
        IN.appendChild(s('ellipse', { class: 'xl-tr-fog', cx: f1(g.cx + g.bw * 0.12), cy: f1(airTop + airH * 0.3), rx: f1(g.bw * 0.34), ry: f1(airH * 0.26), fill: '#FFFFFF', filter: 'url(#' + bl + ')', style: '--o0:' + (wet > 0.5 ? 0.12 : 0.03) + ';--o1:' + (wet > 0.5 ? 0.32 : 0.17), opacity: wet > 0.5 ? 0.2 : 0.08 }));
        var nD = 5 + (wet > 0.5 ? 7 : 0) + (season === 'summer' ? 2 : 0);
        for (i = 0; i < nD; i++) {
          var side = i % 2, dx2 = side ? g.bx1 - 6 - r() * g.bw * 0.2 : g.bx0 + 6 + r() * g.bw * 0.2, dy2 = airTop + r() * airH * 0.8, rr2 = (1 + r() * 1.5) * Math.min(u, 1.4);
          var dg = s('g', { class: i % 3 === 0 ? 'xl-tr-slide' : '', style: '--du:' + f1(9 + r() * 8) + 's;--dl:' + f1(-r() * 14) + 's;--ty:' + Math.round(14 + r() * 26) + 'px' }, s('ellipse', { cx: f1(dx2), cy: f1(dy2), rx: f1(rr2), ry: f1(rr2 * 1.25), fill: '#EAF8FF', opacity: 0.5, stroke: '#FFFFFF', 'stroke-width': 0.5 }), s('circle', { cx: f1(dx2 - rr2 * 0.3), cy: f1(dy2 - rr2 * 0.4), r: f1(rr2 * 0.3), fill: '#FFFFFF', opacity: 0.95 }));
          IN.appendChild(dg);
        }
        if (season === 'winter') {
          [[g.bx0, g.by0 + g.sh * 0.8, 1], [g.bx1, g.by0 + g.sh * 0.9, -1], [g.bx0, gy - 6, 1], [g.bx1, gy - 16, -1]].forEach(function (q) { IN.appendChild(s('ellipse', { cx: q[0], cy: f1(q[1]), rx: f1(g.bw * 0.2), ry: f1(g.bh * 0.11), fill: '#FFFFFF', opacity: 0.4, filter: 'url(#' + bl + ')' })); });
          var fr = '';
          for (i = 0; i < 7; i++) { var kx = i % 2 ? g.bx1 - 7 - r() * 12 : g.bx0 + 7 + r() * 12, ky = airTop + r() * airH * 0.7, ks = 2.2 + r() * 2; fr += 'M' + f1(kx - ks) + ' ' + f1(ky) + 'h' + f1(ks * 2) + 'M' + f1(kx) + ' ' + f1(ky - ks) + 'v' + f1(ks * 2) + 'M' + f1(kx - ks * 0.7) + ' ' + f1(ky - ks * 0.7) + 'l' + f1(ks * 1.4) + ' ' + f1(ks * 1.4) + 'M' + f1(kx + ks * 0.7) + ' ' + f1(ky - ks * 0.7) + 'l' + f1(-ks * 1.4) + ' ' + f1(ks * 1.4); }
          IN.appendChild(s('path', { d: fr, stroke: '#FFFFFF', 'stroke-width': 0.7, 'stroke-linecap': 'round', opacity: 0.8, fill: 'none' }));
        }
        var hiA = lt ? 0.75 : 0.5;
        svg.appendChild(s('path', { d: 'M' + (g.bx0 + 6.5) + ' ' + f1(g.by0 + g.sh + 4) + 'V' + f1(g.by1 - g.r - 2), stroke: '#FFFFFF', 'stroke-width': f1(3.2 * Math.min(u, 1.5)), 'stroke-linecap': 'round', opacity: hiA, fill: 'none' }));
        svg.appendChild(s('path', { d: 'M' + (g.bx0 + 13) + ' ' + f1(g.by0 + g.sh + 14) + 'V' + f1(g.by0 + g.sh + 14 + g.bh * 0.16), stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: hiA * 0.5, fill: 'none' }));
        svg.appendChild(s('path', { d: 'M' + (g.bx1 - 6) + ' ' + f1(g.by1 - g.r - 6) + 'V' + f1(g.by1 - g.r - 6 - g.bh * 0.2), stroke: '#FFFFFF', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: hiA * 0.55, fill: 'none' }));
        svg.appendChild(s('path', { d: 'M' + f1(g.bx0 + g.r * 0.7) + ' ' + f1(g.by1 - 4.5) + 'H' + f1(g.bx1 - g.r * 0.7), stroke: '#FFFFFF', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: lt ? 0.5 : 0.22, fill: 'none' }));
        svg.appendChild(s('path', { d: g.path, fill: 'none', stroke: lt ? '#5F86A4' : '#FFFFFF', 'stroke-opacity': lt ? 0.78 : 0.62, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }));
        // 瓶口、軟木塞、麻繩與吊牌
        var n2 = g.neckW / 2, ct = g.pad, cb = g.top + g.corkH * 0.4;
        svg.appendChild(s('path', { d: 'M' + f1(g.cx - n2 * 1.0) + ' ' + ct + 'Q' + g.cx + ' ' + (ct - 2.5) + ' ' + f1(g.cx + n2 * 1.0) + ' ' + ct + 'L' + f1(g.cx + n2 * 0.86) + ' ' + f1(cb) + 'H' + f1(g.cx - n2 * 0.86) + 'Z', fill: 'url(#' + ck + ')', stroke: '#8A623C', 'stroke-width': 0.8, 'stroke-linejoin': 'round' }));
        for (i = 0; i < 12; i++) svg.appendChild(s('circle', { cx: f1(g.cx + (r() - 0.5) * g.neckW * 0.8), cy: f1(ct + 2 + r() * (g.top - ct - 3)), r: f1(0.5 + r() * 0.8), fill: '#7E5836', opacity: 0.55 }));
        svg.appendChild(s('rect', { x: f1(g.cx - n2 - 3), y: f1(g.top - 2.2), width: f1(g.neckW + 6), height: 5, rx: 2.5, fill: lt ? '#E4F1FA' : '#FFFFFF', 'fill-opacity': lt ? 0.9 : 0.34, stroke: lt ? '#7FA0B8' : '#FFFFFF', 'stroke-opacity': 0.65, 'stroke-width': 1 }));
        var ty = g.top + 5 + g.neckH * 0.35;
        svg.appendChild(s('path', { d: 'M' + f1(g.cx - n2 - 1) + ' ' + f1(ty) + 'h' + f1(g.neckW + 2) + 'M' + f1(g.cx - n2 - 1) + ' ' + f1(ty + 2.2) + 'h' + f1(g.neckW + 2), stroke: '#C9A26B', 'stroke-width': 1.4, 'stroke-linecap': 'round' }));
        var tagW = clamp(g.W * 0.27, 38, 56), tagH = tagW * 0.56, tgx = g.cx + n2 - 2, name = String(cfg().name || '').slice(0, 5);
        var tag = s('g', { transform: 'translate(' + f1(tgx) + ' ' + f1(ty + 1) + ') rotate(' + (g.H > g.W * 1.4 ? 16 : 10) + ')' },
          s('path', { d: 'M0 0q2 ' + f1(tagH * 0.35) + ' 6 ' + f1(tagH * 0.42), stroke: '#C9A26B', 'stroke-width': 1, fill: 'none' }),
          s('path', { d: 'M4 ' + f1(tagH * 0.4) + 'l5 -4h' + f1(tagW - 9) + 'a2 2 0 0 1 2 2v' + f1(tagH - 4) + 'a2 2 0 0 1 -2 2h' + f1(-(tagW - 9)) + 'l-5 -4z', fill: '#F3E3C3', stroke: '#C9A26B', 'stroke-width': 0.8, 'stroke-linejoin': 'round', transform: 'translate(0 ' + f1(-tagH * 0.0) + ')' }),
          s('circle', { cx: 9, cy: f1(tagH * 0.4 + tagH * 0.5 - 4), r: 1.4, fill: '#C9A26B' }),
          s('text', { x: f1(13 + (tagW - 15) / 2), y: f1(tagH * 0.4 + tagH * 0.36 - 3), 'text-anchor': 'middle', 'font-size': f1(tagW * 0.185), 'font-weight': 800, fill: '#6B4A2A' }, name || ('第 ' + days() + ' 天')),
          s('text', { x: f1(13 + (tagW - 15) / 2), y: f1(tagH * 0.4 + tagH * 0.78 - 3), 'text-anchor': 'middle', 'font-size': f1(tagW * 0.15), fill: '#8C6A45' }, wilt ? '口渴了' : (name ? '第 ' + days() + ' 天' : P.n + ' · ' + TR_STAGE[Math.min(4, Math.floor(Gr + 0.001))])));
        svg.appendChild(tag);
        var doneToday = dd === 0 && !!cfg().last;
        R.btn = h('button.xl-tr-water' + (Math.min(g.W, g.H) < 200 && g.H < 260 ? '.sm' : '') + (wilt && anim ? '.dry' : '') + (doneToday ? '.done' : ''), { 'aria-label': doneToday ? '今天澆過水了' : '澆水', onClick: water }, icon(I.drop, 16, 2));
        R.root = h('div.xl-tr' + (anim ? '' : '.xl-still') + (S.paused ? '.xl-paused' : ''), svg, R.btn);
        R.g = g; el.appendChild(R.root);
      }
      function water() {
        if (S.busy) return;
        var c = cfg(), td = X.dayKey(), first = c.last !== td, g = R.g, i;
        function commit() {
          S.busy = false;
          if (first) { S.grow = true; S.ctx.set({ days: Math.min(9999, (c.days | 0) + 1), last: td }); S.ctx.toast('澆水了，今天是第 ' + ((c.days | 0) + 1) + ' 天'); }
          else S.ctx.toast('今天澆過了，明天再來');
        }
        if (X.reduced() || !R.rain) { commit(); return; }
        S.busy = true;
        var top = g.by0 + g.sh * 0.35, fall = g.gy - top - 4;
        for (i = 0; i < 9; i++) {
          var x = g.bx0 + g.bw * (0.18 + Math.random() * 0.64), dl = (i * 0.085).toFixed(2);
          R.rain.appendChild(s('path', { class: 'xl-tr-drop', d: 'M' + f1(x) + ' ' + f1(top) + 'c2.4 3.4 3.4 5 3.4 6.6a3.4 3.4 0 0 1 -6.8 0c0 -1.6 1 -3.2 3.4 -6.6z', fill: '#8FD6FF', stroke: '#FFFFFF', 'stroke-width': 0.6, style: '--dl:' + dl + 's;--ty:' + f1(fall) + 'px' }));
          R.rain.appendChild(s('ellipse', { class: 'xl-tr-ring', cx: f1(x), cy: f1(g.gy), rx: 7, ry: 2.4, fill: 'none', stroke: '#CFEFFF', 'stroke-width': 1.2, style: '--dl:' + (+dl + 0.56).toFixed(2) + 's' }));
        }
        T.t(commit, 1500);
      }
      function render() { if (S.busy) { S.again = true; return; } draw(); }
      render();
      return {
        update: function (c) { S.ctx = c; S.busy = false; draw(); },
        tick: function () { var d = X.dayKey(); if (d !== S.day) { if (S.day && !S.busy) draw(); S.day = d; } },
        pause: function (v) { S.paused = !!v; if (R.root) R.root.classList.toggle('xl-paused', S.paused); },
        destroy: function () { T.clear(); }
      };
    }
  });

  // ══════════ 11. 桌面水族館 aquascape ══════════
  var TAU = Math.PI * 2;
  // 六種原創魚：長度、速度、合群程度、喜歡待的水層（0 水面～1 砂面）
  var AQ_FISH = {
    neon: { n: '霓光小魚', L: 15, sp: 46, sch: 1, zone: [0.18, 0.7] },
    peach: { n: '蜜桃球', L: 24, sp: 26, sch: 0.3, zone: [0.3, 0.82] },
    angel: { n: '月紋天使', L: 26, sp: 21, sch: 0.4, zone: [0.2, 0.68] },
    betta: { n: '琉璃鬥尾', L: 28, sp: 19, sch: 0, zone: [0.12, 0.6] },
    puff: { n: '斑點河豚仔', L: 18, sp: 23, sch: 0.15, zone: [0.3, 0.8] },
    cat: { n: '海苔鯰', L: 25, sp: 17, sch: 0.1, zone: [0.9, 0.99] }
  };
  var AQ_FK = ['neon', 'peach', 'angel', 'betta', 'puff', 'cat'];
  var AQ_DECO = {
    grass: { n: '水草', w: 30, h: 70 }, broad: { n: '皇冠草', w: 48, h: 46 }, red: { n: '紅絲草', w: 32, h: 60 }, rock: { n: '石頭', w: 58, h: 26 }, wood: { n: '沉木', w: 68, h: 50 },
    shell: { n: '貝殼', w: 28, h: 16 }, castle: { n: '小城堡', w: 54, h: 60, bub: [0, -8] }, coral: { n: '珊瑚', w: 42, h: 38 }, star: { n: '海星', w: 26, h: 16 }, pot: { n: '陶罐', w: 42, h: 26, bub: [15, -16] }
  };
  var AQ_DK = ['grass', 'broad', 'red', 'rock', 'wood', 'shell', 'castle', 'coral', 'star', 'pot'];
  var AQ_SAND = { gold: ['#F3DFA8', '#D6B56E', '#B8975A'], white: ['#F7F2E8', '#D9CFBB', '#BDB29C'], black: ['#55535C', '#2E2C35', '#1E1D24'], pink: ['#F9D5D8', '#E3A9B1', '#C98A95'] };
  var AQ_LIGHT = {
    day: { n: '日光', w: ['#8FE3F5', '#35ACDC', '#0F64A6', '#083C70'], ray: '255,255,255' },
    warm: { n: '暖陽', w: ['#FFE9B5', '#7FD2BD', '#2B8D9B', '#184C6A'], ray: '255,236,170' },
    moon: { n: '月夜', w: ['#40549A', '#1F2F68', '#101A42', '#070C24'], ray: '170,200,255' },
    aurora: { n: '極光', w: ['#8CF2D2', '#3FA6CB', '#4C59C2', '#291E66'], ray: '190,255,225' }
  };
  function aqEye(g, x, y, r) {
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.fillStyle = '#1B1B2A'; g.beginPath(); g.arc(x + r * 0.2, y, r * 0.58, 0, TAU); g.fill();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x + r * 0.38, y - r * 0.3, r * 0.22, 0, TAU); g.fill();
  }
  function aqTail(g, x, L, wag, spread, col) {
    g.save(); g.translate(x, 0); g.rotate(wag); g.fillStyle = col; g.beginPath(); g.moveTo(L * 0.04, 0);
    g.quadraticCurveTo(-L * 0.16, -spread * 0.4, -L * 0.3, -spread); g.quadraticCurveTo(-L * 0.19, 0, -L * 0.3, spread); g.quadraticCurveTo(-L * 0.16, spread * 0.4, L * 0.04, 0); g.fill(); g.restore();
  }
  function aqDots(g, L, list) { list.forEach(function (d) { g.beginPath(); g.arc(L * d[0], L * d[1], L * d[2], 0, TAU); g.fill(); }); }
  // 魚都畫成頭朝右、中心在 (0,0)；w 是尾巴擺動（-1～1），v 是花色（0／1）
  var AQ_DRAW = {
    neon: function (g, L, w, v, t, lite) {
      aqTail(g, -L * 0.42, L, w * 0.5, L * 0.2, 'rgba(215,242,255,.72)');
      var gr = g.createLinearGradient(0, -L * 0.17, 0, L * 0.17); gr.addColorStop(0, '#6787B0'); gr.addColorStop(0.45, '#E6F6FF'); gr.addColorStop(1, '#FAFDFF');
      g.fillStyle = gr; g.beginPath(); g.moveTo(L * 0.5, 0); g.bezierCurveTo(L * 0.3, -L * 0.21, -L * 0.2, -L * 0.2, -L * 0.46, -L * 0.035); g.lineTo(-L * 0.46, L * 0.035); g.bezierCurveTo(-L * 0.2, L * 0.2, L * 0.3, L * 0.2, L * 0.5, 0); g.fill();
      g.fillStyle = v ? '#FF9A3D' : '#FF4A5E'; g.beginPath(); g.moveTo(-L * 0.04, L * 0.03); g.quadraticCurveTo(-L * 0.25, L * 0.02, -L * 0.45, 0); g.quadraticCurveTo(-L * 0.25, L * 0.15, -L * 0.04, L * 0.135); g.fill();
      g.strokeStyle = v ? '#7CFFB2' : '#39E8FF'; g.lineWidth = L * 0.075; g.lineCap = 'round';
      if (!lite) { g.shadowColor = g.strokeStyle; g.shadowBlur = 5; }
      g.beginPath(); g.moveTo(L * 0.3, -L * 0.035); g.quadraticCurveTo(0, -L * 0.075, -L * 0.36, -L * 0.012); g.stroke(); g.shadowBlur = 0;
      aqEye(g, L * 0.33, -L * 0.03, L * 0.06);
    },
    peach: function (g, L, w, v) {
      var c1 = v ? '#FFE08A' : '#FFC4A8', c2 = v ? '#FFAE45' : '#FF8E70';
      g.save(); g.translate(-L * 0.34, 0); g.rotate(w * 0.45); g.fillStyle = v ? 'rgba(255,196,96,.82)' : 'rgba(255,154,124,.82)';
      g.beginPath(); g.moveTo(L * 0.05, 0); g.bezierCurveTo(-L * 0.15, -L * 0.3, -L * 0.44, -L * 0.36, -L * 0.4, -L * 0.1); g.quadraticCurveTo(-L * 0.3, 0, -L * 0.4, L * 0.1); g.bezierCurveTo(-L * 0.44, L * 0.36, -L * 0.15, L * 0.3, L * 0.05, 0); g.fill(); g.restore();
      g.fillStyle = c2; g.beginPath(); g.moveTo(L * 0.12, -L * 0.33); g.quadraticCurveTo(-L * 0.06, -L * 0.58, -L * 0.28, -L * 0.28); g.fill();
      var gr = g.createRadialGradient(L * 0.1, -L * 0.12, L * 0.04, 0, 0, L * 0.48); gr.addColorStop(0, '#FFF3E8'); gr.addColorStop(0.5, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, L * 0.44, L * 0.38, 0, 0, TAU); g.fill();
      g.save(); g.translate(L * 0.04, L * 0.13); g.rotate(0.5 + w * 0.5); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(-L * 0.1, 0, L * 0.13, L * 0.06, 0, 0, TAU); g.fill(); g.restore();
      g.fillStyle = 'rgba(255,84,110,.34)'; g.beginPath(); g.ellipse(L * 0.2, L * 0.09, L * 0.075, L * 0.045, 0, 0, TAU); g.fill();
      aqEye(g, L * 0.24, -L * 0.08, L * 0.088);
    },
    angel: function (g, L, w, v) {
      var body = v ? '#FFE9B8' : '#F3F1E7', fin = v ? 'rgba(255,220,150,.86)' : 'rgba(226,228,240,.86)';
      g.fillStyle = fin;
      g.beginPath(); g.moveTo(L * 0.12, -L * 0.3); g.quadraticCurveTo(-L * 0.05, -L * 0.75, -L * 0.42, -L * 0.92 + w * L * 0.06); g.quadraticCurveTo(-L * 0.25, -L * 0.5, -L * 0.22, -L * 0.25); g.fill();
      g.beginPath(); g.moveTo(L * 0.12, L * 0.3); g.quadraticCurveTo(-L * 0.05, L * 0.75, -L * 0.42, L * 0.92 - w * L * 0.06); g.quadraticCurveTo(-L * 0.25, L * 0.5, -L * 0.22, L * 0.25); g.fill();
      aqTail(g, -L * 0.3, L, w * 0.45, L * 0.2, fin);
      g.strokeStyle = fin; g.lineWidth = L * 0.026; g.lineCap = 'round'; g.beginPath(); g.moveTo(L * 0.12, L * 0.28); g.quadraticCurveTo(L * 0.1, L * 0.6, -L * 0.05 + w * L * 0.07, L * 0.86); g.moveTo(L * 0.06, L * 0.3); g.quadraticCurveTo(L * 0.02, L * 0.6, -L * 0.14 + w * L * 0.07, L * 0.8); g.stroke();
      g.fillStyle = body; g.beginPath(); g.moveTo(L * 0.43, 0); g.quadraticCurveTo(L * 0.2, -L * 0.4, -L * 0.05, -L * 0.4); g.quadraticCurveTo(-L * 0.3, -L * 0.3, -L * 0.34, 0); g.quadraticCurveTo(-L * 0.3, L * 0.3, -L * 0.05, L * 0.4); g.quadraticCurveTo(L * 0.2, L * 0.4, L * 0.43, 0); g.fill();
      g.save(); g.clip(); g.fillStyle = v ? 'rgba(160,96,30,.72)' : 'rgba(50,50,72,.78)'; [0.19, -0.03, -0.23].forEach(function (x, i) { g.fillRect(L * x - L * 0.035, -L * 0.5, L * (0.075 - i * 0.008), L); }); g.restore();
      aqEye(g, L * 0.28, -L * 0.05, L * 0.062);
    },
    betta: function (g, L, w, v, t) {
      var a = v ? ['#FF5A6E', '#FFB36B', '#8A1F3C'] : ['#6C5CFF', '#FF7AC8', '#2A2470'], i;
      g.save(); g.translate(-L * 0.24, 0); g.rotate(w * 0.32);
      var gr = g.createRadialGradient(0, 0, L * 0.05, -L * 0.3, 0, L * 0.62); gr.addColorStop(0, a[0]); gr.addColorStop(1, a[1]);
      g.fillStyle = gr; g.globalAlpha *= 0.86; g.beginPath(); g.moveTo(L * 0.05, 0);
      for (i = 0; i <= 9; i++) { var an = Math.PI * (0.63 + i / 9 * 0.74), rr = L * (0.52 + 0.05 * Math.sin(i * 2.3 + t * 3)); g.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); }
      g.closePath(); g.fill(); g.restore();
      g.save(); g.fillStyle = a[1]; g.globalAlpha *= 0.82;
      g.beginPath(); g.moveTo(L * 0.1, -L * 0.12); g.quadraticCurveTo(-L * 0.1, -L * 0.52 + w * L * 0.05, -L * 0.38, -L * 0.34); g.quadraticCurveTo(-L * 0.2, -L * 0.2, -L * 0.2, -L * 0.1); g.fill();
      g.beginPath(); g.moveTo(L * 0.15, L * 0.12); g.quadraticCurveTo(-L * 0.05, L * 0.56 - w * L * 0.05, -L * 0.4, L * 0.4); g.quadraticCurveTo(-L * 0.2, L * 0.22, -L * 0.22, L * 0.1); g.fill(); g.restore();
      var gb = g.createLinearGradient(0, -L * 0.16, 0, L * 0.16); gb.addColorStop(0, a[2]); gb.addColorStop(1, a[0]);
      g.fillStyle = gb; g.beginPath(); g.moveTo(L * 0.46, 0); g.bezierCurveTo(L * 0.3, -L * 0.2, -L * 0.15, -L * 0.17, -L * 0.3, -L * 0.05); g.lineTo(-L * 0.3, L * 0.05); g.bezierCurveTo(-L * 0.15, L * 0.17, L * 0.3, L * 0.2, L * 0.46, 0); g.fill();
      aqEye(g, L * 0.31, -L * 0.03, L * 0.05);
    },
    puff: function (g, L, w, v, t) {
      var c = v ? '#BFE7A8' : '#FFE08A';
      g.save(); g.translate(-L * 0.38, 0); g.rotate(w * 0.6); g.fillStyle = v ? 'rgba(150,210,130,.88)' : 'rgba(255,200,90,.88)'; g.beginPath(); g.moveTo(L * 0.04, 0); g.lineTo(-L * 0.2, -L * 0.13); g.quadraticCurveTo(-L * 0.13, 0, -L * 0.2, L * 0.13); g.closePath(); g.fill(); g.restore();
      var gr = g.createLinearGradient(0, -L * 0.36, 0, L * 0.36); gr.addColorStop(0, c); gr.addColorStop(0.58, c); gr.addColorStop(1, '#FFFDF2');
      g.fillStyle = gr; g.beginPath(); g.moveTo(L * 0.42, 0); g.bezierCurveTo(L * 0.42, -L * 0.3, L * 0.15, -L * 0.38, -L * 0.05, -L * 0.36); g.bezierCurveTo(-L * 0.3, -L * 0.34, -L * 0.42, -L * 0.15, -L * 0.4, 0); g.bezierCurveTo(-L * 0.42, L * 0.2, -L * 0.25, L * 0.36, 0, L * 0.36); g.bezierCurveTo(L * 0.25, L * 0.36, L * 0.42, L * 0.25, L * 0.42, 0); g.fill();
      g.fillStyle = v ? 'rgba(60,120,60,.5)' : 'rgba(150,95,40,.55)'; aqDots(g, L, [[-0.15, -0.2, 0.05], [0.02, -0.25, 0.04], [-0.28, -0.08, 0.04], [-0.05, -0.1, 0.035], [0.13, -0.15, 0.03]]);
      g.save(); g.translate(0, L * 0.06); g.rotate(Math.sin(t * 22) * 0.5); g.fillStyle = 'rgba(255,255,255,.62)'; g.beginPath(); g.ellipse(-L * 0.08, 0, L * 0.1, L * 0.05, 0, 0, TAU); g.fill(); g.restore();
      g.fillStyle = '#F2A65A'; g.beginPath(); g.ellipse(L * 0.41, L * 0.04, L * 0.035, L * 0.05, 0, 0, TAU); g.fill();
      aqEye(g, L * 0.22, -L * 0.1, L * 0.092);
    },
    cat: function (g, L, w, v) {
      var c = v ? '#7A6A52' : '#5E6B4A';
      aqTail(g, -L * 0.42, L, w * 0.4, L * 0.17, c);
      g.fillStyle = c; g.beginPath(); g.moveTo(L * 0.12, -L * 0.12); g.lineTo(L * 0.02, -L * 0.34); g.quadraticCurveTo(-L * 0.08, -L * 0.2, -L * 0.15, -L * 0.11); g.fill();
      var gr = g.createLinearGradient(0, -L * 0.15, 0, L * 0.14); gr.addColorStop(0, c); gr.addColorStop(0.68, c); gr.addColorStop(1, '#DAD4BA');
      g.fillStyle = gr; g.beginPath(); g.moveTo(L * 0.5, L * 0.06); g.bezierCurveTo(L * 0.42, -L * 0.14, L * 0.1, -L * 0.18, -L * 0.2, -L * 0.1); g.quadraticCurveTo(-L * 0.4, -L * 0.05, -L * 0.46, 0); g.quadraticCurveTo(-L * 0.3, L * 0.12, L * 0.3, L * 0.13); g.quadraticCurveTo(L * 0.46, L * 0.13, L * 0.5, L * 0.06); g.fill();
      g.fillStyle = 'rgba(28,34,24,.34)'; aqDots(g, L, [[-0.1, -0.06, 0.035], [0.08, -0.08, 0.03], [-0.26, -0.03, 0.028], [0.22, -0.04, 0.026]]);
      g.strokeStyle = 'rgba(232,226,200,.9)'; g.lineWidth = Math.max(0.6, L * 0.022); g.lineCap = 'round'; g.beginPath(); g.moveTo(L * 0.47, L * 0.08); g.quadraticCurveTo(L * 0.56, L * 0.1, L * 0.6, L * 0.2 + w * L * 0.02); g.moveTo(L * 0.45, L * 0.1); g.quadraticCurveTo(L * 0.5, L * 0.18, L * 0.5, L * 0.26 - w * L * 0.02); g.stroke();
      aqEye(g, L * 0.34, -L * 0.03, L * 0.046);
    }
  };
  // 裝飾都畫成底部中心在 (0,0)、往上長；s 是縮放、t 是時間（水草會擺）、q 是每一株的亂數種子
  var AQ_DD = {
    grass: function (g, s, t, q) {
      for (var i = 0; i < 7; i++) {
        var bx = (i - 3) * 3.2 * s, hg = (38 + ((i * 37 + q) % 5) * 7) * s, sw = Math.sin(t * 1.1 + i * 0.9 + q) * 5 * s + (i - 3) * 2.4 * s;
        g.fillStyle = i % 2 ? '#3FBA76' : '#2A9A62'; g.beginPath(); g.moveTo(bx - 2.3 * s, 0); g.quadraticCurveTo(bx - 1.5 * s + sw * 0.3, -hg * 0.55, bx + sw, -hg); g.quadraticCurveTo(bx + 2.3 * s + sw * 0.4, -hg * 0.5, bx + 2.3 * s, 0); g.fill();
      }
    },
    broad: function (g, s, t, q) {
      for (var i = 0; i < 6; i++) {
        var a = (i - 2.5) * 0.33 + Math.sin(t * 0.8 + i + q) * 0.045, len = (30 + (i % 3) * 8) * s;
        g.save(); g.rotate(a); g.fillStyle = i % 2 ? '#5BC580' : '#3FA96B'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-len * 0.32, -len * 0.35, -len * 0.2, -len * 0.9, 0, -len); g.bezierCurveTo(len * 0.2, -len * 0.9, len * 0.32, -len * 0.35, 0, 0); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.26)'; g.lineWidth = s; g.beginPath(); g.moveTo(0, -2 * s); g.lineTo(0, -len * 0.9); g.stroke(); g.restore();
      }
    },
    red: function (g, s, t, q) {
      for (var i = 0; i < 4; i++) {
        var bx = (i - 1.5) * 5 * s, hg = (36 + (i % 2) * 12 + (q % 3) * 4) * s, sw = Math.sin(t * 1.2 + i * 1.3 + q) * 4 * s, j;
        g.strokeStyle = '#8A2F4C'; g.lineWidth = 1.4 * s; g.beginPath(); g.moveTo(bx, 0); g.quadraticCurveTo(bx + sw * 0.3, -hg * 0.5, bx + sw, -hg); g.stroke();
        for (j = 1; j <= 5; j++) { var tt = j / 5, px = bx + sw * tt * tt, py = -hg * tt, lr = (5.6 - tt * 2) * s; g.fillStyle = j % 2 ? '#E0527A' : '#F58AA0'; g.beginPath(); g.ellipse(px - lr * 0.8, py, lr, lr * 0.45, -0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(px + lr * 0.8, py, lr, lr * 0.45, 0.5, 0, TAU); g.fill(); }
      }
    },
    rock: function (g, s) {
      function poly(pts, f) { g.fillStyle = g.strokeStyle = f; g.lineJoin = 'round'; g.lineWidth = 3 * s; g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0] * s, p[1] * s); else g.moveTo(p[0] * s, p[1] * s); }); g.closePath(); g.fill(); g.stroke(); }
      poly([[10, -1], [14, -9], [23, -11], [28, -4], [28, -1]], '#596070'); poly([[-24, -1], [-19, -14], [-7, -22], [8, -19], [19, -9], [22, -1]], '#727A8A');
      g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(-17 * s, -13 * s); g.lineTo(-6 * s, -21 * s); g.lineTo(6 * s, -18 * s); g.lineTo(-3 * s, -9 * s); g.closePath(); g.fill();
      g.fillStyle = '#4FA86B'; g.beginPath(); g.ellipse(-9 * s, -21 * s, 8 * s, 2.6 * s, -0.2, 0, TAU); g.fill();
    },
    wood: function (g, s) {
      g.lineCap = 'round'; g.strokeStyle = '#6B4630'; g.lineWidth = 9 * s; g.beginPath(); g.moveTo(-30 * s, -3 * s); g.quadraticCurveTo(-5 * s, -10 * s, 14 * s, -34 * s); g.stroke();
      g.lineWidth = 5.5 * s; g.beginPath(); g.moveTo(-2 * s, -13 * s); g.quadraticCurveTo(14 * s, -12 * s, 30 * s, -21 * s); g.stroke();
      g.lineWidth = 4 * s; g.beginPath(); g.moveTo(8 * s, -27 * s); g.quadraticCurveTo(4 * s, -38 * s, -4 * s, -46 * s); g.stroke();
      g.strokeStyle = '#916848'; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(-26 * s, -6 * s); g.quadraticCurveTo(-6 * s, -12 * s, 10 * s, -31 * s); g.stroke();
      g.strokeStyle = '#4E3222'; g.lineWidth = 0.8 * s; g.beginPath(); g.moveTo(-18 * s, -3 * s); g.lineTo(-10 * s, -5 * s); g.moveTo(0, -11 * s); g.lineTo(5 * s, -17 * s); g.stroke();
    },
    shell: function (g, s) {
      var i, a; g.fillStyle = '#FFDCCF'; g.beginPath(); g.moveTo(0, 0);
      for (i = 0; i <= 12; i++) { a = Math.PI * (1.06 + i * 0.0733); var rr = (i % 2 ? 14 : 12.6) * s; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.fill();
      g.strokeStyle = '#F0A39C'; g.lineWidth = 0.9 * s; g.beginPath(); for (i = 1; i < 6; i++) { a = Math.PI * (1.06 + i * 0.1466); g.moveTo(0, -1 * s); g.lineTo(Math.cos(a) * 12.4 * s, Math.sin(a) * 12.4 * s); } g.stroke();
      g.fillStyle = '#F0A39C'; g.beginPath(); g.ellipse(0, -0.5 * s, 4 * s, 2 * s, 0, 0, TAU); g.fill();
    },
    castle: function (g, s) {
      function tri(a, b, c, d, e, f) { g.beginPath(); g.moveTo(a * s, b * s); g.lineTo(c * s, d * s); g.lineTo(e * s, f * s); g.closePath(); g.fill(); }
      var i; g.fillStyle = '#CDBB9C'; g.fillRect(-16 * s, -22 * s, 32 * s, 22 * s); for (i = 0; i < 4; i++) g.fillRect((-16 + i * 9) * s, -27 * s, 5 * s, 5.5 * s);
      g.fillStyle = '#A8957A'; g.fillRect(-25 * s, -36 * s, 11 * s, 36 * s); g.fillRect(14 * s, -30 * s, 11 * s, 30 * s);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(-25 * s, -36 * s, 3 * s, 36 * s); g.fillRect(14 * s, -30 * s, 3 * s, 30 * s);
      g.fillStyle = '#E0736A'; tri(-27, -36, -19.5, -50, -12, -36); tri(12, -30, 19.5, -42, 27, -30);
      g.fillStyle = '#3A2F3A'; g.beginPath(); g.moveTo(-5 * s, 0); g.lineTo(-5 * s, -9 * s); g.arc(0, -9 * s, 5 * s, Math.PI, 0); g.lineTo(5 * s, 0); g.fill();
      g.fillRect(-21.5 * s, -28 * s, 4 * s, 6 * s); g.fillRect(17.5 * s, -22 * s, 4 * s, 6 * s);
      g.strokeStyle = 'rgba(90,70,50,.3)'; g.lineWidth = 0.7 * s; g.beginPath(); g.moveTo(-16 * s, -11 * s); g.lineTo(-5 * s, -11 * s); g.moveTo(5 * s, -11 * s); g.lineTo(14 * s, -11 * s); g.moveTo(-9 * s, -22 * s); g.lineTo(-9 * s, -11 * s); g.moveTo(9 * s, -11 * s); g.lineTo(9 * s, 0); g.stroke();
      g.strokeStyle = '#6B5A48'; g.lineWidth = s; g.beginPath(); g.moveTo(-19.5 * s, -50 * s); g.lineTo(-19.5 * s, -59 * s); g.stroke(); g.fillStyle = '#FFD45E'; tri(-19.5, -59, -12, -56.5, -19.5, -54);
    },
    coral: function (g, s) {
      g.lineCap = 'round';
      function br(x, y, a, len, w, d) {
        var x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.strokeStyle = d % 2 ? '#FF8FA3' : '#FF7A90'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
        if (d < 3) { br(x2, y2, a - 0.5, len * 0.68, w * 0.76, d + 1); br(x2, y2, a + 0.45, len * 0.68, w * 0.76, d + 1); } else { g.fillStyle = '#FFD3DA'; g.beginPath(); g.arc(x2, y2, w * 0.8, 0, TAU); g.fill(); }
      }
      br(0, 0, -Math.PI / 2, 13 * s, 5 * s, 0); br(-3 * s, 0, -Math.PI / 2 - 0.65, 9 * s, 4 * s, 1); br(3 * s, 0, -Math.PI / 2 + 0.65, 9 * s, 4 * s, 1);
    },
    star: function (g, s) {
      g.save(); g.translate(0, -7 * s); g.rotate(0.2); g.fillStyle = g.strokeStyle = '#FF9A4D'; g.lineJoin = 'round'; g.lineWidth = 3 * s; g.beginPath();
      for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - Math.PI / 2, rr = (i % 2 ? 4.8 : 11) * s; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.78); }
      g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#FFDDB0'; aqDots(g, s, [[0, 0, 1.3], [0, -5, 0.9], [4.6, -1.4, 0.9], [-4.6, -1.4, 0.9], [2.8, 3.6, 0.9], [-2.8, 3.6, 0.9]]); g.restore();
    },
    pot: function (g, s) {
      g.save(); g.translate(-2 * s, -9.5 * s); g.rotate(-0.45);
      g.fillStyle = '#C97B4A'; g.beginPath(); g.ellipse(0, 0, 13 * s, 10 * s, 0, 0, TAU); g.fill(); g.fillRect(9 * s, -5 * s, 8.5 * s, 10 * s);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(-3 * s, -4.5 * s, 7 * s, 3 * s, -0.2, 0, TAU); g.fill();
      g.strokeStyle = '#E8A674'; g.lineWidth = 1.2 * s; g.beginPath(); g.moveTo(-6 * s, -8.6 * s); g.quadraticCurveTo(-2 * s, 0, -6 * s, 8.6 * s); g.moveTo(1 * s, -9.8 * s); g.quadraticCurveTo(5 * s, 0, 1 * s, 9.8 * s); g.stroke();
      g.fillStyle = '#A85F35'; g.beginPath(); g.ellipse(17.5 * s, 0, 3 * s, 6.6 * s, 0, 0, TAU); g.fill(); g.fillStyle = '#34200F'; g.beginPath(); g.ellipse(18 * s, 0, 1.8 * s, 4.7 * s, 0, 0, TAU); g.fill(); g.restore();
    }
  };
  CSS.push(
    '.xl-aq{position:absolute;inset:0;border-radius:inherit;overflow:hidden;background:#0F64A6}',
    '.xl-aq canvas{position:absolute;inset:0;display:block;width:100%;height:100%}',
    '.xl-aq-glass{position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.32),inset 0 0 24px rgba(0,16,52,.5);background:linear-gradient(118deg,rgba(255,255,255,.17),rgba(255,255,255,0) 20%)}',
    '.xl-aq-hud{position:absolute;right:7px;top:7px;display:flex;align-items:center;gap:5px;z-index:3}',
    '.xl-aq-b{width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(6,22,48,.5);color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.28);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}',
    '.xl-aq-pips{display:flex;gap:2.5px;padding:0 7px;height:18px;align-items:center;border-radius:9px;background:rgba(6,22,48,.42)}.xl-aq-pips i{width:5px;height:5px;border-radius:50%;background:rgba(255,255,255,.3)}.xl-aq-pips i.on{background:#FFC46B}',
    '.xl-aq-bar{position:absolute;left:6px;right:6px;top:6px;z-index:4;display:flex;flex-direction:column;gap:4px;padding:5px;border-radius:15px;background:rgba(6,20,46,.74);color:#fff;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);animation:xl-in .2s}',
    '.xl-aq-tabs{display:flex;align-items:center;gap:3px}.xl-aq-tabs button{height:22px;padding:0 9px;border-radius:11px;font-size:11px;font-weight:800;color:rgba(255,255,255,.72);white-space:nowrap}',
    '.xl-aq-tabs button[aria-pressed="true"]{background:rgba(255,255,255,.2);color:#fff}.xl-aq-tabs i{flex:1}',
    '.xl-aq-tabs .ok{background:#fff;color:#0E2A52}.xl-aq-tabs .rm{background:#F0566E;color:#fff}',
    '.xl-aq-tabs.nr{gap:2px}.xl-aq-tabs.nr button{padding:0 5px;font-size:10.5px}.xl-aq-tabs.nr .rm{width:22px;padding:0;display:flex;align-items:center;justify-content:center}',
    '.xl-aq-pal{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;align-items:center;min-height:36px}.xl-aq-pal::-webkit-scrollbar{display:none}',
    '.xl-aq-it{position:relative;flex:none;width:36px;height:36px;border-radius:10px;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center}',
    '.xl-aq-it canvas{position:static;width:32px;height:32px}.xl-aq-it b{position:absolute;right:1px;top:0;min-width:13px;height:13px;border-radius:7px;background:#FFC46B;color:#3A2208;font-size:9px;line-height:13px;text-align:center;font-weight:800}',
    '.xl-aq-lb{flex:none;font-size:10px;color:rgba(255,255,255,.7);padding:0 2px 0 4px;white-space:nowrap}',
    '.xl-aq-sw{flex:none;width:26px;height:26px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.4)}.xl-aq-sw[aria-pressed="true"]{box-shadow:0 0 0 2px rgba(6,20,46,1),0 0 0 3.5px #fff}'
  );
  X.reg('aquascape', {
    name: '桌面水族館', cat: 'eco', size: 'M', mat: 'none', desc: '會群游的魚、可以餵食，還能自己佈置水草造景',
    cfg: {
      sand: 'gold', light: 'day', fed: { d: '', n: 0 },
      fish: ['neon', 'neon', 'neon', 'neon', 'neon', 'neon', 'peach', 'peach', 'angel', 'betta', 'puff', 'cat'],
      deco: [['grass', 90, 28], ['rock', 235, 58], ['broad', 370, 22], ['wood', 520, 66], ['castle', 668, 30], ['red', 800, 24], ['shell', 745, 88], ['grass', 925, 62], ['star', 165, 92], ['coral', 455, 16]]
    },
    fields: [['light', 'choice', '燈光', 'xl_aql'], ['sand', 'choice', '底砂', 'xl_aqs']],
    opts: { xl_aql: [['day', '日光'], ['warm', '暖陽'], ['moon', '月夜'], ['aurora', '極光']], xl_aqs: [['gold', '金砂'], ['white', '白砂'], ['black', '黑砂'], ['pink', '粉砂']] },
    mount: function (el, ctx) {
      var S = { ctx: ctx, kk: '', edit: false, tab: 'deco', sel: null, fish: [], food: [], bub: [], rip: [], lure: null, t: 0, bubT: 0, deco: [], dragging: false, fishKey: '' }, T = bag(), R = {}, W = 0, H = 0, fs = 1, y0 = 0, sandH = 0, dpr = 1;
      var lite = X.reduced(), loop = looper(function (t, dt) { S.t += dt; step(dt); render(); }, lite ? 85 : 0);
      function cfg() { return S.ctx.cfg; }
      function fishList() { return (Array.isArray(cfg().fish) ? cfg().fish : []).filter(function (k) { return AQ_FISH[k]; }).slice(0, 14); }
      function decoList() { return (Array.isArray(cfg().deco) ? cfg().deco : []).filter(function (d) { return Array.isArray(d) && AQ_DECO[d[0]]; }).slice(0, 16).map(function (d) { return [d[0], clamp(+d[1] || 0, 0, 1000), clamp(+d[2] || 0, 0, 100)]; }); }
      function fedN() { var f = cfg().fed || {}; return f.d === X.dayKey() ? clamp(f.n | 0, 0, 5) : 0; }
      function sandY(x) { return H - sandH + Math.sin(x * 0.021 + 1.3) * sandH * 0.13 + Math.sin(x * 0.047 + 0.4) * sandH * 0.06; }
      function decoPos(d) { var x = d[1] / 1000 * W, sy = sandY(x), z = d[2] / 100; return { x: x, y: sy + 2 + z * (H - sy - 5) * 0.82, s: fs * (0.72 + z * 0.5) }; }
      function decoBox(d) { var p = decoPos(d), m = AQ_DECO[d[0]]; return { x: p.x - m.w * p.s / 2, y: p.y - m.h * p.s, w: m.w * p.s, h: m.h * p.s, p: p }; }
      function syncFish() {
        var list = fishList(), key = list.join(','), cnt = {}; if (key === S.fishKey && S.fish.length === list.length) return; S.fishKey = key;
        var old = S.fish.slice(), r = X.rnd(X.hash(key + S.ctx.id) + 3);
        S.fish = list.map(function (k, i) {
          var j = -1, q; for (q = 0; q < old.length; q++) if (old[q] && old[q].k === k) { j = q; break; }
          if (j >= 0) { var f0 = old[j]; old[j] = null; return f0; }
          cnt[k] = (cnt[k] || 0) + 1;
          var sp = AQ_FISH[k], zy = y0 + (sp.zone[0] + r() * (sp.zone[1] - sp.zone[0])) * (H - sandH - y0), dir = r() < 0.5 ? -1 : 1;
          return { k: k, v: (i + cnt[k]) % 2, x: W * (0.12 + r() * 0.76), y: zy, vx: dir * sp.sp * fs * 0.6, vy: 0, face: dir, pitch: 0, ph: r() * 6, wa: r() * 6, sz: 0.88 + r() * 0.26, eat: 0 };
        });
      }
      function paintBg() {
        var L = AQ_LIGHT[cfg().light] || AQ_LIGHT.day, SD = AQ_SAND[cfg().sand] || AQ_SAND.gold, g = R.bg.getContext('2d'), i, x;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        var gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, L.w[0]); gr.addColorStop(0.28, L.w[1]); gr.addColorStop(0.72, L.w[2]); gr.addColorStop(1, L.w[3]);
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        var r = X.rnd(77);
        g.fillStyle = 'rgba(5,25,60,.22)';                                   // 遠景的石頭與水草剪影
        for (i = 0; i < 5; i++) { x = W * (0.08 + i * 0.22 + r() * 0.06); var hw = W * (0.06 + r() * 0.07), hh = sandH * (0.6 + r() * 1.4); g.beginPath(); g.moveTo(x - hw, H - sandH + 6); g.quadraticCurveTo(x - hw * 0.4, H - sandH - hh, x, H - sandH - hh * 0.9); g.quadraticCurveTo(x + hw * 0.6, H - sandH - hh * 0.8, x + hw, H - sandH + 6); g.fill(); }
        g.strokeStyle = 'rgba(8,50,70,.25)'; g.lineCap = 'round';
        for (i = 0; i < 9; i++) { x = W * r(); var bh = (H - sandH - y0) * (0.25 + r() * 0.4); g.lineWidth = (2 + r() * 2) * fs; g.beginPath(); g.moveTo(x, H - sandH + 4); g.quadraticCurveTo(x + (r() - 0.5) * 30 * fs, H - sandH - bh * 0.5, x + (r() - 0.5) * 24 * fs, H - sandH - bh); g.stroke(); }
        var sg = g.createLinearGradient(0, H - sandH, 0, H); sg.addColorStop(0, SD[0]); sg.addColorStop(0.5, SD[1]); sg.addColorStop(1, SD[2]);
        g.fillStyle = sg; g.beginPath(); g.moveTo(0, H); for (x = 0; x <= W + 6; x += 6) g.lineTo(x, sandY(x)); g.lineTo(W, H); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.2; g.beginPath(); for (x = 0; x <= W + 6; x += 6) { if (x) g.lineTo(x, sandY(x) + 0.6); else g.moveTo(x, sandY(x) + 0.6); } g.stroke();
        for (i = 0; i < Math.round(W * sandH / 60); i++) { x = r() * W; var y = sandY(x) + 3 + r() * (H - sandY(x) - 4); g.fillStyle = i % 3 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.4)'; g.fillRect(x, y, 1.2, 1.2); }
        for (i = 0; i < Math.round(W / 34); i++) { x = r() * W; var py = sandY(x) + 5 + r() * (H - sandY(x) - 9), pr = (2 + r() * 2.6) * fs; g.fillStyle = ['rgba(120,130,150,.8)', 'rgba(170,160,150,.8)', 'rgba(90,100,120,.8)'][i % 3]; g.beginPath(); g.ellipse(x, py, pr, pr * 0.66, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(x - pr * 0.25, py - pr * 0.22, pr * 0.4, pr * 0.2, 0, 0, TAU); g.fill(); }
        R.ray = L.ray; R.bgKey = cfg().light + '|' + cfg().sand;
      }
      function build() {
        var c = S.ctx; W = c.w; H = c.h; fs = clamp(Math.sqrt(W * H) / 245, 0.7, 1.9); y0 = clamp(H * 0.065, 8, 26); sandH = clamp(H * 0.2, 24, 120);
        dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1.2e6 / (W * H))));
        X.clear(el); R = {};
        R.cv = h('canvas'); R.cv.width = Math.round(W * dpr); R.cv.height = Math.round(H * dpr); R.g = R.cv.getContext('2d');
        R.bg = document.createElement('canvas'); R.bg.width = R.cv.width; R.bg.height = R.cv.height;
        R.pips = h('div.xl-aq-pips', [0, 1, 2, 3, 4].map(function () { return h('i'); }));
        R.feed = h('button.xl-aq-b', { 'aria-label': '餵食', onClick: feed }, icon(I.food, 16, 1.9));
        R.dec = h('button.xl-aq-b', { 'aria-label': '佈置水景', onClick: function () { S.edit = true; S.sel = null; paintUI(); } }, icon(I.wand, 16, 1.9));
        R.hud = h('div.xl-aq-hud', R.pips, R.feed, R.dec);
        R.bar = h('div.xl-aq-bar'); R.bar.style.display = 'none';
        R.root = h('div.xl-aq', R.cv, h('div.xl-aq-glass'), R.hud, R.bar);
        if (c.mode === 'demo') R.hud.style.display = 'none';
        drag(R.cv, {
          start: function (e) {
            var p = pos(e), i;
            if (!S.edit) { S.lure = { x: p.x, y: clamp(p.y, y0 + 6, H - sandH - 4), till: S.t + 4.5 }; S.lastX = p.x; S.rip.push({ x: p.x, a: 0 }); return false; }
            var order = S.deco.map(function (d, k) { return k; }).sort(function (a, b) { return S.deco[b][2] - S.deco[a][2]; });
            for (i = 0; i < order.length; i++) { var bx = decoBox(S.deco[order[i]]); if (p.x >= bx.x - 6 && p.x <= bx.x + bx.w + 6 && p.y >= bx.y - 6 && p.y <= bx.y + bx.h + 8) { S.sel = { t: 'd', i: order[i] }; paintUI(); S.dragging = true; return { i: order[i], ox: p.x - bx.p.x, oy: p.y - bx.p.y, moved: false }; } }
            for (i = 0; i < S.fish.length; i++) { var f = S.fish[i], LL = AQ_FISH[f.k].L * fs * f.sz; if (Math.abs(p.x - f.x) < LL * 0.7 + 6 && Math.abs(p.y - f.y) < LL * 0.5 + 8) { S.sel = { t: 'f', i: i }; paintUI(); if (!loop.on()) render(); return false; } }
            S.sel = null; paintUI(); if (!loop.on()) render(); return false;
          },
          move: function (e, st) {
            var p = pos(e), d = S.deco[st.i]; if (!d) return; st.moved = true;
            var x = clamp(p.x - st.ox, 4, W - 4), sy = sandY(x);
            d[1] = Math.round(x / W * 1000); d[2] = Math.round(clamp((p.y - st.oy - sy - 2) / Math.max(1, (H - sy - 5) * 0.82), 0, 1) * 100);
            if (!loop.on()) render();
          },
          end: function (e, st) { S.dragging = false; if (st.moved) saveDeco(); }
        });
        el.appendChild(R.root);
        S.fish.forEach(function (f) { f.x = clamp(f.x, 10, W - 10); f.y = clamp(f.y, y0 + 8, H - sandH); });
        paintBg();
      }
      function pos(e) { var r = R.cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / Math.max(1, r.width) * W, y: (e.clientY - r.top) / Math.max(1, r.height) * H }; }
      function saveDeco() { S.ctx.set({ deco: S.deco.map(function (d) { return [d[0], d[1], d[2]]; }) }); }
      function feed() {
        var n = fedN(), i;
        if (n >= 5) { S.ctx.toast('今天吃飽了，明天再餵'); return; }
        var cx = S.lastX != null ? S.lastX : W * (0.3 + Math.random() * 0.4);
        for (i = 0; i < 7; i++) S.food.push({ x: clamp(cx + (Math.random() - 0.5) * 60 * fs, 8, W - 8), y: y0 + 1, vy: (10 + Math.random() * 8) * fs, ph: Math.random() * 6, rest: 0 });
        S.rip.push({ x: cx, a: 0 });
        S.ctx.set({ fed: { d: X.dayKey(), n: n + 1 } });
        if (n + 1 >= 5) S.ctx.toast('飼料餵完了，魚都吃飽了'); if (!loop.on()) render();
      }
      function mini(drawFn) { var cv = document.createElement('canvas'); cv.width = cv.height = 64; var g = cv.getContext('2d'); g.scale(2, 2); drawFn(g); return cv; }
      function paintUI() {
        var c = cfg(), n = fedN(), i;
        for (i = 0; i < 5; i++) R.pips.children[i].className = i < n ? 'on' : '';
        R.pips.title = '今天餵了 ' + n + ' / 5 次';
        R.hud.style.display = S.edit || S.ctx.mode === 'demo' ? 'none' : ''; R.bar.style.display = S.edit ? '' : 'none';
        if (!S.edit) return;
        X.clear(R.bar);
        var tabs = h('div.xl-aq-tabs' + (S.ctx.w < 200 ? '.nr' : ''), [['deco', '裝飾'], ['fish', '魚'], ['env', '環境']].map(function (tb) { return h('button', { 'aria-pressed': String(S.tab === tb[0]), onClick: function () { S.tab = tb[0]; paintUI(); } }, tb[1]); }), h('i'));
        if (S.sel) tabs.appendChild(h('button.rm', { 'aria-label': '移除選取的', onClick: removeSel }, S.ctx.w < 200 ? icon(I.trash, 12, 2.2) : '移除'));
        tabs.appendChild(h('button.ok', { onClick: function () { S.edit = false; S.sel = null; paintUI(); if (!loop.on()) render(); } }, '完成'));
        var pal = h('div.xl-aq-pal'); X.hot(pal);
        if (S.tab === 'deco') {
          AQ_DK.forEach(function (k) {
            var m = AQ_DECO[k], sc = Math.min(28 / m.w, 28 / m.h, 0.9);
            pal.appendChild(h('button.xl-aq-it', { 'aria-label': '放一個' + m.n, title: m.n, onClick: function () { addDeco(k); } }, mini(function (g) { g.translate(16, 16 + m.h * sc / 2); AQ_DD[k](g, sc, 0, 1); })));
          });
        } else if (S.tab === 'fish') {
          var list = fishList();
          AQ_FK.forEach(function (k) {
            var cnt = list.filter(function (x) { return x === k; }).length, m = AQ_FISH[k];
            pal.appendChild(h('button.xl-aq-it', { 'aria-label': '加一隻' + m.n, title: m.n, onClick: function () { addFish(k); } }, mini(function (g) { g.translate(k === 'betta' || k === 'angel' ? 19 : 17, 16); AQ_DRAW[k](g, k === 'angel' ? 17 : k === 'betta' ? 22 : 24, 0.2, 0, 0, true); }), cnt ? h('b', String(cnt)) : null));
          });
        } else {
          pal.appendChild(h('span.xl-aq-lb', '底砂'));
          Object.keys(AQ_SAND).forEach(function (k) { pal.appendChild(h('button.xl-aq-sw', { 'aria-label': '底砂 ' + k, 'aria-pressed': String((c.sand || 'gold') === k), style: { background: 'linear-gradient(160deg,' + AQ_SAND[k][0] + ',' + AQ_SAND[k][1] + ')' }, onClick: function () { S.ctx.set({ sand: k }); } })); });
          pal.appendChild(h('span.xl-aq-lb', '燈光'));
          Object.keys(AQ_LIGHT).forEach(function (k) { pal.appendChild(h('button.xl-aq-sw', { 'aria-label': AQ_LIGHT[k].n, title: AQ_LIGHT[k].n, 'aria-pressed': String((c.light || 'day') === k), style: { background: 'linear-gradient(180deg,' + AQ_LIGHT[k].w[0] + ',' + AQ_LIGHT[k].w[2] + ')' }, onClick: function () { S.ctx.set({ light: k }); } })); });
        }
        R.bar.appendChild(tabs); R.bar.appendChild(pal);
      }
      function addDeco(k) {
        if (S.deco.length >= 16) { S.ctx.toast('最多放 16 個裝飾'); return; }
        S.deco.push([k, Math.round(250 + Math.random() * 500), Math.round(35 + Math.random() * 40)]); S.sel = { t: 'd', i: S.deco.length - 1 }; saveDeco();
      }
      function addFish(k) {
        var l = fishList(); if (l.length >= 14) { S.ctx.toast('魚缸最多 14 隻魚'); return; }
        S.ctx.set({ fish: l.concat([k]) });
      }
      function removeSel() {
        var sel = S.sel; S.sel = null; if (!sel) return;
        if (sel.t === 'd') { S.deco.splice(sel.i, 1); saveDeco(); }
        else { var f = S.fish[sel.i]; if (!f) { paintUI(); return; } var l = fishList(), i = l.indexOf(f.k); S.fish.splice(sel.i, 1); if (i >= 0) l.splice(i, 1); S.fishKey = l.join(','); S.ctx.set({ fish: l }); }
      }
      // ---- 模擬 ----
      function step(dt) {
        var i, j, f, o, n = S.fish.length, wh = H - sandH - y0;
        if (S.lure && S.t > S.lure.till) S.lure = null;
        for (i = 0; i < n; i++) {
          f = S.fish[i]; var sp = AQ_FISH[f.k], LL = sp.L * fs * f.sz, ax = 0, ay = 0, cxs = 0, cys = 0, vxs = 0, vys = 0, cn = 0;
          for (j = 0; j < n; j++) {
            if (j === i) continue; o = S.fish[j]; var dx = o.x - f.x, dy = o.y - f.y, d2 = dx * dx + dy * dy, sr = (LL + AQ_FISH[o.k].L * fs) * 0.55;
            if (d2 < sr * sr && d2 > 0.01) { var d = Math.sqrt(d2), k2 = (sr - d) / sr * 60; ax -= dx / d * k2; ay -= dy / d * k2; }
            if (o.k === f.k && d2 < 12000 * fs * fs) { cxs += o.x; cys += o.y; vxs += o.vx; vys += o.vy; cn++; }
          }
          if (cn && sp.sch) { ax += ((cxs / cn - f.x) * 0.5 + (vxs / cn - f.vx) * 0.9) * sp.sch; ay += ((cys / cn - f.y) * 0.5 + (vys / cn - f.vy) * 0.9) * sp.sch; }
          f.wa += (Math.random() - 0.5) * dt * 4; ax += Math.cos(f.wa) * sp.sp * 0.5; ay += Math.sin(f.wa) * sp.sp * 0.22;
          var zt = y0 + sp.zone[0] * wh, zb = y0 + sp.zone[1] * wh, boost = 1, tg = null, best = 1e9;
          for (j = 0; j < S.food.length; j++) { o = S.food[j]; var fd = (o.x - f.x) * (o.x - f.x) + (o.y - f.y) * (o.y - f.y); if (fd < best) { best = fd; tg = o; } }
          if (tg && best < 90000 * fs * fs) {
            var td = Math.sqrt(best) || 1; ax += (tg.x - f.x) / td * sp.sp * 4.2; ay += (tg.y - f.y) / td * sp.sp * 4.2; boost = 2;
            if (td < LL * 0.55) { S.food.splice(S.food.indexOf(tg), 1); f.eat = 0.35; }
          } else {
            if (f.y < zt) ay += (zt - f.y) * 1.3; else if (f.y > zb) ay -= (f.y - zb) * 1.3;
            if (S.lure && f.k !== 'cat') { var lx = S.lure.x - f.x, ly = S.lure.y - f.y, ld = Math.sqrt(lx * lx + ly * ly) || 1; if (ld > 22 * fs) { ax += lx / ld * sp.sp * 2.6; ay += ly / ld * sp.sp * 2.6; boost = 1.6; } }
          }
          var mg = 22 * fs + LL * 0.5;
          if (f.x < mg) ax += (mg - f.x) * 5; else if (f.x > W - mg) ax -= (f.x - (W - mg)) * 5;
          var top = y0 + LL * 0.4 + 3, bot = sandY(f.x) - LL * 0.3;
          if (f.y < top) ay += (top - f.y) * 8; if (f.y > bot) ay -= (f.y - bot) * 8;
          f.vx += ax * dt; f.vy += ay * dt; f.vy *= 1 - Math.min(1, dt * 1.4);
          var v = Math.sqrt(f.vx * f.vx + f.vy * f.vy) || 0.01, vmax = sp.sp * fs * boost, vmin = sp.sp * fs * 0.3;
          if (v > vmax) { f.vx *= vmax / v; f.vy *= vmax / v; } else if (v < vmin) { f.vx *= vmin / v; f.vy *= vmin / v; }
          f.x += f.vx * dt; f.y += f.vy * dt;
          var dir = f.vx > 3 ? 1 : f.vx < -3 ? -1 : (f.face >= 0 ? 1 : -1);
          f.face += (dir - f.face) * Math.min(1, dt * 5.5);
          f.pitch += (clamp(Math.atan2(f.vy, Math.abs(f.vx) + 4), -0.55, 0.55) - f.pitch) * Math.min(1, dt * 4);
          f.ph += dt * (3.5 + v / fs * 0.16); if (f.eat > 0) f.eat -= dt;
        }
        for (i = S.food.length - 1; i >= 0; i--) {
          o = S.food[i]; var sy = sandY(o.x) - 1.5;
          if (o.y < sy) { o.y += o.vy * dt; o.x += Math.sin(S.t * 2 + o.ph) * 5 * dt; } else { o.y = sy; o.rest += dt; if (o.rest > 14) S.food.splice(i, 1); }
        }
        S.bubT -= dt;
        if (S.bubT <= 0 && !lite) {
          S.bubT = 0.35 + Math.random() * 0.7;
          var src = S.deco.filter(function (d) { return AQ_DECO[d[0]].bub; }), bx, by;
          if (src.length && Math.random() < 0.7) { var d0 = src[Math.floor(Math.random() * src.length)], p = decoPos(d0), bb = AQ_DECO[d0[0]].bub; bx = p.x + bb[0] * p.s; by = p.y + bb[1] * p.s; }
          else { bx = W * (0.15 + 0.7 * ((Math.floor(S.t / 6) * 0.37) % 1)); by = sandY(bx) - 2; }
          if (S.bub.length < 36) S.bub.push({ x: bx, y: by, r: (1 + Math.random() * 2.2) * fs, vy: (22 + Math.random() * 20) * fs, ph: Math.random() * 6 });
        }
        for (i = S.bub.length - 1; i >= 0; i--) { o = S.bub[i]; o.y -= o.vy * dt; o.x += Math.sin(S.t * 3 + o.ph) * 8 * dt; if (o.y < y0 + 1) { S.bub.splice(i, 1); if (S.rip.length < 8 && o.r > 2.2 * fs) S.rip.push({ x: o.x, a: 0.5 }); } }
        for (i = S.rip.length - 1; i >= 0; i--) { S.rip[i].a += dt; if (S.rip[i].a > 1.6) S.rip.splice(i, 1); }
      }
      function drawDeco(g, d, t, idx) {
        var p = decoPos(d);
        g.save(); g.translate(p.x, p.y);
        g.fillStyle = 'rgba(0,0,0,.14)'; g.beginPath(); g.ellipse(0, 1, AQ_DECO[d[0]].w * p.s * 0.42, 3 * p.s, 0, 0, TAU); g.fill();
        AQ_DD[d[0]](g, p.s, t, idx * 7 + 3); g.restore();
      }
      function render() {
        var g = R.g, t = S.t, i, x;
        if (R.bgKey !== cfg().light + '|' + cfg().sand) paintBg();
        g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(R.bg, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
        // 光束
        var rg = g.createLinearGradient(0, y0, 0, H * 0.92); rg.addColorStop(0, 'rgba(' + R.ray + ',.2)'); rg.addColorStop(1, 'rgba(' + R.ray + ',0)');
        g.fillStyle = rg;
        for (i = 0; i < 5; i++) {
          x = W * (0.1 + i * 0.21) + Math.sin(t * 0.23 + i * 1.7) * W * 0.05; var wd = W * 0.035 * (1 + (i % 2) * 0.7), sk = W * 0.1 + Math.sin(t * 0.17 + i) * W * 0.03;
          g.beginPath(); g.moveTo(x - wd / 2, y0); g.lineTo(x + wd / 2, y0); g.lineTo(x + sk + wd * 1.7, H * 0.92); g.lineTo(x + sk - wd * 1.7, H * 0.92); g.closePath(); g.fill();
        }
        var order = S.deco.map(function (d, k) { return k; }).sort(function (a, b) { return S.deco[a][2] - S.deco[b][2]; });
        order.forEach(function (k) { if (S.deco[k][2] < 50) drawDeco(g, S.deco[k], t, k); });
        // 魚
        for (i = 0; i < S.fish.length; i++) {
          var f = S.fish[i], sp = AQ_FISH[f.k], LL = sp.L * fs * f.sz, fc = Math.abs(f.face) < 0.14 ? (f.face < 0 ? -0.14 : 0.14) : f.face;
          g.save(); g.translate(f.x, f.y); g.scale(fc, 1); g.rotate(f.pitch); if (f.eat > 0) g.scale(1 + f.eat * 0.3, 1 + f.eat * 0.3);
          AQ_DRAW[f.k](g, LL, Math.sin(f.ph), f.v, t, lite); g.restore();
        }
        order.forEach(function (k) { if (S.deco[k][2] >= 50) drawDeco(g, S.deco[k], t, k); });
        // 飼料、氣泡
        for (i = 0; i < S.food.length; i++) { var o = S.food[i]; g.fillStyle = '#B9773B'; g.beginPath(); g.arc(o.x, o.y, 1.9 * fs, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,225,170,.8)'; g.beginPath(); g.arc(o.x - 0.5 * fs, o.y - 0.6 * fs, 0.7 * fs, 0, TAU); g.fill(); }
        g.lineWidth = 0.9; g.strokeStyle = 'rgba(255,255,255,.75)';
        for (i = 0; i < S.bub.length; i++) { var b = S.bub[i]; g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.22, 0, TAU); g.fill(); }
        // 水面
        g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(0, 0);
        for (x = 0; x <= W + 8; x += 8) g.lineTo(x, y0 + Math.sin(x * 0.05 + t * 1.5) * 1.5 + Math.sin(x * 0.11 - t) * 0.8);
        g.lineTo(W, 0); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.2; g.beginPath();
        for (x = 0; x <= W + 8; x += 8) { var yy = y0 + Math.sin(x * 0.05 + t * 1.5) * 1.5 + Math.sin(x * 0.11 - t) * 0.8; if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
        g.stroke();
        for (i = 0; i < S.rip.length; i++) { var rp = S.rip[i], rr = 6 + rp.a * 34 * fs; g.strokeStyle = 'rgba(255,255,255,' + (0.8 * (1 - rp.a / 1.6)).toFixed(2) + ')'; g.lineWidth = 1.3; g.beginPath(); g.ellipse(rp.x, y0, rr, rr * 0.2, 0, 0, TAU); g.stroke(); }
        if (S.lure && !S.edit) { g.strokeStyle = 'rgba(255,255,255,' + (0.5 * Math.max(0, (S.lure.till - t) / 4.5)).toFixed(2) + ')'; g.lineWidth = 1.2; g.beginPath(); g.arc(S.lure.x, S.lure.y, 5 + (t * 14) % 9, 0, TAU); g.stroke(); }
        // 佈置模式：選到的東西畫虛線框
        if (S.edit && S.sel) {
          g.setLineDash([4, 3]); g.strokeStyle = '#FFFFFF'; g.lineWidth = 1.4;
          if (S.sel.t === 'd' && S.deco[S.sel.i]) { var bx2 = decoBox(S.deco[S.sel.i]); g.strokeRect(bx2.x - 4, bx2.y - 4, bx2.w + 8, bx2.h + 9); }
          else if (S.sel.t === 'f' && S.fish[S.sel.i]) { var sf = S.fish[S.sel.i]; g.beginPath(); g.arc(sf.x, sf.y, AQ_FISH[sf.k].L * fs * sf.sz * 0.62 + 4, 0, TAU); g.stroke(); }
          g.setLineDash([]);
        }
      }
      function sync() { var c = S.ctx; if (!S.dragging) S.deco = decoList(); syncFish(); paintUI(); }
      function run() { if (live(S.ctx) && !S.paused) loop.start(); else { loop.stop(); render(); } }
      function mountAll() {
        var c = S.ctx, kk = c.w + 'x' + c.h + c.mode;
        if (kk !== S.kk) { S.kk = kk; build(); S.fishKey = S.fishKey && S.fish.length ? S.fishKey : ''; }
        base(el, c); sync();
        if (!live(c)) { for (var i = 0; i < 40; i++) step(0.05); }
        run();
      }
      mountAll();
      return {
        update: function (c) { S.ctx = c; mountAll(); },
        pause: function (v) { S.paused = !!v; run(); },
        destroy: function () { loop.stop(); T.clear(); }
      };
    }
  });

  // 所有規則都加上 .csx 前綴：一來不外洩，二來蓋得過核心的 .csx button 重設
  function scope(t) {
    return t.replace(/(^|\})\s*([^@{}]+)\{/g, function (m, a, sel) {
      return a + sel.split(',').map(function (q) { q = q.trim(); return /^(from|to|\d+(\.\d+)?%)$/.test(q) || q.indexOf('.csx') === 0 ? q : '.csx ' + q; }).join(',') + '{';
    });
  }
  X.css('life', CSS.map(scope).join('\n'));
})();
