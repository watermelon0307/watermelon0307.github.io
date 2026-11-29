window.NC = window.NC || {};
NC.SECTORS = { tech: '科技', food: '餐飲消費', ent: '娛樂', estate: '地產', fin: '金融' };
NC.CAT_NAMES = { fin: '財經', ent: '娛樂', soc: '社會', tech: '科技', wx: '天氣' };

// 新聞池：sector 是影響的板塊，dir 是漲跌方向，幅度每次在 3% 到 15% 之間隨機
NC.NEWS_POOL = [
  { cat: 'fin', sector: 'tech', dir: 1, text: '瀾核集團新產品發布，科技股全線上漲' },
  { cat: 'fin', sector: 'food', dir: -1, text: '餐飲行業寒冬，小店倒閉潮蔓延' },
  { cat: 'fin', sector: 'food', dir: 1, text: '餐飲行業復甦，消費股集體走強' },
  { cat: 'fin', sector: 'fin', dir: -1, text: '央行收緊銀根，金融股承壓回落' },
  { cat: 'fin', sector: 'fin', dir: 1, text: '多家銀行業績超預期，金融股拉升' },
  { cat: 'ent', sector: 'ent', dir: -1, text: '當紅藝人塌房，多個品牌宣布解約' },
  { cat: 'ent', sector: 'ent', dir: 1, text: '《霓虹之星》選秀黑馬爆紅，娛樂股走高' },
  { cat: 'ent', sector: 'ent', dir: 1, text: '霓虹體育館演唱會票房破紀錄' },
  { cat: 'soc', sector: 'estate', dir: 1, text: '舊巷地鐵新線開工，周邊房價上漲' },
  { cat: 'soc', sector: 'estate', dir: -1, text: '海景別墅區空置率上升，房價鬆動' },
  { cat: 'soc', sector: 'food', dir: -1, text: '連續降雨，夜市營業受影響' },
  { cat: 'soc', sector: null, dir: 0, text: '中央廣場公益募捐活動吸引大批市民' },
  { cat: 'soc', sector: 'estate', dir: -1, text: '老社區房東集體漲租，租客怨聲載道' },
  { cat: 'tech', sector: 'tech', dir: 1, text: '新一代義體上市，性能提升30%' },
  { cat: 'tech', sector: 'tech', dir: -1, text: '瀾核數據洩露，用戶陷入恐慌' },
  { cat: 'tech', sector: 'tech', dir: 1, text: '科技展覽館全息設備首發，預約爆滿' }
];

NC.WEATHER_NEWS = {
  sunny: '今日天氣晴朗，適合外出散步',
  cloudy: '今日多雲，氣溫舒適',
  rain: '今日有雨，戶外活動減少，室內場所人流增加',
  fog: '大霧預警，能見度低，容易觸發隱藏事件',
  haze: '灰霧預警，建議減少外出，外出會損耗健康',
  meteor: '今晚海邊有流星雨，濱海沙灘將有專屬約會劇情'
};

// 每天生成 8 到 12 條：1 條天氣加 7 到 11 條從新聞池不重複抽出
NC.generateNews = function (s) {
  var pool = NC.NEWS_POOL.slice(), items = [], n = 7 + Math.floor(Math.random() * 5);
  while (items.length < n && pool.length) {
    var pick = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    var pct = pick.sector ? (3 + Math.floor(Math.random() * 13)) * pick.dir : 0;
    items.push({ cat: pick.cat, text: pick.text, sector: pick.sector, pct: pct });
  }
  items.unshift({ cat: 'wx', text: NC.WEATHER_NEWS[s.weather] || '今日天氣平穩', sector: null, pct: 0 });
  s.news = { day: s.day, items: items };
  return s.news;
};

// 今日各板塊的新聞漲跌幅合計，之後的股市模組直接讀這個
NC.sectorEffects = function (s) {
  var fx = {};
  ((s.news && s.news.items) || []).forEach(function (it) {
    if (it.sector) fx[it.sector] = (fx[it.sector] || 0) + it.pct;
  });
  return fx;
};

NC.dayHooks.push(function (s) {
  var news = NC.generateNews(s);
  return ['今日頭條：' + news.items[1].text];
});

NC.renderNews = function () {
  var s = NC.state;
  if (!s.news || s.news.day !== s.day) NC.generateNews(s);
  var ul = NC.el('news');
  if (!ul) {
    var side = NC.el('panel-side');
    var h = document.createElement('h2');
    h.textContent = '今日新聞';
    ul = document.createElement('ul');
    ul.id = 'news';
    side.insertBefore(ul, side.firstChild);
    side.insertBefore(h, ul);
  }
  ul.innerHTML = s.news.items.map(function (it) {
    var fx = it.sector ? `<span class='fx'>${NC.SECTORS[it.sector]} ${it.pct > 0 ? '+' : ''}${it.pct}%</span>` : '';
    return `<li><span class='cat'>${NC.CAT_NAMES[it.cat]}</span>${it.text}${fx}</li>`;
  }).join('');
};
