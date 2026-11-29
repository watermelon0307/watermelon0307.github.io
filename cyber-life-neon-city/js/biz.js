window.NC = window.NC || {};
// demand 是每天基礎客流、price 是售價、unit 是單位進貨成本
NC.INDUSTRIES = [
  { id: 'tea', name: '奶茶店', sector: 'food', cost: 4000, demand: 40, price: 25, unit: 9, needRep: 0, needSkill: 0 },
  { id: 'cloth', name: '服裝店', sector: 'food', cost: 6000, demand: 14, price: 100, unit: 50, needRep: 0, needSkill: 0 },
  { id: 'studio', name: '科技工作室', sector: 'tech', cost: 10000, demand: 8, price: 190, unit: 80, needRep: 0, needSkill: 20 },
  { id: 'agency', name: '娛樂經紀公司', sector: 'ent', cost: 15000, demand: 5, price: 360, unit: 180, needRep: 50, needSkill: 0 },
  { id: 'clinic', name: '義體診所', sector: 'tech', cost: 20000, demand: 4, price: 550, unit: 300, needRep: 55, needSkill: 0 },
  { id: 'game', name: '遊戲公司', sector: 'tech', cost: 12000, demand: 10, price: 130, unit: 45, needRep: 0, needSkill: 40 }
];
// 店址 id 同時是地點 id，人在那個地點才能經營
NC.SITES = [
  { id: 'plaza', name: '中心區（中央廣場）', rent: 300, traffic: 1.5 },
  { id: 'flea', name: '舊巷（舊貨市場）', rent: 80, traffic: 0.8 },
  { id: 'beach', name: '海堤（濱海沙灘）', rent: 180, traffic: 1.1 }
];
// mult 是規模倍率、staff 是員工上限、up 是升到下一級的條件
NC.LEVELS = [
  { name: '路邊攤', mult: 1, staff: 1, up: { cost: 6000, rev: 8000, rep: 40 } },
  { name: '小店', mult: 2, staff: 3, up: { cost: 15000, rev: 25000, rep: 55 } },
  { name: '連鎖店', mult: 4, staff: 5, up: { cost: 40000, rev: 80000, rep: 70 } },
  { name: '區域品牌', mult: 7, staff: 8, up: { cost: 100000, rev: 200000, rep: 80 } },
  { name: '集團公司', mult: 12, staff: 12, up: { cost: 30000, rev: 300000, rep: 85 } },
  { name: '上市公司', mult: 13, staff: 15, up: null }
];
NC.PRICES = [{ n: '低價', p: 0.8, d: 1.3 }, { n: '標準', p: 1, d: 1 }, { n: '高價', p: 1.3, d: 0.7 }];
NC.STOCK_LV = [{ n: '保守', m: 0.8 }, { n: '標準', m: 1 }, { n: '充足', m: 1.3 }];
NC.WAGE = 100;

NC.industry = function (id) {
  for (var i = 0; i < NC.INDUSTRIES.length; i++) if (NC.INDUSTRIES[i].id === id) return NC.INDUSTRIES[i];
  return null;
};
NC.site = function (id) {
  for (var i = 0; i < NC.SITES.length; i++) if (NC.SITES[i].id === id) return NC.SITES[i];
  return null;
};
NC.startCost = function (s, ind) {
  return Math.round(ind.cost * (1 - Math.min(0.3, 0.1 * ((s.flags && s.flags.bizExp) || 0))));
};
NC.shopHere = function () {
  var s = NC.state;
  return s.biz && s.location === s.biz.site ? s.biz : null;
};
NC.monthRev = function (b) {
  return b.hist.reduce(function (a, v) { return a + v.rev; }, 0);
};
NC.staffQ = function (b) {
  if (!b.staff.length) return 0.6;
  return b.staff.reduce(function (a, v) { return a + v; }, 0) / b.staff.length;
};
NC.shopWeather = function (s, b) {
  if (s.weather === 'rain') return 0.85;
  if (s.weather === 'haze') return 0.8;
  if (s.weather === 'fog') return 0.92;
  if (s.weather === 'meteor' && b.site === 'beach') return 1.15;
  return 1;
};
// 預估客流：行業基礎值 × 規模 × 人流 × 價格 × 人手 × 口碑 × 天氣 × 新聞 × 推廣
NC.shopDemand = function (s, b) {
  var ind = NC.industry(b.ind), fx = NC.sectorEffects(s)[ind.sector] || 0;
  return ind.demand * NC.LEVELS[b.level].mult * NC.site(b.site).traffic * NC.PRICES[b.price].d
    * (0.6 + 0.4 * NC.staffQ(b)) * (0.6 + b.rep / 125) * NC.shopWeather(s, b)
    * (1 + NC.clamp(fx, -15, 15) / 125) * (1 + b.promo);
};

// 上市後把公司加進股市，重新載入存檔時由 initStocks 補回
NC.syncListed = function (s) {
  var b = s.biz;
  if (!b || !b.listed || !s.stocks || NC.stockById('MYCO')) return;
  NC.STOCKS.push({ id: 'MYCO', name: b.name, sector: NC.industry(b.ind).sector, beta: 1.2, base: 50 });
  if (s.stocks.prices.MYCO == null) {
    s.stocks.prices.MYCO = 50; s.stocks.prev.MYCO = 50; s.stocks.hist.MYCO = [50];
  }
};
if (NC.initStocks) {
  var _initStocks = NC.initStocks;
  NC.initStocks = function (s) { _initStocks(s); NC.syncListed(s); };
}
var _resetGame = NC.reset;
NC.reset = function () {
  NC.STOCKS = NC.STOCKS.filter(function (k) { return k.id !== 'MYCO'; });
  _resetGame();
};

NC.dayHooks.push(function (s) {
  var b = s.biz, lines = [];
  if (!b) return lines;
  var ind = NC.industry(b.ind), lv = NC.LEVELS[b.level], pr = NC.PRICES[b.price];
  var expect = NC.shopDemand(s, b);
  var demand = Math.round(expect * (0.85 + Math.random() * 0.3));
  var capacity = Math.round((1 + b.staff.length) * ind.demand * lv.mult * 0.7);
  var stock = Math.round(expect * NC.STOCK_LV[b.stock].m);
  var sold = Math.min(demand, capacity, stock);
  var rev = Math.round(sold * ind.price * pr.p);
  var rent = Math.round(NC.site(b.site).rent * (1 + b.level * 0.3));
  var net = rev - stock * ind.unit - b.staff.length * NC.WAGE - rent;
  var q = NC.staffQ(b), short = sold < demand * 0.9;
  b.promo = 0;
  NC.change('cash', net);
  b.hist.push({ rev: rev, net: net });
  if (b.hist.length > 30) b.hist.shift();
  b.rep = NC.clamp(b.rep + (short ? -1 : (q >= 0.7 ? 0.5 : 0)) + (b.price === 0 ? 0.3 : 0) - (b.price === 2 && q < 0.7 ? 0.5 : 0), 0, 100);
  lines.push('【' + b.name + '】售出 ' + sold + '/' + demand + '，營收 ¥' + NC.fmt(rev) + '，淨利 ¥' + NC.fmt(net) + (short ? '（缺貨或人手不足，流失了客人）' : '') + '。');
  b.loss = net < 0 ? b.loss + 1 : 0;
  // 上市公司規模夠大，不走破產流程
  if (b.level < 5 && (b.loss >= 5 || (s.player.cash < -3000 && net < 0))) {
    var back = Math.round(b.invested * 0.3);
    NC.change('cash', back);
    NC.change('reputation', -8);
    NC.change('mood', -15);
    s.flags.bizExp = (s.flags.bizExp || 0) + 1;
    lines.push('【' + b.name + '】資金鏈斷裂，宣告破產。變賣資產回收 ¥' + NC.fmt(back) + '。你可以從頭再來，這次的經驗會讓下次的啟動成本更低。');
    s.biz = null;
  }
  return lines;
});
