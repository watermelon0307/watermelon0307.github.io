/* WARMTH · 擴充組件核心（window.CSX）
   組件工作室（Components.dc.html）與主畫面（Home.dc.html）共用。
   引擎在畫面上放一個空的 <div class="csx" data-csx="鍵" data-id data-st data-v data-cfg …>，
   這裡負責找到它、呼叫登記好的組件把內容畫進去；設定改了（data-v 變了）就叫組件更新，節點不見了就收掉。

   登記：CSX.reg('gearclock', { name, cat, size, desc, mat, cfg, fields, opts, mount(el, ctx) })
     cat   ：time｜char｜media｜life｜eco｜deco
     size  ：S 170×170｜W 260×170｜M 350×170｜T 170×350｜L 350×350｜X 350×530｜F 390×844
     cfg   ：預設設定（純 JSON）；fields／opts：工作室「內容」分頁用的欄位
     mount ：回傳 { update(ctx), tick(now), pause(bool), destroy() }（都可省略）
   ctx：{ id, key, cfg, w, h, sz, mode: 'live'|'edit'|'demo', color, ink, ink2, light,
          set(patch), toast(t), go(href), api(path, opts), online, music, chars() }
   互動元素（按鈕、輸入框、可拖曳的畫布）要帶 class "csb" 與 data-nog="1"：
     前者讓引擎的手勢放行、後者讓主畫面不把它當成滑動換頁。CSX.h() 做出來的 button／input／textarea／select 會自動加。 */
(function () {
  'use strict';
  if (window.CSX) return;

  var defs = {}, order = [], alive = new Map(), paused = false, scanT = 0;
  var SZ = { S: [170, 170], W: [260, 170], M: [350, 170], T: [170, 350], L: [350, 350], X: [350, 530], F: [390, 844] };

  // ---------- 小工具 ----------
  var HOT = { button: 1, input: 1, textarea: 1, select: 1, label: 0 };
  function hot(el) { if (el && el.classList) { el.classList.add('csb'); el.setAttribute('data-nog', '1'); } return el; }
  function put(el, kids) {
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (k == null || k === false) continue;
      if (Array.isArray(k)) put(el, k);
      else el.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return el;
  }
  function setA(el, a, svg) {
    if (!a) return;
    Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v == null || v === false) return;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'style') { if (typeof v === 'string') el.setAttribute('style', v); else Object.keys(v).forEach(function (s) { if (s.indexOf('-') >= 0) el.style.setProperty(s, v[s]); else el.style[s] = v[s]; }); }
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;   // 只給固定的字串（SVG 圖示）用，不要放使用者輸入
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (!svg && k in el && k !== 'list' && typeof v !== 'string') { try { el[k] = v; } catch (e) { el.setAttribute(k, v); } }
      else el.setAttribute(k, v === true ? '' : v);
    });
  }
  /** h('div', { class, style, onClick, … }, 子節點…)；第一個參數可寫 'div.cls1.cls2' */
  function h(tag, a) {
    var p = String(tag).split('.'), el = document.createElement(p[0] || 'div');
    if (p.length > 1) el.className = p.slice(1).join(' ');
    if (a && (a.nodeType || typeof a !== 'object' || Array.isArray(a))) { put(el, Array.prototype.slice.call(arguments, 1)); a = null; }
    else { if (a && a.class && p.length > 1) { el.className += ' ' + a.class; a = Object.assign({}, a); delete a.class; } setA(el, a); put(el, Array.prototype.slice.call(arguments, 2)); }
    if (HOT[p[0]]) hot(el);
    return el;
  }
  var NS = 'http://www.w3.org/2000/svg';
  /** s('svg', { viewBox }, s('path', { d })) */
  function s(tag, a) {
    var el = document.createElementNS(NS, tag);
    if (a && (a.nodeType || typeof a !== 'object' || Array.isArray(a))) { put(el, Array.prototype.slice.call(arguments, 1)); }
    else { setA(el, a, true); put(el, Array.prototype.slice.call(arguments, 2)); }
    return el;
  }
  /** 線條圖示：icon('M4 6h16…', 18) */
  function icon(d, size, sw) {
    return s('svg', { viewBox: '0 0 24 24', width: size || 18, height: size || 18, fill: 'none', stroke: 'currentColor', 'stroke-width': sw || 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, s('path', { d: d }));
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function p2(n) { return String(n).padStart(2, '0'); }
  function dayKey(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function parseDay(k) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function clamp(v, a, b) { v = +v; return isFinite(v) ? Math.max(a, Math.min(b, v)) : a; }
  function hash(str) { var x = 2166136261; str = String(str); for (var i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
  function rnd(seed) { var t = (seed >>> 0) || 1; return function () { t += 0x6D2B79F5; var r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  function rgb(c) {
    c = String(c || ''); var m = /^#([0-9a-f]{3})$/i.exec(c);
    if (m) return m[1].split('').map(function (x) { return parseInt(x + x, 16); });
    m = /^#([0-9a-f]{6})/i.exec(c);
    if (m) return [0, 2, 4].map(function (i) { return parseInt(m[1].slice(i, i + 2), 16); });
    return [196, 181, 253];
  }
  function rgba(c, a) { var r = rgb(c); return 'rgba(' + r[0] + ',' + r[1] + ',' + r[2] + ',' + a + ')'; }
  function mix(c, d, t) { var a = rgb(c), b = rgb(d); return '#' + a.map(function (x, i) { return Math.round(x + (b[i] - x) * t).toString(16).padStart(2, '0'); }).join(''); }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { return false; } }

  /** 加一段樣式（同一個 id 只加一次） */
  function css(id, text) {
    if (document.getElementById('csx-css-' + id)) return;
    var st = document.createElement('style'); st.id = 'csx-css-' + id; st.textContent = text; document.head.appendChild(st);
  }

  // ---------- 設定清理（引擎存檔、匯入時都會過這一關） ----------
  function cleanVal(v, depth, key) {
    if (v === null || typeof v === 'boolean') return v;
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (typeof v === 'string') {
      if (v.slice(0, 5) === 'data:') return /img$/i.test(key || '') && v.length < 3.2e5 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(v) ? v : '';
      return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, 6000);
    }
    if (depth > 6) return null;
    if (Array.isArray(v)) return v.slice(0, 400).map(function (x) { return cleanVal(x, depth + 1, key); });
    if (typeof v === 'object') { var o = {}; Object.keys(v).slice(0, 400).forEach(function (k) { var c = cleanVal(v[k], depth + 1, k); if (c !== undefined) o[String(k).slice(0, 40)] = c; }); return o; }
    return undefined;
  }
  /** 以預設值為底，套上存檔裡的值；型別對不上的用預設 */
  function cleanCfg(c, def) {
    var out = JSON.parse(JSON.stringify(def || {}));
    if (!c || typeof c !== 'object' || Array.isArray(c)) return out;
    Object.keys(c).slice(0, 80).forEach(function (k) {
      var v = cleanVal(c[k], 0, k), d = out[k];
      if (v === undefined) return;
      if (d !== undefined && d !== null && v !== null && (typeof d !== typeof v || Array.isArray(d) !== Array.isArray(v))) return;
      out[String(k).slice(0, 40)] = v;
    });
    try { if (JSON.stringify(out).length > 6e5) return JSON.parse(JSON.stringify(def || {})); } catch (e) { return JSON.parse(JSON.stringify(def || {})); }
    return out;
  }

  // ---------- 登記 ----------
  function reg(key, def) {
    key = String(key || '').replace(/[^\w]/g, '');
    if (!key || !def || typeof def.mount !== 'function' || defs[key]) return;
    def.key = key; def.cfg = def.cfg || {}; def.size = SZ[def.size] ? def.size : 'S';
    defs[key] = def; order.push(key);
    queue();
  }

  // ---------- 宿主（引擎）與環境 ----------
  var W = window.WOS || null;
  function go(href) {
    href = String(href || ''); if (!/^[\w.-]+\.html([?#][^\s]*)?$/.test(href)) return;
    try { if (X.host && X.host.go && X.host.go(href) === true) return; } catch (e) {}
    try { if (window.WOS && typeof window.WOS.go === 'function') { window.WOS.go(href); return; } } catch (e) {}
    location.href = href;
  }
  function toast(t) { try { if (X.host && X.host.toast) { X.host.toast(String(t)); return; } if (window.WOS && window.WOS.toast) window.WOS.toast(String(t)); } catch (e) {} }
  function api(path, opts) { var w = window.WOS; return w && w.live && w.api ? w.api(path, opts) : Promise.reject(new Error('offline')); }
  function online() { var w = window.WOS; return !!(w && w.live); }

  // 角色清單：連得到 App 時用真的角色，否則給三位示範角色（只在預覽、單獨開頁面時看到）
  var DEMO = [
    { id: 'demo_yan', name: '沈硯', color: '#6E6A8A', avatar: '', demo: true, data: {} },
    { id: 'demo_bai', name: '江逾白', color: '#F0A868', avatar: '', demo: true, data: {} },
    { id: 'demo_zhou', name: '顧聞舟', color: '#7FA59B', avatar: '', demo: true, data: {} }
  ];
  var charP = null, charAt = 0;
  var PAL = ['#C4B5FD', '#FF8AC8', '#7FF6FF', '#8FB8FF', '#FFC46B', '#7FF6C8', '#FF9A8A', '#B8E986'];
  function normChar(c) {
    var d = (c && c.data) || {};
    return { id: String(c.id), name: String(c.name || '角色'), avatar: typeof c.avatar === 'string' ? c.avatar : (typeof c.avatarUrl === 'string' ? c.avatarUrl : ''),
      color: /^#[0-9a-f]{6}$/i.test(d.themeColor || c.color || '') ? (d.themeColor || c.color) : PAL[hash(String(c.id)) % PAL.length], data: d, raw: c, demo: false };
  }
  /** 回傳 Promise<角色陣列>；結果快取 60 秒 */
  function chars(force) {
    if (charP && !force && Date.now() - charAt < 60000) return charP;
    charAt = Date.now();
    charP = api('/api/characters').then(function (l) { l = (Array.isArray(l) ? l : []).filter(function (c) { return c && c.id != null; }).map(normChar); return l.length ? l : DEMO.slice(); }).catch(function () { return DEMO.slice(); });
    return charP;
  }
  /** 依設定挑角色：cfg.cid 找不到就給第一位 */
  function pickChar(list, cid) { return list.find(function (c) { return c.id === String(cid || ''); }) || list[0] || DEMO[0]; }
  /** 頭像節點：有圖用圖，沒有就用名字的第一個字 */
  function avatar(c, size) {
    var el = h('span.csx-av', { style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.42) + 'px', background: 'linear-gradient(145deg,' + mix(c.color, '#FFFFFF', 0.25) + ',' + mix(c.color, '#000000', 0.25) + ')' } });
    if (c.avatar) { var im = new Image(); im.alt = ''; im.draggable = false; im.onerror = function () { im.remove(); el.textContent = c.name.slice(0, 1); }; im.src = c.avatar; el.appendChild(im); }
    else el.textContent = c.name.slice(0, 1);
    return el;
  }

  // ---------- 聲音：共用一個 AudioContext（要在使用者點擊之後才會出聲） ----------
  var AC = null;
  function audio() {
    try { if (!AC) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; AC = new A(); } if (AC.state === 'suspended') AC.resume(); return AC; } catch (e) { return null; }
  }

  // ---------- 大檔案（圖片、GIF、影片）：存 IndexedDB，設定裡只留鍵 ----------
  var dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (ok, no) {
      try { var r = indexedDB.open('warmth-csx', 1); r.onupgradeneeded = function () { r.result.createObjectStore('media'); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; } catch (e) { no(e); }
    });
    dbP.catch(function () { dbP = null; });
    return dbP;
  }
  var media = {
    put: function (key, blob) { return db().then(function (d) { return new Promise(function (ok, no) { var t = d.transaction('media', 'readwrite'); t.objectStore('media').put(blob, String(key)); t.oncomplete = function () { ok(String(key)); }; t.onerror = function () { no(t.error); }; t.onabort = function () { no(t.error); }; }); }); },
    get: function (key) { return db().then(function (d) { return new Promise(function (ok, no) { var r = d.transaction('media').objectStore('media').get(String(key)); r.onsuccess = function () { ok(r.result || null); }; r.onerror = function () { no(r.error); }; }); }); },
    del: function (key) { return db().then(function (d) { return new Promise(function (ok) { var t = d.transaction('media', 'readwrite'); t.objectStore('media').delete(String(key)); t.oncomplete = function () { ok(true); }; t.onerror = function () { ok(false); }; }); }).catch(function () { return false; }); }
  };

  // ---------- 掛載 ----------
  function szOf(w, hh) { if (w < 140 || hh < 120) return 'xs'; if (w >= 300 && hh >= 300) return 'l'; if (w >= 300) return 'm'; if (hh >= 300) return 't'; return 's'; }
  function lum(c) { var r = rgb(c).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2]; }
  function ctxOf(el, rec) {
    var def = defs[rec.key], cfg;
    try { cfg = JSON.parse(el.getAttribute('data-cfg') || '{}'); } catch (e) { cfg = {}; }
    if (rec.local) cfg = Object.assign(cfg, rec.local);
    cfg = cleanCfg(cfg, def.cfg);
    var w = el.clientWidth || el.offsetWidth || 170, hh = el.clientHeight || el.offsetHeight || 170, ink = el.getAttribute('data-ink') || '#F4F6FF', id = el.getAttribute('data-id') || '';
    return {
      id: id, key: rec.key, cfg: cfg, w: w, h: hh, sz: szOf(w, hh), mode: el.getAttribute('data-st') || 'live',
      color: el.getAttribute('data-c') || '#C4B5FD', ink: ink, ink2: rgba(ink, 0.62), light: lum(ink) < 0.3,
      set: function (patch) {
        if (!patch || typeof patch !== 'object') return;
        if (X.host && X.host.set && id && !el.hasAttribute('data-solo')) { try { X.host.set(id, patch); } catch (e) {} return; }
        rec.local = Object.assign(rec.local || {}, patch);          // 沒有引擎（單獨測試頁）：改在本地
        el.setAttribute('data-v', String(Date.now()) + Math.random());
      },
      toast: toast, go: go, api: api, online: online(), chars: chars,
      music: (X.host && X.host.music) || null
    };
  }
  function mountEl(el) {
    var key = el.getAttribute('data-csx'), def = defs[key];
    if (!def) { if (!el.firstChild) el.appendChild(h('div.csx-miss', '這個組件需要更新 App 才能顯示')); return; }
    var rec = { key: key, v: el.getAttribute('data-v'), h: null, local: null };
    clear(el);
    el.classList.add('csx-on');
    try { rec.ctx = ctxOf(el, rec); rec.h = def.mount(el, rec.ctx) || {}; }
    catch (e) { console.warn('[CSX] mount failed', key, e); clear(el).appendChild(h('div.csx-miss', '這個組件暫時顯示不出來')); rec.h = {}; }
    alive.set(el, rec);
    if (paused && rec.h.pause) try { rec.h.pause(true); } catch (e) {}
  }
  function updateEl(el, rec) {
    rec.v = el.getAttribute('data-v');
    try { rec.ctx = ctxOf(el, rec); if (rec.h.update) rec.h.update(rec.ctx); }
    catch (e) { console.warn('[CSX] update failed', rec.key, e); }
  }
  function killEl(el, rec) { alive.delete(el); try { if (rec.h && rec.h.destroy) rec.h.destroy(); } catch (e) {} }
  function scan() {
    scanT = 0;
    var els = document.querySelectorAll('.csx[data-csx]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], rec = alive.get(el);
      if (!rec) mountEl(el);
      else if (rec.key !== el.getAttribute('data-csx')) { killEl(el, rec); mountEl(el); }
      else if (rec.v !== el.getAttribute('data-v')) updateEl(el, rec);
    }
    alive.forEach(function (rec, el) { if (!el.isConnected) killEl(el, rec); });
  }
  function queue() { if (!scanT) scanT = (window.requestAnimationFrame || setTimeout)(scan, 16); }

  function setPaused(v) {
    v = !!v; if (v === paused) return; paused = v;
    alive.forEach(function (rec) { if (rec.h && rec.h.pause) try { rec.h.pause(v); } catch (e) {} });
  }
  function start() {
    try { new MutationObserver(queue).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-v', 'data-csx'] }); } catch (e) { setInterval(scan, 500); }
    setInterval(function () {
      if (paused) return; var now = Date.now();
      alive.forEach(function (rec) { if (rec.h && rec.h.tick && rec.ctx && rec.ctx.mode === 'live') try { rec.h.tick(now); } catch (e) {} });
    }, 1000);
    var cov = false, hid = false, sync = function () { setPaused(cov || hid || document.hidden); };
    document.addEventListener('wos:covered', function () { cov = true; sync(); });
    document.addEventListener('wos:uncovered', function () { cov = false; sync(); });
    document.addEventListener('wos:hidden', function () { hid = true; sync(); });
    document.addEventListener('wos:shown', function () { hid = false; cov = false; sync(); });
    document.addEventListener('visibilitychange', sync);
    queue();
  }

  css('core', [
    '.csx{position:absolute;inset:0;overflow:hidden;border-radius:inherit;color:var(--ink,#F4F6FF);font-size:var(--fs,13px);line-height:1.35;-webkit-user-select:none;user-select:none;touch-action:manipulation}',
    '.csx *{box-sizing:border-box}',
    '.csx[data-st="edit"] *,.csx[data-st="demo"] *{pointer-events:none!important}',
    '.csx button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '.csx input,.csx textarea,.csx select{font:inherit;color:inherit;-webkit-user-select:text;user-select:text}',
    '.csx-miss{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:14px;text-align:center;font-size:12px;opacity:.7}',
    '.csx-av{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;overflow:hidden;border-radius:50%;color:#fff;font-weight:800;box-shadow:inset 0 0 0 1px rgba(255,255,255,.28)}',
    '.csx-av img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
    /* 共用版面：標題列、內容、小按鈕 */
    '.csx-pad{position:absolute;inset:0;display:flex;flex-direction:column;padding:12px 13px;gap:6px;min-height:0}',
    '.csx-hd{display:flex;align-items:center;gap:6px;flex:none;font-size:.86em;font-weight:800;letter-spacing:.06em;color:var(--ink2,rgba(244,246,255,.62))}',
    '.csx-hd b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800}',
    '.csx-hd svg{flex:none}',
    '.csx-grow{flex:1;min-height:0;min-width:0;position:relative}',
    '.csx-scroll{overflow-y:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}.csx-scroll::-webkit-scrollbar{display:none}',
    '.csx-chip{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:26px;padding:0 10px;border-radius:13px;font-size:.84em;font-weight:700;background:color-mix(in srgb,var(--ink,#fff) 10%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink,#fff) 14%,transparent);white-space:nowrap}',
    '.csx-chip[aria-pressed="true"],.csx-chip.on{background:var(--c,#C4B5FD);color:#1B1630;box-shadow:none}',
    '.csx-ib{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;flex:none;background:color-mix(in srgb,var(--ink,#fff) 10%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink,#fff) 14%,transparent)}',
    '.csx-ib.pri{background:var(--c,#C4B5FD);color:#1B1630;box-shadow:0 6px 14px -6px var(--c,#C4B5FD)}',
    '.csx button:active{transform:scale(.94)}',
    '.csx-in{width:100%;min-width:0;height:30px;padding:0 10px;border:0;outline:0;border-radius:10px;background:color-mix(in srgb,var(--ink,#fff) 9%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink,#fff) 14%,transparent)}',
    '.csx-in::placeholder{color:var(--ink2,rgba(244,246,255,.5))}',
    '.csx-sub{color:var(--ink2,rgba(244,246,255,.62));font-size:.86em}',
    '.csx-num{font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}',
    '.csx-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;color:var(--ink2,rgba(244,246,255,.62));font-size:.9em;padding:6px}',
    '@media (prefers-reduced-motion: reduce){.csx *{animation-duration:.01s!important;animation-iteration-count:1!important;transition-duration:.01s!important}}'
  ].join('\n'));

  var X = window.CSX = {
    version: 1, defs: defs, order: order, sizes: SZ, host: null,
    reg: reg, cleanCfg: cleanCfg, scan: scan, rescan: queue,
    h: h, s: s, icon: icon, hot: hot, clear: clear, css: css,
    p2: p2, dayKey: dayKey, parseDay: parseDay, clamp: clamp, hash: hash, rnd: rnd, rgb: rgb, rgba: rgba, mix: mix, lum: lum, reduced: reduced,
    go: go, toast: toast, api: api, online: online, chars: chars, pickChar: pickChar, avatar: avatar, audio: audio, media: media,
    get paused() { return paused; }
  };
  void W;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
