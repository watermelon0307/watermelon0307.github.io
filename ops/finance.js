/* 餘溫營運後台 · 財務中心（WARMTH CREATOR MARKET）
   - 營業總覽：GMV、渠道費、平台服務費、創作者收益、退款、待付提現（讀 /admin/market/overview）
   - 渠道費率管理：目前費率、歷史版本、新增一筆簽約費率（/admin/market/rates）
   - 分潤試算器：擁有者 2026-12-05「06. 完整平台盈利計算器」，純前端，用 os/market-settle.js 的 forecast()
   後端：資料庫函式在 supabase/migrations/20261213_warmth_creator_market.sql（warmth_admin_market_overview、warmth_admin_channel_rate）。
   Edge Function「llm」還沒有對應的 /admin/market/* 端點（見 docs/creator-market.md），沒有時照實顯示「後端還沒接上」，試算器照常能用。
   所有試算都是假設值，不是正式報價或法定稅率。 */
(function () {
  'use strict';
  var M = window.WarmthMarket;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cny(v) { var neg = v < 0; v = Math.abs(v); return (neg ? '−¥' : '¥') + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  var F = { sub: 'calc', calc: { price: 30, count: 10000, channel: 'ios_cn_small', take: 30, varCost: 8, tax: 6, fixed: 10000, member: 5000 }, ov: null, ovErr: '', range: 30 };

  function sub(box) {
    return '<div class="op-chips">' + [['overview', '營業總覽'], ['rates', '渠道費率'], ['calc', '分潤試算器']].map(function (c) {
      return '<button type="button" data-f="sub" data-k="' + c[0] + '" aria-pressed="' + (F.sub === c[0]) + '">' + c[1] + '</button>';
    }).join('') + '</div>';
  }
  function overview(api, box) {
    var el = box.querySelector('#fnbody');
    el.innerHTML = '<p class="op-empty">讀取中…</p>';
    var to = new Date(), from = new Date(to.getTime() - F.range * 864e5);
    if (!api) { el.innerHTML = '<p class="op-empty">要先登入營運後台才讀得到真實的成交資料。</p>'; return; }
    api('/admin/market/overview?from=' + encodeURIComponent(from.toISOString()) + '&to=' + encodeURIComponent(to.toISOString())).then(function (r) {
      var f = function (k) { return cny((Number(r[k]) || 0) / 100); };
      var ch = r.by_channel || {}, keys = Object.keys(ch);
      el.innerHTML = '<div class="op-stats">' +
        [['成交筆數', String(r.orders || 0)], ['成交額 GMV', f('gmv_fen')], ['渠道費', f('channel_fen')], ['平台服務費', f('platform_fen')], ['創作者收益', f('creator_fen')], ['已退款', f('refunded_fen')], ['待付提現', f('withdraw_pending_fen')]]
          .map(function (x) { return '<div class="op-stat"><small>' + x[0] + '（近 ' + F.range + ' 天）</small><b>' + esc(x[1]) + '</b></div>'; }).join('') + '</div>' +
        (keys.length ? '<section class="op-card"><h2>各渠道成交額</h2>' + keys.map(function (k) { var x = M.rateAt(k, new Date()); return '<div class="fn-line"><span>' + esc(x ? x.label : k) + '</span><b>' + esc(cny(ch[k] / 100)) + '</b></div>'; }).join('') + '</section>' : '<p class="op-empty">這段期間沒有成交。</p>');
    }, function (e) {
      el.innerHTML = '<section class="op-card"><h2>後端還沒接上</h2><p>' + (e.status === 404 ? '營運後端（Edge Function「llm」）還沒有 <code>/admin/market/overview</code> 端點；資料庫函式 <code>warmth_admin_market_overview</code> 已經寫好，接法見 docs/creator-market.md。' : esc(e.message)) + '</p><p style="margin-top:8px">目前也還沒有接任何真實付款渠道，所以不會有成交資料。</p></section>';
    });
  }
  function rates(api, box) {
    var el = box.querySelector('#fnbody');
    el.innerHTML = '<section class="op-card"><h2>支付渠道費率</h2><p>公開費率，實際以簽約為準。訂單一律按「成交當天」生效的那一版計算；簽約後新增一筆新的生效日期即可，舊訂單不受影響。</p>' +
      M.channels().map(function (k) {
        var h = M.history(k), cur = M.rateAt(k, new Date());
        return '<div class="fn-rate"><div><b>' + esc(cur.label) + '</b> <code>' + esc(k) + '</code><small>' + esc(cur.note || '') + '</small></div>' +
          '<div class="fn-hist">' + h.map(function (x) { return '<span' + (x === cur ? ' class="on"' : '') + '>' + M.pct(x.rateBp) + '<small>' + esc(x.from) + ' 起</small></span>'; }).join('') + '</div></div>';
      }).join('') + '</section>' +
      '<section class="op-card"><h2>新增簽約費率</h2><p>寫進資料庫的 <code>warmth_channel_rates</code>（新版本，有生效日期）。同一個渠道同一天再送一次會覆蓋那一天的版本。</p>' +
      '<label class="op-lab">渠道</label><select class="op-sel" id="fnch">' + M.channels().map(function (k) { return '<option value="' + k + '">' + esc(M.rateAt(k, new Date()).label) + '</option>'; }).join('') + '</select>' +
      '<label class="op-lab">費率（%）</label><input class="op-in" id="fnbp" inputmode="decimal" placeholder="例如 0.55">' +
      '<label class="op-lab">生效日期</label><input class="op-in" id="fnfrom" type="date">' +
      '<label class="op-lab">備註（合約編號等）</label><input class="op-in" id="fnnote" maxlength="200">' +
      '<div class="op-row"><button type="button" class="op-btn pri" data-f="rate"' + (api ? '' : ' disabled') + '>新增版本</button>' + (api ? '' : '<small style="color:var(--dim)">登入後才能寫入</small>') + '</div></section>';
  }
  function addRate(api, box) {
    var ch = box.querySelector('#fnch').value, pct = parseFloat(box.querySelector('#fnbp').value), from = box.querySelector('#fnfrom').value, note = box.querySelector('#fnnote').value.trim();
    if (!(pct >= 0 && pct < 100) || !from) { window.alert('請填費率（0–99.99%）與生效日期'); return; }
    api('/admin/market/rates', { channel: ch, label: M.rateAt(ch, new Date()).label, rate_bp: Math.round(pct * 100), effective_from: from, note: note, source: 'contract' })
      .then(function () { window.alert('已新增'); }, function (e) { window.alert(e.status === 404 ? '營運後端還沒有 /admin/market/rates 端點（見 docs/creator-market.md）' : e.message); });
  }
  function calcHtml() {
    var c = F.calc, ch = M.rateAt(c.channel, new Date());
    var r = M.forecast({ priceYuan: +c.price || 0, count: +c.count || 0, channelPct: ch.rateBp / 100, takePct: +c.take || 0, varCostPct: +c.varCost || 0, taxPct: +c.tax || 0, fixedYuan: +c.fixed || 0, memberIncomeYuan: +c.member || 0 });
    function inp(k, lab, extra) { return '<label><span class="op-lab">' + lab + '</span><input class="op-in" data-fc="' + k + '" inputmode="decimal" value="' + esc(c[k]) + '"' + (extra || '') + '></label>'; }
    return '<section class="op-card"><h2>創作者商城盈利計算器</h2><p>先扣渠道費，再按平台抽成分潤。<b>假設值，不是正式報價或法定稅率</b>；未含企業所得稅與完整人事開發成本，不能直接當淨利。</p>' +
      '<div class="fn-grid">' + inp('price', '平均商品售價（¥）') + inp('count', '每月交易筆數') +
      '<label><span class="op-lab">支付渠道</span><select class="op-sel" data-fc="channel">' + M.channels().map(function (k) { var x = M.rateAt(k, new Date()); return '<option value="' + k + '"' + (k === c.channel ? ' selected' : '') + '>' + esc(x.label) + ' ' + M.pct(x.rateBp) + '</option>'; }).join('') + '</select></label>' +
      '<label><span class="op-lab">餘溫平台抽成：<b data-fv="take">' + esc(c.take) + '%</b></span><input type="range" min="10" max="35" step="1" data-fc="take" value="' + esc(c.take) + '" class="fn-range"></label>' +
      inp('varCost', '變動營運成本（占成交額 %）') + inp('tax', '稅務預留（占平台收入 %）') + inp('fixed', '每月其他固定支出（¥）') + inp('member', '創作者會員收入（¥，已扣渠道費）') + '</div></section>' +
      '<section class="op-card fn-out"><div class="fn-line"><span>每月商品總成交金額</span><b>' + cny(r.gmv) + '</b></div>' +
      '<div class="fn-line"><span>支付渠道費（' + M.pct(ch.rateBp) + '）</span><b>' + cny(r.channel) + '</b></div>' +
      '<div class="fn-line"><span>創作者總收益</span><b>' + cny(r.creator) + '</b></div>' +
      '<div class="fn-line"><span>餘溫交易收入</span><b>' + cny(r.platformTrade) + '</b></div>' +
      '<div class="fn-line"><span>創作者會員收入</span><b class="pos">+ ' + cny(r.member) + '</b></div>' +
      '<div class="fn-line"><span>變動營運成本</span><b class="neg">− ' + cny(r.varCost) + '</b></div>' +
      '<div class="fn-line"><span>稅務預留</span><b class="neg">− ' + cny(r.tax) + '</b></div>' +
      '<div class="fn-line"><span>固定支出</span><b class="neg">− ' + cny(r.fixed) + '</b></div>' +
      '<div class="fn-line big"><span>每月預估剩餘收益</span><b>' + cny(r.monthly) + '</b></div>' +
      '<div class="fn-line"><span>全年預估剩餘收益</span><b>' + cny(r.yearly) + '</b></div>' +
      '<div class="fn-line"><span>平均每筆交易剩餘收益</span><b>' + cny(r.perOrder) + '</b></div>' +
      '<div class="fn-line"><span>平台收入預估收益率</span><b>' + (r.margin * 100).toFixed(1) + '%</b></div>' +
      '<p style="margin-top:10px;font-size:11.5px;color:var(--dim)">' + esc(M.CALC_DISCLAIMER) + '。渠道費率：' + esc(M.RATE_DISCLAIMER) + '。</p></section>';
  }
  function calc(box) { box.querySelector('#fnbody').innerHTML = calcHtml(); }

  function render(box, api) {
    box.innerHTML = sub() + '<div id="fnbody"></div>';
    if (F.sub === 'overview') overview(api, box); else if (F.sub === 'rates') rates(api, box); else calc(box);
    if (box.__fn) return; box.__fn = 1;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-f]'); if (!b) return;
      if (b.getAttribute('data-f') === 'sub') { F.sub = b.getAttribute('data-k'); render(box, box.__api); }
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
  window.WarmthOpsFinance = { render: function (box, api) { box.__api = api; render(box, api); } };
})();
