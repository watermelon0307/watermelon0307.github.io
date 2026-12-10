/* 時光研究所的專注限制：在 WARMTH OS 的其他 App 跳出監督員（os/bridge.js 只在「專注中、而且選了黑名單或白名單」時才載入這支）
 * 讀 localStorage 的 warmth.timelab.guard（../yw-timelab.js 每次存檔時寫的摘要）：{on, mode: black/white, apps, end, sup, lines, grace, voice}
 * 黑名單：名單裡的 App 擋；白名單：名單外的 App 擋。時光研究所、主畫面、設定、說明、短信、語音、帳號這些永遠不擋（緊急聯絡、離開都不受影響）。
 * 這只是 WARMTH OS 裡面的提醒：手機上其他 App 要原生 App 的系統權限，網頁做不到。 */
(function () {
  'use strict';
  var me = document.currentScript, PAGE = (me && me.getAttribute('data-page')) || (location.pathname.split('/').pop() || '').replace(/\.dc\.html$|\.html$/, '');
  var KEY = 'warmth.timelab.guard';
  var FREE = { TimeLab: 1, Home: 1, Settings: 1, Help: 1, Guide: 1, Messages: 1, Voice: 1, Account: 1, Feedback: 1, Device: 1, Identity: 1, Arrival: 1, Components: 1, Shortcuts: 1, Beta: 1 };
  if (FREE[PAGE]) return;
  function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function blocked(g) {
    if (!g || !g.on) return false;
    var now = Date.now(); if (g.end && now > g.end) return false; if (g.grace && now < g.grace) return false;
    var L = Array.isArray(g.apps) ? g.apps : [];
    return g.mode === 'black' ? L.indexOf(PAGE) >= 0 : g.mode === 'white' ? L.indexOf(PAGE) < 0 : false;
  }
  var g = read(); if (!blocked(g)) return;
  var base = me && me.src ? me.src : location.href, qs = '';
  try { qs = new URL(base).search; } catch (e) { qs = ''; }
  function url(rel) { try { return new URL(rel + qs, base).href; } catch (e) { return rel; } }
  var DEF = g.sup === 'rabbit' ? ['時間正在慢慢流逝呢。', '先完成手上的事情，或者休息一下吧。'] : ['現在是專注時間喔。', '需要暫時離開嗎？記得儲存目前的進度。'];
  var lines = Array.isArray(g.lines) ? g.lines : [], l1 = lines[0] || DEF[0], l2 = lines[1] || DEF[1], name = g.sup === 'rabbit' ? '白兔時間管理員' : '黑貓監督員';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function left() { if (!g.end) return '正向計時中'; var m = Math.max(0, Math.ceil((g.end - Date.now()) / 60000)); return '這一段還有 ' + m + ' 分鐘'; }
  // 有些頁面沒有全域 border-box、或替 div 設了寬度：這裡全部明講，遮罩才會剛好蓋滿畫面、對話框置中
  var CSS = '#tlguard,#tlguard *{box-sizing:border-box}#tlguard{position:fixed;inset:0;width:auto!important;height:auto!important;max-width:none!important;margin:0!important;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(40,32,28,.42);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);' +
    'font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;opacity:0;transition:opacity .25s ease}' +
    '#tlguard.on{opacity:1}#tlguard .box{width:min(330px,100%);background:#FFFDF7;border-radius:26px;padding:22px 20px 18px;text-align:center;color:#4A3F35;box-shadow:0 24px 60px rgba(40,24,16,.28);transform:translateY(14px) scale(.96);transition:transform .32s cubic-bezier(.2,1.3,.4,1)}' +
    '#tlguard.on .box{transform:none}#tlguard .art{width:118px;height:118px;margin:-62px auto 4px;border-radius:50%;background:#F4ECDF;border:4px solid #FFFDF7;box-shadow:0 8px 20px rgba(60,40,20,.16);overflow:hidden;display:flex;align-items:center;justify-content:center}' +
    '#tlguard .art svg{width:100%;height:100%}#tlguard small{display:block;font-size:12px;color:#9A8B7D;letter-spacing:.06em}#tlguard b{display:block;font-size:19px;margin:6px 0 4px;font-weight:700}#tlguard p{margin:0 0 6px;font-size:14px;line-height:1.6;color:#6B5D50}' +
    '#tlguard .t{display:inline-block;margin:4px 0 14px;padding:4px 12px;border-radius:99px;background:#F3ECE0;font-size:12px;color:#8A7A6B}' +
    '#tlguard button{display:block;width:100%;min-height:46px;margin-top:8px;border-radius:15px;border:1.5px solid #E6DCCD;background:#FFF;color:#4A3F35;font:inherit;font-size:15px;font-weight:600;cursor:pointer}' +
    '#tlguard button.main{background:#8FA98B;border-color:#8FA98B;color:#fff}#tlguard button:focus-visible{outline:3px solid #E3B76A;outline-offset:2px}#tlguard .sos{margin-top:12px;font-size:12px;color:#9A8B7D}#tlguard .sos button{display:inline;width:auto;min-height:0;margin:0;padding:2px;border:0;border-radius:4px;background:none;color:#7C6A5A;font-size:12px;font-weight:400;text-decoration:underline;text-underline-offset:2px}' +
    '@media (prefers-color-scheme:dark){#tlguard .box{background:#2B2530;color:#F2E9DD}#tlguard p{color:#CFC3B5}#tlguard .art{background:#3A3240;border-color:#2B2530}#tlguard button{background:#3A3240;border-color:#4A4150;color:#F2E9DD}#tlguard .t{background:#3A3240;color:#CFC3B5}#tlguard .sos{color:#A99B8E}#tlguard .sos button{background:none;color:#E9D9C6}}' +
    '@media (prefers-reduced-motion:reduce){#tlguard,#tlguard .box{transition:none}}';
  var box = null;
  function show() {
    if (box || !document.body) return;
    var st = document.createElement('style'); st.id = 'tlguard-css'; st.textContent = CSS; document.head.appendChild(st);
    box = document.createElement('div'); box.id = 'tlguard'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'tlguard-l1');
    box.innerHTML = '<div class="box"><div class="art" id="tlguard-art"></div><small>' + name + '</small><b id="tlguard-l1">' + esc(l1) + '</b><p>' + esc(l2) + '</p><span class="t" id="tlguard-t">' + esc(left()) + '</span>' +
      '<button type="button" class="main" data-g="back">返回專注</button><button type="button" data-g="grace">暫時解鎖 5 分鐘</button><button type="button" data-g="end">結束專注</button>' +
      '<div class="sos">緊急聯絡永遠可以用：<button type="button" data-g="sms">短信</button>、<button type="button" data-g="voice">語音</button></div></div>';
    document.body.appendChild(box);
    requestAnimationFrame(function () { box.classList.add('on'); var b = box.querySelector('[data-g="back"]'); if (b) b.focus(); });
    box.addEventListener('click', onClick);
    box.addEventListener('keydown', function (e) { if (e.key === 'Tab') { var f = box.querySelectorAll('button,a'), a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } }, true);
    // 監督員插畫：用時光研究所的手繪圖（載不到就留一個圓）
    var s = document.createElement('script'); s.src = url('timelab-art.js'); s.onload = function () { var A = window.TLArt, el = document.getElementById('tlguard-art'); if (A && A.sup && el) el.innerHTML = A.sup(g.sup === 'rabbit' ? 'rabbit' : 'cat'); }; document.head.appendChild(s);
    if (g.voice && window.speechSynthesis) { try { var u = new SpeechSynthesisUtterance(l1 + '　' + l2); u.lang = 'zh-TW'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* 這台裝置不能唸 */ } }
    tick = setInterval(function () { var t = document.getElementById('tlguard-t'); if (t) t.textContent = left(); if (!blocked(read())) hide(); }, 15000);
  }
  var tick = 0;
  function hide() { if (!box) return; clearInterval(tick); var b = box; box = null; b.classList.remove('on'); setTimeout(function () { b.remove(); var c = document.getElementById('tlguard-css'); if (c) c.remove(); }, 260); }
  function go(page) { var W = window.WOS; if (W && W.go) W.go(page); else location.href = page; }
  // 暫時解鎖、結束專注要改時光研究所的存檔：載入 ../yw-timelab.js 再動作（載不到就只在這一頁放行）
  function withCore(fn) {
    if (window.YWTimeLab) { fn(window.YWTimeLab); return; }
    var s = document.createElement('script'); s.src = url('../yw-timelab.js');
    s.onload = function () { if (window.YWTimeLab) fn(window.YWTimeLab); else hide(); };
    s.onerror = function () { hide(); };
    document.head.appendChild(s);
  }
  function onClick(e) {
    var b = e.target.closest('[data-g]'); if (!b) return;
    var k = b.getAttribute('data-g');
    if (k === 'back') { go('TimeLab.html'); return; }
    if (k === 'sms') { hide(); go('Messages'); return; }
    if (k === 'voice') { hide(); go('Voice'); return; }
    if (k === 'grace') { withCore(function (TL) { TL.act('grace', 5); hide(); }); return; }
    if (k === 'end') { withCore(function (TL) { TL.act('stop'); hide(); }); return; }
  }
  // 在別的地方（主畫面組件、時光研究所）暫停或結束了：收起來
  window.addEventListener('storage', function (e) { if (e.key === KEY && !blocked(read())) hide(); });
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
