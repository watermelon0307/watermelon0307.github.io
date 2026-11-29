window.NC = window.NC || {};
NC.TA_NAMES = ['沈夜', '林霓', '周燃', '白露', '陸星河', '許安', '夏棠', '江潮'];
// work 是白天上班的地點、eve 是傍晚常去的地點；likes 是偏好的約會類型；like 與 bad 是喜歡與討厭的禮物
NC.PERSONAS = [
  { id: 'gentle', name: '溫柔體貼型', work: 'tower', eve: 'cafe', likes: 'quiet', like: 'flower', bad: 'box', line: '你還好嗎？今天有沒有好好吃飯？' },
  { id: 'tsun', name: '傲嬌嘴硬型', work: 'media', eve: 'noodle', likes: 'food', like: 'box', bad: 'flower', line: '才、才不是特地來找你的，只是剛好路過。' },
  { id: 'busy', name: '工作狂型', work: 'lancore', eve: 'cafe', likes: 'quiet', like: 'jewel', bad: 'flower', line: '抱歉，剛開完會。我們說到哪了？' },
  { id: 'artist', name: '自由藝術家型', work: 'plaza', eve: 'beach', likes: 'sea', like: 'flower', bad: 'jewel', line: '你看，今天的雲像不像一隻貓？' },
  { id: 'mystery', name: '神秘冷酷型', work: 'expo', eve: 'pier', likes: 'sea', like: 'box', bad: 'flower', line: '……你來了。別問我今天去了哪裡。' }
];
NC.STAGE_NAMES = { friend: '朋友', dating: '戀人', living: '同居', married: '已婚' };
NC.MEET_SPOTS = ['cafe', 'beach', 'plaza', 'noodle', 'bar'];
// kind 對應人設的 likes，cost 是一次約會的花費
NC.SPOTS = {
  cafe: { cost: 150, kind: 'quiet' },
  noodle: { cost: 100, kind: 'food' },
  beach: { cost: 0, kind: 'sea' },
  pier: { cost: 120, kind: 'sea' },
  mall: { cost: 500, kind: 'food' },
  arena: { cost: 400, kind: 'show' },
  bar: { cost: 200, kind: 'show' },
  villa: { cost: 0, kind: 'quiet' }
};
NC.GIFTS = {
  flower: { name: '鮮花', cost: 150, aff: 4 },
  jewel: { name: '飾品', cost: 600, aff: 8 },
  box: { name: '限量禮盒', cost: 2000, aff: 14 }
};
NC.WEDDINGS = {
  beach: { name: '沙灘婚禮', cost: 10000 },
  villa: { name: '海景別墅婚禮', cost: 30000 }
};

NC.initLove = function (s) { if (!s.love) s.love = { ta: null, meetDay: 0, cool: 0 }; };
NC.persona = function (id) {
  for (var i = 0; i < NC.PERSONAS.length; i++) if (NC.PERSONAS[i].id === id) return NC.PERSONAS[i];
  return NC.PERSONAS[0];
};
NC.affGain = function (t, n) { t.aff = NC.clamp(t.aff + n, 0, 100); };

// TA 的每日行蹤：白天在工作地點、傍晚在常去的地方；同居或已婚後傍晚會在家，其餘時間休息
NC.taSpot = function (s) {
  var t = s.love && s.love.ta, pr, h = s.hour;
  if (!t) return null;
  pr = NC.persona(t.pid);
  if (h >= 9 && h < 18) return pr.work;
  if (h >= 18 && h < 22) return (t.stage === 'living' || t.stage === 'married') ? 'rental' : pr.eve;
  return null;
};
NC.taWhere = function (s) {
  var id = NC.taSpot(s), f;
  if (!id) return '正在休息';
  f = NC.findPlace(id);
  return '現在在' + (f ? f.place.name : id);
};

// 每日結算：生日、冷落、吵架、同居福利、分手、藝人線的狗仔偷拍
NC.dayHooks.push(function (s) {
  var L, t, pr, lines = [], gap, lim, hm;
  NC.initLove(s); L = s.love; t = L.ta;
  if (!t) return lines;
  pr = NC.persona(t.pid);
  if (t.bdayDay && t.bdayDay === s.day - 1 && t.giftDay !== s.day - 1 && t.stage !== 'friend') {
    NC.affGain(t, -8);
    lines.push(t.name + '的生日你什麼都沒表示，TA 嘴上說沒關係，眼神卻暗了下去（好感 -8）。');
  }
  t.bdayDay = 0;
  if (s.day % 120 === t.bday) {
    t.bdayDay = s.day;
    lines.push('今天是' + t.name + '的生日！到星耀百貨挑份合適的禮物，好感加成翻倍。');
  }
  gap = (s.day - 1) - t.lastSeen;
  lim = pr.id === 'busy' ? 5 : 3;
  if (t.stage === 'friend') {
    if (gap >= 7) { NC.affGain(t, -4); lines.push(t.name + '好像快把你忘了，你們已經很久沒有聯絡。'); }
  } else if (t.stage === 'dating') {
    if (gap >= lim) { NC.affGain(t, -3); lines.push(t.name + '抱怨你最近都沒聯絡，語氣有點失落（好感 -3）。'); }
    if (gap >= lim + 3) { NC.affGain(t, -5); NC.change('mood', -4); lines.push('你和' + t.name + '大吵了一架，原因是你的冷落（好感 -5）。'); }
  } else if (gap >= 4) {
    NC.affGain(t, -1);
  }
  if (t.stage !== 'friend' && s.player.mood < 30 && Math.random() < 0.2) {
    NC.affGain(t, -3); NC.change('mood', -3);
    lines.push('你的心情太差，和' + t.name + '起了爭執，兩人都很難受（好感 -3）。');
  }
  if (t.stage === 'living' || t.stage === 'married') {
    NC.change('mood', t.stage === 'married' ? 3 : 2);
    if (NC.homeById && s.home) {
      hm = NC.homeById(s.home.cur);
      if (s.home.owned[hm.id] === undefined) NC.change('cash', Math.round(hm.rent * 0.4));
    }
  }
  if (t.aff <= 0) {
    if (t.stage === 'married') {
      t.aff = 10;
    } else if (t.stage === 'friend') {
      L.ta = null;
      lines.push(t.name + '漸漸淡出了你的生活，再也沒有消息。');
      return lines;
    } else {
      L.ta = null; L.cool = s.day + 3;
      NC.change('mood', -15); NC.change('reputation', -1);
      lines.push(t.name + '提出了分手……你的世界一下子安靜了。');
      return lines;
    }
  }
  if (s.ent && s.ent.stage >= 2 && !s.ent.scandal && t.stage !== 'friend' && Math.random() < 0.03) {
    s.ent.scandal = { i: 0, days: 0 };
    lines.push('狗仔拍到你和' + t.name + '的親密照，熱搜爆了：被拍到約會緋聞！快去處理。');
  }
  return lines;
});
