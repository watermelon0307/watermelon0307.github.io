/* 主畫面最上面的「狀態欄」（美化用；應用市場可以下載、套用、自己做）：window.YWStatusBar
 * 設定存在 localStorage「warmth.home.statusbar」：{ v:1, on, id, name, style }；我的狀態欄清單在「warmth.home.statusbars」（都屬於桌面外觀，跟著身分走）。
 * style 只收這些欄位（跟 os/market-kit.js 的 SB 白名單一樣）：
 *   layout split|center|left、bg none|glass|solid|gradient、bgColor／bgColor2／color（#RRGGBB）、font sans|serif|mono|round|pixel、
 *   size 0.85～1.25、weight 400|600|800、radius 0～20、time 24|12|off、seconds、date off|md|week|full、
 *   battery bar|num|heart|pill|off、signal bars|dots|off、wifi、text（16 字）、emoji（4 字）
 * 畫面上的字一律用 textContent／跳脫過的字串，顏色一律檢查過是 #RRGGBB，不會把設定當成 HTML 或 CSS 塞進去。
 * 用法：主畫面載入這支檔案（<script src="statusbar.js" data-mount>）就會自己掛上去；應用市場用 YWStatusBar.html(style) 畫預覽。 */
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
    if (document.hidden || document.documentElement.matches('.wos-parked,.wos-covered')) return;
    cur = read();
    if (!cur) { if (box) box.hidden = true; return; }
    if (!box) {
      box = document.createElement('div'); box.id = 'ysb-home'; box.setAttribute('aria-hidden', 'true');
      box.style.cssText = 'position:fixed;z-index:2147483000;left:0;right:0;top:0;padding-top:env(safe-area-inset-top);pointer-events:none';
      (document.body || document.documentElement).appendChild(box);
    }
    box.hidden = false; redraw();
    if (cur.time !== 'off' || cur.date !== 'off') timer = setInterval(redraw, cur.seconds ? 1000 : 15000);
  }
  function mount() {
    style(document);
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
