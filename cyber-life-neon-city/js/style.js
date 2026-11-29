window.NC = window.NC || {};
// img 是形象基礎分（0 到 10）；tags：formal 適合面試與正式場合，stage 適合舞台與通告，cyber 是義體風；flea 代表舊貨市場有半價二手貨
NC.OUTFITS = [
  { id: 'casual', name: '休閒服', cost: 0, img: 4, tags: [], desc: '日常百搭，面試穿會被扣分' },
  { id: 'home', name: '居家服', cost: 0, img: 2, tags: [], desc: '舒服，但出門會顯得隨便' },
  { id: 'commute', name: '通勤套裝', cost: 900, img: 6, tags: ['formal'], flea: true, desc: '面試與上班的標準選擇' },
  { id: 'formal', name: '正式西裝／禮服', cost: 2800, img: 8, tags: ['formal'], desc: '重要場合與面試加分' },
  { id: 'stage', name: '舞台服', cost: 3500, img: 7, tags: ['stage'], flea: true, desc: '通告與演唱會穿上，粉絲更買單' },
  { id: 'cyber', name: '賽博義體風', cost: 3000, img: 7, tags: ['stage', 'cyber'], desc: '霓虹紋路外套，應聘瀾核研究員加分，也適合舞台' },
  { id: 'date', name: '約會禮服', cost: 2200, img: 8, tags: [], flea: true, desc: '約會場合加分（戀愛系統開放後生效）' },
  { id: 'couture', name: '定製高訂', cost: 9000, img: 10, tags: ['formal', 'stage'], desc: '設計師量身訂製，什麼場合都撐得住' }
];
NC.SALON = {
  hair: { name: '做造型', cost: 300, hours: 2, days: 7 },
  makeup: { name: '專業化妝', cost: 120, hours: 1 },
  skin: { name: '護膚療程', cost: 250, hours: 2, skin: 12 }
};

NC.initStyle = function (s) {
  if (!s.style) s.style = { owned: { casual: true, home: true }, wear: 'casual', hair: 0, makeup: false, makeupStreak: 0, skin: 80 };
};
NC.outfit = function (id) {
  for (var i = 0; i < NC.OUTFITS.length; i++) if (NC.OUTFITS[i].id === id) return NC.OUTFITS[i];
  return NC.OUTFITS[0];
};
NC.hasTag = function (o, t) { return o.tags.indexOf(t) >= 0; };
NC.wearing = function () {
  NC.initStyle(NC.state);
  return NC.outfit(NC.state.style.wear);
};
// 形象分 0 到 100：服裝 60、髮型 15、妝容 10、皮膚 15
NC.imageScore = function (s) {
  var st = s.style;
  return Math.round(NC.outfit(st.wear).img * 6 + (st.hair > 0 ? 15 : 0) + (st.makeup ? 10 : 0) + st.skin * 0.15);
};
// 面試加減分（單位是聲望點，每 2 點約等於 1% 錄取率）；麵館服務員不挑服裝
NC.interviewPts = function (jobId) {
  var st, o, pts = 0;
  NC.initStyle(NC.state);
  st = NC.state.style;
  o = NC.outfit(st.wear);
  if (jobId !== 'waiter') pts += NC.hasTag(o, 'formal') ? 16 : -24;
  if (jobId === 'researcher' && NC.hasTag(o, 'cyber')) pts += 10;
  if (st.hair > 0) pts += 4;
  if (st.makeup) pts += 4;
  if (st.skin < 40) pts -= 10;
  return pts;
};

// 每日結算：髮型倒數、妝容重置、皮膚狀態（熬夜、連續濃妝會變差）
NC.dayHooks.push(function (s) {
  var st, lines = [], d;
  NC.initStyle(s);
  st = s.style;
  st.makeupStreak = st.makeup ? st.makeupStreak + 1 : 0;
  st.makeup = false;
  if (st.hair > 0) {
    st.hair -= 1;
    if (st.hair === 0) lines.push('髮型已經走樣了，該去星耀百貨做造型了。');
  }
  d = 1;
  if (s.player.health >= 70) d += 1;
  if (s.player.health < 40) d -= 3;
  if (st.makeupStreak >= 3) d -= 4;
  st.skin = NC.clamp(st.skin + d, 0, 100);
  if (st.skin < 30) {
    NC.change('mood', -1);
    if (s.day % 3 === 0) lines.push('皮膚狀態很差，連續濃妝與熬夜都有影響，去做個護膚療程吧。');
  }
  return lines;
});
