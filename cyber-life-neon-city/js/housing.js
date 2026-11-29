window.NC = window.NC || {};
// rent 日租金、price 購買價（0 代表不出售）、mood 每晚睡眠的心情加成、issue 每天發生家裡突發狀況的機率
NC.HOMES = [
  { id: 'old', name: '舊巷老出租屋', rent: 60, price: 0, mood: 0, issue: 0.12, desc: '租金便宜，但噪音、水管故障和蟲患是常客' },
  { id: 'apt', name: '市區公寓', rent: 200, price: 60000, mood: 1, issue: 0.07, desc: '格局方正，通勤方便' },
  { id: 'flat', name: '商務大平層', rent: 480, price: 160000, mood: 2, issue: 0.05, desc: '落地窗看得到整片霓虹商務區' },
  { id: 'villa', name: '海景別墅', rent: 900, price: 420000, mood: 4, issue: 0.04, desc: '海景房，心情恢復更快' },
  { id: 'sky', name: '頂層空中豪宅', rent: 1500, price: 900000, mood: 5, issue: 0.02, desc: '專屬管家、車位和私人派對空間' }
];
NC.FURNITURE = [
  { id: 'desk', name: '書桌', cost: 1200, desc: '看書進修的技能提升 +50%' },
  { id: 'chair', name: '按摩椅', cost: 3500, desc: '每晚睡眠額外恢復 10 點體力' },
  { id: 'audio', name: '音響', cost: 2200, desc: '每晚心情 +1' },
  { id: 'tank', name: '全息魚缸', cost: 4800, desc: '每晚心情 +2，緩解負面情緒' }
];
// fix 是請師傅的費用、hours 是自己動手修花的時間
NC.HOME_EVENTS = [
  { text: '冰箱突然壞了，食物快要放壞。', fix: 400, hours: 2 },
  { text: '整棟樓停電了。', fix: 150, hours: 1 },
  { text: '天花板開始漏水。', fix: 600, hours: 2 },
  { text: '廚房冒出了一窩蟲子。', fix: 250, hours: 2 },
  { text: '瓦斯警報響了。', fix: 300, hours: 1 },
  { text: '半夜有小偷試圖闖進家裡。', fix: 500, hours: 1 }
];

NC.homeById = function (id) {
  for (var i = 0; i < NC.HOMES.length; i++) if (NC.HOMES[i].id === id) return NC.HOMES[i];
  return NC.HOMES[0];
};
// idx 是房價指數（1 代表基準），owned 記錄自有房產的買入價
NC.initHome = function (s) {
  if (s.home) return;
  s.home = { cur: 'old', owned: {}, furn: [], idx: 1, event: null, debtDays: 0 };
};
NC.hasFurn = function (id) {
  var s = NC.state;
  return !!(s && s.home && s.home.furn.indexOf(id) >= 0);
};
NC.homeValue = function (hm) { return Math.round(hm.price * NC.state.home.idx); };

// 家的地點 id 固定是 rental，這裡把名稱與說明換成目前居住的房型
NC.syncHomeName = function () {
  var s = NC.state, found;
  if (!s) return;
  NC.initHome(s);
  found = NC.findPlace('rental');
  if (found) {
    var hm = NC.homeById(s.home.cur);
    found.place.name = hm.name;
    found.place.desc = hm.desc;
  }
};
NC.preRender = NC.preRender || [];
NC.preRender.push(NC.syncHomeName);

NC.dayHooks.push(function (s) {
  NC.initHome(s);
  var h = s.home, hm = NC.homeById(h.cur), lines = [], fx = 0;
  if (NC.sectorEffects) fx = NC.sectorEffects(s).estate || 0;
  h.idx = NC.clamp(h.idx * (1 + fx / 300 + (Math.random() * 0.01 - 0.005)), 0.4, 3);
  if (h.event) {
    NC.change('health', -4);
    NC.change('mood', -5);
    lines.push('昨天家裡的狀況沒有處理好（' + NC.HOME_EVENTS[h.event.i].text + '），住得很不舒服。');
    h.event = null;
  }
  if (h.owned[hm.id] === undefined) {
    NC.change('cash', -hm.rent);
    lines.push('房租 ¥' + NC.fmt(hm.rent) + ' 已扣款。');
    h.debtDays = s.player.cash < 0 ? h.debtDays + 1 : 0;
    if (h.debtDays >= 5 && h.cur !== 'old') {
      h.cur = 'old';
      h.debtDays = 0;
      hm = NC.homeById('old');
      NC.change('reputation', -4);
      NC.change('mood', -8);
      lines.push('你連續欠租，被房東趕了出來，只能搬回舊巷老出租屋。');
    }
  }
  NC.change('mood', hm.mood + (NC.hasFurn('audio') ? 1 : 0) + (NC.hasFurn('tank') ? 2 : 0));
  if (NC.hasFurn('chair')) NC.change('energy', 10);
  if (Math.random() < hm.issue) {
    h.event = { i: Math.floor(Math.random() * NC.HOME_EVENTS.length) };
    lines.push('家裡出狀況了：' + NC.HOME_EVENTS[h.event.i].text);
  }
  return lines;
});
