/* 主畫面最上面的「狀態欄」（美化用；應用中心可以下載、套用、自己做）：window.YWStatusBar
 * 設定存在 localStorage「warmth.home.statusbar」：{ v:1, on, id, name, style }；我的狀態欄清單在「warmth.home.statusbars」（都屬於桌面外觀，跟著身分走）。
 * style 只收這些欄位（跟 os/market-kit.js 的 SB 白名單一樣）：
 *   layout split|center|left、bg none|glass|solid|gradient、bgColor／bgColor2／color（#RRGGBB）、font sans|serif|mono|round|pixel、
 *   size 0.85～1.25、weight 400|600|800、radius 0～20、time 24|12|off、seconds、date off|md|week|full、
 *   battery bar|num|heart|pill|off、signal bars|dots|off、wifi、text（16 字）、emoji（4 字）
 * 畫面上的字一律用 textContent／跳脫過的字串，顏色一律檢查過是 #RRGGBB，不會把設定當成 HTML 或 CSS 塞進去。
 * 用法：主畫面載入這支檔案（<script src="statusbar.js" data-mount>）就會自己掛上去；應用中心用 YWStatusBar.html(style) 畫預覽。
 * 通知中心入口（2026-12-17，os/notify-center.js 的 top.WarmthNotify）：掛在外殼裡的主畫面時，
 *   最上面正中間一顆小膠囊（左半＝通知中心，有新通知時寫則數；右半＝控制中心），觸控範圍 44px；
 *   從主畫面頂端（狀態欄那一條）往下拉也能打開：左邊 60%＝通知、右邊＝控制中心，面板跟著手指下來。
 *   只在主畫面本身露在最上面時才有：打開資料夾、搜尋、App 資料庫、編輯主畫面時膠囊收起、往下拉不接（用位置判斷，不讀主畫面的狀態）。
 *   自訂狀態欄開著時：中間空著就放中間，中間有字就放左邊，兩邊都有字就不放膠囊（照樣能往下拉）。 */
(function () {
  'use strict';
  if (window.YWStatusBar) return;
  var KEY = 'warmth.home.statusbar';
  var DEF = { layout: 'split', bg: 'none', bgColor: '#1C2233', bgColor2: '#3A4A7A', color: '#FFFFFF', font: 'sans', size: 1, weight: '600', radius: 0, time: '24', seconds: false, date: 'off', battery: 'bar', signal: 'bars', wifi: true, text: '', emoji: '' };
  var FONTS = { sans: '-apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", sans-serif', serif: '"Noto Serif TC", "Songti TC", Georgia, serif', mono: 'ui-monospace, Menlo, Consolas, monospace', round: '"Arial Rounded MT Bold", "Varela Round", "PingFang TC", sans-serif', pixel: '"Press Start 2P", "Silkscreen", ui-monospace, monospace' };
  var E = function (a, v) { return a.indexOf(v) >= 0; };
  function hex(c, d) { return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c) : d; }
  function num(v, a, b, d) { var n = Number(v); return isFinite(n) ? Math.min(b, Math.max(a, n)) : d; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // 整理成一定安全的樣式
  function norm(s) {
    s = s && typeof s === 'object' ? s : {};
    return {
      layout: E(['split', 'center', 'left'], s.layout) ? s.layout : DEF.layout, bg: E(['none', 'glass', 'solid', 'gradient'], s.bg) ? s.bg : DEF.bg,
      bgColor: hex(s.bgColor, DEF.bgColor), bgColor2: hex(s.bgColor2, DEF.bgColor2), color: hex(s.color, DEF.color),
      font: FONTS[s.font] ? s.font : DEF.font, size: num(s.size, 0.85, 1.25, 1), weight: E(['400', '600', '800'], s.weight) ? s.weight : DEF.weight, radius: num(s.radius, 0, 20, 0),
      time: E(['24', '12', 'off'], s.time) ? s.time : DEF.time, seconds: s.seconds === true, date: E(['off', 'md', 'week', 'full'], s.date) ? s.date : DEF.date,
      battery: E(['bar', 'num', 'heart', 'pill', 'off'], s.battery) ? s.battery : DEF.battery, signal: E(['bars', 'dots', 'off'], s.signal) ? s.signal : DEF.signal,
      wifi: s.wifi !== false, text: String(s.text || '').replace(/[<>\u0000-\u001f]/g, '').slice(0, 16), emoji: Array.from(String(s.emoji || '').replace(/[<>\u0000-\u001f]/g, '')).slice(0, 4).join('')
    };
  }
  function read() { var o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; } return o && o.on && o.style ? norm(o.style) : null; }

  var WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function timeText(st, d) {
    if (st.time === 'off') return '';
    var h = d.getHours(), m = p2(d.getMinutes()) + (st.seconds ? ':' + p2(d.getSeconds()) : '');
    return st.time === '12' ? (h < 12 ? '上午 ' : '下午 ') + ((h % 12) || 12) + ':' + m : p2(h) + ':' + m;
  }
  function dateText(st, d) {
    if (st.date === 'md') return (d.getMonth() + 1) + '/' + d.getDate();
    if (st.date === 'week') return '週' + WEEK[d.getDay()];
    if (st.date === 'full') return (d.getMonth() + 1) + '月' + d.getDate() + '日 週' + WEEK[d.getDay()];
    return '';
  }
  var batt = { level: 0.86, charging: false, real: false };
  try { if (navigator.getBattery) navigator.getBattery().then(function (b) { function up() { batt = { level: b.level, charging: b.charging, real: true }; redraw(); } up(); b.addEventListener('levelchange', up); b.addEventListener('chargingchange', up); }, function () { /* 略過 */ }); } catch (e) { /* 略過 */ }
  function icons(st, c) {
    var h = '', lv = Math.round(batt.level * 100);
    if (st.signal === 'bars') h += '<svg class="ysb-i" viewBox="0 0 18 12" aria-hidden="true">' + [0, 1, 2, 3].map(function (i) { return '<rect x="' + (i * 4.6) + '" y="' + (9 - i * 2.6) + '" width="3.2" height="' + (3 + i * 2.6) + '" rx="1" fill="' + c + '"/>'; }).join('') + '</svg>';
    if (st.signal === 'dots') h += '<svg class="ysb-i" viewBox="0 0 22 8" aria-hidden="true">' + [0, 1, 2, 3].map(function (i) { return '<circle cx="' + (3 + i * 5.3) + '" cy="4" r="2.4" fill="' + c + '"' + (i === 3 ? ' opacity=".4"' : '') + '/>'; }).join('') + '</svg>';
    if (st.wifi) h += '<svg class="ysb-i" viewBox="0 0 16 12" aria-hidden="true"><path d="M1 4.2a10 10 0 0 1 14 0M3.4 6.8a6.6 6.6 0 0 1 9.2 0M5.8 9.3a3.2 3.2 0 0 1 4.4 0" fill="none" stroke="' + c + '" stroke-width="1.7" stroke-linecap="round"/><circle cx="8" cy="11" r="1" fill="' + c + '"/></svg>';
    if (st.battery === 'bar') h += '<svg class="ysb-i ysb-b" viewBox="0 0 26 12" aria-hidden="true"><rect x=".8" y=".8" width="21.4" height="10.4" rx="3" fill="none" stroke="' + c + '" stroke-opacity=".55" stroke-width="1.3"/><rect x="2.6" y="2.6" width="' + (17.8 * batt.level).toFixed(1) + '" height="6.8" rx="1.6" fill="' + c + '"/><path d="M23.8 4.2v3.6" stroke="' + c + '" stroke-opacity=".55" stroke-width="1.6" stroke-linecap="round"/></svg>';
    if (st.battery === 'num') h += '<span class="ysb-n">' + lv + '%</span>';
    if (st.battery === 'pill') h += '<span class="ysb-pill" style="background:' + c + '"><b style="color:' + (dark(c) ? '#FFFFFF' : '#1C2233') + '">' + lv + '</b></span>';
    if (st.battery === 'heart') h += '<svg class="ysb-i ysb-h" viewBox="0 0 20 18" aria-hidden="true"><defs><clipPath id="ysbhc"><rect x="0" y="' + (18 - 18 * batt.level).toFixed(1) + '" width="20" height="18"/></clipPath></defs><path d="M10 16.6S1.6 11.6 1.6 6.1A4.4 4.4 0 0 1 10 4a4.4 4.4 0 0 1 8.4 2.1c0 5.5-8.4 10.5-8.4 10.5z" fill="none" stroke="' + c + '" stroke-width="1.5"/><path clip-path="url(#ysbhc)" d="M10 16.6S1.6 11.6 1.6 6.1A4.4 4.4 0 0 1 10 4a4.4 4.4 0 0 1 8.4 2.1c0 5.5-8.4 10.5-8.4 10.5z" fill="' + c + '"/></svg><span class="ysb-n">' + lv + '</span>';
    return h;
  }
  function dark(c) { var r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16); return r * 0.299 + g * 0.587 + b * 0.114 < 140; }
  // 一條狀態欄的 HTML（style 先整理過；字都跳脫過）
  function html(style, when) {
    var st = norm(style), d = when || new Date(), c = st.color;
    var bg = st.bg === 'glass' ? 'background:' + (dark(c) ? 'rgba(255,255,255,.55)' : 'rgba(20,24,40,.28)') + ';-webkit-backdrop-filter:blur(12px) saturate(1.4);backdrop-filter:blur(12px) saturate(1.4);'
      : st.bg === 'solid' ? 'background:' + st.bgColor + ';' : st.bg === 'gradient' ? 'background:linear-gradient(90deg,' + st.bgColor + ',' + st.bgColor2 + ');' : 'background:transparent;';
    var float = st.bg !== 'none' && st.radius > 0;
    var css = 'color:' + c + ';font-family:' + FONTS[st.font] + ';font-weight:' + st.weight + ';font-size:' + (12.5 * st.size).toFixed(1) + 'px;' + bg +
      (float ? 'border-radius:' + st.radius + 'px;margin:4px 8px 0;' : '') + (st.font === 'pixel' ? 'letter-spacing:.02em;font-size:' + (10.5 * st.size).toFixed(1) + 'px;' : '');
    var tm = timeText(st, d), dt = dateText(st, d), word = (st.emoji ? '<span class="ysb-e">' + esc(st.emoji) + '</span>' : '') + (st.text ? '<span class="ysb-t">' + esc(st.text) + '</span>' : '');
    var clock = (tm ? '<b class="ysb-tm">' + esc(tm) + '</b>' : '') + (dt ? '<span class="ysb-d">' + esc(dt) + '</span>' : '');
    var right = '<span class="ysb-r">' + icons(st, c) + '</span>', L, M;
    if (st.layout === 'center') { L = word; M = clock; }
    else if (st.layout === 'left') { L = clock + word; M = ''; }
    else { L = clock; M = word; }
    return '<div class="ysb ysb-' + st.layout + '" style="' + css.replace(/"/g, "'") + '"><span class="ysb-l">' + L + '</span><span class="ysb-m">' + M + '</span>' + right + '</div>';
  }
  var CSS = '.ysb{box-sizing:border-box;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;height:2.2em;padding:0 14px;line-height:1;white-space:nowrap;user-select:none;-webkit-user-select:none;font-variant-numeric:tabular-nums}' +
    '.ysb>span{display:flex;align-items:center;gap:.4em;min-width:0;overflow:hidden}.ysb-l{justify-content:flex-start}.ysb-m{justify-content:center}.ysb-r{justify-content:flex-end;gap:.35em!important}' +
    '.ysb-tm{font-weight:inherit;letter-spacing:.02em}.ysb-d{opacity:.82;font-size:.92em}.ysb-t{overflow:hidden;text-overflow:ellipsis;font-size:.94em}.ysb-e{font-size:1.05em}' +
    '.ysb-i{height:.86em;width:auto;flex:none;overflow:visible}.ysb-b{height:.9em}.ysb-h{height:1em}.ysb-n{font-size:.86em}.ysb-pill{display:inline-grid;place-items:center;min-width:2.2em;height:1.15em;border-radius:.6em;font-size:.8em}.ysb-pill b{font-weight:800}' +
    '.ysb-left{grid-template-columns:auto 1fr auto}.ysb-left .ysb-m{display:none!important}';
  function style(doc) { if (doc.getElementById('ysb-css')) return; var s = doc.createElement('style'); s.id = 'ysb-css'; s.textContent = CSS; (doc.head || doc.documentElement).appendChild(s); }

  // ---------- 掛在主畫面 ----------
  var box = null, cur = null, timer = 0;
  function redraw() { if (box && cur && !document.hidden && !document.documentElement.matches(".wos-parked,.wos-covered")) box.innerHTML = html(cur); }
  function sync() {
    clearInterval(timer);
    timer = 0;
    if (leaving || document.hidden || document.documentElement.matches('.wos-parked,.wos-covered')) { pausePill(); return; }
    paused = false;
    cur = read();
    pill();
    if (!cur) { if (box) box.hidden = true; return; }
    if (!box) {
      box = document.createElement('div'); box.id = 'ysb-home'; box.setAttribute('aria-hidden', 'true');
      box.style.cssText = 'position:fixed;z-index:2147483000;left:0;right:0;top:0;padding-top:env(safe-area-inset-top);pointer-events:none';
      (document.body || document.documentElement).appendChild(box);
    }
    box.hidden = false; redraw();
    if (cur.time !== 'off' || cur.date !== 'off') timer = setInterval(redraw, cur.seconds ? 1000 : 15000);
  }
  // ---------- 通知中心入口（外殼裡的主畫面才有） ----------
  var PCSS = '.ync{position:fixed;z-index:2147483001;top:calc(env(safe-area-inset-top,0px) + 8px);left:50%;display:flex;align-items:center;height:28px;transform:translateX(-50%);' +
    'border-radius:14px;background:rgba(255,255,255,.62);color:#1C2330;box-shadow:0 0 0 .5px rgba(28,35,48,.22),0 4px 14px -6px rgba(28,35,48,.45);' +
    '-webkit-backdrop-filter:blur(14px) saturate(1.5);backdrop-filter:blur(14px) saturate(1.5);font:700 12px/1 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;' +
    'font-variant-numeric:tabular-nums;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;transition:opacity .25s,transform .25s}' +
    '.ync.left{transform:none}.ync[hidden]{display:none}' +
    '.ync-b{position:relative;display:flex;align-items:center;justify-content:center;gap:4px;height:28px;min-width:44px;margin:0;padding:0 12px;border:0;background:none;color:inherit;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;border-radius:14px;touch-action:none}' +
    '.ync-b::before{content:"";position:absolute;left:0;right:0;top:-8px;bottom:-8px}' +
    '.ync-b+.ync-b::after{content:"";position:absolute;left:0;top:8px;bottom:8px;width:1px;background:rgba(28,35,48,.18)}' +
    '.ync-b svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
    '.ync-b b{display:none;min-width:16px;height:16px;padding:0 4px;box-sizing:border-box;border-radius:8px;background:#C2453E;color:#fff;font-size:10.5px;line-height:16px;text-align:center}' +
    '.ync.has .ync-n b{display:inline-block}' +
    '.ync.left{left:8px}.ync.left .ync-b{min-width:36px;padding:0 10px}.ync.left .ync-n::before{left:-8px}.ync.left .ync-c::before{right:-6px}' +
    '.ync.left .ync-n b{position:absolute;right:1px;top:-5px;min-width:15px;height:15px;line-height:15px;padding:0 3px;font-size:9.5px}' +
    '.ync-b:active{background:rgba(255,255,255,.55)}.ync-b:focus-visible{outline:2px solid #557DA6;outline-offset:2px}' +
    '@media (prefers-reduced-motion:reduce){.ync{transition:none}}';
  var BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.6 1.8H4.4z"/><path d="M10 20.2a2.2 2.2 0 0 0 4 0"/></svg>';
  var SLIDERS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7.5h8M17 7.5h2M5 16.5h2M11 16.5h8"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/></svg>';
  var pl = null, plOff = null, plTry = 0, plRaf = 0, plObs = null, plSeen = null;
  var paused = true, leaving = false, mounted = false, zoneHeight = 52, retry = 0;
  function unwatch() {
    if (plObs) plObs.disconnect();
    if (plIsl) plIsl.removeEventListener('transitionend', queueFree);
    plIsl = plObs = plSeen = null;
  }
  var firstLayout = null, placed = false;
  function cancelLayout() {
    if (firstLayout) {
      firstLayout.disconnect();
      firstLayout = null;
      pl.style.visibility = '';
    }
  }
  function pausePill() {
    cancelLayout();
    abortPull();
    paused = true;
    if (plRaf) cancelAnimationFrame(plRaf);
    plRaf = 0;
    clearTimeout(retry);
    retry = plTry = 0;
    unwatch();
    if (plOff) { try { plOff(); } catch (e) { /* 外殼已關 */ } plOff = null; }
    if (pl && !pl.hidden) pl.hidden = true;
  }
  function notifyApi() { try { return window.top !== window && window.top.WarmthNotify || null; } catch (e) { return null; } }
  function hroot() { var hm = document.getElementById('hmroot'); return hm && hm.parentElement; }
  // 主畫面本身露在最上面嗎：點的位置底下是主畫面的底（不是按鈕、資料夾、搜尋…這些疊上來的東西），也不是編輯主畫面的橫條
  function homeFree(x, y, target) {
    var hm = document.getElementById('hmroot');
    if (!hm) return false;
    var t = target;
    if (!t) {
      var list = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [];
      for (var i = 0; i < list.length; i++) { if (!(pl && pl.contains(list[i])) && !(box && box.contains(list[i]))) { t = list[i]; break; } }
    }
    if (!t) return false;
    if (t === document.body || t === document.documentElement) return true;
    // iPad 上主畫面置中，兩側空白是包住它的外層容器：點到的是空白背景，一樣可以往下拉
    if (t !== hm && t.contains && t.contains(hm)) return true;
    if (!hm.contains(t)) return false;
    // 只看主畫面這一層裡面（外面的容器有自己的 role／tabindex，不算）
    for (var n = t; n && n !== hm; n = n.parentElement) {
      if (n.matches && n.matches('button,a,input,textarea,select,[role],[contenteditable],[data-nog],[data-app],[data-wg],[tabindex]')) return false;
    }
    return true;
  }
  function slots() {
    if (!cur) return 'c';
    var M = cur.layout === 'center' ? true : cur.layout === 'split' ? !!(cur.text || cur.emoji) : false;
    if (!M) return 'c';
    var L = cur.layout === 'center' ? !!(cur.text || cur.emoji) : cur.time !== 'off' || cur.date !== 'off';
    return L ? '' : 'l';
  }
  // 左邊空著嗎（預設狀態欄、或自訂狀態欄左邊沒有放東西）
  function leftFree() {
    if (!cur) return true;
    return cur.layout === 'center' ? !(cur.text || cur.emoji) : cur.time === 'off' && cur.date === 'off';
  }
  // 外殼的靈動島（計時器、音樂、通話時出現在最上面正中間）：換算成這個畫面裡的位置
  function islandBox() {
    try {
      var r0 = window.top.document.getElementById('wos-island'), m = r0 && r0.querySelector('.isl');
      if (!m || r0.hidden || m.classList.contains('gone') || !window.frameElement) return null;
      var r = m.getBoundingClientRect(), f = window.frameElement.getBoundingClientRect();
      return r.width ? { l: r.left - f.left, r: r.right - f.left, b: r.bottom - f.top } : null;
    } catch (e) { return null; }
  }
  function pill() {
    if (paused) return;
    var N = notifyApi();
    if (!N) {
      if (pl) pl.hidden = true;
      if (window.top !== window && !retry && plTry < 8) { plTry++; retry = setTimeout(function () { retry = 0; pill(); }, 1200); }   // 外殼的通知中心晚一點才載好
      return;
    }
    if (!pl) {
      pl = document.createElement('div');
      pl.hidden = true;
      pl.id = 'ync'; pl.className = 'ync'; pl.setAttribute('role', 'group'); pl.setAttribute('aria-label', '通知中心與控制中心');
      pl.innerHTML = '<button type="button" class="ync-b ync-n" data-v="n">' + BELL + '<b></b></button><button type="button" class="ync-b ync-c" data-v="c" aria-label="控制中心">' + SLIDERS + '</button>';
      pl.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button');
        if (!b || (pulled && e.detail)) { pulled = false; return; }
        var A = notifyApi(); if (A) A.open(b.getAttribute('data-v'));
      });
      (document.body || document.documentElement).appendChild(pl);
    }
    if (!plOff) plOff = N.on(count);
    count(N.count());
    queueFree();
  }
  function count(n) {
    if (!pl) return;
    n = Number(n) || 0;
    var badge = pl.querySelector('b'), value = n > 99 ? '99+' : String(n);
    var button = pl.querySelector('.ync-n'), label = '通知中心' + (n > 0 ? '，' + n + ' 則新通知' : '');
    if (button.getAttribute('aria-label') === label && badge.textContent === value) return;
    pl.classList.toggle('has', n > 0);
    badge.textContent = value;
    button.setAttribute('aria-label', label);
    queueFree();
  }
  // 疊上來的東西（資料夾、搜尋、App 資料庫、編輯橫條）是用 style 打開的：只看主畫面最外層那幾層的 style 變化
  function watch(root) {
    unwatch();
    if (!window.MutationObserver) return;
    if (!root) {
      // 在 React 送出第一個畫面前不強制排版。只等根節點出現，不反覆建立計時器。
      plObs = new MutationObserver(function () { if (hroot()) queueFree(); });
      plObs.observe(document.body, { childList: true, subtree: true });
      return;
    }
    var hm = document.getElementById('hmroot');
    plObs = new MutationObserver(queueFree);
    plObs.observe(root, { childList: true, attributes: true, attributeFilter: ['style', 'class'] });
    for (var i = 0; i < root.children.length; i++) plObs.observe(root.children[i], { attributes: true, attributeFilter: ['style', 'class'] });
    for (var j = 0; j < hm.children.length; j++) plObs.observe(hm.children[j], { attributes: true, attributeFilter: ['style'] });
    plSeen = root;
  }
  // 靈動島出現、收起：膠囊讓位（外殼的靈動島可能比主畫面晚建好，所以每次檢查時補掛）
  var plIsl = null;
  function watchIsland() {
    if (plIsl || !plObs) return;
    try {
      var ir = window.top !== window && window.top.document.getElementById('wos-island'), im = ir && ir.querySelector('.isl');
      if (!im) return;
      plObs.observe(ir, { attributes: true, attributeFilter: ['hidden'] });
      plObs.observe(im, { attributes: true, attributeFilter: ['class'] });
      im.addEventListener('transitionend', queueFree);   // 展開動畫走完再量一次，半路的寬度不準
      plIsl = im;
    } catch (e) { /* 外殼不同來源就不管 */ }
  }
  function queueFree() {
    if (paused || plRaf || !pl) return;
    plRaf = requestAnimationFrame(place);
    function place() {
      plRaf = 0;
      cancelLayout();
      if (paused || !pl) return;
      var root = hroot();
      if (!plObs || root !== plSeen) watch(root);
      if (!root || !notifyApi()) { if (!pl.hidden) pl.hidden = true; return; }
      watchIsland();
      var slot = slots();
      if (!slot) {
        // 自訂狀態列沒有空位，膠囊隱藏時仍須能從安全區下拉。
        zoneHeight = (parseFloat(getComputedStyle(pl).top) || 8) + 44;
        if (!pl.hidden) pl.hidden = true;
        return;
      }
      pl.classList.toggle('left', slot === 'l');
      if (pl.hidden) pl.hidden = false;
      if (!placed && window.ResizeObserver) {
        // 第一幀由瀏覽器先排版，避免這裡同步量整張桌面。量好前不可點擊。
        // 只觀察一次。若首幀沒有尺寸通知，下一幀仍會完成，舊手機照常量。
        placed = true;
        pl.style.visibility = 'hidden';
        firstLayout = new ResizeObserver(function (_, observer) {
          if (firstLayout !== observer) return;
          cancelAnimationFrame(plRaf);
          place();
        });
        firstLayout.observe(pl);
        plRaf = requestAnimationFrame(place);
        return;
      }
      var r = pl.getBoundingClientRect(), ib = islandBox();
      // 膠囊頂端已含安全區與 8px 間距，沿用此次量測，點按桌面不再插入探針。
      zoneHeight = r.top + 44;
      // 靈動島出現時蓋住膠囊：左邊空著就移到左邊，不然先收起來（從靈動島往下滑一樣打開通知中心）
      if (ib && ib.b > r.top && ib.l < r.right && ib.r > r.left) {
        if (slot !== 'c' || !leftFree()) { pl.hidden = true; return; }
        pl.classList.add('left');
        r = { left: pl.offsetLeft, right: pl.offsetLeft + pl.offsetWidth, top: pl.offsetTop, width: pl.offsetWidth, height: pl.offsetHeight };   // 自己也有移動動畫，看停下來的位置
        if (ib.l < r.right + 4) { pl.hidden = true; return; }
      }
      if (!homeFree(r.left + r.width / 2, r.top + r.height / 2)) pl.hidden = true;
    }
  }
  // 從主畫面頂端往下拉
  var pulling = null, pulled = false;

  // 不在整張桌面攔截捲動。從頂端起手才追蹤這一根手指，方向確定才阻止預設捲動。
  function trackPull(add) {
    var fn = add ? 'addEventListener' : 'removeEventListener';
    document[fn]('pointermove', pullMove, { capture: true, passive: false });
    document[fn]('touchmove', holdScroll, { capture: true, passive: false });
    document[fn]('pointerup', pullEnd, true);
    document[fn]('pointercancel', pullEnd, true);
    document[fn]('lostpointercapture', lostPull, true);
    window[fn]('blur', abortPull);
    window[fn]('resize', abortPull);
    window[fn]('wos:motion', checkMotion);
  }
  function holdScroll(e) {
    if (pulling && pulling.on && e.cancelable) e.preventDefault();
  }
  function lostPull(e) {
    if (pulling && e.pointerId === pulling.id && e.target === pulling.handle) abortPull();
  }
  function abortPull() { if (pulling) pullEnd({ pointerId: pulling.id, type: 'pointercancel' }); }
  function checkMotion() {
    if (window.WarmthMotion && !window.WarmthMotion.gestures()) abortPull();
  }
  function pullDown(e) {
    if (pulling) { if (pulling.id !== e.pointerId) abortPull(); return; }
    if (paused || !e.isPrimary || e.button !== 0 || !notifyApi() || document.documentElement.matches('.wos-parked,.wos-covered')) return;
    var onPill = pl && !pl.hidden && pl.contains(e.target);
    if (!onPill && (e.clientY > zoneHeight || !homeFree(e.clientX, e.clientY, e.target))) return;
    var vb = onPill && e.target.closest ? e.target.closest('[data-v]') : null;
    pulling = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, v: vb ? vb.getAttribute('data-v') : (e.clientX > window.innerWidth * 0.6 ? 'c' : 'n'), t: 0, ly: e.clientY, vy: 0 };
    pulled = false;
    pulling.handle = e.target;
    trackPull(true);
  }
  function pullMove(e) {
    var P = pulling;
    if (!P || e.pointerId !== P.id) return;
    var dx = e.clientX - P.x, dy = e.clientY - P.y, now = Date.now();
    if (!P.on) {
      if (dy > 10 && dy > Math.abs(dx) * 1.2) {
        var N = notifyApi();
        if (!N || !N.drag('start', 0, P.v)) { abortPull(); return; }
        P.on = true; pulled = true;
      } else if (Math.abs(dx) > 12 || dy < -10) { abortPull(); return; }
      else return;
    }
    if (e.cancelable) e.preventDefault();
    var dt = now - P.t;
    if (P.t) {
      var delta = e.clientY - P.ly;
      var reverse = Math.abs(delta) > 4 && P.vy * delta < 0;
      P.vy = (dt < 120 && !reverse ? P.vy * 0.3 : 0) + 0.7 * delta / Math.max(5, dt);
    }
    P.t = now; P.ly = e.clientY; P.dy = dy;
    // Let the motion engine observe a synchronous pose. Collapse only the
    // physical pointer samples, not programmatic calls to the sheet.
    if (!P.frame) P.frame = requestAnimationFrame(function () {
      P.frame = 0;
      var N = notifyApi();
      if (N && pulling === P) N.drag('move', P.dy, P.v);
    });
  }
  function pullEnd(e) {
    var P = pulling;
    if (!P || e.pointerId !== P.id) return;
    pulling = null;
    trackPull(false);
    if (!P.on) return;
    var N = notifyApi(), release = e.type === 'pointerup';
    if (P.frame) {
      cancelAnimationFrame(P.frame);
      if (N && release) N.drag('move', P.dy, P.v);
    }
    var speed = 0;
    if (release && Date.now() - P.t < 120) {
      if (P.vy < 0 && e.clientY <= P.ly + 4) speed = P.vy;
      else if (P.vy > 0 && e.clientY - P.y > 44 && e.clientY >= P.ly - 4) speed = P.vy;
    }
    if (N) N.drag(release ? 'end' : 'cancel', release ? e.clientY - P.y : 0, P.v, speed);
    // Keep the click guard until the next pointerdown. A cancellation
    // during a swipe can precede the real finger release by several frames.
  }
  function mount() {
    if (mounted) return;
    mounted = true;
    style(document);
    try { if (window.top !== window && !document.getElementById('ync-css')) { var pc = document.createElement('style'); pc.id = 'ync-css'; pc.textContent = PCSS; (document.head || document.documentElement).appendChild(pc); } } catch (e) { /* 略過 */ }
    if (window.top !== window) {
      document.addEventListener('pointerdown', pullDown, true);
      document.addEventListener('click', queueFree, true);
      document.addEventListener('keyup', queueFree, true);
      window.addEventListener('resize', queueFree);
      window.addEventListener('pagehide', function () { leaving = true; sync(); });
      window.addEventListener('pageshow', function () { if (leaving) { leaving = false; sync(); } });
    }
    if (document.body) sync(); else document.addEventListener('DOMContentLoaded', sync);
    window.addEventListener('storage', function (e) { if (!e.key || /(^|:)warmth\.home\.statusbar$/.test(e.key)) sync(); });
    ['wos:shown','wos:hidden','wos:covered','wos:uncovered','visibilitychange'].forEach(function (event) {
      document.addEventListener(event, sync);
    });
  }
  window.YWStatusBar = { KEY: KEY, DEF: DEF, norm: norm, read: read, html: html, css: function (doc) { style(doc || document); }, mount: mount };
  var me = document.currentScript;
  if (me && me.hasAttribute('data-mount')) mount();
})();
