/* 營運後台 ·「贈送」
 * 選對象（一位使用者代號／全部使用者／篩選條件）、選贈品（贈送虹幣、會員 N 天、日卡）、寫一句話、設有效期限 → 送出。
 * 使用者下次打開餘溫會看到禮物卡（yw-gift.js），按「收下」才入帳；同一份只能領一次（後端的主鍵擋重複）。
 * 「全部」「篩選條件」只算送出之前就註冊的帳號。贈品都是 App 內權益：虹幣進「贈送虹幣」，不能提現、不能換現金。
 * 下面列出每一份：符合條件幾人（發放）、幾人收下（領取）、到期日；還有效的可以收回（已經收下的不會被扣回）。
 * 後端：llm 函式 GET／POST /admin/gifts、POST /admin/gifts/revoke；資料表見 supabase/migrations/20261226_warmth_ops_monitor_gifts.sql。
 */
(function () {
  'use strict';
  var H = null, box = null;
  var G = { target: 'user', kind: 'coins', list: null, err: null, sending: false };
  var TIER = [['lite', '晨曦'], ['plus', '微光'], ['twilight', '暮光'], ['premium', '星語'], ['pro', '星環'], ['infinity', '無垠']];
  function tn(k) { var t = TIER.filter(function (x) { return x[0] === k; })[0]; return t ? t[1] : k; }
  function esc(s) { return H ? H.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function UI() { return window.WarmthOpsUI; }
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function num(id) { var n = Math.floor(Number(val(id))); return Number.isFinite(n) ? n : 0; }

  function show(el, hooks) { H = hooks; box = el; draw(); load(); }
  function sel(id, list, cur) { return '<select class="op-sel" id="' + id + '">' + list.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'; }
  function pick(action, cur, list, label) { return '<div class="op-chips" role="group" aria-label="' + label + '">' + list.map(function (c) { return '<button type="button" data-o="' + action + '" data-k="' + c[0] + '" aria-pressed="' + (cur === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div>'; }
  function draw() {
    if (!box) return;
    box.innerHTML = '<section class="op-card og-form"><h2>送一份禮物</h2>' +
      '<h3 class="op-lab">送給誰</h3>' + pick('gift-t', G.target, [['user', '一位使用者'], ['all', '全部使用者'], ['filter', '符合條件的使用者']], '送給誰') + '<div id="ogwho"></div>' +
      '<h3 class="op-lab">送什麼</h3>' + pick('gift-k', G.kind, [['coins', '虹幣'], ['member', '免費會員'], ['pass', '日卡']], '送什麼') + '<div id="ogwhat"></div>' +
      '<label class="op-lab" for="ogmsg">想對他們說的一句話（會寫在禮物卡上，最多 120 字）</label><input class="op-in" id="ogmsg" maxlength="120" placeholder="例如：謝謝你幫忙內測！">' +
      '<label class="op-lab" for="ogvalid">幾天內要收下（過期就領不到）</label><div class="op-unit"><input class="op-in" id="ogvalid" type="number" min="1" max="365" value="7" inputmode="numeric"><span>天</span></div>' +
      '<p class="op-fine">對方下次打開餘溫會跳出禮物卡，按「收下」才入帳，每份只能領一次。贈品是 App 裡的權益，不能換成現金；虹幣會進「贈送虹幣」。「全部」「符合條件」只算現在已經註冊的帳號，之後才註冊的領不到。</p>' +
      '<p class="og-sum" id="ogsum" role="status"></p>' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-o="gift-send"' + (G.sending ? ' disabled' : '') + '>' + (G.sending ? '送出中…' : '送出') + '</button></div></section>' +
      '<h2 class="op-h2">送過的禮物<small>發放＝符合條件的人數；領取＝真的按了「收下」的人數</small></h2><div id="oglist"></div>';
    who(); what(); drawList();
    box.oninput = box.onchange = sum;
  }
  function who() {
    var el = document.getElementById('ogwho'); if (!el) return;
    el.innerHTML = G.target === 'user' ? '<label class="op-lab" for="ogcode">使用者代號（U- 開頭，在「營運中心 → 即時監控」看得到）</label><input class="op-in" id="ogcode" maxlength="12" autocomplete="off" placeholder="U-1A2B3C4D" autocapitalize="characters">'
      : G.target === 'all' ? '<p class="op-tipline">送給現在每一個已經註冊的帳號。</p>'
      : '<label class="op-lab" for="ogftier">會員狀態</label>' + sel('ogftier', [['', '不限'], ['free', '只送沒有付費的'], ['paid', '只送付費會員']], '') +
        '<label class="op-lab" for="ogfmin">註冊滿幾天（0＝不限）</label><div class="op-unit"><input class="op-in" id="ogfmin" type="number" min="0" max="3650" value="0" inputmode="numeric"><span>天</span></div>' +
        '<label class="op-lab" for="ogfact">最近幾天內登入過（0＝不限）</label><div class="op-unit"><input class="op-in" id="ogfact" type="number" min="0" max="3650" value="7" inputmode="numeric"><span>天</span></div>';
  }
  function what() {
    var el = document.getElementById('ogwhat'); if (!el) return;
    var tiers = TIER.map(function (t) { return [t[0], t[1]]; });
    el.innerHTML = G.kind === 'coins' ? '<label class="op-lab" for="ogcoins">幾枚虹幣</label><div class="op-unit"><input class="op-in" id="ogcoins" type="number" min="1" max="1000000" value="500" inputmode="numeric"><span>枚</span></div>'
      : G.kind === 'member' ? '<label class="op-lab" for="ogtier">會員等級</label>' + sel('ogtier', tiers, 'lite') + '<label class="op-lab" for="ogdays">幾天</label><div class="op-unit"><input class="op-in" id="ogdays" type="number" min="1" max="366" value="7" inputmode="numeric"><span>天</span></div>'
      : '<label class="op-lab" for="ogpass">日卡等級（24 小時）</label>' + sel('ogpass', tiers, 'plus');
    sum();
  }
  function body() {
    var b = { target: G.target, message: val('ogmsg'), valid_days: num('ogvalid') };
    if (G.target === 'user') b.code = val('ogcode').toUpperCase();
    if (G.target === 'filter') b.filter = { tier: val('ogftier'), min_days: num('ogfmin'), active_days: num('ogfact') };
    if (G.kind === 'coins') b.coins = num('ogcoins');
    else if (G.kind === 'member') { b.tier = val('ogtier'); b.days = num('ogdays'); }
    else b.pass = val('ogpass');
    return b;
  }
  function giftText(g) {
    var l = [];
    if (g.coins > 0) l.push(H.nf(g.coins) + ' 虹幣');
    if (g.member_tier || g.tier) l.push(tn(g.member_tier || g.tier) + '會員 ' + (g.member_days || g.days) + ' 天');
    if (g.pass_tier || g.pass) l.push(tn(g.pass_tier || g.pass) + '日卡');
    return l.join('＋') || '（還沒選）';
  }
  function whoText(g) {
    if (g.target === 'user') return '使用者 ' + (g.user_code || g.code || '（還沒填代號）');
    if (g.target === 'all') return '全部使用者';
    var f = g.filter || {}, l = [];
    if (f.tier === 'free') l.push('沒有付費的'); if (f.tier === 'paid') l.push('付費會員');
    if (f.min_days > 0) l.push('註冊滿 ' + f.min_days + ' 天'); if (f.active_days > 0) l.push('最近 ' + f.active_days + ' 天登入過');
    return '符合條件的使用者（' + (l.join('、') || '不限') + '）';
  }
  function problem(b) {
    if (b.target === 'user' && !/^U-[0-9A-F]{8}$/.test(b.code)) return '使用者代號要是 U- 加 8 碼（例如 U-1A2B3C4D）';
    if (G.kind === 'coins' && !(b.coins >= 1 && b.coins <= 1000000)) return '虹幣要在 1 到 1,000,000 枚之間';
    if (G.kind === 'member' && !(b.days >= 1 && b.days <= 366)) return '會員天數要在 1 到 366 天之間';
    if (!(b.valid_days >= 1 && b.valid_days <= 365)) return '有效期限要在 1 到 365 天之間';
    return '';
  }
  function sum() { var el = document.getElementById('ogsum'); if (!el) return; var b = body(); el.textContent = '要送：' + giftText(b) + ' → ' + whoText(b) + '，' + (b.valid_days || '?') + ' 天內要收下。'; }
  function send(btn) {
    var b = body(), why = problem(b);
    if (why) { H.toast(why); return; }
    if (!window.confirm('確定要送出？\n' + giftText(b) + ' → ' + whoText(b) + '\n送出後對方就看得到；之後可以收回還沒被收下的。')) return;
    G.sending = true; btn.disabled = true; btn.textContent = '送出中…';
    H.api('/admin/gifts', b).then(function () { G.sending = false; H.toast('送出了：對方下次打開餘溫會看到禮物卡'); draw(); load(); }, function (e) { G.sending = false; btn.disabled = false; btn.textContent = '送出'; H.oops(e); });
  }

  function load() {
    G.list = null; G.err = null; drawList();
    H.api('/admin/gifts?limit=50').then(function (r) { G.list = r.list || []; drawList(); }, function (e) { G.err = e; drawList(); });
  }
  function drawList() {
    var el = document.getElementById('oglist'); if (!el) return;
    if (G.err) { el.innerHTML = UI().state(G.err, 'data-o="gift-re"', '送過的禮物讀不到'); return; }
    if (!G.list) { el.innerHTML = UI().loading('送過的禮物讀取中'); return; }
    if (!G.list.length) { el.innerHTML = UI().empty('還沒有送過禮物', '在上面填好按「送出」。'); return; }
    var now = Date.now();
    el.innerHTML = G.list.map(function (g) {
      var dead = g.revoked_at ? 'revoked' : new Date(g.expires_at).getTime() <= now ? 'expired' : '';
      var st = dead === 'revoked' ? '已收回' : dead === 'expired' ? '已過期' : '可以領';
      var claimed = Number(g.claimed) || 0, elig = Number(g.eligible) || 0;
      return '<article class="op-item og-item"><header><span class="op-tag ' + (dead ? 'cancelled' : 'paid') + '">' + st + '</span><b>' + esc(giftText(g)) + '</b></header>' +
        '<div class="op-meta"><span>' + esc(whoText(g)) + '</span><span>' + esc(H.when(g.created_at)) + ' 送出' + (g.created_by ? '（' + esc(g.created_by) + '）' : '') + '</span><span>' + (dead === 'revoked' ? esc(H.when(g.revoked_at)) + ' 收回' : '到 ' + esc(H.when(g.expires_at)) + ' 為止') + '</span></div>' +
        (g.message ? '<div class="op-body">「' + esc(g.message) + '」</div>' : '') +
        '<div class="og-n"><span>發放 <b>' + H.nf(elig) + '</b> 人</span><span>領取 <b>' + H.nf(claimed) + '</b> 人</span>' + (elig ? '<span>' + Math.round(claimed / elig * 100) + '%</span>' : '') + (g.last_claim ? '<span>最後一位在 ' + esc(H.when(g.last_claim)) + ' 收下</span>' : '') + '</div>' +
        (dead ? '' : '<div class="op-row"><button type="button" class="op-btn no" data-o="gift-revoke" data-id="' + esc(g.id) + '">收回（還沒收下的就領不到了）</button></div>') + '</article>';
    }).join('');
  }
  function click(a, b) {
    if (a === 'gift-t') { G.target = b.getAttribute('data-k'); box.querySelectorAll('[data-o="gift-t"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); who(); sum(); return true; }
    if (a === 'gift-k') { G.kind = b.getAttribute('data-k'); box.querySelectorAll('[data-o="gift-k"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); what(); return true; }
    if (a === 'gift-send') { send(b); return true; }
    if (a === 'gift-re') { load(); return true; }
    if (a === 'gift-revoke') {
      if (!window.confirm('收回這份禮物？已經收下的人不會被扣回，還沒收下的就領不到了。')) return true;
      b.disabled = true;
      H.api('/admin/gifts/revoke', { id: Number(b.getAttribute('data-id')) }).then(function () { H.toast('收回了'); load(); }, function (e) { b.disabled = false; H.oops(e); });
      return true;
    }
    return false;
  }
  window.OpsGift = { show: show, click: click };
})();
