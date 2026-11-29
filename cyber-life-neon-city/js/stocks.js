window.NC = window.NC || {};
NC.r2 = function (v) { return Math.round(v * 100) / 100; };
NC.fmt = function (v) { return NC.r2(v).toLocaleString(); };
NC.TRADE_FEE = 0.001;
NC.DAY_LIMIT = 20;

// beta 是對板塊新聞的敏感度，base 是起始股價
NC.STOCKS = [
  { id: 'LCOR', name: '瀾核集團', sector: 'tech', beta: 1.0, base: 128 },
  { id: 'CYNE', name: '賽博神經', sector: 'tech', beta: 1.3, base: 56 },
  { id: 'NEOC', name: '霓光晶片', sector: 'tech', beta: 1.2, base: 74 },
  { id: 'HOLO', name: '全息互動', sector: 'tech', beta: 1.1, base: 33 },
  { id: 'NOOD', name: '舊巷麵館連鎖', sector: 'food', beta: 0.8, base: 22 },
  { id: 'NMKT', name: '夜市集團', sector: 'food', beta: 0.9, base: 15 },
  { id: 'SEAF', name: '海味大排檔', sector: 'food', beta: 0.8, base: 18 },
  { id: 'SHIN', name: '星耀百貨', sector: 'food', beta: 1.0, base: 46 },
  { id: 'STAR', name: '星曜傳媒', sector: 'ent', beta: 1.2, base: 88 },
  { id: 'ARNA', name: '霓虹體育場', sector: 'ent', beta: 1.0, base: 40 },
  { id: 'WAVE', name: '浪語音樂', sector: 'ent', beta: 1.3, base: 27 },
  { id: 'FILM', name: '影視星港', sector: 'ent', beta: 1.1, base: 35 },
  { id: 'SEAW', name: '海堤地產', sector: 'estate', beta: 0.9, base: 66 },
  { id: 'RENO', name: '舊巷改造', sector: 'estate', beta: 0.8, base: 29 },
  { id: 'SKYV', name: '空中豪宅', sector: 'estate', beta: 1.1, base: 120 },
  { id: 'NEON', name: '新霓置業', sector: 'estate', beta: 0.9, base: 52 },
  { id: 'NBNK', name: '霓虹銀行', sector: 'fin', beta: 0.7, base: 80 },
  { id: 'GRAY', name: '灰線金融', sector: 'fin', beta: 1.4, base: 12 },
  { id: 'NSEC', name: '新霓證券', sector: 'fin', beta: 1.0, base: 61 },
  { id: 'SAFE', name: '安盾保險', sector: 'fin', beta: 0.6, base: 44 }
];

NC.stockById = function (id) {
  for (var i = 0; i < NC.STOCKS.length; i++) if (NC.STOCKS[i].id === id) return NC.STOCKS[i];
  return null;
};

NC.initStocks = function (s) {
  if (s.stocks && s.broker) return;
  var prices = {}, prev = {}, hist = {};
  NC.STOCKS.forEach(function (k) { prices[k.id] = k.base; prev[k.id] = k.base; hist[k.id] = [k.base]; });
  s.stocks = { prices: prices, prev: prev, hist: hist, hot: 'tech' };
  s.broker = { open: false, balance: 0, holdings: {} };
};

// 每日結算：新聞板塊漲跌幅乘以 beta，加上風口加成與隨機波動，單日不超過漲跌停
NC.dayHooks.push(function (s) {
  NC.initStocks(s);
  var st = s.stocks, fx = NC.sectorEffects(s), lines = [], best = null;
  if (s.day % 7 === 1) {
    var keys = Object.keys(NC.SECTORS);
    st.hot = keys[Math.floor(Math.random() * keys.length)];
    lines.push('本週風口行業：' + NC.SECTORS[st.hot] + '，板塊整體走強。');
  }
  NC.STOCKS.forEach(function (k) {
    var news = NC.clamp(fx[k.sector] || 0, -15, 15);
    var chg = NC.clamp(news * k.beta + (st.hot === k.sector ? 1.5 : 0) + (Math.random() * 4 - 2), -NC.DAY_LIMIT, NC.DAY_LIMIT);
    var old = st.prices[k.id], nu = Math.max(0.5, NC.r2(old * (1 + chg / 100)));
    st.prev[k.id] = old;
    st.prices[k.id] = nu;
    st.hist[k.id].push(nu);
    if (st.hist[k.id].length > 12) st.hist[k.id].shift();
    var pct = (nu - old) / old * 100;
    if (!best || Math.abs(pct) > Math.abs(best.pct)) best = { name: k.name, pct: pct };
  });
  if (best) lines.push('股市：今日波動最大的是' + best.name + ' ' + (best.pct >= 0 ? '+' : '') + best.pct.toFixed(1) + '%。');
  return lines;
});
