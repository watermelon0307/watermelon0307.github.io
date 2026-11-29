window.NC = window.NC || {};
// 玩法模組共用的擴充點：NC.actions[名稱] 處理 data-act 按鈕，NC.panels[地點id] 回傳該地點的專屬面板 HTML
NC.actions = NC.actions || {};
NC.panels = NC.panels || {};

document.addEventListener('click', function (e) {
  var btn = e.target.closest('button[data-act]');
  if (!btn || btn.disabled) return;
  var fn = NC.actions[btn.dataset.act];
  if (fn) { fn(btn.dataset); NC.render(); }
});

NC.marketOpen = function (s) { return s.location === 'exchange' && s.hour >= 9 && s.hour < 15; };

NC.spark = function (arr) {
  var bars = '▁▂▃▄▅▆▇█', lo = Math.min.apply(null, arr), hi = Math.max.apply(null, arr);
  return arr.map(function (v) { return bars.charAt(hi === lo ? 3 : Math.round((v - lo) / (hi - lo) * 7)); }).join('');
};

NC.actions.wait = function () {
  NC.change('energy', -2);
  NC.addLog(NC.pad(NC.state.hour) + ':00 在原地待了一小時。');
  NC.advanceHours(1);
};

NC.actions.openAccount = function () {
  var s = NC.state; NC.initStocks(s);
  if (s.location !== 'exchange' || s.broker.open) return;
  s.broker.open = true;
  NC.addLog('你在證券交易所開立了證券賬戶，記得存入資金。');
};

NC.actions.deposit = function (d) {
  var s = NC.state, amt = parseInt(d.amt, 10) || 0;
  if (!s.broker.open || amt <= 0) return;
  if (s.player.cash < amt) { NC.addLog('現金不足，無法存入 ¥' + amt + '。'); return; }
  NC.change('cash', -amt);
  s.broker.balance = NC.r2(s.broker.balance + amt);
  NC.addLog('存入證券賬戶 ¥' + NC.fmt(amt) + '。');
};

NC.actions.withdraw = function () {
  var b = NC.state.broker, whole = Math.floor(b.balance);
  if (!b.open || whole <= 0) return;
  NC.change('cash', whole);
  b.balance = NC.r2(b.balance - whole);
  NC.addLog('從證券賬戶提出 ¥' + NC.fmt(whole) + '。');
};

NC.actions.buy = function (d) {
  var s = NC.state, b = s.broker, qty = parseInt(d.qty, 10) || 0, k = NC.stockById(d.id);
  if (!k || qty <= 0) return;
  if (!NC.marketOpen(s)) { NC.addLog('休市中：交易日 9:00–15:00，且須在證券交易所。'); return; }
  var price = s.stocks.prices[k.id], cost = NC.r2(price * qty), fee = NC.r2(cost * NC.TRADE_FEE);
  if (cost + fee > b.balance) { NC.addLog('賬戶餘額不足，買不起 ' + qty + ' 股' + k.name + '。'); return; }
  var h = b.holdings[k.id] || { qty: 0, cost: 0 };
  h.cost = NC.r2((h.cost * h.qty + cost) / (h.qty + qty));
  h.qty += qty;
  b.holdings[k.id] = h;
  b.balance = NC.r2(b.balance - cost - fee);
  NC.addLog('買入 ' + k.name + ' ' + qty + ' 股，成交價 ¥' + price + '，手續費 ¥' + fee + '。');
};

NC.actions.sell = function (d) {
  var s = NC.state, b = s.broker, k = NC.stockById(d.id), h = k && b.holdings[k.id];
  if (!h) return;
  if (!NC.marketOpen(s)) { NC.addLog('休市中：交易日 9:00–15:00，且須在證券交易所。'); return; }
  var qty = d.qty === 'all' ? h.qty : Math.min(parseInt(d.qty, 10) || 0, h.qty);
  if (qty <= 0) return;
  var price = s.stocks.prices[k.id], gross = NC.r2(price * qty), fee = NC.r2(gross * NC.TRADE_FEE);
  var profit = NC.r2((price - h.cost) * qty - fee);
  b.balance = NC.r2(b.balance + gross - fee);
  h.qty -= qty;
  if (h.qty <= 0) delete b.holdings[k.id];
  NC.addLog('賣出 ' + k.name + ' ' + qty + ' 股，成交價 ¥' + price + '，' + (profit >= 0 ? '獲利 ¥' : '虧損 ¥') + NC.fmt(Math.abs(profit)) + '。');
};

NC.panels.exchange = function () {
  var s = NC.state; NC.initStocks(s);
  var b = s.broker, st = s.stocks, open = NC.marketOpen(s), dis = open ? '' : 'disabled';
  var h = `<div class='district'><h3>證券交易所</h3>`;
  if (!b.open) return h + `<p class='tag'>你還沒有證券賬戶。</p><button data-act='openAccount'>開立賬戶（免費）</button></div>`;
  var value = 0;
  Object.keys(b.holdings).forEach(function (id) { value += b.holdings[id].qty * st.prices[id]; });
  h += `<p>賬戶餘額 <b>¥${NC.fmt(b.balance)}</b> · 持倉市值 <b>¥${NC.fmt(value)}</b> · 本週風口：${NC.SECTORS[st.hot]} · ${open ? '開盤中' : '休市'}（交易日 9:00–15:00，手續費 0.1%）</p>`;
  h += `<p><button data-act='deposit' data-amt='1000'>存入 ¥1,000</button> <button data-act='deposit' data-amt='10000'>存入 ¥10,000</button> <button data-act='withdraw'>提出全部餘額</button> <button data-act='wait'>看盤一小時</button></p>`;
  h += `<div class='tablewrap'><table class='stocks'><tr><th>股票</th><th>現價</th><th>漲跌</th><th>走勢</th><th>持有</th><th>操作</th></tr>`;
  NC.STOCKS.forEach(function (k) {
    var p = st.prices[k.id], pv = st.prev[k.id], pct = NC.r2((p - pv) / pv * 100), own = b.holdings[k.id];
    var cls = pct > 0 ? 'up' : (pct < 0 ? 'down' : ''), sdis = own ? dis : 'disabled';
    var holdTxt = own ? `${own.qty} 股<span class='small'>成本 ¥${own.cost}</span>` : '—';
    h += `<tr><td>${k.name}<span class='small'>${k.id} · ${NC.SECTORS[k.sector]}</span></td><td>¥${p}</td><td class='${cls}'>${pct > 0 ? '+' : ''}${pct}%</td><td class='spark'>${NC.spark(st.hist[k.id])}</td><td>${holdTxt}</td><td><button class='mini' data-act='buy' data-id='${k.id}' data-qty='10' ${dis}>買10</button> <button class='mini' data-act='buy' data-id='${k.id}' data-qty='100' ${dis}>買100</button> <button class='mini' data-act='sell' data-id='${k.id}' data-qty='10' ${sdis}>賣10</button> <button class='mini' data-act='sell' data-id='${k.id}' data-qty='all' ${sdis}>全賣</button></td></tr>`;
  });
  return h + `</table></div></div>`;
};
