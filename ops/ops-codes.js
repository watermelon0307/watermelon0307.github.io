/* 營運後台 ·「兌換碼」（營銷中心 → 兌換碼）
 * 產生一批碼：批次名稱、紅利（贈送虹幣）、隨機碼幾個（1–500）或自訂一個好記的碼、每個碼能用幾次、幾天後過期、給玩家看的一句話。
 * 玩家在 App 的錢包 →「兌換碼」輸入，紅利進「贈送虹幣」（不能提現、不能換現金）；同一個帳號同一個碼只能用一次；1 小時輸入錯 10 次先停 1 小時。
 * 下面列出每一批：用了幾次／總共能用幾次、到期日；可以打開看每個碼（全部複製、下載 CSV）與最近的使用紀錄（只有使用者代號）；外流時可以整批作廢（已兌換的不會扣回）。
 * 後端：llm 函式 GET／POST /admin/codes、GET /admin/codes/batch?id=、POST /admin/codes/revoke；資料表見 supabase/migrations/20270101_warmth_redeem_codes.sql。
 */
(function () {
  'use strict';
  var H = null, box = null;
  var C = { mode: 'random', list: null, err: null, sending: false, open: {}, made: null };
  function esc(s) { return H ? H.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function UI() { return window.WarmthOpsUI; }
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function num(id) { var n = Math.floor(Number(val(id))); return Number.isFinite(n) ? n : 0; }
  function fmt(c) { return c && c.length === 10 && /^[A-HJ-NP-Z2-9]+$/.test(c) ? c.slice(0, 5) + '-' + c.slice(5) : c; }   // 隨機碼顯示成 XXXXX-XXXXX
  function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  function show(el, hooks) { H = hooks; box = el; draw(); load(); }
  function pick(cur) { return '<div class="op-chips" role="group" aria-label="怎麼產生">' + [['random', '隨機碼（一人一個）'], ['custom', '自訂一個碼（活動用）']].map(function (c) { return '<button type="button" data-o="code-m" data-k="' + c[0] + '" aria-pressed="' + (cur === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>'; }
  function draw() {
    if (!box) return;
    box.innerHTML = '<section class="op-card oc-form"><h2>產生兌換碼</h2>' +
      '<label class="op-lab" for="ocbatch">批次名稱（只有營運看得到，例如「12 月內測感謝」）</label><input class="op-in" id="ocbatch" maxlength="40" placeholder="12 月內測感謝">' +
      '<label class="op-lab" for="occoins">紅利（每次兌換送幾枚贈送虹幣）</label><div class="op-unit"><input class="op-in" id="occoins" type="number" min="1" max="1000000" value="300" inputmode="numeric"><span>枚</span></div>' +
      '<h3 class="op-lab">怎麼產生</h3>' + pick(C.mode) + '<div id="ocmode"></div>' +
      '<label class="op-lab" for="ocvalid">幾天後過期（0＝不會過期）</label><div class="op-unit"><input class="op-in" id="ocvalid" type="number" min="0" max="3650" value="30" inputmode="numeric"><span>天</span></div>' +
      '<label class="op-lab" for="ocnote">給玩家看的一句話（兌換成功時顯示、寫進消費明細，最多 60 字）</label><input class="op-in" id="ocnote" maxlength="60" placeholder="例如：謝謝你陪餘溫一起長大！">' +
      '<p class="op-fine">紅利會進「贈送虹幣」，不能提現、不能換成現金。同一個帳號同一個碼只能用一次；一個玩家 1 小時內輸入錯 10 次會先停 1 小時。碼外流了可以整批作廢（已經兌換的不會扣回）。</p>' +
      '<p class="og-sum" id="ocsum" role="status"></p>' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="code-send"' + (C.sending ? ' disabled' : '') + '>' + (C.sending ? '產生中…' : '產生') + '</button></div>' +
      '<div id="ocmade"></div></section>' +
      '<h2 class="op-h2">產生過的兌換碼<small>已用＝玩家兌換成功的次數；可用＝每個碼能用的次數加起來</small></h2><div id="oclist"></div>';
    mode(); drawMade(); drawList();
    box.oninput = box.onchange = sum;
  }
  function mode() {
    var el = document.getElementById('ocmode'); if (!el) return;
    el.innerHTML = C.mode === 'random'
      ? '<label class="op-lab" for="occount">產生幾個（1–500，每個都不一樣）</label><div class="op-unit"><input class="op-in" id="occount" type="number" min="1" max="500" value="20" inputmode="numeric"><span>個</span></div>' +
        '<label class="op-lab" for="ocuses">每個碼能用幾次（1＝送給一個人）</label><div class="op-unit"><input class="op-in" id="ocuses" type="number" min="1" max="1000000" value="1" inputmode="numeric"><span>次</span></div>'
      : '<label class="op-lab" for="occustom">兌換碼（4–20 個英文字母或數字，不分大小寫）</label><input class="op-in oc-code" id="occustom" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="WARMTH2027">' +
        '<label class="op-lab" for="ocuses">總共能被幾個人兌換（每人一次）</label><div class="op-unit"><input class="op-in" id="ocuses" type="number" min="1" max="1000000" value="1000" inputmode="numeric"><span>人</span></div>';
    sum();
  }
  function body() {
    var b = { batch: val('ocbatch'), coins: num('occoins'), max_uses: num('ocuses'), valid_days: num('ocvalid'), note: val('ocnote') };
    if (C.mode === 'random') b.count = num('occount'); else { b.custom = norm(val('occustom')); b.count = 1; }
    return b;
  }
  function problem(b) {
    if (!b.batch) return '幫這一批取個名字（只有營運看得到）';
    if (!(b.coins >= 1 && b.coins <= 1000000)) return '紅利要在 1 到 1,000,000 枚之間';
    if (C.mode === 'random' && !(b.count >= 1 && b.count <= 500)) return '一次可以產生 1 到 500 個';
    if (C.mode === 'custom' && !/^[A-Z0-9]{4,20}$/.test(b.custom)) return '自訂的碼要 4 到 20 個英文字母或數字';
    if (!(b.max_uses >= 1 && b.max_uses <= 1000000)) return '能用的次數要在 1 到 1,000,000 之間';
    if (!(b.valid_days >= 0 && b.valid_days <= 3650)) return '過期天數要在 0 到 3650 之間';
    return '';
  }
  function desc(b) {
    var who = C.mode === 'random' ? b.count + ' 個隨機碼，每個能用 ' + b.max_uses + ' 次' : '碼「' + (b.custom || '？') + '」，最多 ' + H.nf(b.max_uses || 0) + ' 人兌換';
    return who + '；每次送 ' + H.nf(b.coins || 0) + ' 贈送虹幣（最多送出 ' + H.nf((b.coins || 0) * (b.max_uses || 0) * (b.count || 1)) + ' 枚）；' + (b.valid_days ? b.valid_days + ' 天後過期' : '不會過期');
  }
  function sum() { var el = document.getElementById('ocsum'); if (el) el.textContent = '要產生：' + desc(body()) + '。'; }
  function send(btn) {
    var b = body(), why = problem(b);
    if (why) { H.toast(why); return; }
    if (!window.confirm('確定要產生？\n' + desc(b) + '\n產生後碼就能用；外流了可以整批作廢。')) return;
    C.sending = true; btn.disabled = true; btn.textContent = '產生中…';
    H.api('/admin/codes', b).then(function (r) {
      C.sending = false; btn.disabled = false; btn.textContent = '產生';
      H.toast('產生了 ' + (r.made || 0) + ' 個兌換碼');
      C.made = { id: r.batch_id, name: b.batch, codes: null };
      return H.api('/admin/codes/batch?id=' + encodeURIComponent(r.batch_id)).then(function (d) { C.made.codes = d.codes || []; drawMade(); }, function () { drawMade(); });
    }, function (e) { C.sending = false; btn.disabled = false; btn.textContent = '產生'; H.oops(e); }).then(load);
  }
  function codesBox(name, codes, id) {
    var txt = codes.map(function (c) { return fmt(c.code); }).join('\n');
    return '<textarea class="op-ta oc-codes" readonly rows="' + Math.min(8, Math.max(2, codes.length)) + '" aria-label="' + esc(name) + ' 的兌換碼">' + esc(txt) + '</textarea>' +
      '<div class="op-row"><button type="button" class="op-btn" data-o="code-copy" data-id="' + esc(id) + '">全部複製</button><button type="button" class="op-btn" data-o="code-csv" data-id="' + esc(id) + '">下載 CSV</button></div>';
  }
  function drawMade() {
    var el = document.getElementById('ocmade'); if (!el) return;
    if (!C.made) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="oc-made"><h3 class="op-lab">剛產生的「' + esc(C.made.name) + '」</h3>' + (C.made.codes ? codesBox(C.made.name, C.made.codes, C.made.id) : '<p class="op-tipline">碼讀不到，到下面的清單打開這一批看。</p>') + '</div>';
  }

  function load() {
    C.list = null; C.err = null; drawList();
    H.api('/admin/codes?limit=50').then(function (r) { C.list = r.list || []; drawList(); }, function (e) { C.err = e; drawList(); });
  }
  function drawList() {
    var el = document.getElementById('oclist'); if (!el) return;
    if (C.err) { el.innerHTML = UI().state(C.err, 'data-o="code-re"', '兌換碼清單讀不到'); return; }
    if (!C.list) { el.innerHTML = UI().loading('兌換碼清單讀取中'); return; }
    if (!C.list.length) { el.innerHTML = UI().empty('還沒有產生過兌換碼', '在上面填好按「產生」。'); return; }
    var now = Date.now();
    el.innerHTML = C.list.map(function (g) {
      var dead = g.revoked_at ? 'revoked' : g.expires_at && new Date(g.expires_at).getTime() <= now ? 'expired' : Number(g.used) >= Number(g.capacity) ? 'full' : '';
      var st = { revoked: '已作廢', expired: '已過期', full: '已領完' }[dead] || '可以兌換';
      var used = Number(g.used) || 0, cap = Number(g.capacity) || 0, op = C.open[g.batch_id];
      return '<article class="op-item oc-item"><header><span class="op-tag ' + (dead ? 'cancelled' : 'paid') + '">' + st + '</span><b>' + esc(g.batch || '（沒有名字）') + '</b><span class="amt">' + H.nf(g.coins) + ' 枚／次</span></header>' +
        '<div class="op-meta"><span>' + (g.code ? '碼 <code>' + esc(fmt(g.code)) + '</code>' : H.nf(g.codes) + ' 個碼，每個 ' + H.nf(g.max_uses) + ' 次') + '</span><span>' + esc(H.when(g.created_at)) + ' 產生' + (g.created_by ? '（' + esc(g.created_by) + '）' : '') + '</span>' +
          '<span>' + (g.revoked_at ? esc(H.when(g.revoked_at)) + ' 作廢' : g.expires_at ? '到 ' + esc(H.when(g.expires_at)) + ' 為止' : '不會過期') + '</span></div>' +
        (g.note ? '<div class="op-body">「' + esc(g.note) + '」</div>' : '') +
        '<div class="og-n"><span>已用 <b>' + H.nf(used) + '</b> 次</span><span>可用 <b>' + H.nf(cap) + '</b> 次</span>' + (cap ? '<span>' + Math.round(used / cap * 100) + '%</span>' : '') + '<span>送出 <b>' + H.nf(used * (Number(g.coins) || 0)) + '</b> 枚</span></div>' +
        '<div class="op-row"><button type="button" class="op-btn" data-o="code-open" data-id="' + esc(g.batch_id) + '" aria-expanded="' + !!op + '">' + (op ? '收起' : '看碼與使用紀錄') + '</button>' +
          (g.revoked_at ? '' : '<button type="button" class="op-btn no" data-o="code-revoke" data-id="' + esc(g.batch_id) + '">整批作廢</button>') + '</div>' +
        (op ? '<div class="oc-open" id="oc_' + esc(g.batch_id) + '">' + openHtml(g, op) + '</div>' : '') + '</article>';
    }).join('');
  }
  function openHtml(g, op) {
    if (op === 'wait') return UI().loading('讀取中');
    if (op.err) return UI().state(op.err, 'data-o="code-open" data-id="' + esc(g.batch_id) + '"', '這一批讀不到');
    var uses = op.uses || [];
    return codesBox(g.batch, op.codes || [], g.batch_id) +
      '<h3 class="op-lab">最近的使用紀錄（只有使用者代號）</h3>' + (uses.length ? '<ul class="oc-uses">' + uses.slice(0, 50).map(function (u) { return '<li><code>' + esc(fmt(u.code)) + '</code><span>' + esc(u.user) + '</span><span>+' + H.nf(u.coins) + '</span><span>' + esc(H.when(u.at)) + '</span></li>'; }).join('') + '</ul>' : '<p class="op-tipline">還沒有人兌換。</p>');
  }
  function codesOf(id) { var op = C.open[id]; if (op && op.codes) return op.codes; if (C.made && C.made.id === id && C.made.codes) return C.made.codes; return []; }
  function nameOf(id) { var g = (C.list || []).filter(function (x) { return x.batch_id === id; })[0]; return g ? g.batch : C.made && C.made.id === id ? C.made.name : 'codes'; }
  function click(a, b) {
    if (a === 'code-m') { C.mode = b.getAttribute('data-k'); box.querySelectorAll('[data-o="code-m"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); mode(); return true; }
    if (a === 'code-send') { send(b); return true; }
    if (a === 'code-re') { load(); return true; }
    if (a === 'code-open') {
      var id = b.getAttribute('data-id');
      if (C.open[id] && C.open[id] !== 'wait' && !C.open[id].err) { delete C.open[id]; drawList(); return true; }
      C.open[id] = 'wait'; drawList();
      H.api('/admin/codes/batch?id=' + encodeURIComponent(id)).then(function (d) { C.open[id] = d || {}; drawList(); }, function (e) { C.open[id] = { err: e }; drawList(); });
      return true;
    }
    if (a === 'code-copy') {
      var t = codesOf(b.getAttribute('data-id')).map(function (c) { return fmt(c.code); }).join('\n');
      (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { H.toast('複製好了'); }, function () { var ta = b.closest('.oc-made, .oc-open'); ta = ta && ta.querySelector('textarea'); if (ta) { ta.select(); document.execCommand('copy'); H.toast('複製好了'); } });
      return true;
    }
    if (a === 'code-csv') {
      var bid = b.getAttribute('data-id'), rows = [['code', 'used', 'max_uses']].concat(codesOf(bid).map(function (c) { return [fmt(c.code), c.used, c.max_uses]; }));
      var blob = new Blob(['﻿' + rows.map(function (r) { return r.join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }), u = URL.createObjectURL(blob), l = document.createElement('a');
      l.href = u; l.download = '兌換碼-' + String(nameOf(bid)).replace(/[\\/:*?"<>|]/g, '_') + '.csv'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
      return true;
    }
    if (a === 'code-revoke') {
      if (!window.confirm('整批作廢？這一批的碼都不能再兌換；已經兌換的人不會被扣回。')) return true;
      b.disabled = true;
      H.api('/admin/codes/revoke', { id: b.getAttribute('data-id') }).then(function (r) { H.toast('作廢了 ' + (r.revoked || 0) + ' 個碼'); load(); }, function (e) { b.disabled = false; H.oops(e); });
      return true;
    }
    return false;
  }
  window.OpsCodes = { show: show, click: click };
})();
