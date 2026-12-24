/* WARMTH OS · 元件樣式（window.YWParts）：介面工作室的「元件」選的按鈕、開關、卡片…套到全部 App
 *
 * 存在 localStorage['warmth.ui.parts'] ＝ { v: 1, btn: 'candy', sw: 'candy', … }；沒選的零件就沒有那一格，整個是原本的樣子時這個鍵不存在。
 * 載入：os/bridge.js 看到這個鍵有東西（或工作室要預覽）才載這支，這支再載 os/ui-parts.css。沒選過的人什麼都不載、什麼都不改。
 * 做法：把畫面上的零件貼上 data-ywp="btn"…（共用 class、語意 role、加上常用頁自己的 class 對照表 PAGE），款式寫在 <html data-ywp-btn="…">。
 *   只貼屬性，不動文字、位置與事件；還原＝拿掉 <html> 上的屬性。頁面樣板可以用 data-ywp-as="card" 直接說自己是哪一種零件。
 * 不碰：遊戲與 3D 頁（bridge.js 的 PARTS_OFF）、聊天室裡面（那是聊天主題與氣泡的事）、選了別的聊天主題時的聊天列表、介面工作室本身。 */
(function () {
  'use strict';
  if (window.YWParts) return;
  var KEY = 'warmth.ui.parts', D = document, H = D.documentElement;
  var me = D.currentScript, base = (function () { try { return new URL('.', me && me.src ? me.src : location.href).href; } catch (e) { return ''; } })();
  var PAGE_NAME = (function () { var s = D.querySelector('script[data-page]'); return (s && s.getAttribute('data-page')) || ''; })();

  /* 零件：[代號, 名字, 會換到的地方（一定是真的貼得到的，tools/look-test/parts.e2e.mjs 逐頁核對）, 款式] */
  var PARTS = [
    ['btn', '按鈕', '設定、錢包與商店、日記、相簿、時鐘、筆記等的主要與次要按鈕', [['pill', '膠囊'], ['round', '圓角'], ['square', '方角'], ['candy', '立體糖果'], ['line', '描邊'], ['riso', '錯位印刷'], ['pixel', '像素'], ['satin', '緞面'], ['jelly', '果凍']]],
    ['sw', '開關', '各 App 的開關（遊戲和 3D 場景除外）', [['candy', '糖果'], ['line', '線框'], ['slim', '細軌'], ['pixel', '像素'], ['riso', '印刷'], ['jelly', '果凍'], ['tick', '打勾']]],
    ['seg', '分段切換', '我的、商店、日記等「幾個選一個」的切換', [['solid', '實心'], ['under', '底線'], ['line', '線框'], ['candy', '糖果'], ['pixel', '像素'], ['paper', '紙標籤'], ['riso', '印刷']]],
    ['range', '滑桿與進度', '設定、日記、音樂等的滑桿和進度條', [['fine', '細線'], ['bar', '粗條'], ['candy', '糖果'], ['pixel', '像素'], ['riso', '斜紋'], ['jelly', '玻璃珠']]],
    ['inp', '輸入與搜尋', '聊天列表、設定的搜尋列，和各 App 的輸入框', [['line', '外框'], ['under', '底線'], ['pill', '膠囊'], ['paper', '信紙'], ['pixel', '像素'], ['jelly', '果凍'], ['riso', '印刷']]],
    ['card', '卡片與面板', '設定、聊天列表、我的、商店、錢包、通話設定、日記、相簿的卡片', [['flat', '平面'], ['line', '線框'], ['paper', '紙張'], ['stitch', '縫線'], ['candy', '糖果'], ['pixel', '像素'], ['jelly', '果凍'], ['riso', '印刷']]],
    ['row', '清單列', '設定、聊天列表、通訊錄、錢包、通話設定、相簿的清單', [['line', '實線'], ['dash', '虛線'], ['block', '一格一格'], ['zebra', '深淺相間'], ['mark', '側邊條'], ['pixel', '點點線']]],
    ['tab', '底部分頁列', '聊天、我的、錢包、相簿、時鐘最下面那一排', [['flat', '平面'], ['dot', '小圓點'], ['ink', '墨色'], ['candy', '糖果'], ['paper', '紙條'], ['pixel', '像素'], ['riso', '印刷']]],
    ['chip', '標籤膠囊', '日記、筆記、商店的篩選與標籤', [['solid', '實心'], ['line', '線框'], ['square', '方角'], ['tag', '吊牌'], ['candy', '糖果'], ['pixel', '像素'], ['riso', '印刷']]],
    ['pop', '提示與對話框', '各 App 跳出來的提示，和聊天、日記的對話框', [['ink', '墨色'], ['line', '線框'], ['paper', '紙張'], ['candy', '糖果'], ['pixel', '像素'], ['jelly', '果凍'], ['riso', '印刷']]],
    ['av', '頭像外形', '聊天列表、通訊錄、我的、通話設定、錢包的頭像', [['squircle', '圓角方'], ['square', '方形'], ['arch', '拱門'], ['drop', '水滴'], ['leaf', '葉子'], ['hex', '六角']]],
    ['badge', '未讀數字', '聊天列表和下面分頁列的數字', [['ink', '墨色'], ['dot', '小圓點'], ['line', '線框'], ['bubble', '對話泡'], ['candy', '糖果'], ['pixel', '像素']]]
  ].map(function (p) { return { k: p[0], n: p[1], where: p[2], opts: p[3].map(function (o) { return { id: o[0], n: o[1] }; }) }; });
  /* 整套 */
  var SETS = [
    { id: 'warmth', n: '餘溫原本', d: '霧白卡片、圓潤的果凍按鈕', p: {} },
    { id: 'candy', n: '糖果', d: '厚厚一層糖衣，按下去會想再按', p: { btn: 'candy', sw: 'candy', seg: 'candy', range: 'candy', inp: 'pill', card: 'candy', row: 'dash', tab: 'candy', chip: 'candy', pop: 'candy', av: 'squircle', badge: 'candy' } },
    { id: 'paper', n: '紙卡', d: '疊起來的紙、縫線和拱門相框', p: { btn: 'satin', sw: 'tick', seg: 'paper', range: 'fine', inp: 'paper', card: 'paper', row: 'dash', tab: 'paper', chip: 'tag', pop: 'paper', av: 'arch', badge: 'bubble' } },
    { id: 'lineart', n: '線稿', d: '只留輪廓，乾淨俐落', p: { btn: 'line', sw: 'line', seg: 'line', range: 'fine', inp: 'line', card: 'line', row: 'line', tab: 'flat', chip: 'line', pop: 'line', av: 'squircle', badge: 'line' } },
    { id: 'pixel', n: '像素', d: '方格邊框，像掌上型遊戲機', p: { btn: 'pixel', sw: 'pixel', seg: 'pixel', range: 'pixel', inp: 'pixel', card: 'pixel', row: 'pixel', tab: 'pixel', chip: 'pixel', pop: 'pixel', av: 'square', badge: 'pixel' } },
    { id: 'jelly', n: '果凍', d: '透亮、圓滾滾，會映出一點顏色', p: { btn: 'jelly', sw: 'jelly', seg: 'solid', range: 'jelly', inp: 'jelly', card: 'jelly', row: 'block', tab: 'dot', chip: 'solid', pop: 'jelly', av: 'drop', badge: 'bubble' } },
    { id: 'riso', n: '印刷', d: '網點和印歪的第二層顏色', p: { btn: 'riso', sw: 'riso', seg: 'riso', range: 'riso', inp: 'riso', card: 'riso', row: 'dash', tab: 'riso', chip: 'riso', pop: 'riso', av: 'square', badge: 'ink' } },
    { id: 'plain', n: '極簡', d: '沒有陰影，只剩底線和留白', p: { btn: 'square', sw: 'slim', seg: 'under', range: 'fine', inp: 'under', card: 'flat', row: 'line', tab: 'flat', chip: 'square', pop: 'ink', av: 'square', badge: 'dot' } }
  ];

  function part(k) { for (var i = 0; i < PARTS.length; i++) if (PARTS[i].k === k) return PARTS[i]; return null; }
  function has(k, id) { var p = part(k); return !!p && p.opts.some(function (o) { return o.id === id; }); }
  /** 任何來源（草稿、美化碼、舊資料）都過這裡：只留認得的零件與款式，順序固定 */
  function clean(o) {
    var r = {}; o = o && typeof o === 'object' ? o : {};
    PARTS.forEach(function (p) { var v = o[p.k]; if (typeof v === 'string' && has(p.k, v)) r[p.k] = v; });
    if (typeof o.rad === 'number' && o.rad >= 50 && o.rad <= 150 && o.rad !== 100) r.rad = Math.round(o.rad);   // 卡片圓角（%，100＝原本）
    return r;
  }
  function kinds(o) { o = clean(o); delete o.rad; return o; }
  function get() { var o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; } return clean(o); }
  function empty(o) { return !Object.keys(o).length; }
  function set(o) {
    var c = clean(o), v = empty(c) ? null : JSON.stringify(Object.assign({ v: 1 }, c));
    try { if (v === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); if (localStorage.getItem(KEY) !== v) return false; } catch (e) { return false; }
    try { window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: v, storageArea: localStorage })); } catch (e) { sync(); }
    return true;
  }
  function same(a, b) { return JSON.stringify(kinds(a)) === JSON.stringify(kinds(b)); }   // 只比款式，圓角另外算
  function setOf(o) { for (var i = 0; i < SETS.length; i++) if (same(SETS[i].p, o)) return SETS[i]; return null; }
  /** 一句話：現在是哪一套，或改了幾種 */
  function describe(o) { var s = setOf(o), n = Object.keys(kinds(o)).length, r = clean(o).rad; return !n && r ? '圓角 ' + r + '%' : s ? s.n : '自己搭的 ' + n + ' 種'; }

  /* ── 貼標：共用 class＋語意，加上常用頁自己的 class ── */
  var BASE = {
    btn: '.wk-btn, .pbtn', ghost: '.wk-btn-ghost, .gbtn', sw: '.wk-switch, [role="switch"]', seg: '.wk-seg, .wk-capbox:not(.wk-cap-soft):not(nav)', range: 'input[type="range"]',
    prog: '.wk-progress, [role="progressbar"]', inp: '.wk-input, input[type="search"]', card: '.wk-card', tab: 'nav.wk-capbox, nav[class*="dock"], nav[class*="tabs"]', chips: '.wk-cap-soft.wk-capbox:not(nav)', toast: '.wos-toast'
  };
  var PAGE = {
    Settings: { btn: '.sh-beta-r', card: '.gc, .sh-grid, .sh-beta, .sh-hero', row: '.sh-cat, .gc > .row', sep: '.gc > .dv', chip: '.sh-beta-chip', toast: '#stroot > .gls[role="status"]' },
    Main: { inp: '.wx-search', card: '.cs-list, .cs-group, .cs-prof', row: '.cs-row', seg: '.wf-tabs', tab: '.cs-nav', av: '.cs-av, .cs-av-xs, .cs-av-xl, .wx-sheet .av', badge: '.cs-badge, .cs-nav .bd', chip: '.cs-stat', dlg: '.wx-sheet > .card' },
    Me: {},
    Store: { seg: '.st-tabs', btn: '.st-buy, .st-btn.pri', ghost: '.st-btn:not(.pri), .st-list .x', card: '.st-quota, .st-plan, .st-table, .st-list, .st-lens, .wl-box, .st-starter, .st-pay, .st-rules', chip: '.st-cats > button', chips: '.st-cats', toast: '.st-toast' },
    Pay: { card: '.py-box, .py-alert, .py-list', row: '.py-row, .py-fund', tab: '.py-tabs', av: '.py-av', toast: '.py-toast', btn: '.py-btn:not(.ghost):not(.red)', ghost: '.py-btn.ghost' },
    Voice: { card: '.gc', row: '.vrow, .vc', av: '.vav', toast: '.toast' },
    Diary: { btn: '.btn.pri', ghost: '.btn:not(.pri)', card: '.gl:not(nav):not(.btn)', inp: '.tin', chip: '.chip', chips: '.wk-capbox:has(> .chip)', prog: '.prog', toast: '.toast', dlg: '.sheet[role="dialog"]' },
    Album: { btn: '.pill.pri', ghost: '.pill:not(.pri):not(.back)', card: '.gl:not(nav)', row: '.sys .row', tab: '.al-nav', av: '.chc .av', toast: '.al-toast', prog: '.meter' },
    Notes: { card: 'div.gc', chip: '.chip', toast: '.gls[role="status"]' },
    Clock: { card: 'div.gc' }, Mood: { card: 'div.gc' }, Letters: { card: '.gc' }, Closet: {}, Music: {}
  };
  var AS = ['btn', 'ghost', 'sw', 'seg', 'range', 'prog', 'inp', 'card', 'row', 'tab', 'chip', 'chips', 'toast', 'dlg', 'av', 'badge'];
  var NEED = { btn: 'btn', ghost: 'btn', sw: 'sw', seg: 'seg', range: 'range', prog: 'range', inp: 'inp', card: 'card', row: 'row', sep: 'row', tab: 'tab', chip: 'chip', chips: 'chip', toast: 'pop', dlg: 'pop', av: 'av', badge: 'badge' };
  var TEXT = /^(search|text|email|tel|url|password|number|)$/;
  var tagged = new Set(), cur = {}, live = false, mo = null, t = 0;
  function box(e) { return { w: e.offsetWidth, h: e.offsetHeight }; }
  function skip(e) {
    if (e.closest('x-dc, [data-ywp-scope], .scr, .cs-pv, .cr-room, [data-ywp-no]')) return true;
    // 聊天列表選了別的聊天主題：那一頁的零件是主題自己畫的，照主題
    if (PAGE_NAME === 'Main') { var st = H.getAttribute('data-chat-style') || 'warmth'; if (st !== 'warmth' && e.closest('.cs-on')) return true; }
    return false;
  }
  function painted(e) { var c = getComputedStyle(e); return (c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.backgroundColor !== 'transparent') || c.backgroundImage !== 'none' || c.boxShadow !== 'none'; }
  function trackOf(e) {
    var b = box(e), ok = function (x) { return x.w >= 34 && x.w <= 66 && x.h >= 18 && x.h <= 38; };
    if (ok(b) && painted(e)) return e;
    var c = e.querySelectorAll('*'); for (var i = 0; i < c.length && i < 12; i++) if (ok(box(c[i])) && painted(c[i])) return c[i];
    return ok(b) ? e : null;
  }
  function fieldOf(e) {   // 搜尋列常是「外框包著透明的輸入框」：畫外框，不畫裡面
    if (!e.matches('input')) return e;
    if (painted(e)) return e;
    var p = e.parentElement; for (var i = 0; i < 2 && p; i++, p = p.parentElement) if (p.offsetHeight > 30 && p.offsetHeight < 76 && painted(p)) return p;
    return null;
  }
  function pick(kind, sel, put) {
    var list; try { list = D.querySelectorAll(sel); } catch (e) { return; }
    Array.prototype.forEach.call(list, function (e) {
      if (skip(e) || ((kind === 'btn' || kind === 'ghost') && e.closest('nav'))) return;   // 底部那一排裡的按鈕照那一排的樣子
      var b;
      if (kind === 'sw') { var k = trackOf(e); if (k) put(k, 'sw', { h: k.offsetHeight || 32 }); return; }
      if (kind === 'range') { if (/gradient/.test(getComputedStyle(e).getPropertyValue('--trk'))) return; put(e, 'range', { v: ratio(e) }); return; }   // 挑顏色的滑桿：軌道就是內容
      if (kind === 'inp') { if (e.matches('input') && !TEXT.test(e.type)) return; var f = fieldOf(e); if (f) put(f, 'inp'); return; }
      if (kind === 'tab') { b = e.getBoundingClientRect(); if (!b.width || b.height < 40 || b.height > 100 || b.bottom < innerHeight - 110 || b.width < 220) return; put(e, 'tab', e.querySelector(':scope > .ind') ? { ind: 1 } : null); Array.prototype.forEach.call(e.querySelectorAll('button, a'), function (x) { if (!(x.textContent || '').trim()) flag(x, 'data-ywp-own', ''); }); return; }   // 只有圖示的那顆（發布）保留自己的顏色
      if (kind === 'seg') { b = box(e); if (b.h > 64 || b.w < 90 || e.closest('nav[class*="nav"]')) return; }
      if (kind === 'chips') { put(e, 'chips'); if (NEED.chip) Array.prototype.forEach.call(e.children, function (c) { if (/^(BUTTON|A|LABEL)$/.test(c.tagName)) put(c, 'chip'); }); return; }
      if (kind === 'row') {
        var sib = Array.prototype.filter.call(e.parentElement ? e.parentElement.children : [], function (x) { return x.matches(sel); }), i = sib.indexOf(e), cs = getComputedStyle(e, '::before');
        put(e, 'row', { n: i % 2, end: i === sib.length - 1, line: cs.content !== 'none' && cs.position === 'absolute' && parseFloat(cs.height) <= 2 }); return;
      }
      if (kind === 'dlg') { b = e.getBoundingClientRect(); put(e, 'dlg', { foot: b.height > 0 && b.bottom >= innerHeight - 2 }); return; }
      if (kind === 'btn' || kind === 'ghost') { if (e.offsetHeight > 76) return; if (kind === 'ghost' && e.offsetParent && warn(e)) { put(e, 'ghost', { warn: 1 }); return; } }
      put(e, kind);
    });
  }
  /* 其他 App：沒有共用 class、但主要按鈕和卡片用的就是系統的按鈕色／面板色 → 看算出來的底色認。每個元素只認一次（class 換了才重看），不拖慢畫面。 */
  var seen = new WeakMap(), pal = null, STATE = '[aria-selected], [aria-pressed], [aria-checked], [aria-current], .on, .active, .sel, .cur, .chip, [class*="chip"], [class*="tab"], [class*="fab"]';
  function palette() {
    var h = D.createElement('i'); h.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'; (D.body || H).appendChild(h);
    var c = function (v) { h.style.background = 'var(' + v + ')'; return getComputedStyle(h).backgroundColor; };
    var p = { btn: [c('--wk-btn')], card: [c('--wk-surface'), c('--wk-surface-solid')], tone: (H.getAttribute('data-wos-tone') || '') + H.className }; h.remove(); return p;
  }
  function auto(kind, sel, ok, put) {
    var list = D.querySelectorAll(sel); if (list.length > 700) return;
    Array.prototype.forEach.call(list, function (e) {
      var key = kind + ':' + e.className, s = seen.get(e); if (!s) seen.set(e, s = {});
      if (s[kind] !== key) { if (!e.offsetWidth) return; if (e.hasAttribute('data-ywp')) { if (s[kind + 'y'] == null) return; } else { s[kind] = key; s[kind + 'y'] = !skip(e) && !e.matches(STATE) && ok(e, getComputedStyle(e)); } }
      if (s[kind + 'y']) put(e, kind);
    });
  }
  function guess(put) {
    if (!pal || pal.tone !== (H.getAttribute('data-wos-tone') || '') + H.className) pal = palette();
    var has = function (l, c) { return l.indexOf(c) >= 0 && c !== 'rgba(0, 0, 0, 0)'; };
    if (cur.btn) auto('btn', 'button, a[href], label', function (e, c) { var w = e.offsetWidth, h = e.offsetHeight; return h >= 28 && h <= 60 && w >= 48 && w > h * 1.15 && has(pal.btn, c.backgroundColor) && !/url/.test(c.backgroundImage) && (e.textContent || '').trim().length > 0; }, put);
    if (cur.card) auto('card', 'section, article, div, ul, li, button, a[href]', function (e, c) { var w = e.offsetWidth, h = e.offsetHeight; return w >= innerWidth * .36 && w <= innerWidth - 12 && h >= 48 && c.position !== 'fixed' && !/^(NAV|HEADER|FOOTER)$/.test(e.tagName) && parseFloat(c.borderTopLeftRadius) >= 12 && has(pal.card, c.backgroundColor) && !/url/.test(c.backgroundImage) && !e.matches('nav *, [role="dialog"], [role="status"], [role="tablist"], .wk-capbox') && !(e.parentElement && e.parentElement.closest('[data-ywp~="card"]')) && !e.querySelector(':scope > input, nav'); }, put);
    if (cur.inp) auto('inp', 'input:not([type]), input[type="text"], input[type="url"], input[type="password"], input[type="email"], input[type="tel"], input[type="number"], textarea, select', function (e, c) { return e.offsetWidth >= 90 && e.offsetHeight >= 34 && parseFloat(c.borderTopLeftRadius) >= 6 && c.backgroundColor !== 'rgba(0, 0, 0, 0)' && !e.closest('[contenteditable], .composer, [class*="compose"]'); }, put);
  }
  // 自己有整套美術的頁面（例如晚上也是米白紙的書頁）：字的深淺和系統的對不起來，就不換它的底
  function lum(c) { c = String(c || '').trim(); var m = /^#([0-9a-f]{6})$/i.exec(c), r; if (m) r = [0, 2, 4].map(function (i) { return parseInt(m[1].substr(i, 2), 16); }); else { r = (c.match(/[\d.]+/g) || []).map(Number); if (r.length < 3) return null; } return (r[0] * .3 + r[1] * .59 + r[2] * .11) / 255; }
  function other(e, ink) { var s = seen.get(e); if (!s) seen.set(e, s = {}); if (s.other == null || (s.night !== H.className && !e.hasAttribute('data-ywp'))) { var l = lum(getComputedStyle(e).color); s.night = H.className; s.other = l != null && ink != null && (l > .5) !== (ink > .5); } return s.other; }
  function warn(e) { return /刪除|清除|清空|移除|登出|封鎖|删除|封锁/.test(e.textContent || ''); }
  function ratio(e) { var a = +e.min || 0, z = e.max === '' ? 100 : +e.max, v = +e.value; return z > a ? Math.max(0, Math.min(100, (v - a) / (z - a) * 100)) : 0; }
  function scan() {
    t = 0; if (!live) return;
    var want = new Map(), rules = PAGE[PAGE_NAME] || {}, known = !!PAGE[PAGE_NAME], ink = lum(getComputedStyle(D.body || H).getPropertyValue('--wk-ink'));
    function put(e, kind, x) {
      if (!known && /^(ghost|seg|inp|card|row|tab|chips)$/.test(kind) && other(e, ink)) return; var o = want.get(e); if (!o) want.set(e, o = { k: [], x: {} }); if (o.k.indexOf(kind) < 0) o.k.push(kind); if (x) Object.assign(o.x, x); }
    Object.keys(NEED).forEach(function (kind) {
      if (!cur[NEED[kind]]) return;
      var s = [BASE[kind], rules[kind], AS.indexOf(kind) >= 0 ? '[data-ywp-as~="' + kind + '"]' : ''].filter(Boolean).join(', ');
      if (s) pick(kind, s, put);
    });
    guess(put);
    // 同一個元素不重複當兩種外殼：分頁列、標籤列優先於分段切換
    want.forEach(function (o) { if (o.k.length > 1) { if (o.k.indexOf('tab') >= 0) o.k = ['tab']; else if (o.k.indexOf('chips') >= 0) o.k = o.k.filter(function (k) { return k !== 'seg'; }); else if (o.k.indexOf('ghost') >= 0 && o.k.indexOf('btn') >= 0) o.k = o.k.filter(function (k) { return k !== 'ghost'; }); else if (o.k.indexOf('card') >= 0) o.k = o.k.filter(function (k) { return k !== 'card'; }); } });
    tagged.forEach(function (e) { if (!want.has(e)) { untag(e); tagged.delete(e); } });
    want.forEach(function (o, e) {
      var v = o.k.join(' '); if (e.getAttribute('data-ywp') !== v) e.setAttribute('data-ywp', v);
      flag(e, 'data-ywp-warn', o.x.warn ? '' : null); flag(e, 'data-ywp-n', o.x.n ? '1' : null); flag(e, 'data-ywp-end', o.x.end ? '' : null); flag(e, 'data-ywp-line', o.x.line ? '1' : null); flag(e, 'data-ywp-foot', o.x.foot ? '' : null); flag(e, 'data-ywp-ind', o.x.ind ? '' : null);
      if (o.x.h && e.__ywpH !== o.x.h) { e.__ywpH = o.x.h; e.style.setProperty('--ywp-h', o.x.h + 'px'); }
      if (o.x.v != null) e.style.setProperty('--ywp-v', o.x.v.toFixed(2) + '%');
      tagged.add(e);
    });
  }
  function flag(e, a, v) { if (v == null) { if (e.hasAttribute(a)) e.removeAttribute(a); } else if (e.getAttribute(a) !== v) e.setAttribute(a, v); }
  function untag(e) { ['data-ywp', 'data-ywp-warn', 'data-ywp-n', 'data-ywp-end', 'data-ywp-line', 'data-ywp-foot', 'data-ywp-ind'].forEach(function (a) { e.removeAttribute(a); }); if (e.style) { e.style.removeProperty('--ywp-h'); e.style.removeProperty('--ywp-v'); if (!e.getAttribute('style')) e.removeAttribute('style'); } delete e.__ywpH; }
  function soon() { if (!t && live) t = setTimeout(scan, 90); }
  function onInput(e) { var el = e.target; if (live && el && el.type === 'range') el.style.setProperty('--ywp-v', ratio(el).toFixed(2) + '%'); }

  /** 樣式檔：真的有人用（或工作室要預覽）才載 */
  function css() {
    var l = D.getElementById('ywp-css'); if (l) return l;
    l = D.createElement('link'); l.id = 'ywp-css'; l.rel = 'stylesheet'; l.href = base + 'ui-parts.css'; l.onerror = function () { l.remove(); };
    (D.head || H).appendChild(l); return l;
  }
  /** 把一組款式寫在任何容器上（<html> 或工作室的預覽） */
  function dress(el, o) {
    o = clean(o); PARTS.forEach(function (p) { flag(el, 'data-ywp-' + p.k, o[p.k] || null); });
    if (el === H) flag(el, 'data-ywp-any', empty(kinds(o)) ? null : ''); return o;
  }
  /** 卡片圓角：把這個色調自己的 --wk-r／--wk-r-sm 乘上倍數；換色調時重算。沒選過就什麼都不寫 */
  var RV = ['--wk-r', '--wk-r-sm'], radKey = '';
  function radius() {
    var r = cur.rad, key = r ? r + '|' + H.className + '|' + (H.getAttribute('data-wos-tone') || '') + '|' + (H.getAttribute('data-dmat') || '') : ''; if (key === radKey) return; radKey = key;
    RV.forEach(function (v) { H.style.removeProperty(v); }); if (!r) return;
    var cs = getComputedStyle(H), a = RV.map(function (v) { return parseFloat(cs.getPropertyValue(v)); });
    RV.forEach(function (v, i) { if (a[i] >= 0) H.style.setProperty(v, (a[i] * r / 100).toFixed(1) + 'px'); });
    if (!(a[0] >= 0)) radKey = '';   // 樣式檔還沒到：載好再算一次（下面的 load）
  }
  var off = false, ro = null;
  function sync() {
    if (off) return;
    cur = get(); live = !empty(kinds(cur)); dress(H, cur); radius();
    if (cur.rad && !ro && window.MutationObserver) { ro = new MutationObserver(radius); ro.observe(H, { attributes: true, attributeFilter: ['class', 'data-wos-tone', 'data-dmat'] }); }   // data-dmat：開場主題的材質晚一點才到，圓角的基準會跟著換
    else if (!cur.rad && ro) { ro.disconnect(); ro = null; }
    if (live) {
      css(); flag(H, 'data-ywp-page', PAGE_NAME || null);
      if (!mo && window.MutationObserver) { mo = new MutationObserver(soon); mo.observe(D.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-chat-style'] }); }
      if (D.body) scan(); else D.addEventListener('DOMContentLoaded', scan);
    } else {
      if (mo) { mo.disconnect(); mo = null; }
      clearTimeout(t); t = 0; tagged.forEach(untag); tagged.clear(); H.removeAttribute('data-ywp-page');
    }
  }
  D.addEventListener('input', onInput, true);
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) sync(); });
  window.addEventListener('load', function () { if (!off) radius(); });
  window.addEventListener('resize', soon);
  D.addEventListener('wos:shown', soon);
  window.YWParts = { KEY: KEY, PARTS: PARTS, SETS: SETS, get: get, set: set, clean: clean, same: same, setOf: setOf, describe: describe, dress: dress, css: css, scan: scan, ratio: ratio,
    /** 介面工作室這類頁面只拿來預覽，不換自己 */
    previewOnly: function () { off = true; css(); return window.YWParts; } };
  if (/^(Studio|StudioPro|IconStudio|Keyboard|Components)$/.test(PAGE_NAME)) off = true; else sync();
})();
