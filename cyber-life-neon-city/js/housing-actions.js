window.NC = window.NC || {};
NC.actions = NC.actions || {};

// 搬家與買賣房要在自己家或海景別墅區辦理
NC.atHomeSpot = function () {
  var l = NC.state.location;
  return l === 'rental' || l === 'villa';
};

NC.actions.moveHome = function (d) {
  var s = NC.state, h, hm, fee, need, extra = 0;
  NC.initHome(s); h = s.home; hm = NC.homeById(d.id);
  if (!NC.atHomeSpot() || hm.id === h.cur) return;
  fee = 300 + h.furn.length * 100;
  need = fee + (h.owned[hm.id] !== undefined ? 0 : hm.rent * 3);
  if (s.player.cash < need) {
    NC.addLog('搬進' + hm.name + '需要搬家費 ¥' + NC.fmt(fee) + '，租房還要預留 3 天租金，合計 ¥' + NC.fmt(need) + '。');
    return;
  }
  if (Math.random() < 0.3 && s.player.cash >= need + 400) {
    extra = 400;
    NC.addLog('搬家工人臨時坐地起價，多收了 ¥400。');
  } else if (Math.random() < 0.4) {
    NC.change('mood', 5);
    NC.addLog('舊鄰居跑來送別，你心裡暖暖的。');
  }
  NC.change('cash', -(fee + extra));
  NC.change('energy', -15);
  h.cur = hm.id;
  h.event = null;
  h.debtDays = 0;
  NC.addLog('你搬進了' + hm.name + '，搬家費 ¥' + NC.fmt(fee) + '，傢俱全部帶了過去。');
  NC.syncHomeName();
  NC.advanceHours(3);
};

NC.actions.buyHome = function (d) {
  var s = NC.state, h, hm, cost;
  NC.initHome(s); h = s.home; hm = NC.homeById(d.id);
  if (!NC.atHomeSpot() || !hm.price || h.owned[hm.id] !== undefined) return;
  cost = NC.homeValue(hm);
  if (s.player.cash < cost) { NC.addLog('買下' + hm.name + '需要 ¥' + NC.fmt(cost) + '，現金不足。'); return; }
  NC.change('cash', -cost);
  h.owned[hm.id] = cost;
  if (hm.price >= 400000) {
    NC.change('reputation', 5);
    NC.change('mood', 10);
    NC.addLog('頭條：你買下了' + hm.name + '，成交價 ¥' + NC.fmt(cost) + '，聲望提升。');
  } else {
    NC.change('mood', 5);
    NC.addLog('你買下了' + hm.name + '，成交價 ¥' + NC.fmt(cost) + '，住進去就不用再付租金。');
  }
  NC.advanceHours(1);
};

NC.actions.sellHome = function (d) {
  var s = NC.state, h, hm, value, gain;
  NC.initHome(s); h = s.home; hm = NC.homeById(d.id);
  if (!NC.atHomeSpot() || h.owned[hm.id] === undefined) return;
  if (h.cur === hm.id) { NC.addLog('你還住在' + hm.name + '，請先搬到別的房子再出售。'); return; }
  value = NC.homeValue(hm);
  gain = value - h.owned[hm.id];
  NC.change('cash', value);
  delete h.owned[hm.id];
  NC.addLog('賣掉了' + hm.name + '，到手 ¥' + NC.fmt(value) + '（' + (gain >= 0 ? '賺 ¥' : '虧 ¥') + NC.fmt(Math.abs(gain)) + '）。');
  NC.advanceHours(1);
};

NC.actions.buyFurn = function (d) {
  var s = NC.state, h, f = null, i;
  NC.initHome(s); h = s.home;
  if (s.location !== 'rental') return;
  for (i = 0; i < NC.FURNITURE.length; i++) if (NC.FURNITURE[i].id === d.id) f = NC.FURNITURE[i];
  if (!f || h.furn.indexOf(f.id) >= 0) return;
  if (s.player.cash < f.cost) { NC.addLog('現金不足，' + f.name + '要 ¥' + NC.fmt(f.cost) + '。'); return; }
  NC.change('cash', -f.cost);
  h.furn.push(f.id);
  NC.change('mood', 3);
  NC.addLog('網購了' + f.name + '（¥' + NC.fmt(f.cost) + '），快遞當天就送到了。');
};

NC.actions.homeFix = function (d) {
  var s = NC.state, h, w, ev, chance;
  NC.initHome(s); NC.initWork(s);
  h = s.home; w = s.work;
  if (s.location !== 'rental' || !h.event) return;
  ev = NC.HOME_EVENTS[h.event.i];
  if (d.how === 'pro') {
    if (s.player.cash < ev.fix) { NC.addLog('現金不足，師傅上門要 ¥' + NC.fmt(ev.fix) + '。'); return; }
    NC.change('cash', -ev.fix);
    NC.change('mood', 1);
    h.event = null;
    NC.addLog('你請師傅上門處理好了，花費 ¥' + NC.fmt(ev.fix) + '。');
    NC.advanceHours(1);
  } else if (d.how === 'self') {
    if (s.player.energy < 15) { NC.addLog('體力不足，先休息一下再修。'); return; }
    chance = NC.clamp(0.5 + w.skill / 250, 0.5, 0.9);
    NC.change('energy', -15);
    if (Math.random() < chance) {
      h.event = null;
      NC.change('mood', 2);
      NC.addLog('你自己動手修好了，省下一筆錢。');
    } else {
      NC.change('health', -2);
      NC.change('mood', -4);
      NC.addLog('越修越糟，只好改天再處理或請師傅（自修成功率約 ' + Math.round(chance * 100) + '%）。');
    }
    NC.advanceHours(ev.hours);
  } else if (d.how === 'skip') {
    NC.change('health', -3);
    NC.change('mood', -3);
    h.event = null;
    NC.addLog('你決定先不管，住得有點難受。');
  }
};

// 書桌：看書進修的技能額外 +1.5
var _studyBase = NC.actions.study;
NC.actions.study = function (d) {
  var before;
  NC.initWork(NC.state);
  before = NC.state.work.skill;
  if (_studyBase) _studyBase(d);
  if (NC.hasFurn('desk') && NC.state.work.skill > before) {
    NC.state.work.skill = NC.clamp(NC.state.work.skill + 1.5, 0, 100);
    NC.addLog('書桌讓你學得更專心，技能額外 +1.5。');
  }
};
