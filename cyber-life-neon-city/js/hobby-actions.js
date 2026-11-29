window.NC = window.NC || {};
NC.actions = NC.actions || {};

NC.actions.hobbyBuy = function (d) {
  var s = NC.state, h = NC.hobbyById(d.k);
  NC.initHobby(s);
  if (!h || !h.gear || s.location !== 'mall' || s.hobby.gear[h.id]) return;
  if (s.player.cash < h.gear.cost) { NC.addLog('現金不足，' + h.gear.name + '要 ¥' + NC.fmt(h.gear.cost) + '。'); return; }
  NC.change('cash', -h.gear.cost);
  NC.change('mood', 2);
  s.hobby.gear[h.id] = true;
  NC.addLog('買下了' + h.gear.name + '（¥' + NC.fmt(h.gear.cost) + '），可以開始練' + h.name + '了。');
  NC.advanceHours(1);
};

NC.actions.hobby = function (d) {
  var s = NC.state, p = s.player, h = NC.hobbyById(d.k), lv, g, r, msg = '', hours = 2, energy = 12, xp = 8;
  NC.initHobby(s);
  if (!h || h.at.indexOf(s.location) < 0) return;
  if (h.gear && !s.hobby.gear[h.id]) { NC.addLog('練' + h.name + '需要' + h.gear.name + '，到星耀百貨購買。'); return; }
  if (s.hobby.last[h.id] === s.day) { NC.addLog('今天已經練過' + h.name + '了。'); return; }
  if (p.energy < 12) { NC.addLog('體力不足，先休息一下。'); return; }
  lv = NC.hobbyLv(h.id);
  if (h.id === 'photo') {
    msg = '你在' + NC.findPlace(s.location).place.name + '拍了一下午照片。';
    NC.change('mood', 3);
    if (lv >= 2 && Math.random() < 0.4) {
      g = 150 + lv * 80;
      NC.change('cash', g);
      msg += '作品被雜誌採用，稿費 ¥' + g + '。';
    }
    if (lv >= 3 && NC.initEnt) {
      NC.initEnt(s);
      if (s.ent.stage === 0 && !s.flags.scout && Math.random() < 0.1) {
        s.flags.scout = true;
        msg += '一位星探注意到你的鏡頭感，留下了名片，去星曜傳媒大樓看看吧。';
      }
    }
  } else if (h.id === 'guitar') {
    if (s.location === 'plaza') {
      g = 30 + lv * 30 + Math.round(Math.random() * 40);
      NC.change('cash', g);
      xp = 10;
      msg = '你在中央廣場彈唱，收到打賞 ¥' + g + '。';
      if (NC.initEnt) { NC.initEnt(s); s.ent.fans += 1 + lv; }
    } else {
      msg = '你在家練了兩小時吉他。';
    }
    NC.change('mood', 2);
  } else if (h.id === 'paint') {
    if (lv >= 1) {
      g = 100 + lv * 120 + Math.round(Math.random() * 80);
      NC.change('cash', g);
      msg = '你接了一單商稿（海報與 logo），報酬 ¥' + g + '。';
    } else {
      msg = '你練習了兩小時素描，離接商稿還差一點。';
    }
    NC.change('mood', 1);
  } else if (h.id === 'surf') {
    energy = 20;
    NC.change('health', 3);
    NC.change('mood', 3);
    msg = '你在海上衝浪，浪頭打得你神清氣爽。';
    if (Math.random() < 0.25) { NC.change('mood', 3); msg += '遇到幾位同好，約好下次再一起衝。'; }
    if (Math.random() < 0.08) { NC.change('health', -3); msg += '一個浪打翻了你，膝蓋擦傷了。'; }
  } else if (h.id === 'cook') {
    if (p.cash < 40) { NC.addLog('食材要 ¥40，現金不足。'); return; }
    NC.change('cash', -40);
    energy = 8;
    if (Math.random() < 0.5 - lv * 0.1) {
      NC.change('mood', -3);
      NC.change('health', -1);
      xp = 5;
      msg = '黑暗料理誕生了……你硬著頭皮吃了幾口。';
    } else {
      NC.change('mood', 4);
      NC.change('health', 1);
      NC.change('energy', 6);
      s.hobby.dishes += 1;
      msg = '你做出了一桌好菜，吃得心滿意足。';
    }
  } else if (h.id === 'read') {
    NC.initWork(s);
    s.work.skill = NC.clamp(s.work.skill + 1.5, 0, 100);
    NC.change('mood', -1);
    energy = 6;
    msg = '你讀了兩小時哲學與心理學，技能提升到 ' + Math.round(s.work.skill) + '。';
  } else if (h.id === 'fish') {
    r = Math.random();
    energy = 8;
    hours = 3;
    s.hobby.fish += 1;
    if (r < 0.05 + lv * 0.03) {
      NC.change('cash', 600);
      NC.change('mood', 6);
      msg = '釣到一條稀有的霓虹魚，賣了 ¥600。';
    } else if (r < 0.65) {
      g = 25 + lv * 10 + Math.round(Math.random() * 20);
      NC.change('cash', g);
      NC.change('mood', 2);
      msg = '釣到幾條魚，賣給大排檔得 ¥' + g + '。';
    } else {
      NC.change('mood', 1);
      msg = '一整個下午沒有魚上鉤，倒是看了很久的海。';
    }
  } else if (h.id === 'run') {
    energy = 15;
    hours = 1;
    NC.change('health', 3);
    NC.change('mood', 2);
    msg = '你沿著海岸線慢跑，出了一身汗。';
  }
  NC.change('energy', -energy);
  s.hobby.last[h.id] = s.day;
  NC.addLog(msg);
  NC.hobbyGain(h.id, xp);
  NC.advanceHours(hours);
};
