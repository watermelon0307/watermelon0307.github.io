window.NC = window.NC || {};
NC.actions = NC.actions || {};

NC.actions.startBiz = function (d) {
  var s = NC.state, ind = NC.industry(d.ind), site = NC.site(d.site), p = s.player, w;
  NC.initWork(s); w = s.work;
  if (!ind || !site || s.biz || s.location !== site.id) return;
  var cost = NC.startCost(s, ind);
  if (p.reputation < ind.needRep) { NC.addLog(ind.name + '需要聲望 ' + ind.needRep + '，目前只有 ' + p.reputation + '。'); return; }
  if (w.skill < ind.needSkill) { NC.addLog(ind.name + '需要技能 ' + ind.needSkill + '，先去看書進修吧。'); return; }
  if (p.cash < cost) { NC.addLog('啟動資金不足，需要 ¥' + NC.fmt(cost) + '。'); return; }
  NC.change('cash', -cost);
  s.biz = { ind: ind.id, site: site.id, name: '新霓' + ind.name, level: 0, staff: [], price: 1, stock: 1, promo: 0, rep: 50, hist: [], loss: 0, invested: cost, listed: false };
  NC.addLog('你在' + site.name + '開了「' + s.biz.name + '」，花費 ¥' + NC.fmt(cost) + '。記得招人、定價、進貨量。');
  NC.advanceHours(1);
};

NC.actions.hireStaff = function () {
  var b = NC.shopHere();
  if (!b) return;
  if (b.staff.length >= NC.LEVELS[b.level].staff) { NC.addLog('員工已達目前規模的上限，先升級。'); return; }
  var q = Math.round((0.5 + Math.random() * 0.5) * 100) / 100;
  b.staff.push(q);
  NC.addLog('招聘了一名員工，能力 ' + Math.round(q * 100) + '，日薪 ¥' + NC.WAGE + '。');
  NC.advanceHours(1);
};

NC.actions.fireStaff = function () {
  var b = NC.shopHere(), low = 0;
  if (!b || !b.staff.length) return;
  b.staff.forEach(function (q, i) { if (q < b.staff[low]) low = i; });
  b.staff.splice(low, 1);
  NC.addLog('你辭退了能力最低的員工。');
};

NC.actions.setPrice = function (d) {
  var b = NC.shopHere(), v = parseInt(d.v, 10);
  if (!b || !NC.PRICES[v]) return;
  b.price = v;
  NC.addLog('定價調整為「' + NC.PRICES[v].n + '」。');
};

NC.actions.setStock = function (d) {
  var b = NC.shopHere(), v = parseInt(d.v, 10);
  if (!b || !NC.STOCK_LV[v]) return;
  b.stock = v;
  NC.addLog('進貨量調整為「' + NC.STOCK_LV[v].n + '」。');
};

NC.actions.promo = function (d) {
  var s = NC.state, b = NC.shopHere();
  var kinds = { flyer: { cost: 200, boost: 0.3, name: '發傳單' }, star: { cost: 800, boost: 0.9, name: '找網紅推廣' } };
  var k = kinds[d.kind];
  if (!b || !k) return;
  if (s.player.cash < k.cost) { NC.addLog('現金不足，' + k.name + '需要 ¥' + k.cost + '。'); return; }
  NC.change('cash', -k.cost);
  b.promo = Math.max(b.promo, k.boost);
  NC.addLog(k.name + '花費 ¥' + k.cost + '，下次結算客流增加 ' + Math.round(k.boost * 100) + '%。');
  NC.advanceHours(1);
};

NC.actions.upgradeBiz = function () {
  var s = NC.state, b = NC.shopHere(), p = s.player, up, m;
  if (!b) return;
  up = NC.LEVELS[b.level].up;
  if (!up) return;
  m = NC.monthRev(b);
  if (m < up.rev || b.rep < up.rep || p.cash < up.cost) {
    NC.addLog('條件未滿足：近30天營收 ¥' + NC.fmt(up.rev) + '、口碑 ' + up.rep + '、資金 ¥' + NC.fmt(up.cost) + '。');
    return;
  }
  NC.change('cash', -up.cost);
  b.level += 1;
  b.invested += up.cost;
  if (b.level === 5) {
    var raise = Math.round(m * 1.5);
    b.listed = true;
    NC.initStocks(s);
    NC.syncListed(s);
    NC.change('cash', raise);
    NC.change('reputation', 8);
    NC.change('mood', 10);
    NC.addLog('頭條：「' + b.name + '」成功上市，股票代碼 MYCO，募資 ¥' + NC.fmt(raise) + '，聲望大漲。');
  } else {
    NC.change('mood', 5);
    NC.addLog('「' + b.name + '」升級為' + NC.LEVELS[b.level].name + '，規模與員工上限都提高了。');
  }
  NC.advanceHours(1);
};

NC.actions.closeBiz = function () {
  var s = NC.state, b = NC.shopHere(), back;
  if (!b) return;
  if (b.listed) { NC.addLog('上市公司不能直接關閉。'); return; }
  if (!confirm('確定要關店嗎？只能回收投入的 40%。')) return;
  back = Math.round(b.invested * 0.4);
  NC.change('cash', back);
  NC.change('mood', -4);
  s.biz = null;
  NC.addLog('你關閉了「' + b.name + '」，回收 ¥' + NC.fmt(back) + '。');
};
