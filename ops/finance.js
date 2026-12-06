/* 餘溫營運後台 · 財務中心（WARMTH CREATOR MARKET）
   - 營業總覽：GMV、渠道費、平台服務費、創作者收益、退款、待付提現（讀 /admin/market/overview）
   - 渠道費率管理：目前費率、歷史版本、新增一筆簽約費率（/admin/market/rates）
   - 分潤試算器：擁有者 2026-12-05「06. 完整平台盈利計算器」，純前端，用 os/market-settle.js 的 forecast()
   後端：資料庫函式在 supabase/migrations/20261214_warmth_creator_market.sql（warmth_admin_market_overview、warmth_admin_channel_rate）。
   Edge Function「llm」還沒有對應的 /admin/market/* 端點（見 docs/creator-market.md），沒有時照實顯示「後端還沒接上」，試算器照常能用。
   所有試算都是假設值，不是正式報價或法定稅率。
   2026-12 後台改版：「成交總覽、付款管道手續費」放在「收款與訂單 → 創作者商城」，「分潤試算」放在「試算工具」；render(box, api, { subs }) 決定這次要顯示哪幾塊。
   畫面上的字改成白話：GMV→成交總額、渠道→付款管道；讀取中／失敗／沒資料用 window.WarmthOpsUI（ops.js）。 */
(function () {
  'use strict';
  var M = window.WarmthMarket;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cny(v) { var neg = v < 0; v = Math.abs(v); return (neg ? '−¥' : '¥') + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  var F = { sub: 'calc', calc: { price: 30, count: 10000, channel: 'ios_cn_small', take: 30, varCost: 8, tax: 6, fixed: 10000, member: 5000 }, ov: null, ovErr: '', range: 30 };

  var NAMES = { overview: '成交總覽', rates: '付款管道手續費', calc: '分潤試算' };
  function UI() { return window.WarmthOpsUI; }
  function sub(subs) {
    if (subs.length < 2) return '';
    return '<div class="op-chips fn-sub" role="group" aria-label="創作者商城">' + subs.map(function (k) {
      return '<button type="button" data-f="sub" data-k="' + k + '" aria-pressed="' + (F.sub === k) + '">' + NAMES[k] + '</button>';
    }).join('') + '</div>';
  }
  function overview(api, box) {
    var el = box.querySelector('#fnbody');
    el.innerHTML = UI().loading('成交資料讀取中');
    var to = new Date(), from = new Date(to.getTime() - F.range * 864e5);
    if (!api) { el.innerHTML = UI().empty('要先登入才看得到成交資料', ''); return; }
    api('/admin/market/overview?from=' + encodeURIComponent(from.toISOString()) + '&to=' + encodeURIComponent(to.toISOString())).then(function (r) {
      var f = function (k) { return cny((Number(r[k]) || 0) / 100); };
      var ch = r.by_channel || {}, keys = Object.keys(ch);
      el.innerHTML = '<div class="op-stats">' +
        [['成交筆數', String(r.orders || 0), '筆', '賣出幾筆'], ['成交總額', f('gmv_fen'), '人民幣', '買家付的錢加起來'], ['付款管道手續費', f('channel_fen'), '人民幣', '被 App Store、支付寶等抽走的'], ['餘溫的服務費', f('platform_fen'), '人民幣', '平台留下的'], ['創作者拿到的', f('creator_fen'), '人民幣', '分給創作者的'], ['已退款', f('refunded_fen'), '人民幣', '退回給買家的'], ['創作者申請提領、還沒付的', f('withdraw_pending_fen'), '人民幣', '等你匯給創作者的']]
          .map(function (x) { return '<div class="op-stat"><small>' + x[0] + '</small><b>' + esc(x[1]) + '<u>' + x[2] + '</u></b><span class="op-per">近 ' + F.range + ' 天</span><span class="op-note">' + x[3] + '；後端沒有給前一段，沒辦法比</span></div>'; }).join('') + '</div>' +
        (keys.length ? '<section class="op-card"><h2>各付款管道的成交總額</h2><p>近 ' + F.range + ' 天，人民幣</p>' + keys.map(function (k) { var x = M.rateAt(k, new Date()); return '<div class="fn-line"><span>' + esc(x ? x.label : k) + '</span><b>' + esc(cny(ch[k] / 100)) + '</b></div>'; }).join('') + '</section>' : UI().empty('近 ' + F.range + ' 天沒有成交', '創作者商城有人買東西之後會出現在這裡。'));
    }, function (e) {
      // 已知狀況：商城的成交資料後端還沒接（docs/creator-market.md 第 3 節）。講清楚「不是壞掉，是還沒做」
      if (e.kind === 'missing' || e.status === 404) el.innerHTML = '<section class="op-card op-state" data-state="notyet"><h2>創作者商城還沒開始收錢，所以這裡沒有數字</h2><p>這不是壞掉。創作者商城的分潤規則和帳本做好了，但還沒有接上真的付款，後端也還沒有提供成交資料給後台。</p><p><b>接下來：</b>這一項要工程人員接後端（說明在專案文件 docs/creator-market.md 第 3 節）。接好之前，會員與打賞的收入請看上面的「今天的收入」「近 30 天的收入」。</p></section>';
      else el.innerHTML = UI().state(e, 'data-f="re"', '成交資料讀不到');
    });
  }
  function rates(api, box) {
    var el = box.querySelector('#fnbody');
    el.innerHTML = '<section class="op-card"><h2>各付款管道抽多少手續費</h2><p>買家付的錢，會先被付款管道（App Store、支付寶、微信…）抽走一部分。下面是公開的費率，實際以你簽的合約為準。每筆訂單用「成交當天」生效的那一版來算；簽了新合約就在下面新增一筆，舊訂單不受影響。框起來的是現在生效的，劃掉的是以前的。</p>' +
      M.channels().map(function (k) {
        var h = M.history(k), cur = M.rateAt(k, new Date());
        return '<div class="fn-rate"><div><b>' + esc(cur.label) + '</b><small>' + esc(cur.note || '') + '</small></div>' +
          '<div class="fn-hist">' + h.map(function (x) { return '<span' + (x === cur ? ' class="on"' : '') + '>' + M.pct(x.rateBp) + '<small>' + esc(x.from) + ' 起' + (x === cur ? '・現在' : '・已過期') + '</small></span>'; }).join('') + '</div></div>';
      }).join('') + '</section>' +
      '<section class="op-card"><h2>簽了新合約：新增一筆費率</h2><p>會存到後端，從你填的生效日期開始用。同一個付款管道、同一天再送一次，會蓋掉那一天的那一筆。</p>' +
      '<label class="op-lab" for="fnch">付款管道</label><select class="op-sel" id="fnch">' + M.channels().map(function (k) { return '<option value="' + k + '">' + esc(M.rateAt(k, new Date()).label) + '</option>'; }).join('') + '</select>' +
      '<label class="op-lab" for="fnbp">手續費率（%）</label><input class="op-in" id="fnbp" inputmode="decimal" placeholder="例如 0.55">' +
      '<label class="op-lab" for="fnfrom">從哪一天開始生效</label><input class="op-in" id="fnfrom" type="date">' +
      '<label class="op-lab" for="fnnote">備註（合約編號等）</label><input class="op-in" id="fnnote" maxlength="200">' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-f="rate"' + (api ? '' : ' disabled') + '>新增這一筆</button>' + (api ? '' : '<small class="op-fine">登入後才能存</small>') + '</div><div id="fnmsg" class="op-logmsg" role="alert"></div></section>';
  }
  function addRate(api, box) {
    var ch = box.querySelector('#fnch').value, pct = parseFloat(box.querySelector('#fnbp').value), from = box.querySelector('#fnfrom').value, note = box.querySelector('#fnnote').value.trim();
    var msg = box.querySelector('#fnmsg'), say = function (h) { if (msg) msg.innerHTML = h; };
    if (!(pct >= 0 && pct < 100) || !from) { say('<b>還沒填完</b><span>手續費率要填 0 到 99.99 之間的數字，生效日期也要選。</span>'); return; }
    say('<span>儲存中…</span>');
    api('/admin/market/rates', { channel: ch, label: M.rateAt(ch, new Date()).label, rate_bp: Math.round(pct * 100), effective_from: from, note: note, source: 'contract' })
      .then(function () { say('<b>✓ 存好了</b><span>從 ' + esc(from) + ' 起的訂單會用這個費率。</span>'); }, function (e) {
        var x = UI().explain(e);
        say(x.kind === 'missing' ? '<b>沒有存進去：後端還不能存手續費率</b><span>這一項要工程人員接後端（說明在專案文件 docs/creator-market.md 第 3 節）。上面列的公開費率照常拿來試算。</span>' : '<b>沒有存進去：' + x.title + '</b><span>' + x.what + x.next + (x.said ? '（後端回的話：' + esc(x.said) + '）' : '') + '</span>');
      });
  }
  function calcHtml() {
    var c = F.calc, ch = M.rateAt(c.channel, new Date());
    var r = M.forecast({ priceYuan: +c.price || 0, count: +c.count || 0, channelPct: ch.rateBp / 100, takePct: +c.take || 0, varCostPct: +c.varCost || 0, taxPct: +c.tax || 0, fixedYuan: +c.fixed || 0, memberIncomeYuan: +c.member || 0 });
    function inp(k, lab, extra) { return '<label><span class="op-lab">' + lab + '</span><input class="op-in" data-fc="' + k + '" inputmode="decimal" value="' + esc(c[k]) + '"' + (extra || '') + '></label>'; }
    return '<section class="op-card"><h2>創作者商城：一個月大概剩多少</h2><p>填你估計的售價和筆數，看扣掉付款管道手續費、分給創作者之後，餘溫還剩多少。<b>全部是假設的數字，不是站上的真實成交</b>，也不是正式報價或法定稅率；沒有算企業所得稅和完整的人事開發成本，不能直接當成淨賺。</p>' +
      '<div class="fn-grid">' + inp('price', '平均一件賣多少（¥）') + inp('count', '一個月賣幾筆') +
      '<label><span class="op-lab">買家用哪種方式付款</span><select class="op-sel" data-fc="channel">' + M.channels().map(function (k) { var x = M.rateAt(k, new Date()); return '<option value="' + k + '"' + (k === c.channel ? ' selected' : '') + '>' + esc(x.label) + ' ' + M.pct(x.rateBp) + '</option>'; }).join('') + '</select></label>' +
      '<label><span class="op-lab">餘溫抽幾成：<b data-fv="take">' + esc(c.take) + '%</b></span><input type="range" min="10" max="35" step="1" data-fc="take" value="' + esc(c.take) + '" class="fn-range"></label>' +
      inp('varCost', '跟著成交變多的營運花費（占成交總額 %）') + inp('tax', '預留繳稅（占餘溫收入 %）') + inp('fixed', '每月固定要付的其他花費（¥）') + inp('member', '創作者會員月費收入（¥，已扣手續費）') + '</div></section>' +
      '<section class="op-card fn-out"><div class="fn-line"><span>每月成交總額（買家付的錢）</span><b>' + cny(r.gmv) + '</b></div>' +
      '<div class="fn-line"><span>付款管道手續費（' + M.pct(ch.rateBp) + '）</span><b>' + cny(r.channel) + '</b></div>' +
      '<div class="fn-line"><span>分給創作者的</span><b>' + cny(r.creator) + '</b></div>' +
      '<div class="fn-line"><span>餘溫從交易拿到的</span><b>' + cny(r.platformTrade) + '</b></div>' +
      '<div class="fn-line"><span>創作者會員月費收入</span><b class="pos">+ ' + cny(r.member) + '</b></div>' +
      '<div class="fn-line"><span>營運花費</span><b class="neg">− ' + cny(r.varCost) + '</b></div>' +
      '<div class="fn-line"><span>預留繳稅</span><b class="neg">− ' + cny(r.tax) + '</b></div>' +
      '<div class="fn-line"><span>固定支出</span><b class="neg">− ' + cny(r.fixed) + '</b></div>' +
      '<div class="fn-line big"><span>每月大概剩下</span><b>' + cny(r.monthly) + '</b></div>' +
      '<div class="fn-line"><span>一整年大概剩下</span><b>' + cny(r.yearly) + '</b></div>' +
      '<div class="fn-line"><span>平均每賣一筆剩下</span><b>' + cny(r.perOrder) + '</b></div>' +
      '<div class="fn-line"><span>餘溫收入裡剩下的比例</span><b>' + (r.margin * 100).toFixed(1) + '%</b></div>' +
      '<p class="op-fine">' + esc(M.CALC_DISCLAIMER) + '。付款管道手續費：' + esc(M.RATE_DISCLAIMER) + '。</p></section>';
  }
  function calc(box) { box.querySelector('#fnbody').innerHTML = calcHtml(); }

  function render(box, api) {
    var subs = box.__subs || ['overview', 'rates', 'calc'];
    if (subs.indexOf(F.sub) < 0) F.sub = subs[0];
    box.innerHTML = sub(subs) + '<div id="fnbody"></div>';
    if (F.sub === 'overview') overview(api, box); else if (F.sub === 'rates') rates(api, box); else calc(box);
    if (box.__fn) return; box.__fn = 1;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-f]'); if (!b) return;
      if (b.getAttribute('data-f') === 'sub') { F.sub = b.getAttribute('data-k'); render(box, box.__api); var f = box.querySelector('[data-f="sub"][data-k="' + F.sub + '"]'); if (f) f.focus(); }
      else if (b.getAttribute('data-f') === 're') render(box, box.__api);
      else if (b.getAttribute('data-f') === 'rate') addRate(box.__api, box);
    });
    box.addEventListener('input', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-fc'); if (!k) return;
      F.calc[k] = e.target.value;
      if (k === 'take') { var v = box.querySelector('[data-fv="take"]'); if (v) v.textContent = e.target.value + '%'; }
      var out = box.querySelector('.fn-out'); if (!out) return;
      var tmp = document.createElement('div'); tmp.innerHTML = calcHtml(); out.replaceWith(tmp.querySelector('.fn-out'));
    });
    box.addEventListener('change', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-fc') === 'channel') { F.calc.channel = e.target.value; calc(box); } });
  }
  window.WarmthOpsFinance = { render: function (box, api, opt) { box.__api = api; box.__subs = (opt && opt.subs) || null; render(box, api); } };
})();
