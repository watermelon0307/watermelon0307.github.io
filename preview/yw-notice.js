/* 官方公告與版本更新（主畫面最上層）
   - 版本更新：寫在這個檔案裡（BUILT），每次改版跟著程式一起上線。
   - 官方公告：營運後台「公告」分頁發布，存在官方後端（GET /llm/notices）。
   - 登入之後，有沒看過的就跳出來一次（同一次開啟只跳一次）；看過的記在 localStorage 的 warmth.notice.seen。
   - window.YWNotice.open(tab)：設定裡的「公告與更新」也從這裡打開。 */
(function () {
  'use strict';
  if (window.YWNotice) return;
  var SEEN = 'warmth.notice.seen';

  // ---------- 版本更新（新的在最上面） ----------
  var BUILT = [
    { id: 'v20261203', kind: 'update', ver: '2026.12.03', at: '2026-12-03', title: '商城改版：充值中心、新手禮包、聊天主題',
      body: '・虹幣充值改成 ¥6～¥648 八個檔位，每個檔位第一次充值「基礎虹幣雙倍」，大額有常規加贈。\n・初見新人禮：登入就送 3,000 虹幣。\n・錢包分開顯示充值虹幣與贈送虹幣，花的時候先用贈送的；「消費明細」看得到每一筆。\n・餘溫新手禮包 ¥12（每人一次）：5,000 虹幣、聊天主題兌換券 ×3、動態頭像框 ×2、Widget 套裝 ×1。\n・24 套聊天主題：5 套免費，其他每套 ¥3（1,500 虹幣），可以先預覽。\n・會員價格調整：微光月費 ¥48、無垠月費 ¥168；日卡停售（已經買的照樣用到到期）。\n・新增消費上限與未成年消費保護（調高要等 24 小時）。' },
    { id: 'v20261202', kind: 'update', ver: '2026.12.02', at: '2026-12-02', title: '微信付款、3D 會員卡、畫室與錯誤回報',
      body: '・商城支援微信掃碼付款，付款畫面直接顯示 QR Code。\n・開通會員有 3D 會員卡，可以拖曳翻面看權益。\n・新的「畫室」：5 種免費筆刷（含鉛筆素描），付費筆刷可以先試用。\n・設定裡多了「錯誤回報與建議」，回覆會出現在「我的回報」。\n・遊戲搭子：看得到畫面、會主動搭話、可以連麥的遊戲陪玩。' },
    { id: 'v20261201', kind: 'update', ver: '2026.12.01', at: '2026-12-01', title: '3D 房間、歲序簿與通話鈴聲',
      body: '・五個 3D 主題房間，家具可以拖曳擺放、拍照。\n・記帳 App「歲序簿」。\n・通話鈴聲十種，可以給每個角色設定專屬鈴聲。' }
  ];
  var KIND = { notice: '公告', update: '版本更新', event: '活動', maint: '維護' };

  var cfg = window.YOWEN_AUTH_CONFIG || {};
  var SB = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
  var BASE = SB ? SB + '/functions/v1/llm' : '';
  var server = null;

  function seen() { try { var l = JSON.parse(localStorage.getItem(SEEN) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function markSeen(ids) { var s = seen(); ids.forEach(function (i) { if (s.indexOf(i) < 0) s.push(i); }); try { localStorage.setItem(SEEN, JSON.stringify(s.slice(-200))); } catch (e) { /* 略過 */ } }
  function signedIn() { try { var s = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null'); return !!(s && (s.access_token || (s.currentSession && s.currentSession.access_token))); } catch (e) { return false; } }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function day(t) { var d = new Date(t); return isNaN(d) ? '' : d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }

  function load() {
    if (server) return Promise.resolve(server);
    if (!BASE) return Promise.resolve([]);
    return fetch(BASE + '/notices').then(function (r) { return r.ok ? r.json() : { list: [] }; }).then(function (j) { server = (j && j.list) || []; return server; }, function () { return []; });
  }
  function all() { return load().then(function (s) { return { notice: s, update: BUILT }; }); }

  // ---------- 畫面 ----------
  var css = '#ywn{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;font:400 14px/1.7 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#E8EDF6;-webkit-font-smoothing:antialiased}' +
    '#ywn .dim{position:absolute;inset:0;background:rgba(4,7,14,.62);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);animation:ywnF .3s both}' +
    '#ywn .card{position:relative;width:min(400px,100%);max-height:min(640px,86vh);display:flex;flex-direction:column;border-radius:28px;overflow:hidden;background:linear-gradient(180deg,#141C2E,#0B1120);box-shadow:inset 0 0 0 1px rgba(205,181,138,.22),0 30px 80px rgba(0,0,0,.55);animation:ywnU .45s cubic-bezier(.22,1,.36,1) both}' +
    '#ywn header{position:relative;padding:20px 20px 0;background:radial-gradient(120% 120% at 85% -20%,rgba(233,215,174,.22),transparent 60%)}' +
    '#ywn header small{display:block;font:600 10px ui-monospace,Menlo,monospace;letter-spacing:.32em;color:#CDB58A}' +
    '#ywn header b{display:block;margin-top:2px;font:600 20px "Noto Serif TC","Songti TC",Georgia,serif;letter-spacing:.12em}' +
    '#ywn .x{position:absolute;top:14px;right:14px;width:36px;height:36px;border:0;border-radius:18px;color:#9AAAC3;background:rgba(255,255,255,.06);font-size:18px;cursor:pointer}' +
    '#ywn .tabs{display:flex;gap:6px;margin:14px 0 0;padding-bottom:12px;border-bottom:1px solid rgba(205,181,138,.14)}' +
    '#ywn .tabs button{height:32px;padding:0 14px;border:0;border-radius:16px;font:inherit;font-size:13px;color:#9AAAC3;background:none;box-shadow:inset 0 0 0 1px rgba(205,181,138,.2);cursor:pointer}' +
    '#ywn .tabs button[aria-selected="true"]{color:#14110A;font-weight:700;background:linear-gradient(120deg,#F6EBD0,#CDB58A);box-shadow:none}' +
    '#ywn .tabs i{display:inline-block;min-width:16px;height:16px;margin-left:6px;padding:0 4px;border-radius:8px;font:700 10px/16px ui-monospace,monospace;font-style:normal;color:#fff;background:#F0A39A}' +
    '#ywn .list{flex:1;overflow-y:auto;padding:6px 20px 8px;scrollbar-width:none}' +
    '#ywn article{padding:14px 0;border-bottom:1px solid rgba(255,255,255,.06)}' +
    '#ywn article:last-child{border-bottom:0}' +
    '#ywn .meta{display:flex;align-items:center;gap:8px;font-size:11.5px;color:#6C7A93}' +
    '#ywn .tag{height:20px;padding:0 8px;border-radius:10px;font:600 10.5px/20px ui-monospace,monospace;color:#0B1020;background:#AEC8F5}' +
    '#ywn .tag.update{background:#E9D7AE}#ywn .tag.event{background:#9FE0CF}#ywn .tag.maint{background:#F0A39A}' +
    '#ywn .new{color:#F0A39A;font-weight:700}' +
    '#ywn h3{margin:6px 0 4px;font-size:15.5px;font-weight:700;letter-spacing:.02em}' +
    '#ywn p{margin:0;font-size:13px;color:#C9D2E3;white-space:pre-wrap}' +
    '#ywn .empty{padding:30px 0;text-align:center;color:#6C7A93;font-size:13px}' +
    '#ywn footer{padding:12px 20px 18px}' +
    '#ywn footer button{width:100%;height:46px;border:0;border-radius:23px;font:inherit;font-size:14.5px;font-weight:700;letter-spacing:.06em;color:#14110A;background:linear-gradient(120deg,#F6EBD0,#CDB58A);cursor:pointer}' +
    '#ywn :focus-visible{outline:1.5px solid #CDB58A;outline-offset:2px}' +
    '@keyframes ywnF{from{opacity:0}}@keyframes ywnU{from{opacity:0;transform:translateY(16px) scale(.98)}}';
  function open(tab) {
    return all().then(function (d) {
      if (document.getElementById('ywn')) return;
      if (!document.getElementById('ywn-css')) { var st = document.createElement('style'); st.id = 'ywn-css'; st.textContent = css; document.head.appendChild(st); }
      var s = seen(), unread = function (l) { return l.filter(function (n) { return s.indexOf(n.id) < 0; }).length; };
      tab = tab || (unread(d.notice) || !unread(d.update) ? 'notice' : 'update');
      if (tab === 'notice' && !d.notice.length && d.update.length) tab = 'update';
      var el = document.createElement('div'); el.id = 'ywn'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '官方公告');
      function draw() {
        var list = d[tab];
        el.innerHTML = '<div class="dim" data-n="close"></div><div class="card"><header><small>WARMTH · OFFICIAL</small><b>官方公告</b><button type="button" class="x" data-n="close" aria-label="關閉">×</button>' +
          '<div class="tabs" role="tablist">' + [['notice', '公告'], ['update', '版本更新']].map(function (t) { var u = unread(d[t[0]]); return '<button type="button" role="tab" data-n="tab" data-t="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + (u ? '<i>' + u + '</i>' : '') + '</button>'; }).join('') + '</div></header>' +
          '<div class="list">' + (list.length ? list.map(function (n) {
            return '<article><div class="meta"><span class="tag ' + esc(n.kind) + '">' + esc(n.ver ? 'v' + n.ver : (KIND[n.kind] || '公告')) + '</span><span>' + day(n.at) + '</span>' + (n.pin ? '<span>置頂</span>' : '') + (s.indexOf(n.id) < 0 ? '<span class="new">NEW</span>' : '') + '</div><h3>' + esc(n.title) + '</h3><p>' + esc(n.body) + '</p></article>';
          }).join('') : '<div class="empty">' + (tab === 'notice' ? '目前沒有公告。' : '還沒有更新紀錄。') + '</div>') + '</div>' +
          '<footer><button type="button" data-n="close">我知道了</button></footer></div>';
        markSeen(list.map(function (n) { return n.id; }));             // 看到了就算讀過（這一次畫面上的 NEW 還留著）
      }
      draw();
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-n]'); if (!b) return;
        var a = b.getAttribute('data-n');
        if (a === 'close') { el.remove(); }
        else if (a === 'tab') { s = seen(); tab = b.getAttribute('data-t'); draw(); }
      });
      el.addEventListener('keydown', function (e) { if (e.key === 'Escape') el.remove(); });
      document.body.appendChild(el);
      var f = el.querySelector('footer button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    });
  }
  // 有沒看過的才自動跳（登入後、開場動畫之後；同一次開啟只跳一次）
  function auto() {
    try { if (sessionStorage.getItem('warmth.notice.shown')) return; } catch (e) { /* 略過 */ }
    if (!signedIn() || document.hidden) { setTimeout(auto, 4000); return; }
    all().then(function (d) {
      var s = seen(), n = d.notice.concat(d.update).filter(function (x) { return s.indexOf(x.id) < 0; }).length;
      try { sessionStorage.setItem('warmth.notice.shown', '1'); } catch (e) { /* 略過 */ }
      if (n) open();
    });
  }
  setTimeout(auto, 4500);
  window.YWNotice = { open: open, list: all, built: BUILT };
})();
