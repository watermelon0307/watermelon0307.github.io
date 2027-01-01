/* AI 付：TA 請你付款的確認畫面、卡包裡「給 TA 的卡」（window.YWPayAskUI）
 * 資料與規則在 yw-pay-ask.js（/api/pay/ask…），這支只管畫面。
 *   open(id, o)      一張付款單。要扣 WARMTH PAY 的：看清楚品名、金額、付完剩多少，再按一次才扣。
 *                    要花真錢的：只有「去官方頁面自己付」，餘溫不扣款也看不到結果。
 *   section(ask, o)  卡包頁的一區；settings(charId, o) 一張卡的額度、凍結、收回、紀錄。
 * 聊天室（chat-menu.js）按「付款」時才載入，錢包頁（Pay.html）直接載入。 */
(function () {
  'use strict';
  if (window.YWPayAskUI) return;

  var FACE = {
    ink: { n: '墨夜', bg: 'radial-gradient(90% 120% at 100% 0%, rgba(214,176,120,.30), transparent 55%), linear-gradient(135deg,#1B1E2A,#2A2436 55%,#11131B)', ink: '#F2E2C6' },
    rose: { n: '暗玫', bg: 'radial-gradient(90% 120% at 100% 0%, rgba(255,190,200,.28), transparent 55%), linear-gradient(135deg,#4A1C30,#7B3350 55%,#321321)', ink: '#FFE6EC' },
    mist: { n: '霧藍', bg: 'radial-gradient(90% 120% at 100% 0%, rgba(220,238,255,.32), transparent 55%), linear-gradient(135deg,#2C3E52,#54728C 55%,#22303F)', ink: '#F0F7FC' },
    ivory: { n: '象牙', bg: 'radial-gradient(90% 120% at 100% 0%, rgba(255,255,255,.7), transparent 55%), linear-gradient(135deg,#F7F1E4,#E2D3B6 60%,#F2E9D7)', ink: '#4A3B22' }
  };
  var CSS = '\
.pa-wrap{--pi:#23293A;--ps:#5A6274;--pd:#6F7788;--pl:rgba(35,41,58,.12);--pb:#FBFAF7;--pw:rgba(35,41,58,.055);--pa:#23293A;--pai:#FFF;--pr:#B4453D;--pg:#2A7F60;\
position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(16,19,28,.5);color:var(--pi);font:400 14px/1.55 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;animation:paF .2s ease both}\
html.wk-night .pa-wrap{--pi:#ECEFF5;--ps:#B4BCCB;--pd:#98A1B3;--pl:rgba(255,255,255,.13);--pb:#1B1F29;--pw:rgba(255,255,255,.07);--pa:#E9DCC1;--pai:#22242C;--pr:#F09A92;--pg:#7FD1AE}\
.pa-wrap *,.pa-gift *{box-sizing:border-box}:where(.pa-wrap) :where(h3,p,ul,dl,dd){margin:0;padding:0}:where(.pa-wrap button){font:inherit;color:inherit;background:none;border:0;margin:0;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}\
.pa-wrap :is(button,a,input):focus-visible{outline:2px solid #B08F55;outline-offset:2px}\
.pa-sheet{width:100%;max-width:480px;max-height:92%;overflow-y:auto;overscroll-behavior:contain;border-radius:28px 28px 0 0;background:var(--pb);padding:10px 20px calc(env(safe-area-inset-bottom,0px) + 34px);animation:paU .32s cubic-bezier(.2,.8,.2,1) both;scrollbar-width:none}\
.pa-sheet::-webkit-scrollbar{display:none}.pa-sheet:focus{outline:none}\
@media (min-width:700px){.pa-wrap{align-items:center}.pa-sheet{border-radius:28px;padding-top:22px;padding-bottom:22px;max-height:88%;box-shadow:0 30px 70px -24px rgba(8,10,18,.6),0 0 0 1px var(--pl)}.pa-sheet .pa-grab{display:none}}\
.pa-grab{width:38px;height:5px;border-radius:3px;background:var(--pl);margin:0 auto 12px}\
.pa-sheet h3{font-size:18px;line-height:1.4;font-weight:700;text-align:center}.pa-sub{text-align:center;color:var(--ps);font-size:13px;margin-top:3px}\
.pa-card{position:relative;display:flex;flex-direction:column;width:100%;min-height:172px;border-radius:20px;padding:16px 18px;text-align:left;overflow:hidden;box-shadow:0 22px 40px -26px rgba(20,22,34,.75),inset 0 0 0 1px rgba(255,255,255,.12)}\
.pa-card .t{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.pa-card .b{font-size:10.5px;font-weight:800;letter-spacing:.24em}.pa-card .f{font:italic 400 19px/1 "Bodoni Moda","Didot",Georgia,serif;white-space:nowrap}\
.pa-card .st{font-size:11px;font-weight:700;padding:3px 9px;border-radius:9px;background:rgba(0,0,0,.34);color:#fff;letter-spacing:.04em}\
.pa-card .m{margin-top:auto;padding-top:16px}.pa-card .m small{display:block;font-size:11.5px;opacity:.82}.pa-card .m b{display:block;font-size:28px;line-height:1.2;font-weight:650;font-variant-numeric:tabular-nums;letter-spacing:-.01em;overflow-wrap:anywhere}\
.pa-card .e{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-top:9px;font-size:12px;letter-spacing:.14em;font-variant-numeric:tabular-nums}.pa-card .e span:last-child{letter-spacing:.06em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\
.pa-card.off{filter:saturate(.35);opacity:.78}\
.pa-say{margin:14px 2px 0;padding:10px 14px;border-radius:14px;background:var(--pw);font-size:14px;overflow-wrap:anywhere}\
.pa-say small{display:block;color:var(--pd);font-size:11.5px}\
.pa-rows{margin:12px 2px 0}.pa-rows>div{display:flex;justify-content:space-between;gap:14px;padding:10px 0;border-bottom:1px solid var(--pl)}.pa-rows>div:last-child{border:0}.pa-rows dt{color:var(--ps);flex:none}.pa-rows dd{text-align:right;font-weight:600;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.pa-rows .low{color:var(--pr)}\
.pa-err{margin-top:12px;padding:11px 14px;border-radius:14px;background:rgba(200,80,70,.12);color:var(--pr);font-size:13.5px;font-weight:600}\
.pa-ok{margin-top:12px;padding:11px 14px;border-radius:14px;background:rgba(60,160,120,.13);color:var(--pg);font-size:13.5px;font-weight:600}\
.pa-acts{display:flex;gap:10px;margin-top:16px}.pa-acts>*{flex:1;display:flex;align-items:center;justify-content:center;min-height:50px;border-radius:25px;font-weight:700;font-size:15px;background:var(--pw);color:inherit;text-decoration:none;text-align:center;padding:4px 12px}.pa-acts .go{flex:1.5;background:var(--pa);color:var(--pai)}.pa-acts [disabled]{opacity:.45;cursor:default}\
.pa-fine{margin:12px 4px 0;color:var(--pd);font-size:12px;line-height:1.65;text-align:center}\
.pa-h{margin:18px 2px 8px;font-size:13px;font-weight:700;color:var(--ps)}\
.pa-chips{display:flex;flex-wrap:wrap;gap:8px}.pa-chips button{min-height:40px;padding:0 15px;border-radius:20px;background:var(--pw);font-weight:600;font-size:13.5px}.pa-chips [aria-pressed="true"]{background:var(--pa);color:var(--pai)}\
.pa-faces{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.pa-faces button{display:grid;gap:5px;justify-items:center;font-size:12px;color:var(--ps);min-height:64px}.pa-faces i{display:block;width:100%;height:42px;border-radius:11px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}.pa-faces [aria-pressed="true"] i{box-shadow:0 0 0 2px var(--pb),0 0 0 4px #B08F55}.pa-faces [aria-pressed="true"]{color:var(--pi);font-weight:700}\
.pa-amt{display:flex;gap:8px;margin-top:8px}.pa-amt input{flex:1;min-width:0;height:46px;border:0;border-radius:14px;padding:0 14px;background:var(--pw);color:inherit;font:600 16px/1 inherit;font-size:16px}.pa-amt button{flex:none;min-height:46px;padding:0 18px;border-radius:23px;background:var(--pa);color:var(--pai);font-weight:700}\
.pa-sw{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:8px 2px;text-align:left;border-bottom:1px solid var(--pl)}.pa-sw span{flex:1;min-width:0}.pa-sw b{display:block;font-size:14.5px}.pa-sw small{display:block;color:var(--pd);font-size:12px}\
.pa-sw i{flex:none;width:48px;height:28px;border-radius:14px;background:var(--pl);position:relative;transition:background .2s}.pa-sw i::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:11px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .2s}.pa-sw[aria-checked="true"] i{background:#B08F55}.pa-sw[aria-checked="true"] i::after{transform:translateX(20px)}\
.pa-log{list-style:none}.pa-log li{display:flex;gap:12px;padding:10px 2px;border-bottom:1px solid var(--pl)}.pa-log li:last-child{border:0}.pa-log span{flex:1;min-width:0}.pa-log b{display:block;font-size:14px;overflow-wrap:anywhere}.pa-log small{display:block;color:var(--pd);font-size:12px}.pa-log em{flex:none;text-align:right;font-style:normal;font-weight:650;font-variant-numeric:tabular-nums}.pa-log em small{font-weight:500}.pa-none{padding:14px 4px;color:var(--pd);text-align:center;font-size:13px}\
.pa-gift{display:block;width:100%;border-radius:20px}.pa-list{display:grid;gap:12px}@media (min-width:700px){.pa-list{grid-template-columns:1fr 1fr}}\
@keyframes paF{from{opacity:0}}@keyframes paU{from{transform:translateY(48px);opacity:.4}}\
@media (prefers-reduced-motion:reduce){.pa-wrap,.pa-sheet{animation:none}.pa-sw i,.pa-sw i::after{transition:none}}';
  function style() { if (document.getElementById('pa-css')) return; var s = document.createElement('style'); s.id = 'pa-css'; s.textContent = CSS; document.head.appendChild(s); }
  style();

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(sym, n) { var v = Math.round((+n || 0) * 100) / 100; return (v < 0 ? '−' : '') + (sym || '¥') + ' ' + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function when(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function api(p, o) { return window.WOS && WOS.api ? WOS.api(p, o) : Promise.reject(new Error('請從餘溫裡打開')); }
  function why(e) { return e && e.message && e.message !== 'offline' ? (/^HTTP \d+$|Failed to fetch|NetworkError|Load failed/.test(e.message) ? '沒有連上，不確定有沒有成功。再按一次不會重複扣款' : e.message) : '請從餘溫裡打開'; }
  function nmOf(a) { return (/^[0-9A-Za-z]/.test(a.realName) ? ' ' : '') + a.realName; }
  var ST = { ask: '等你決定', paid: '已付款', no: '沒有付', expired: '已過期', self: '自己付了' };

  /** 卡面。o = { face, label, amount, no, who, status, off, brand } ；要花真錢的不掛 WARMTH PAY，免得以為是從錢包扣 */
  function card(o) {
    var f = FACE[o.face] || FACE.ink;
    return '<span class="pa-card' + (o.off ? ' off' : '') + '" style="background:' + f.bg + ';color:' + f.ink + '"><span class="t"><span class="b">' + esc(o.brand || 'WARMTH PAY') + '</span>' + (o.status ? '<span class="st">' + esc(o.status) + '</span>' : '<span class="f">For TA</span>') + '</span>' +
      '<span class="m"><small>' + esc(o.label) + '</small><b>' + esc(o.amount) + '</b></span><span class="e"><span>' + (o.brand ? '' : '•••• ' + esc(o.no)) + '</span><span>' + esc(o.who) + '</span></span></span>';
  }

  // ---------- 面板 ----------
  var cur = null;
  function shut() { if (!cur) return; var c = cur; cur = null; document.removeEventListener('keydown', c.key, true); c.el.remove(); try { c.back && c.back.focus && c.back.focus({ preventScroll: true }); } catch (e) { /* 原本的按鈕已經重畫 */ } if (c.done) c.done(); }
  function sheet(label, done) {
    shut(); style();
    var w = document.createElement('div'); w.className = 'pa-wrap'; w.innerHTML = '<div class="pa-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label) + '" tabindex="-1"></div>';
    var box = w.firstChild, back = document.activeElement;
    cur = { el: w, box: box, back: back, done: done, busy: false, key: function (e) {
      if (e.key === 'Escape') {
        e.stopPropagation(); e.preventDefault();
        if (!cur.busy) shut();
        else if (cur.closeAfterSave) cur.closeAfterSave();
        return;
      }
      if (e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(box.querySelectorAll('button:not([disabled]),a[href],input'), function (x) { return x.offsetParent; }); if (!f.length) return;
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === box)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    } };
    document.addEventListener('keydown', cur.key, true);
    w.addEventListener('click', function (e) { if (e.target === w && cur && !cur.busy) shut(); });
    document.body.appendChild(w); try { box.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    return cur;
  }

  // ---------- 一張付款單 ----------
  /** o = { say(文字), done() } */
  function open(id, o) {
    o = o || {};
    var P = sheet('TA 請你付款', o.done), box = P.box, D = null, err = '', went = false, redo = null, path = '/api/pay/ask/' + encodeURIComponent(id);
    box.innerHTML = '<div class="pa-grab"></div><p class="pa-none" role="status">讀取中…</p>';
    function load() { return api(path).then(function (d) { D = d; if (P === cur) draw(); }).catch(function (e) { if (P !== cur) return; box.innerHTML = '<div class="pa-grab"></div><h3>打不開這張付款單</h3><p class="pa-err" role="alert">' + esc(why(e)) + '</p><div class="pa-acts"><button type="button" data-k="x">關閉</button><button type="button" class="go" data-k="again">再試一次</button></div>'; }); }
    function block() {
      var a = D.ask, k = D.card;
      if (D.minor) return '未成年保護開著，不能付 TA 提出的款項。';
      if (!k.on) return '你把給 TA 的卡收回了。要付的話，先到卡包恢復。';
      if (k.frozen) return '給 TA 的卡凍結中。要付的話，先到卡包解凍。';
      if (a.real) return '';
      if (a.amount > k.left) return '超過你給 TA 的額度（' + (k.period === 'day' ? '今天' : '這個月') + '剩 ' + money(D.sym, k.left) + '）。可以到卡包調整。';
      if (a.amount > D.balance) return '錢包餘額不夠，還差 ' + money(D.sym, a.amount - D.balance) + '。';
      return '';
    }
    function draw() {
      var a = D.ask, live = a.status === 'ask', stop = live ? block() : '', h = '<div class="pa-grab"></div>';
      h += '<h3>' + (live ? (a.real ? '這筆要花真的錢' : '確認付款') : ST[a.status] || '付款單') + '</h3><p class="pa-sub">' + esc(a.charName) + ' 請你付</p><div style="margin-top:14px">' +
        card({ face: D.face, label: a.title, amount: money(a.real ? '約 ¥' : D.sym, a.amount), no: D.card4, who: a.charName, brand: a.real ? '到官方頁面付' : '' }) + '</div>';
      if (a.reason) h += '<p class="pa-say"><small>' + esc(a.charName) + ' 說</small>' + esc(a.reason) + '</p>';
      if (redo) {   // 已經改好、只差存進這台裝置：留一顆再存一次，不會重複扣
        box.innerHTML = h + '<p class="pa-err" role="alert">' + esc(err) + '</p><div class="pa-acts"><button type="button" data-k="x">關閉</button><button type="button" class="go" data-k="redo">再存一次</button></div>';
        return;
      }
      if (a.real) {
        h += '<dl class="pa-rows"><div><dt>在哪裡付</dt><dd>' + esc(a.realName) + ' 官方頁面</dd></div><div><dt>誰來付</dt><dd>你自己</dd></div><div><dt>金額</dt><dd>TA 估的，以官方頁面為準</dd></div></dl>';
        if (err || stop) h += '<p class="pa-err" role="alert">' + esc(err || stop) + '</p>';
        if (live || a.status === 'expired') h += went ? '<div class="pa-acts"><button type="button" data-k="no"' + (live ? '' : ' disabled') + '>沒有付</button><button type="button" class="go" data-k="self">我付好了</button></div>'
          : '<div class="pa-acts"><button type="button" data-k="' + (live ? 'no' : 'x') + '">' + (live ? '不付' : '關閉') + '</button>' + (stop || !live ? '<button type="button" class="go" disabled>打開' + esc(nmOf(a)) + '</button>' : '<a class="go" data-k="lead" href="' + esc(D.url) + '" target="_blank" rel="noopener noreferrer">打開' + esc(nmOf(a)) + '</a>') + '</div>';
        else h += '<div class="pa-acts"><button type="button" data-k="x">關閉</button></div>';
        h += '<p class="pa-fine">餘溫不扣款、不代付，也看不到你付了沒有。密碼、驗證碼、付款碼不要告訴任何人，包括 TA。</p>';
      } else {
        h += '<dl class="pa-rows"><div><dt>從哪裡付</dt><dd>WARMTH PAY 模擬餘額</dd></div>' + (live ? '<div><dt>現在有</dt><dd>' + esc(money(D.sym, D.balance)) + '</dd></div><div><dt>付完剩</dt><dd' + (a.amount > D.balance ? ' class="low">不夠' : '>' + esc(money(D.sym, D.balance - a.amount))) + '</dd></div><div><dt>什麼時候過期</dt><dd>' + esc(when(a.expiresAt)) + '</dd></div>' : a.doneAt ? '<div><dt>時間</dt><dd>' + esc(when(a.doneAt)) + '</dd></div>' : '') + '</dl>';
        if (err || stop) h += '<p class="pa-err" role="alert">' + esc(err || stop) + '</p>';
        else if (a.status === 'paid') h += '<p class="pa-ok" role="status">付好了，錢包剩 ' + esc(money(D.sym, D.balance)) + '。</p>';
        h += live ? '<div class="pa-acts"><button type="button" data-k="no">不付</button><button type="button" class="go" data-k="pay"' + (stop ? ' disabled' : '') + '>確認付 ' + esc(money(D.sym, a.amount)) + '</button></div>' : '<div class="pa-acts"><button type="button" data-k="x">關閉</button></div>';
        h += '<p class="pa-fine">這是模擬餘額，不是真錢，也不會用到虹幣。不付也沒關係。</p>';
      }
      box.innerHTML = h;
    }
    function send(act, body, ok) {
      if (P.busy) return; P.busy = true; err = ''; redo = null;
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) { b.disabled = true; });
      var g = box.querySelector('.go'); if (g && act === 'pay') g.textContent = '付款中…';
      api(path + '/' + act, { method: 'POST', body: body || {} }).then(function (r) { P.busy = false; if (o.say) o.say(r && r.again && act === 'pay' ? '已經付過了，沒有重複扣款' : ok); if (P === cur) shut(); else if (o.done) o.done(); })
        .catch(function (e) { P.busy = false; err = why(e); if (e && e.data && e.data.code === 'SAVE') redo = [act, body, ok]; if (P !== cur) { if (o.say) o.say(err); return; } api(path).then(function (d) { D = d; }).catch(function () { /* 讀不到就用剛剛那份 */ }).then(function () { if (P === cur) draw(); }); });
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]'); if (!b || b.disabled) return; var k = b.getAttribute('data-k');
      if (k === 'x') shut();
      else if (k === 'again') load();
      else if (k === 'redo' && redo) send.apply(null, redo);
      else if (k === 'no') send('no', {}, '沒有付');
      else if (k === 'pay') send('pay', { confirm: true, amount: D.ask.amount }, '付好了');
      else if (k === 'self') send('self', {}, '記下了，餘溫沒有經手這筆錢');
      else if (k === 'lead') setTimeout(function () { went = true; if (P === cur) draw(); }, 300);
    });
    load();
  }

  // ---------- 卡包：給 TA 的卡 ----------
  function cardOf(k, sym) {
    return card({ face: k.face, off: !k.on, status: !k.on ? '已收回' : k.frozen ? '凍結中' : '', label: (k.period === 'day' ? '今天' : '這個月') + '還能提的額度', amount: money(sym, k.left), no: k.card4, who: k.charName });
  }
  /** ask = GET /api/pay 的 ask；o = { sym } */
  function section(ask, o) {
    if (!ask) return '';
    var h = '<section class="py-sec" id="paFor"><div class="py-sh"><b>給 TA 的卡</b><small>FOR TA</small></div><p class="py-note" style="margin:0 2px 12px;color:var(--sub)">TA 可以拿這張卡請你付款。額度只管 TA 能提多少，不會自己扣錢；每一筆都要你按付款、再確認一次。</p>';
    if (ask.minor) h += '<p class="py-note" style="margin:0 2px 12px;font-weight:700">未成年保護開著，TA 現在不能請你付款。</p>';
    (ask.open || []).forEach(function (a) {
      h += '<div class="py-alert bill" style="margin:0 0 12px"><span class="tx"><b>' + esc(a.title) + ' ' + esc(money(a.real ? '約 ¥' : o.sym, a.amount)) + '</b><small>' + esc(a.charName) + ' 請你付' + (a.real ? '・真錢，要到' + esc(a.realName) : '') + '・' + esc(when(a.expiresAt)) + ' 過期</small></span><button type="button" class="py-btn" style="height:40px;border-radius:20px" data-a="fta-open" data-id="' + esc(a.id) + '">看看</button></div>';
    });
    if (!ask.cards || !ask.cards.length) return h + '<div class="py-box py-empty">還沒有角色。加了角色，這裡就會有 TA 的卡。</div></section>';
    // 用過的、還能用的排前面；角色很多時先放四張
    var L = ask.cards.map(function (k, i) { return { k: k, i: i }; }).sort(function (a, b) { return b.k.count - a.k.count || a.i - b.i; }).map(function (x) { return x.k; }), few = !o.all && L.length > 5 ? L.slice(0, 4) : L;
    return h + '<div class="pa-list">' + few.map(function (k) { return '<button type="button" class="pa-gift" data-a="fta" data-id="' + esc(k.charId) + '" aria-label="' + esc(k.charName) + '的卡，' + (!k.on ? '已收回' : k.frozen ? '凍結中' : '額度剩 ' + k.left) + '，打開設定">' + cardOf(k, o.sym) + '</button>'; }).join('') + '</div>' + (few.length < L.length ? '<div class="py-cbtns"><button type="button" data-a="fta-all">看全部 ' + L.length + ' 位</button></div>' : '') + '</section>';
  }
  /** 一張卡的設定。o = { sym, say, done } */
  function settings(id, o) {
    o = o || {};
    var P = sheet('給 TA 的卡', o.done), box = P.box, K = null, L = null, V = null, err = '';
    box.innerHTML = '<div class="pa-grab"></div><p class="pa-none" role="status">讀取中…</p>';
    function load() {
      return Promise.all([api('/api/pay/ask'), api('/api/pay/ask/log/' + encodeURIComponent(id))]).then(function (r) { V = r[0]; K = (V.cards || []).filter(function (c) { return c.charId === id; })[0]; L = r[1].log || []; if (P !== cur) return; if (!K) throw new Error('找不到這位角色'); draw(); })
        .catch(function (e) { if (P === cur) box.innerHTML = '<div class="pa-grab"></div><p class="pa-err" role="alert">' + esc(why(e)) + '</p><div class="pa-acts"><button type="button" data-k="x">關閉</button></div>'; });
    }
    function sw(k, on, t, s) { return '<button type="button" class="pa-sw" role="switch" aria-checked="' + !!on + '" data-k="' + k + '"><span><b>' + t + '</b><small>' + s + '</small></span><i aria-hidden="true"></i></button>'; }
    // Escape during a profile flush should work with one press. Keep the
    // settings visible until the change is durable. Never hide a failed save.
    var requestedClose = false;
    P.closeAfterSave = function () { requestedClose = true; };
    function draw() {
      var focused = box.contains(document.activeElement) && document.activeElement;
      var top = box.scrollTop, own = V.limits.indexOf(K.limit) < 0;
      box.innerHTML = '<div class="pa-grab"></div><h3>給' + esc(K.charName) + '的卡</h3><p class="pa-sub">' + (K.period === 'day' ? '今天' : '這個月') + '付了 ' + esc(money(o.sym, K.used)) + '・今天提了 ' + K.today + '／' + V.perDay + ' 次</p><div style="margin-top:14px">' + cardOf(K, o.sym) + '</div>' +
        (err ? '<p class="pa-err" role="alert">' + esc(err) + '</p>' : '') +
        '<div style="margin-top:8px">' + sw('frozen', K.frozen, '先凍結', '凍結時 TA 不能提新的，等你決定的也付不了') + sw('on', K.on, '讓 TA 用這張卡', '關掉就是收回。紀錄會留著，隨時能再打開') + '</div>' +
        '<p class="pa-h">額度</p><div class="pa-chips" role="group" aria-label="多久算一次">' + [['month', '每個月'], ['day', '每天']].map(function (p) { return '<button type="button" data-k="period" data-v="' + p[0] + '" aria-pressed="' + (K.period === p[0]) + '">' + p[1] + '</button>'; }).join('') + '</div>' +
        '<div class="pa-chips" role="group" aria-label="額度" style="margin-top:8px">' + V.limits.map(function (n) { return '<button type="button" data-k="limit" data-v="' + n + '" aria-pressed="' + (K.limit === n) + '">' + esc(money(o.sym, n)) + '</button>'; }).join('') + '</div>' +
        '<form class="pa-amt" novalidate><input type="number" inputmode="numeric" min="1" max="' + V.limitMax + '" step="1" aria-label="自己填額度" placeholder="自己填" value="' + (own ? K.limit : '') + '"><button type="submit">套用</button></form>' +
        '<p class="pa-h">卡面</p><div class="pa-faces" role="group" aria-label="卡面">' + Object.keys(FACE).map(function (f) { return '<button type="button" data-k="face" data-v="' + f + '" aria-pressed="' + (K.face === f) + '"><i style="background:' + FACE[f].bg + '"></i>' + FACE[f].n + '</button>'; }).join('') + '</div>' +
        '<p class="pa-h">紀錄</p>' + (L.length ? '<ul class="pa-log">' + L.map(function (a) { return '<li><span><b>' + esc(a.title) + '</b><small>' + esc(when(a.doneAt || a.at)) + (a.reason ? '・' + esc(a.reason) : '') + '</small></span><em>' + esc(money(a.real ? '約 ¥' : o.sym, a.amount)) + '<small>' + (a.status === 'self' ? '自己到' + esc(nmOf(a)) + '付的' : ST[a.status] || '') + '</small></em></li>'; }).join('') + '</ul>' : '<p class="pa-none">TA 還沒請你付過</p>') +
        '<div class="pa-acts"><button type="button" data-k="x">關閉</button></div><p class="pa-fine">WARMTH PAY 是模擬餘額，不是真錢。要花真錢的，餘溫只會帶你到官方頁面，由你自己付。</p>';
      if (focused && !focused.isConnected) {
        var next = Array.from(box.querySelectorAll('button[data-k]')).find(function (b) {
          return b.dataset.k === focused.dataset.k && b.dataset.v === focused.dataset.v;
        });
        (next || box).focus({ preventScroll:true });
      }
      box.scrollTop = top;
    }
    function put(b, say) {
      if (P.busy) return; P.busy = true; err = '';
      box.setAttribute('aria-busy', 'true');
      api('/api/pay/ask/card/' + encodeURIComponent(id), { method: 'PUT', body: b }).then(function () {
        if (o.say) o.say(say);
      }).catch(function (e) {
        err = '沒有存好：' + (e && e.message || '');
      }).then(function () {
        P.busy = false;
        box.removeAttribute('aria-busy');
        if (P !== cur) return;
        if (requestedClose && !err) { shut(); return; }
        requestedClose = false;
        var keep = err;
        return load().then(function () {
          if (keep && P === cur && K) { err = keep; draw(); }
        });
      });
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]'); if (!b || !K && b.getAttribute('data-k') !== 'x') return; var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
      if (k === 'x') { if (P.busy) P.closeAfterSave(); else shut(); }
      else if (k === 'frozen') put({ frozen: !K.frozen }, K.frozen ? '解凍了' : '凍結了');
      else if (k === 'on') put({ on: !K.on }, K.on ? '收回了' : '可以用了');
      else if (k === 'period') put({ period: v }, '改好了');
      else if (k === 'limit') put({ limit: +v }, '改好了');
      else if (k === 'face') put({ face: v }, '換好了');
    });
    box.addEventListener('submit', function (e) { e.preventDefault(); var v = Math.round(+box.querySelector('.pa-amt input').value); if (!(v >= 1 && v <= V.limitMax)) { err = '額度要在 1～' + V.limitMax + ' 之間'; draw(); return; } put({ limit: v }, '改好了'); });
    load();
  }

  window.YWPayAskUI = { v: 1, FACE: FACE, open: open, section: section, settings: settings, close: shut };
})();
