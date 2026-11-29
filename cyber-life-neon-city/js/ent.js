window.NC = window.NC || {};
NC.ENT_STAGES = ['素人', '練習生', '出道藝人', '人氣藝人', '頂流巨星'];
NC.SKILLS = { vocal: '聲樂', dance: '舞蹈', act: '表演' };
NC.AUDITION = ['海選', '初賽', '公演', '決賽'];
// 黑料危機：good 為 true 的是妥善處理，其餘選項會掉粉
NC.SCANDALS = [
  { name: '被拍到約會緋聞', opts: [
    { label: '否認', good: false, note: '謊話很快被戳穿，人氣暴跌。' },
    { label: '官宣', good: true, note: '你大方承認，路人緣意外變好。' },
    { label: '冷處理', good: true, note: '你沒有回應，風波慢慢平息。' } ] },
  { name: '買熱搜被扒', opts: [
    { label: '坦承自嘲', good: true, note: '你坦承並自嘲，網友反而買單。' },
    { label: '死鴨子嘴硬', good: false, note: '你抵死不認，路人緣變差。' },
    { label: '刪帖裝死', good: false, note: '刪帖被截圖，越描越黑。' } ] },
  { name: '作品被指抄襲', opts: [
    { label: '道歉賠償', good: true, note: '你誠懇道歉並賠償，事件平息。' },
    { label: '抵死不認', good: false, note: '實錘出現後徹底塌房。' },
    { label: '請律師發聲明', good: false, note: '聲明太強硬，輿論更不買帳。' } ] },
  { name: '被對家潑髒水', opts: [
    { label: '找證據反擊', good: true, note: '你拿出證據，反將對家一軍。' },
    { label: '保持沉默', good: false, note: '沉默被當成默認。' },
    { label: '發長文怒懟', good: false, note: '長文被斷章取義，風波擴大了。' } ] }
];
// 通告：stage 是最低藝人階段，skill 是影響報酬的技能
NC.GIGS = [
  { id: 'mag', name: '雜誌拍攝', pay: 500, fans: 15, stage: 1, skill: 'act', energy: 20, hours: 3 },
  { id: 'rec', name: '錄歌', pay: 900, fans: 40, stage: 2, skill: 'vocal', energy: 25, hours: 3 },
  { id: 'show', name: '綜藝錄製', pay: 1200, fans: 60, stage: 2, skill: 'act', energy: 30, hours: 4 },
  { id: 'ad', name: '品牌代言', pay: 4000, fans: 30, stage: 3, skill: 'act', energy: 20, hours: 3 }
];
NC.CONCERTS = [
  { name: 'Livehouse', fans: 300, cost: 2000, seats: 400, price: 60 },
  { name: '霓虹體育館', fans: 3000, cost: 20000, seats: 8000, price: 90 },
  { name: '全息巨蛋', fans: 20000, cost: 120000, seats: 40000, price: 150 }
];

NC.initEnt = function (s) {
  if (s.ent) return;
  s.ent = { stage: 0, fans: 0, vocal: 0, dance: 0, act: 0, audit: -1, tried: 0, lastGig: 0, concertDay: 0, concerts: 0, scandal: null };
};
NC.skillAvg = function (e) { return (e.vocal + e.dance + e.act) / 3; };
// 出道後的階段由粉絲數決定，掉粉會掉階
NC.entStage = function (e) {
  if (e.stage >= 2) e.stage = e.fans >= 15000 ? 4 : (e.fans >= 2000 ? 3 : 2);
};

NC.dayHooks.push(function (s) {
  NC.initEnt(s);
  var e = s.ent, lines = [], fx;
  if (e.stage === 0 && e.audit < 0 && !s.flags.scout && s.player.reputation >= 40 && Math.random() < 0.04) {
    s.flags.scout = true;
    lines.push('街上有星探記下了你，去星曜傳媒大樓看看吧。');
  }
  if (e.stage < 2) return lines;
  fx = NC.sectorEffects ? (NC.sectorEffects(s).ent || 0) : 0;
  if (fx) {
    e.fans = Math.max(0, Math.round(e.fans * (1 + fx / 200)));
    lines.push('娛樂圈新聞影響人氣：粉絲 ' + (fx > 0 ? '+' : '') + (fx / 2).toFixed(1) + '%。');
  }
  if (s.day - e.lastGig > 3) e.fans = Math.round(e.fans * 0.98);
  if (e.scandal) {
    e.scandal.days += 1;
    if (e.scandal.days >= 2) {
      e.fans = Math.round(e.fans * 0.75);
      NC.change('reputation', -6);
      NC.change('mood', -10);
      lines.push('「' + NC.SCANDALS[e.scandal.i].name + '」你遲遲沒有回應，被當成默認，粉絲大量流失。');
      e.scandal = null;
    }
  } else if (e.fans > 200 && Math.random() < 0.03) {
    e.scandal = { i: Math.floor(Math.random() * NC.SCANDALS.length), days: 0 };
    lines.push('熱搜爆了：' + NC.SCANDALS[e.scandal.i].name + '！快去處理。');
  }
  NC.entStage(e);
  return lines;
});
