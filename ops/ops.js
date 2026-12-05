/* 餘溫營運後台（/ops/，不在 App 裡、不會被搜尋引擎收錄）
 * 用管理員代碼（Supabase Secrets 的 WARMTH_ADMIN_TOKEN）登入；代碼只存在這個分頁（sessionStorage），關掉就忘記。
 * 待確認：打賞的訂單（使用者按了「我付好了」）→ 核對收款後「確認收款」就開通；沒收到就「退回」。
 * 訪問人數（每天幾位訪客、平台、來源、熱門頁面；ops/visits.js）、訂單、錯誤回報（看截圖與診斷資訊、回覆）、公告、打賞收款碼（上傳圖片）、送禮（會員、虹幣、素材）、會員成本試算器（只在這個分頁算，不連後端）。
 * 角色庫審核（玩家上傳的社群角色、檢舉）：ops-lib.js（OpsLib），這裡只有分頁與掛勾。
 */
(function () {
  'use strict';
  var cfg = window.YOWEN_AUTH_CONFIG || {};
  var BASE = (sessionStorage.getItem('warmth.ops.base') || (cfg.supabaseUrl ? String(cfg.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/llm' : '')).replace(/\/+$/, '');
  var view = document.getElementById('opview'), toastEl = document.getElementById('optoast');
  var TOKEN = sessionStorage.getItem('warmth.ops.token') || '';
  var S = { tab: 'visits', ost: 'review', fst: 'new', stats: null, pay: null };
  var CH = { alipay: '支付寶', wechat: '微信支付', stripe: '信用卡', tip_alipay: '支付寶打賞', tip_wechat: '微信打賞', manual: '手動', coins: '虹幣' };
  var ST = { pending: '待付款', review: '待確認', paid: '已開通', cancelled: '已取消' };
  var FK = { bug: '錯誤', idea: '建議', pay: '付款', other: '其他' };
  var FS = { new: '新的', seen: '已讀', doing: '處理中', done: '已解決', wontfix: '不處理' };
  var TIERS = [['lite', '晨曦'], ['plus', '微光'], ['premium', '星語'], ['pro', '星環'], ['infinity', '無垠']];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 3200); }
  function when(t) { if (!t) return ''; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function api(path, body) {
    return fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { 'x-admin-token': TOKEN, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { if (!r.ok) { var e = new Error((j && (j.error && j.error.message || j.error)) || ('錯誤 ' + r.status)); e.status = r.status; throw e; } return j; }); });
  }

  // ---------- 登入 ----------
  function login() {
    document.querySelector('[data-o="logout"]').hidden = true;
    view.innerHTML = '<section class="op-card"><h2>登入</h2><p>輸入 Supabase Secrets 裡的 <code>WARMTH_ADMIN_TOKEN</code>。只會存在這個分頁，關掉就忘記。</p>' +
      '<label class="op-lab">管理員代碼</label><input class="op-in" id="optok" type="password" autocomplete="off">' +
      '<details style="margin-top:10px;font-size:12px;color:var(--sub)"><summary>後端網址</summary><input class="op-in" id="opbase" value="' + esc(BASE) + '" style="margin-top:8px"></details>' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="login">進入</button><button type="button" class="op-btn" data-o="calcOnly">只用分潤試算器（不登入）</button></div></section><div id="optab"></div>';
    document.getElementById('optok').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
  }
  function doLogin() {
    TOKEN = document.getElementById('optok').value.trim();
    var b = document.getElementById('opbase').value.trim().replace(/\/+$/, ''); if (b) { BASE = b; sessionStorage.setItem('warmth.ops.base', b); }
    api('/admin/ping').then(function (r) { sessionStorage.setItem('warmth.ops.token', TOKEN); S.pay = r.pay; home(); }, function (e) { toast(e.status === 403 ? '代碼不對' : e.status === 404 ? '找不到後端（函式還沒部署？）' : e.message); });
  }

  // ---------- 首頁 ----------
  function home() {
    document.querySelector('[data-o="logout"]').hidden = false;
    view.innerHTML = '<div class="op-stats" id="opstats"><div class="op-stat"><small>讀取中…</small><b>—</b></div></div>' +
      '<nav class="op-tabs" id="optabs"></nav><div id="optab"></div>';
    stats(); tabs(); show();
  }
  function stats() {
    return api('/admin/stats').then(function (s) {
      S.stats = s;
      var m = s.members || {}, mem = TIERS.map(function (t) { return m[t[0]] ? t[1] + ' ' + m[t[0]] : ''; }).filter(Boolean).join(' · ') || '還沒有';
      document.getElementById('opstats').innerHTML =
        '<div class="op-stat' + (s.review ? ' hot' : '') + '"><small>待確認的打賞</small><b>' + (s.review || 0) + '</b></div>' +
        '<div class="op-stat' + (s.feedback_new ? ' hot' : '') + '"><small>新的回報</small><b>' + (s.feedback_new || 0) + '</b></div>' +
        '<div class="op-stat"><small>今天收入（台北時間）</small><b>¥' + Number(s.revenue_today || 0) + '</b></div>' +
        '<div class="op-stat"><small>近 30 天收入</small><b>¥' + Number(s.revenue_30d || 0) + '</b></div>' +
        '<div class="op-stat"><small>帳號數</small><b>' + (s.users || 0) + '</b></div>' +
        '<div class="op-stat"><small>會員（' + esc(mem) + '）</small><b>' + Object.keys(m).reduce(function (a, k) { return a + m[k]; }, 0) + '</b></div>' +
        '<div class="op-stat"><small>有效日卡</small><b>' + (s.passes || 0) + '</b></div>' +
        '<div class="op-stat"><small>使用者手上的虹幣</small><b>' + Number(s.coins || 0).toLocaleString('en-US') + '</b></div>';
      tabs();
      if (window.OpsLib) window.OpsLib.counts(api).then(libCount);
    }, function (e) { if (e.status === 403) { logout(); return; } document.getElementById('opstats').innerHTML = '<div class="op-stat"><small>' + esc(e.message) + '</small><b>—</b></div>'; });
  }
  function tabs() {
    var s = S.stats || {}, el = document.getElementById('optabs'); if (!el) return;
    var T = [['visits', '訪問人數'], ['review', '待確認', s.review], ['orders', '訂單'], ['feedback', '回報', s.feedback_new], ['lib', '角色庫審核', S.libn], ['notice', '公告'], ['tip', '收款碼'], ['grant', '送禮'], ['finance', '財務中心'], ['calc', '成本試算']];
    el.innerHTML = T.map(function (t) { return '<button type="button" data-o="tab" data-t="' + t[0] + '" aria-pressed="' + (S.tab === t[0]) + '">' + t[1] + (t[2] ? '<i>' + t[2] + '</i>' : '') + '</button>'; }).join('');
  }
  function libCount(c) { if (c) { S.libn = (c.pending || 0) + (c.reported || 0); tabs(); } }
  function show() { var t = S.tab; if (t === 'visits') { visits(); return; } if (t === 'lib') { if (window.OpsLib) window.OpsLib.show(document.getElementById('optab'), { api: api, toast: toast, esc: esc, when: when, refresh: libCount }); return; } if (t === 'review' || t === 'orders') orders(); else if (t === 'feedback') feedback(); else if (t === 'tip') tip(); else if (t === 'notice') notices(); else if (t === 'finance') finance(); else if (t === 'calc') calc(); else grant(); }
  // ---------- 訪問人數：ops/visits.js ----------
  function visits() { var box = document.getElementById('optab'); if (!box) return; if (window.WarmthOpsVisits) window.WarmthOpsVisits.render(box, api); else box.innerHTML = '<p class="op-empty">訪問人數沒有載入</p>'; }
  // ---------- 財務中心（創作者商城）：ops/finance.js ----------
  function finance(noApi) { var box = document.getElementById('optab'); if (!box) return; if (window.WarmthOpsFinance) window.WarmthOpsFinance.render(box, noApi ? null : api); else box.innerHTML = '<p class="op-empty">財務中心沒有載入</p>'; }
  // ---------- 會員成本試算器 ----------
  // 表跟 supabase/functions/llm/quota.ts 一樣（DAILY、PRICES.month、MONTH_DAYS）；只是試算，不讀資料庫、不改任何設定。
  var CT = [['free', '初見', 50, 0], ['lite', '晨曦', 100, 20], ['plus', '微光', 250, 48], ['premium', '星語', 500, 98], ['pro', '星環', 1000, 168], ['infinity', '無垠', 2000, 298]];
  var CALC = { cost: 0.005, use: 30, fee: 0, target: 60 };
  function money(n) { return (n < 0 ? '−¥' : '¥') + Math.abs(n).toFixed(2); }
  function calcRows() {
    var c = CALC.cost, u = CALC.use / 100, f = CALC.fee / 100, tg = CALC.target / 100;
    return CT.map(function (t) {
      var month = t[2] * 30, rev = t[3] * (1 - f), spend = month * u * c, left = rev - spend, rate = rev > 0 ? left / rev : null;
      var full = month * c, fullRate = rev > 0 ? (rev - full) / rev : null, cap = rev > 0 ? rev * (1 - tg) / month : null;
      return '<tr><td>' + t[1] + '</td><td>' + t[2].toLocaleString('en-US') + '</td><td>' + month.toLocaleString('en-US') + '</td><td>¥' + t[3] + '</td><td>' + money(rev) + '</td><td>' + money(spend) + '</td>' +
        '<td class="' + (left < 0 ? 'bad' : '') + '">' + money(left) + '</td><td class="' + (rate != null && rate < tg ? 'bad' : '') + '">' + (rate == null ? '—' : (rate * 100).toFixed(1) + '%') + '</td>' +
        '<td class="' + (fullRate != null && fullRate < tg ? 'bad' : '') + '">' + (fullRate == null ? '—' : (fullRate * 100).toFixed(1) + '%') + '</td><td>' + (cap == null ? '—' : '¥' + cap.toFixed(5)) + '</td></tr>';
    }).join('');
  }
  function calc() {
    var box = document.getElementById('optab');
    var inp = function (k, lab, step, unit) { return '<label class="op-lab">' + lab + '</label><div class="op-row" style="margin:0;align-items:center"><input class="op-in" data-calc="' + k + '" type="number" min="0" step="' + step + '" value="' + CALC[k] + '" style="flex:1"><span style="font-size:12px;color:var(--sub)">' + unit + '</span></div>'; };
    var inf = CT[5], infCap = inf[3] * (1 - CALC.fee / 100) * (1 - CALC.target / 100) / (inf[2] * 30);
    box.innerHTML = '<section class="op-card"><h2>會員成本試算器</h2>' +
      inp('cost', '每次基礎對話成本（人民幣）', '0.0001', '元／次') + inp('use', '平均使用率（用掉每月額度的幾成）', '1', '%') + inp('fee', '支付通道與平台抽成', '0.1', '%') + inp('target', '目標毛利率', '1', '%') +
      '<p class="op-calc-hl" id="ocap">無垠滿額使用、毛利 ' + CALC.target + '%：每次對話成本要低於 <b>¥' + infCap.toFixed(5) + '</b>（抽成 0%、毛利 60% 時約 ¥0.00199）</p>' +
      '<div class="op-calc"><table><thead><tr><th>等級</th><th>每天</th><th>每月</th><th>月費</th><th>實收</th><th>成本</th><th>毛利</th><th>毛利率</th><th>滿額毛利率</th><th>目標成本上限</th></tr></thead><tbody id="ocrows">' + calcRows() + '</tbody></table></div>' +
      '<p style="margin:12px 2px 0;font-size:12px;line-height:1.7;color:var(--sub)"><b>試算假設：</b>只算基礎對話；每月＝每天 × 30；每次對話成本固定（不分回覆長短，長回覆實際扣次較多，等於按次數平均）；使用率對所有等級一樣；實收＝月費 ×（1 − 抽成）；不含日卡、季費年費折扣、額外對話包收入、虹幣聊天、進階模型、語音／視訊、生圖、伺服器與人力成本、退款與稅。紅字＝低於目標毛利率。初見免費，只有成本。</p></section>';
  }
  document.addEventListener('input', function (e) {
    var k = e.target && e.target.getAttribute && e.target.getAttribute('data-calc'); if (!k) return;
    var v = Number(e.target.value); if (!(v >= 0)) return;
    CALC[k] = v;
    var rows = document.getElementById('ocrows'); if (rows) rows.innerHTML = calcRows();
    var inf = CT[5], cap = inf[3] * (1 - CALC.fee / 100) * (1 - CALC.target / 100) / (inf[2] * 30), hl = document.getElementById('ocap');
    if (hl) hl.innerHTML = '無垠滿額使用、毛利 ' + CALC.target + '%：每次對話成本要低於 <b>¥' + cap.toFixed(5) + '</b>（抽成 0%、毛利 60% 時約 ¥0.00199）';
  });
  // ---------- 公告：發布後，使用者登入時會看到沒看過的 ----------
  var NT = [];
  function notices() {
    var box = document.getElementById('optab');
    box.innerHTML = '<section class="op-card"><h2>發布公告</h2><p>登入餘溫時會跳出沒看過的公告；版本更新的內容寫在程式裡（yw-notice.js），這裡發的是官方公告、活動、維護通知。</p>' +
      '<label class="op-lab">類型</label><select class="op-sel" id="nkind"><option value="notice">公告</option><option value="event">活動</option><option value="maint">維護</option><option value="update">版本更新</option></select>' +
      '<label class="op-lab">標題</label><input class="op-in" id="ntitle" maxlength="60">' +
      '<label class="op-lab">內容</label><textarea class="op-ta" id="nbody" maxlength="3000" placeholder="一行一點，例如：・12/10 凌晨 2 點維護 30 分鐘"></textarea>' +
      '<label class="op-lab"><input type="checkbox" id="npin"> 置頂</label>' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="nadd">發布</button></div></section><div id="nlist"><div class="op-empty">讀取中…</div></div>';
    api('/admin/notices').then(function (r) { NT = r.list || []; drawNotices(); }, function (e) { toast(e.message); });
  }
  function drawNotices() {
    var el = document.getElementById('nlist'); if (!el) return;
    el.innerHTML = NT.length ? NT.map(function (n, i) {
      return '<div class="op-item"><header><span class="op-tag ' + (n.hidden ? 'cancelled' : n.kind === 'maint' ? 'bug' : n.kind === 'event' ? 'paid' : 'review') + '">' + ({ notice: '公告', event: '活動', maint: '維護', update: '更新' }[n.kind] || n.kind) + '</span><b>' + esc(n.title) + '</b></header>' +
        '<div class="op-meta"><span>' + new Date(n.at).toLocaleString() + '</span>' + (n.pin ? '<span>置頂</span>' : '') + (n.hidden ? '<span>已下架</span>' : '') + '</div><div class="op-body">' + esc(n.body) + '</div>' +
        '<div class="op-row"><button type="button" class="op-btn" data-o="npin" data-i="' + i + '">' + (n.pin ? '取消置頂' : '置頂') + '</button><button type="button" class="op-btn" data-o="nhide" data-i="' + i + '">' + (n.hidden ? '重新上架' : '下架') + '</button><button type="button" class="op-btn no" data-o="ndel" data-i="' + i + '">刪除</button></div></div>';
    }).join('') : '<div class="op-empty">還沒有發布過公告。</div>';
  }
  function saveNotices(msg) { return api('/admin/notices', { list: NT }).then(function (r) { NT = r.list || []; drawNotices(); toast(msg); }, function (e) { toast(e.message); }); }

  // ---------- 訂單 ----------
  function orders() {
    var box = document.getElementById('optab'), st = S.tab === 'review' ? 'review' : S.ost;
    box.innerHTML = (S.tab === 'orders' ? '<div class="op-chips">' + [['', '全部'], ['pending', '待付款'], ['review', '待確認'], ['paid', '已開通'], ['cancelled', '已取消']].map(function (c) { return '<button type="button" data-o="ost" data-k="' + c[0] + '" aria-pressed="' + (S.ost === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>' : '<p style="margin:12px 2px 0;font-size:12.5px;color:var(--sub)">使用者掃你的收款碼付款後按了「我付好了」。到支付寶／微信的收款紀錄核對<b>金額</b>和<b>備註的訂單代碼</b>，對得上就按「確認收款」。</p>') +
      '<div id="oplist"><p class="op-empty">讀取中…</p></div>';
    api('/admin/orders?status=' + encodeURIComponent(st) + '&limit=80').then(function (r) {
      var l = r.list || [], el = document.getElementById('oplist'); if (!el) return;
      el.innerHTML = l.length ? l.map(function (o) {
        var act = o.status === 'review' || o.status === 'pending';
        return '<article class="op-item"><header><span class="op-tag ' + esc(o.status) + '">' + (ST[o.status] || o.status) + '</span><b>' + esc(o.title) + '</b><span class="amt">¥' + Number(o.amount_cny) + '</span></header>' +
          '<div class="op-meta"><span>代碼 <code>' + esc(o.code) + '</code></span><span>' + (CH[o.channel] || CH[o.method] || o.method || '') + '</span><span>' + esc(o.email || '') + '</span><span>下單 ' + when(o.created_at) + '</span>' +
          (o.claimed_at ? '<span>說付好了 ' + when(o.claimed_at) + '</span>' : '') + (o.payer_note ? '<span>付款人：' + esc(o.payer_note) + '</span>' : '') + (o.paid_at ? '<span>開通 ' + when(o.paid_at) + '</span>' : '') + (o.note ? '<span>備註：' + esc(o.note) + '</span>' : '') + '</div>' +
          (act ? '<div class="op-row"><button type="button" class="op-btn ok" data-o="fulfill" data-c="' + esc(o.code) + '">確認收款，開通</button><button type="button" class="op-btn no" data-o="reject" data-c="' + esc(o.code) + '">沒收到，退回</button></div>' : '') + '</article>';
      }).join('') : '<p class="op-empty">' + (S.tab === 'review' ? '沒有等你確認的打賞。' : '沒有訂單。') + '</p>';
    }, function (e) { var el = document.getElementById('oplist'); if (el) el.innerHTML = '<p class="op-empty">' + esc(e.message) + '</p>'; });
  }

  // ---------- 回報 ----------
  // 回報附的版本（診斷資訊裡的 build＝網頁版本；App 版另有 app.build＝第幾版）：直接列在標題下面，不用打開診斷資訊找
  function ver(d) {
    if (!d || !d.build) return '';
    var a = d.app && d.app.build ? ' · ' + ({ android: 'Android', ios: 'iPhone' }[d.app.platform] || esc(d.app.platform || 'App')) + ' 第 ' + esc(d.app.build) + ' 版' : '';
    return '<span>版本：' + esc(d.build) + a + (d.channel === 'beta' ? ' · 內測' : '') + '</span>';
  }
  function feedback() {
    var box = document.getElementById('optab');
    box.innerHTML = '<div class="op-chips">' + [['new', '新的'], ['seen', '已讀'], ['doing', '處理中'], ['done', '已解決'], ['wontfix', '不處理'], ['', '全部']].map(function (c) { return '<button type="button" data-o="fst" data-k="' + c[0] + '" aria-pressed="' + (S.fst === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div><div id="oplist"><p class="op-empty">讀取中…</p></div>';
    api('/admin/feedback?status=' + encodeURIComponent(S.fst) + '&limit=80').then(function (r) {
      var l = r.list || [], el = document.getElementById('oplist'); if (!el) return;
      el.innerHTML = l.length ? l.map(function (f) {
        return '<article class="op-item" id="fb' + f.id + '"><header><span class="op-tag ' + esc(f.kind) + '">' + (FK[f.kind] || f.kind) + '</span><b>' + esc(f.title || (f.body || '').slice(0, 30)) + '</b></header>' +
          '<div class="op-meta"><span>#' + f.id + '</span><span>' + esc(f.email || '（沒有帳號）') + '</span>' + (f.contact ? '<span>聯絡：' + esc(f.contact) + '</span>' : '') + (f.page ? '<span>畫面：' + esc(f.page) + '</span>' : '') + ver(f.diag) + '<span>' + when(f.created_at) + '</span><span>' + (FS[f.status] || f.status) + '</span></div>' +
          '<div class="op-body">' + esc(f.body) + '</div>' +
          (f.has_shot ? '<div class="op-row"><button type="button" class="op-btn" data-o="shot" data-id="' + f.id + '">看截圖</button></div><div id="shot' + f.id + '"></div>' : '') +
          (f.diag ? '<details><summary>診斷資訊</summary><pre>' + esc(JSON.stringify(f.diag, null, 2)) + '</pre></details>' : '') +
          (f.reply ? '<div class="op-reply">' + esc(f.reply) + '</div>' : '') +
          '<label class="op-lab">回覆（使用者會在「我的回報」看到）</label><textarea class="op-ta" id="rp' + f.id + '">' + esc(f.reply || '') + '</textarea>' +
          '<div class="op-row"><select class="op-sel" id="st' + f.id + '" style="width:auto">' + Object.keys(FS).map(function (k) { return '<option value="' + k + '"' + (k === (f.status === 'new' ? 'seen' : f.status) ? ' selected' : '') + '>' + FS[k] + '</option>'; }).join('') + '</select><button type="button" class="op-btn pri" data-o="reply" data-id="' + f.id + '">儲存</button></div></article>';
      }).join('') : '<p class="op-empty">這個分類沒有回報。</p>';
    }, function (e) { var el = document.getElementById('oplist'); if (el) el.innerHTML = '<p class="op-empty">' + esc(e.message) + '</p>'; });
  }

  // ---------- 收款碼 ----------
  var TIP = {};
  function tip() {
    var box = document.getElementById('optab');
    box.innerHTML = '<section class="op-card"><h2>打賞收款碼</h2><p>沒有支付寶／微信的商戶號時，使用者可以掃你的<b>個人收款碼</b>付款。上傳之後，商城會出現「支付寶打賞」「微信打賞」。付款要你在「待確認」核對後才會開通。</p>' +
      '<div class="op-qr"><div class="op-qrbox"><b>支付寶收款碼</b><div id="qa"></div><label>上傳圖片<input type="file" accept="image/*" data-q="alipay"></label> <button type="button" class="op-btn no" data-o="qdel" data-k="alipay" style="height:36px">移除</button></div>' +
      '<div class="op-qrbox"><b>微信收款碼</b><div id="qw"></div><label>上傳圖片<input type="file" accept="image/*" data-q="wechat"></label> <button type="button" class="op-btn no" data-o="qdel" data-k="wechat" style="height:36px">移除</button></div></div>' +
      '<label class="op-lab">收款人名稱（顯示給使用者看，例如工作室名字）</label><input class="op-in" id="qname" maxlength="30">' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="qsave">儲存</button></div>' +
      '<p style="margin-top:10px;font-size:12px;color:var(--dim)">個人收款碼本來是給個人轉帳用的，收款太多、太頻繁可能被支付寶／微信風控限額；量大了請申請商戶號，改用官方付款。</p></section>';
    api('/admin/tip').then(function (r) {
      TIP = Object.assign({}, r.tip || {});
      drawTip(); var n = document.getElementById('qname'); if (n) n.value = TIP.name || '';
    }, function (e) { toast(e.message); });
    Array.prototype.forEach.call(box.querySelectorAll('input[data-q]'), function (inp) { inp.addEventListener('change', function () { var f = inp.files && inp.files[0]; if (f) squeeze(f).then(function (u) { TIP[inp.getAttribute('data-q')] = u; drawTip(); }, function (e) { toast(e.message); }); }); });
  }
  function drawTip() {
    [['alipay', 'qa'], ['wechat', 'qw']].forEach(function (k) { var el = document.getElementById(k[1]); if (el) el.innerHTML = TIP[k[0]] ? '<img src="' + TIP[k[0]] + '" alt="">' : '<div class="none">還沒有上傳</div>'; });
  }
  // 收款碼縮到長邊 720，PNG 太大就改 JPEG
  function squeeze(file) {
    return new Promise(function (res, rej) {
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        var out = c.toDataURL('image/png'); if (out.length > 650000) out = c.toDataURL('image/jpeg', 0.9);
        if (out.length > 690000) { rej(new Error('圖片太大，換一張小一點的')); return; }
        res(out);
      };
      img.onerror = function () { URL.revokeObjectURL(u); rej(new Error('這張圖讀不出來')); };
      img.src = u;
    });
  }

  // ---------- 送禮 ----------
  function grant() {
    var box = document.getElementById('optab');
    box.innerHTML = '<section class="op-card"><h2>送會員、虹幣或素材</h2><p>給特定帳號（用他登入餘溫的郵箱）。例如補償、活動獎品、合作夥伴。</p>' +
      '<label class="op-lab">帳號郵箱</label><input class="op-in" id="gmail" type="email" autocomplete="off">' +
      '<label class="op-lab">送什麼</label><select class="op-sel" id="gkind"><option value="member">會員（天數）</option><option value="coins">虹幣</option><option value="item">素材</option></select>' +
      '<div id="gmore"></div><label class="op-lab">備註（會記在紀錄裡）</label><input class="op-in" id="gnote" maxlength="100">' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="grant">送出</button></div></section>';
    var k = document.getElementById('gkind'); k.addEventListener('change', more); more();
  }
  function more() {
    var k = document.getElementById('gkind').value, el = document.getElementById('gmore');
    var tierSel = '<label class="op-lab">等級</label><select class="op-sel" id="gtier">' + TIERS.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select>';
    el.innerHTML = k === 'member' ? tierSel + '<label class="op-lab">天數</label><input class="op-in" id="gdays" type="number" min="1" max="3650" value="30">'
      : k === 'pass' ? tierSel : k === 'coins' ? '<label class="op-lab">虹幣數量</label><input class="op-in" id="gcoins" type="number" min="1" value="5000">'
      : '<label class="op-lab">素材編號（例如 brush-butter、furniture-rose）</label><input class="op-in" id="gitem">';
  }
  function doGrant(btn) {
    var k = document.getElementById('gkind').value, b = { email: document.getElementById('gmail').value.trim(), note: document.getElementById('gnote').value.trim() };
    if (!b.email) { toast('要填帳號郵箱'); return; }
    if (k === 'member') { b.tier = document.getElementById('gtier').value; b.days = Number(document.getElementById('gdays').value) || 30; }
    else if (k === 'pass') b.pass = document.getElementById('gtier').value;
    else if (k === 'coins') b.coins = Number(document.getElementById('gcoins').value) || 0;
    else b.item = document.getElementById('gitem').value.trim();
    btn.disabled = true;
    api('/admin/grant', b).then(function () { toast('送出了'); btn.disabled = false; stats(); }, function (e) { toast(e.message); btn.disabled = false; });
  }

  function logout() { TOKEN = ''; sessionStorage.removeItem('warmth.ops.token'); login(); }
  document.getElementById('op').addEventListener('click', function (e) {
    var b = e.target.closest('[data-o]'); if (!b) return;
    var a = b.getAttribute('data-o');
    if (a === 'login') doLogin();
    else if (a === 'calcOnly') finance(true);
    else if (a === 'logout') logout();
    else if (a === 'tab') { S.tab = b.getAttribute('data-t'); tabs(); show(); }
    else if (a === 'ost') { S.ost = b.getAttribute('data-k'); orders(); }
    else if (a === 'fst') { S.fst = b.getAttribute('data-k'); feedback(); }
    else if (a === 'fulfill') {
      if (!window.confirm('確定收到這筆款項了？確認後會馬上開通。')) return;
      b.disabled = true;
      api('/admin/fulfill', { code: b.getAttribute('data-c'), note: '營運方確認收款' }).then(function (r) { toast(r.already ? '這筆早就開通了' : '開通了：' + (r.title || '')); stats(); orders(); }, function (er) { toast(er.message); b.disabled = false; });
    }
    else if (a === 'reject') {
      var why = window.prompt('退回的原因（使用者會在訂單上看到）', '沒有收到這筆款項'); if (why === null) return;
      api('/admin/reject', { code: b.getAttribute('data-c'), note: why }).then(function () { toast('退回了'); stats(); orders(); }, function (er) { toast(er.message); });
    }
    else if (a === 'shot') { var id = b.getAttribute('data-id'); api('/admin/feedback/shot?id=' + id).then(function (r) { var el = document.getElementById('shot' + id); if (el && r.shot) el.innerHTML = '<img class="op-shot" src="' + r.shot + '" alt="截圖">'; b.remove(); }, function (er) { toast(er.message); }); }
    else if (a === 'reply') {
      var fid = b.getAttribute('data-id');
      api('/admin/feedback/reply', { id: Number(fid), reply: document.getElementById('rp' + fid).value, status: document.getElementById('st' + fid).value }).then(function () { toast('存好了'); stats(); }, function (er) { toast(er.message); });
    }
    else if (a === 'qsave') {
      var body = { alipay: TIP.alipay || null, wechat: TIP.wechat || null, name: (document.getElementById('qname') || {}).value || '' };
      api('/admin/tip', body).then(function () { toast('存好了，商城幾分鐘內就會出現打賞'); }, function (er) { toast(er.message); });
    }
    else if (a === 'qdel') { TIP[b.getAttribute('data-k')] = null; drawTip(); toast('按「儲存」才會生效'); }
    else if (a === 'grant') doGrant(b);
    else if (window.OpsLib && window.OpsLib.click(a, b)) { /* 角色庫審核（ops-lib.js） */ }
    else if (a === 'nadd') {
      var nt = document.getElementById('ntitle').value.trim(); if (!nt) { toast('要有標題'); return; }
      NT.unshift({ kind: document.getElementById('nkind').value, title: nt, body: document.getElementById('nbody').value, pin: document.getElementById('npin').checked, at: new Date().toISOString() });
      saveNotices('發布了，使用者下次登入會看到').then(function () { document.getElementById('ntitle').value = ''; document.getElementById('nbody').value = ''; });
    }
    else if (a === 'npin' || a === 'nhide' || a === 'ndel') {
      var ni = +b.getAttribute('data-i'); if (!NT[ni]) return;
      if (a === 'ndel') { if (!confirm('刪除「' + NT[ni].title + '」？')) return; NT.splice(ni, 1); } else if (a === 'npin') NT[ni].pin = !NT[ni].pin; else NT[ni].hidden = !NT[ni].hidden;
      saveNotices('更新了');
    }
  });

  if (!BASE) { view.innerHTML = '<p class="op-empty">找不到後端網址（yowen-auth-config.js 沒有 supabaseUrl）。</p>'; return; }
  if (TOKEN) api('/admin/ping').then(function (r) { S.pay = r.pay; home(); }, function () { login(); }); else login();
})();
