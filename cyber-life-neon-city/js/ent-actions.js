window.NC = window.NC || {};
NC.actions = NC.actions || {};

// 取得演藝資料；人不在指定地點時回傳 null
NC.entCtx = function (loc) {
  var s = NC.state;
  NC.initEnt(s);
  return s.location === loc ? s.ent : null;
};

NC.actions.entRegister = function () {
  var e = NC.entCtx('media');
  if (!e || e.audit >= 0 || e.stage >= 2) return;
  e.audit = 0;
  NC.addLog('你報名了《霓虹之星》選秀，隨時可以參加海選。');
};

NC.actions.entAudition = function () {
  var s = NC.state, p = s.player, e = NC.entCtx('media'), round, chance;
  if (!e || e.audit < 0 || e.stage >= 2) return;
  if (e.tried === s.day) { NC.addLog('今天已經試過了，明天再來。'); return; }
  if (p.energy < 15) { NC.addLog('體力不足，先休息一下。'); return; }
  e.tried = s.day;
  round = e.audit;
  chance = NC.clamp(0.3 + NC.skillAvg(e) / 150 + (p.mood - 50) / 300 - round * 0.05, 0.1, 0.9);
  NC.change('energy', -15);
  if (Math.random() < chance) {
    e.audit += 1;
    if (e.stage < 1) e.stage = 1;
    if (e.audit >= NC.AUDITION.length) {
      e.stage = 2; e.fans += 300;
      NC.change('reputation', 6); NC.change('mood', 12);
      NC.addLog('頭條：你在《霓虹之星》決賽中勝出，正式出道！粉絲 ' + e.fans + '。');
    } else {
      NC.change('mood', 5);
      NC.addLog('通過了《霓虹之星》' + NC.AUDITION[round] + '，下一關：' + NC.AUDITION[e.audit] + '。');
    }
  } else {
    NC.change('mood', -4);
    NC.addLog('《霓虹之星》' + NC.AUDITION[round] + '沒有通過（通過率約 ' + Math.round(chance * 100) + '%），多練習再來。');
  }
  NC.advanceHours(2);
};

NC.actions.entSign = function (d) {
  var s = NC.state, e = NC.entCtx('media');
  if (!e || e.stage >= 2) return;
  if (d.how === 'scout' && s.flags.scout && e.stage === 0) {
    s.flags.scout = false;
    e.stage = 1; e.audit = 2;
    NC.change('mood', 6);
    NC.addLog('你接受了星探的簽約，成為練習生，直接進入《霓虹之星》公演關卡。');
  } else if (d.how === 'streamer' && e.fans >= 500) {
    e.stage = 2; e.audit = NC.AUDITION.length;
    NC.change('reputation', 3); NC.change('mood', 8);
    NC.addLog('頭條：網紅「你」簽約星曜傳媒，正式出道。');
  }
  NC.entStage(e);
};

NC.actions.entTrain = function (d) {
  var s = NC.state, p = s.player, e = NC.entCtx('media'), k = d.k, fee, gain;
  if (!e || !NC.SKILLS[k]) return;
  fee = e.stage === 0 ? 150 : 0;
  if (p.cash < fee) { NC.addLog('學費不足，需要 ¥' + fee + '。'); return; }
  if (p.energy < 18) { NC.addLog('體力不足，先休息一下。'); return; }
  gain = Math.max(1, Math.round((4 - e[k] / 30) * 10) / 10);
  e[k] = NC.clamp(e[k] + gain, 0, 100);
  NC.change('cash', -fee); NC.change('energy', -18); NC.change('mood', -1);
  NC.addLog('上了三小時' + NC.SKILLS[k] + '課，' + NC.SKILLS[k] + '提升到 ' + Math.round(e[k]) + '。');
  NC.advanceHours(3);
};

NC.actions.entLive = function () {
  var s = NC.state, e = NC.entCtx('rental'), gain;
  if (!e) return;
  if (s.player.energy < 8) { NC.addLog('太累了，先睡一覺吧。'); return; }
  gain = Math.round(3 + e.act / 8 + Math.random() * 6);
  e.fans += gain;
  NC.change('energy', -6); NC.change('mood', 1);
  NC.addLog('直播兩小時，新增粉絲 ' + gain + '，累計 ' + e.fans + '。');
  NC.entStage(e);
  NC.advanceHours(2);
};

NC.actions.entBusk = function () {
  var s = NC.state, e = NC.entCtx('plaza'), tips, gain;
  if (!e) return;
  if (s.player.energy < 10) { NC.addLog('體力不足，先休息一下。'); return; }
  tips = Math.round(20 + NC.skillAvg(e) * 1.2 + Math.random() * 40);
  gain = Math.round(2 + NC.skillAvg(e) / 20 + Math.random() * 4);
  e.fans += gain;
  NC.change('cash', tips); NC.change('energy', -10); NC.change('mood', 1);
  NC.addLog('街頭表演兩小時，收到打賞 ¥' + tips + '，路人粉 +' + gain + '。');
  NC.entStage(e);
  NC.advanceHours(2);
};

NC.actions.entGig = function (d) {
  var s = NC.state, e = NC.entCtx('studio'), g = null, v, pay, gain, i;
  if (!e) return;
  for (i = 0; i < NC.GIGS.length; i++) if (NC.GIGS[i].id === d.id) g = NC.GIGS[i];
  if (!g || e.stage < g.stage) return;
  if (e.lastGig === s.day) { NC.addLog('今天已經趕過通告了。'); return; }
  if (!NC.isOpen(NC.findPlace('studio').place, s.hour)) { NC.addLog('攝影棚現在沒有營業。'); return; }
  if (s.player.energy < g.energy) { NC.addLog('體力不足，先休息一下。'); return; }
  v = e[g.skill];
  pay = Math.round(g.pay * (0.7 + v / 100 * 0.6));
  gain = Math.round(g.fans * (0.8 + v / 100 * 0.5) * (1 + Math.random() * 0.4));
  e.lastGig = s.day;
  e.fans += gain;
  e[g.skill] = NC.clamp(e[g.skill] + 0.5, 0, 100);
  NC.change('cash', pay); NC.change('energy', -g.energy); NC.change('mood', -2);
  NC.addLog(g.name + '完成，報酬 ¥' + NC.fmt(pay) + '，粉絲 +' + gain + '。');
  NC.entStage(e);
  NC.advanceHours(g.hours);
};

NC.actions.entConcert = function (d) {
  var s = NC.state, e = NC.entCtx('arena'), c = NC.CONCERTS[parseInt(d.i, 10)], q, sold, rev, net, full;
  if (!e || !c || e.stage < 2) return;
  if (e.fans < c.fans || s.player.cash < c.cost || e.concertDay === s.day) return;
  if (s.hour > 20) { NC.addLog('演唱會需要 4 小時，請在 20:00 前到場。'); return; }
  if (s.player.energy < 40) { NC.addLog('體力不足 40，開不了演唱會。'); return; }
  q = 0.6 + NC.skillAvg(e) / 100 * 0.8;
  sold = Math.min(c.seats, Math.round(e.fans * 0.35 * q));
  rev = sold * c.price;
  net = rev - c.cost;
  full = sold >= c.seats * 0.9;
  e.concertDay = s.day;
  e.concerts += 1;
  e.fans += Math.round(sold * 0.02);
  NC.change('cash', net); NC.change('energy', -40); NC.change('mood', full ? 12 : 6);
  if (full) NC.change('reputation', 3);
  NC.addLog(c.name + '演唱會售出 ' + NC.fmt(sold) + '/' + NC.fmt(c.seats) + ' 張，票房 ¥' + NC.fmt(rev) + '，淨收入 ¥' + NC.fmt(net) + (full ? '。頭條：票房爆滿！' : '。'));
  NC.entStage(e);
  NC.advanceHours(4);
};

NC.actions.entCrisis = function (d) {
  NC.initEnt(NC.state);
  var e = NC.state.ent, sc = e.scandal, o;
  if (!sc) return;
  o = NC.SCANDALS[sc.i].opts[parseInt(d.o, 10)];
  if (!o) return;
  if (o.good) {
    e.fans = Math.round(e.fans * 0.97);
    NC.change('reputation', 1);
  } else {
    e.fans = Math.round(e.fans * 0.75);
    NC.change('reputation', -6); NC.change('mood', -10);
  }
  NC.addLog(o.note);
  e.scandal = null;
  NC.entStage(e);
};
