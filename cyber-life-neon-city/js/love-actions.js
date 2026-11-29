window.NC = window.NC || {};
NC.actions = NC.actions || {};

// TA 此刻就在你所在的地點才回傳 TA
NC.taHere = function () {
  var s = NC.state, t;
  NC.initLove(s);
  t = s.love.ta;
  return (t && NC.taSpot(s) === s.location) ? t : null;
};

// 和 TA 閒聊時有機會聽到內幕，可信度七成；會寫進手機的爆料，隔天兌現
NC.leakTip = function (t) {
  var s = NC.state, k, pool;
  if (!NC.initPhone || !NC.STOCKS) return;
  NC.initPhone(s);
  pool = NC.STOCKS.filter(function (x) { return x.id !== 'MYCO'; });
  k = NC.pick(pool);
  s.phone.tip = { id: k.id, real: Math.random() < 0.7, day: s.day };
  NC.addLog(t.name + '壓低聲音說：聽說' + k.name + '要有大動作（可信度約七成），要不要買進，自己判斷。');
};

NC.actions.loveMeet = function () {
  var s = NC.state, L, pr, name, chance, score = 50;
  NC.initLove(s); L = s.love;
  if (L.ta || NC.MEET_SPOTS.indexOf(s.location) < 0) return;
  if (s.day < L.cool) { NC.addLog('你還沒從上一段感情緩過來，過幾天再說吧。'); return; }
  if (L.meetDay === s.day) { NC.addLog('今天已經留意過身邊的人了。'); return; }
  if (s.player.energy < 5) { NC.addLog('體力不足，先休息一下。'); return; }
  L.meetDay = s.day;
  if (NC.initStyle && NC.imageScore) { NC.initStyle(s); score = NC.imageScore(s); }
  chance = NC.clamp(0.3 + (score - 50) / 200 + (s.player.mood - 50) / 400, 0.15, 0.7);
  NC.change('energy', -3);
  if (Math.random() < chance) {
    pr = NC.pick(NC.PERSONAS);
    name = NC.pick(NC.TA_NAMES);
    L.ta = { pid: pr.id, name: name, aff: 15, stage: 'friend', since: s.day, lastSeen: s.day, chatDay: 0, chatN: 0, dateDay: 0, giftDay: 0, textDay: 0, confessDay: 0, bday: 1 + Math.floor(Math.random() * 119), bdayDay: 0, engaged: false };
    NC.change('mood', 5);
    NC.addLog('你在' + NC.findPlace(s.location).place.name + '認識了' + name + '，' + pr.name + '，你們互換了聯絡方式。');
  } else {
    NC.change('mood', 1);
    NC.addLog('你在這裡坐了一小時，沒有遇到特別的人。');
  }
  NC.advanceHours(1);
};

NC.actions.loveText = function () {
  var s = NC.state, t;
  NC.initLove(s); t = s.love.ta;
  if (!t || t.textDay === s.day) return;
  t.textDay = s.day; t.lastSeen = s.day;
  NC.affGain(t, 2); NC.change('mood', 1);
  NC.addLog('你給' + t.name + '傳了訊息，對方很快回覆了（好感 +2）。');
};

NC.actions.loveChat = function () {
  var s = NC.state, t = NC.taHere(), pr, g;
  if (!t) return;
  if (t.chatDay !== s.day) { t.chatDay = s.day; t.chatN = 0; }
  if (t.chatN >= 2) { NC.addLog('今天已經聊了很久，' + t.name + '笑著說明天再聊。'); return; }
  if (s.player.energy < 3) { NC.addLog('體力不足，先休息一下。'); return; }
  pr = NC.persona(t.pid);
  t.chatN += 1;
  g = 3 + (s.player.mood >= 60 ? 1 : 0) + ((s.hobby && s.hobby.tags && s.hobby.tags.length) ? 1 : 0);
  NC.affGain(t, g);
  t.lastSeen = s.day;
  NC.change('mood', 3); NC.change('energy', -2);
  NC.addLog(t.name + '：「' + pr.line + '」你們聊了一小時（好感 +' + g + '）。');
  if (t.stage !== 'friend' && Math.random() < 0.2) NC.leakTip(t);
  NC.advanceHours(1);
};

NC.actions.loveConfess = function () {
  var s = NC.state, t = NC.taHere(), chance, score = 50;
  if (!t || t.stage !== 'friend' || t.aff < 40) return;
  if (t.confessDay === s.day) { NC.addLog('今天已經表白過了，先給對方一點時間。'); return; }
  t.confessDay = s.day; t.lastSeen = s.day;
  if (NC.initStyle && NC.imageScore) { NC.initStyle(s); score = NC.imageScore(s); }
  chance = NC.clamp(0.4 + (t.aff - 40) / 100 + (score - 50) / 300, 0.3, 0.92);
  if (Math.random() < chance) {
    t.stage = 'dating';
    NC.affGain(t, 10); NC.change('mood', 15); NC.change('reputation', 1);
    NC.addLog('你的告白成功了！' + t.name + '紅著臉點了點頭，你們在一起了。');
  } else {
    NC.affGain(t, -5); NC.change('mood', -6);
    NC.addLog(t.name + '低下頭說還需要一點時間，告白沒有成功（成功率約 ' + Math.round(chance * 100) + '%）。');
  }
  NC.advanceHours(1);
};

NC.actions.loveDate = function () {
  var s = NC.state, t, sp, pr, g, outfit, msg;
  NC.initLove(s); t = s.love.ta; sp = NC.SPOTS[s.location];
  if (!t || !sp || t.aff < 25) return;
  if (t.dateDay === s.day) { NC.addLog('今天已經約會過了。'); return; }
  if (s.hour < 18 || s.hour > 20) { NC.addLog('約會要在傍晚 18:00 到 20:00 之間出發。'); return; }
  if (!NC.isOpen(NC.findPlace(s.location).place, s.hour)) { NC.addLog('這裡現在沒有營業。'); return; }
  if (s.player.cash < sp.cost) { NC.addLog('約會要 ¥' + NC.fmt(sp.cost) + '，現金不足。'); return; }
  if (s.player.energy < 8) { NC.addLog('體力不足，先休息一下。'); return; }
  pr = NC.persona(t.pid);
  t.dateDay = s.day; t.lastSeen = s.day;
  NC.change('cash', -sp.cost); NC.change('energy', -8);
  if (pr.id === 'busy' && Math.random() < 0.15) {
    NC.affGain(t, -2); NC.change('mood', -4);
    NC.addLog(t.name + '臨時被工作拖住，約會爽約了，你在原地等了一小時（好感 -2）。');
    NC.advanceHours(1);
    return;
  }
  g = 6 + (pr.likes === sp.kind ? 4 : 0) + (sp.cost >= 400 ? 2 : 0);
  outfit = NC.wearing ? NC.wearing().id : '';
  if (outfit === 'date' || outfit === 'couture') g += 3;
  msg = '你和' + t.name + '在' + NC.findPlace(s.location).place.name + '度過了美好的夜晚';
  if (s.location === 'beach' && s.weather === 'meteor') { g += 6; msg += '，流星雨劃過夜空，你們一起許了願'; }
  else if (s.location === 'beach' && s.weather === 'rain') { g += 2; msg += '，突然下雨，你們擠進同一把傘裡'; }
  NC.affGain(t, g);
  NC.change('mood', 8);
  NC.addLog(msg + '（好感 +' + g + (sp.cost ? '，花費 ¥' + NC.fmt(sp.cost) : '') + '）。');
  if (s.ent && s.ent.stage >= 2 && !s.ent.scandal && Math.random() < 0.15) {
    s.ent.scandal = { i: 0, days: 0 };
    NC.addLog('糟糕，有狗仔拍到了你們的約會照片，熱搜爆了！快去處理。');
  }
  NC.advanceHours(3);
};

NC.actions.loveGift = function (d) {
  var s = NC.state, t, g = NC.GIFTS[d.k], pr, gain, isB, txt;
  NC.initLove(s); t = s.love.ta;
  if (!t || !g || s.location !== 'mall') return;
  if (t.giftDay === s.day) { NC.addLog('今天已經送過禮物了。'); return; }
  if (s.player.cash < g.cost) { NC.addLog('現金不足，' + g.name + '要 ¥' + NC.fmt(g.cost) + '。'); return; }
  pr = NC.persona(t.pid);
  isB = t.bdayDay === s.day;
  gain = g.aff + (pr.like === d.k ? 4 : 0);
  if (pr.bad === d.k) gain = -4;
  else if (isB) gain *= 2;
  NC.change('cash', -g.cost);
  t.giftDay = s.day; t.lastSeen = s.day;
  NC.affGain(t, gain);
  if (pr.bad === d.k) txt = t.name + '收到' + g.name + '，勉強笑了笑：「……謝謝。」看得出這不是 TA 喜歡的（好感 -4）。';
  else if (pr.like === d.k) txt = t.name + '一眼就喜歡上了這份' + g.name + (isB ? '，生日驚喜讓 TA 眼眶都紅了' : '') + '（好感 +' + gain + '）。';
  else txt = t.name + '收下了' + g.name + (isB ? '，生日收到禮物心情很好' : '') + '（好感 +' + gain + '）。';
  NC.addLog('你請店員把' + g.name + '送到 TA 手上，花費 ¥' + NC.fmt(g.cost) + '。' + txt);
  NC.advanceHours(1);
};

NC.actions.loveMoveIn = function () {
  var s = NC.state, t;
  NC.initLove(s); t = s.love.ta;
  if (!t || t.stage !== 'dating' || t.aff < 70 || s.location !== 'rental') return;
  t.stage = 'living'; t.lastSeen = s.day;
  NC.affGain(t, 5); NC.change('mood', 10);
  NC.addLog(t.name + '帶著行李搬了進來，從今天起你們同居了：TA 會分擔 40% 的房租，傍晚也會在家等你。');
  NC.advanceHours(1);
};

NC.actions.loveProposal = function () {
  var s = NC.state, t, chance;
  NC.initLove(s); t = s.love.ta;
  if (!t || t.stage !== 'living' || t.aff < 85 || t.engaged || s.location !== 'rental') return;
  if (s.player.cash < 5000) { NC.addLog('買戒指要 ¥5,000，現金不足。'); return; }
  NC.change('cash', -5000);
  t.lastSeen = s.day;
  chance = NC.clamp(0.5 + (t.aff - 85) / 30, 0.5, 0.95);
  if (Math.random() < chance) {
    t.engaged = true;
    NC.change('mood', 20); NC.affGain(t, 5);
    NC.addLog(t.name + '含著淚說「好」，你們訂婚了！接下來可以去海邊沙灘或海景別墅區籌辦婚禮。');
  } else {
    NC.affGain(t, -10); NC.change('mood', -12);
    NC.change('cash', 3500);
    NC.addLog(t.name + '說還沒準備好，求婚沒有成功（成功率約 ' + Math.round(chance * 100) + '%）。戒指退回，退款 ¥3,500，好感 -10。');
  }
  NC.advanceHours(1);
};

NC.actions.loveWedding = function (d) {
  var s = NC.state, t, w = NC.WEDDINGS[d.k], r, msg;
  NC.initLove(s); t = s.love.ta;
  if (!w || !t || !t.engaged || t.stage === 'married' || s.location !== d.k) return;
  if (s.hour > 15) { NC.addLog('婚禮需要 6 小時，請在 15:00 前開始。'); return; }
  if (s.player.cash < w.cost) { NC.addLog('籌辦' + w.name + '需要 ¥' + NC.fmt(w.cost) + '，現金不足。'); return; }
  NC.change('cash', -w.cost);
  t.lastSeen = s.day;
  r = Math.random();
  if (r < 0.12 && t.aff < 90) {
    t.engaged = false;
    NC.affGain(t, -20); NC.change('mood', -20); NC.change('reputation', -3);
    NC.addLog('婚禮當天' + t.name + '臨時慌了，在儀式前逃走了……你站在紅毯上，賓客一片譁然（婚禮花費 ¥' + NC.fmt(w.cost) + ' 打了水漂）。');
    NC.advanceHours(3);
    return;
  }
  t.stage = 'married'; t.engaged = false;
  NC.affGain(t, 8); NC.change('mood', 25); NC.change('reputation', 4);
  msg = w.name + '完成！你和' + t.name + '正式結為夫妻。';
  if (r < 0.12) msg += t.name + '儀式前一度緊張想逃，你追出去把 TA 勸了回來。';
  else if (r < 0.3) { NC.change('reputation', -2); NC.change('mood', -5); msg += '仇家混進賓客裡搗亂，場面一度尷尬，好在儀式順利完成。'; }
  else if (r < 0.5) { NC.change('cash', 2000); NC.change('mood', 5); msg += '好友們聯手送上驚喜，還包了 ¥2,000 紅包。'; }
  else msg += '一切順利，賓客們都說這是今年最浪漫的婚禮。';
  NC.addLog(msg);
  NC.advanceHours(6);
};

NC.actions.loveBreak = function () {
  var s = NC.state, t;
  NC.initLove(s); t = s.love.ta;
  if (!t) return;
  if (!confirm('確定要和' + t.name + '結束這段關係嗎？')) return;
  s.love.ta = null;
  s.love.cool = s.day + 3;
  NC.change('mood', -10);
  NC.addLog('你和' + t.name + '結束了這段關係，家裡一下子空了不少。');
};
