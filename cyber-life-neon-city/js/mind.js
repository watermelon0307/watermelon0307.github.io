window.NC = window.NC || {};
// at 是可以進行的地點 id；stress 為負代表減壓；energy 是體力變化
NC.RELIEF = {
  meditate: { name: '冥想', at: ['rental', 'beach'], cost: 0, hours: 1, energy: -2, stress: -8, mood: 2, msg: '你靜靜冥想了一小時，呼吸慢了下來。' },
  stroll: { name: '海邊散步', at: ['beach'], cost: 0, hours: 2, energy: -4, stress: -10, mood: 3, health: 1, msg: '你沿著海岸線散步，海風把煩惱吹散了一些。' },
  talk: { name: '和好友傾訴', at: ['noodle', 'cafe'], cost: 60, hours: 1, energy: -1, stress: -9, mood: 4, msg: '你和朋友聊了很久，把心裡的事都倒了出來。' },
  treat: { name: '吃喜歡的食物', at: ['noodle', 'cafe'], cost: 80, hours: 1, energy: 8, stress: -5, mood: 3, msg: '你吃了一頓喜歡的東西，心情好了不少。' }
};
// chronic 是慢性病回診後可以撐幾天
NC.CLINICS = {
  public: { at: 'hospital', name: '市立醫院普通門診', fee: 120, hours: 3, health: 8, chronic: 7, desc: '要排隊三小時，價格最便宜' },
  vip: { at: 'hospital', name: '高端私立特需門診', fee: 1500, hours: 1, health: 20, chronic: 14, desc: '不用排隊，治療與調養最完整' },
  local: { at: 'clinic', name: '社區診所門診', fee: 250, hours: 1, health: 12, chronic: 7, desc: '掛號快，價格適中' }
};
NC.MED_LIMIT = -5000;

// stress 壓力、high 連續高壓天數、ins/anx/dep 失眠焦慮抑鬱、dt 抑鬱期間的諮商次數、ill 感冒、chronic 慢性病、until 回診期限、ot 最近加班日、skip 曠工日
NC.initMind = function (s) {
  if (!s.mind) s.mind = { stress: 20, high: 0, ins: false, anx: false, dep: false, dt: 0, ill: null, chronic: false, until: 0, ot: 0, skip: 0, did: {}, therapy: 0 };
};

NC.mindTags = function (m) {
  var t = [];
  if (m.ins) t.push('失眠');
  if (m.anx) t.push('焦慮');
  if (m.dep) t.push('抑鬱');
  if (m.ill) t.push('感冒');
  if (m.chronic) t.push('慢性病');
  return t;
};

NC.stressChip = function () {
  var s = NC.state, m, tags;
  if (!s) return '';
  NC.initMind(s);
  m = s.mind;
  tags = NC.mindTags(m);
  return `<span class='stat'>壓力 <b>${Math.round(m.stress)}</b>${tags.length ? ' · ' + tags.join('／') : ''}</span>`;
};

// 醫藥費：現金不足可以先記入欠款（現金變負數），額度用完就付不起
NC.charge = function (fee, what) {
  var s = NC.state;
  if (s.player.cash - fee < NC.MED_LIMIT) { NC.addLog('付不起' + what + '，欠款額度也用完了。'); return false; }
  if (s.player.cash < fee) NC.addLog('現金不足，' + what + ' ¥' + NC.fmt(fee) + ' 先記入欠款，每天會有利息。');
  NC.change('cash', -fee);
  return true;
};

NC.dayHooks.push(function (s) {
  var m, p = s.player, lines = [], d, pets = 0, g, chance;
  NC.initMind(s);
  m = s.mind;
  if (p.cash < 0) {
    p.cash -= Math.max(1, Math.round(-p.cash * 0.01));
    if (s.day % 3 === 0) lines.push('欠款還在滾利息，目前現金 ¥' + NC.fmt(p.cash) + '。');
  }
  d = -3;
  if (p.mood >= 60) d -= 2;
  if (m.ot === s.day - 1) d += 12;
  if (p.cash < 0) d += 5;
  if (p.cash < -3000) d += 3;
  if (p.mood < 40) d += 3;
  if (p.health < 40) d += 2;
  if (p.reputation < 20) d += 2;
  if (m.ill) d += 2;
  if (s.biz && s.biz.loss >= 2) d += 4;
  if (s.ent && s.ent.scandal) d += 3;
  if (s.pets && s.pets.list) s.pets.list.forEach(function (x) { if (!x.lost && !x.sick && x.bond >= 30) pets += 1; });
  d -= Math.min(3, pets);
  m.stress = NC.clamp(m.stress + d, 0, 100);
  if (m.stress >= 60) NC.change('mood', -2);
  m.high = m.stress >= 70 ? m.high + 1 : 0;
  if (m.stress >= 50 && Math.random() < 0.45) {
    m.ins = true;
    p.energy = NC.clamp(p.energy - 25, 0, 100);
    lines.push('壓力太大，你昨晚失眠了，起床時精神很差。');
  } else m.ins = false;
  if (!m.anx && m.stress >= 70) { m.anx = true; lines.push('你開始焦慮，心跳加速、坐立不安，上班容易出錯。'); }
  else if (m.anx && m.stress < 50) { m.anx = false; lines.push('焦慮感慢慢退了。'); }
  if (!m.dep && m.high >= 4) {
    m.dep = true; m.dt = 0;
    lines.push('長期高壓讓你陷入抑鬱：不想出門、不想社交。心理諮商所、冥想和好友傾訴都能幫上忙。');
  } else if (m.dep && m.stress <= 40) {
    m.dep = false;
    lines.push('你的情緒慢慢好轉，重新有了出門的力氣。');
  }
  if (m.dep) {
    NC.change('mood', -2);
    if (Math.random() < 0.3) {
      g = 200 + Math.round(Math.random() * 600);
      NC.change('cash', -g);
      lines.push('深夜情緒低落，你衝動網購花掉了 ¥' + g + '。');
    }
  }
  if (m.ill) {
    m.ill.days += 1;
    NC.change('health', -2); NC.change('mood', -1);
    p.energy = NC.clamp(p.energy - 10, 0, 100);
    if (m.ill.days >= 6) { m.ill = null; lines.push('感冒拖了好幾天，總算自己好了，人也瘦了一圈。'); }
    else lines.push('你還在感冒，頭昏昏的，看醫生會好得快。');
  } else {
    chance = 0.02 + (p.health < 50 ? 0.06 : 0) + (p.health < 30 ? 0.1 : 0) + (m.stress >= 70 ? 0.03 : 0) + (s.weather === 'haze' ? 0.03 : 0);
    if (Math.random() < chance) { m.ill = { days: 0 }; lines.push('你感冒了，記得看醫生或好好休息。'); }
  }
  if (!m.chronic && p.health < 30 && Math.random() < 0.08) {
    m.chronic = true; m.until = s.day + 3;
    lines.push('長期透支讓身體亮起紅燈：你出現了慢性病症狀，需要定期回診（市立醫院或社區診所）。');
  }
  if (m.chronic && s.day > m.until) {
    NC.change('health', -2);
    lines.push('慢性病沒有按時回診，今天身體很不舒服（健康 -2）。');
  }
  if (!m.ill && !m.chronic && m.stress < 50) NC.change('health', 1);
  return lines;
});
