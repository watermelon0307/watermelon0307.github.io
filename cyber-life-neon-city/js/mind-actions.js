window.NC = window.NC || {};
NC.actions = NC.actions || {};

// 抑鬱時有機率曠工；焦慮時上班額外失誤；加班會被記下來，隔天累積壓力
var _mWork = NC.actions.work;
NC.actions.work = function (d) {
  var s = NC.state, w, m, day, before, job;
  NC.initMind(s); NC.initWork(s);
  m = s.mind; w = s.work; job = NC.jobById(w.job);
  if (job && s.location === job.place) {
    if (m.skip === s.day) { NC.addLog('你今天狀態太差，已經決定不去上班了。'); return; }
    if (m.dep && w.lastShift !== s.day && Math.random() < 0.3) {
      m.skip = s.day;
      w.perf = NC.clamp(w.perf - 3, 0, 100);
      NC.change('mood', -2);
      NC.addLog('你提不起勁，今天乾脆曠工，業績 -3。抑鬱時別硬撐，去心理諮商所談談。');
      return;
    }
  }
  day = s.day; before = w.lastShift;
  if (_mWork) _mWork(d);
  if (w.lastShift === day && before !== day) {
    if (d.mode === 'overtime') m.ot = day;
    if (m.anx) {
      w.perf = NC.clamp(w.perf - 2, 0, 100);
      NC.addLog('焦慮讓你頻頻出錯，業績額外 -2。');
    }
  }
};

// 抑鬱時不想出門
var _mTravel = NC.travel;
NC.travel = function (id) {
  var s = NC.state;
  NC.initMind(s);
  if (s.mind.dep && id !== 'rental' && id !== s.location && Math.random() < 0.35) {
    NC.addLog('你心裡空落落的，實在不想出門，在原地發了一小時呆。');
    NC.change('energy', -1);
    NC.advanceHours(1);
    return;
  }
  _mTravel(id);
};

// 抑鬱時拒絕社交：群聊只能潛水
var _mChat = NC.actions.phoneChat;
NC.actions.phoneChat = function (d) {
  NC.initMind(NC.state);
  if (NC.state.mind.dep && d.mode !== 'lurk') {
    NC.addLog('抑鬱讓你不想說話，只能默默潛水。');
    d = { g: d.g, mode: 'lurk' };
  }
  if (_mChat) _mChat(d);
};

NC.actions.relief = function (d) {
  var s = NC.state, m, r = NC.RELIEF[d.k];
  NC.initMind(s); m = s.mind;
  if (!r || r.at.indexOf(s.location) < 0) return;
  if (m.did[d.k] === s.day) { NC.addLog('今天已經' + r.name + '過了，換個方式放鬆吧。'); return; }
  if (s.player.energy + r.energy < 0) { NC.addLog('體力不足，先休息一下。'); return; }
  if (r.cost && s.player.cash < r.cost) { NC.addLog('現金不足，' + r.name + '要 ¥' + r.cost + '。'); return; }
  m.did[d.k] = s.day;
  if (r.cost) NC.change('cash', -r.cost);
  NC.change('energy', r.energy);
  NC.change('mood', r.mood);
  if (r.health) NC.change('health', r.health);
  m.stress = NC.clamp(m.stress + r.stress, 0, 100);
  NC.addLog(r.msg + '（壓力 ' + r.stress + '）');
  NC.advanceHours(r.hours);
};

NC.actions.counsel = function () {
  var s = NC.state, m, fee = 600, gain, msg;
  NC.initMind(s); m = s.mind;
  if (s.location !== 'counsel') return;
  if (!NC.isOpen(NC.findPlace('counsel').place, s.hour)) { NC.addLog('諮商所現在沒有營業。'); return; }
  if (m.did.counsel === s.day) { NC.addLog('今天已經諮商過了，先消化一下再來。'); return; }
  if (s.player.cash < fee) { NC.addLog('諮商一次 ¥600，現金不足。'); return; }
  NC.change('cash', -fee);
  NC.change('mood', 6);
  NC.change('energy', -3);
  m.did.counsel = s.day;
  m.therapy += 1;
  gain = m.dep ? 35 : 25;
  m.stress = NC.clamp(m.stress - gain, 0, 100);
  msg = '你和心理師談了兩小時，把說不出口的事慢慢講了出來，壓力 -' + gain + '。';
  if (m.dep) {
    m.dt += 1;
    if (m.dt >= 2) {
      m.dep = false; m.dt = 0;
      msg += '兩次諮商之後，你終於願意重新走出門了（抑鬱緩解）。';
    }
  }
  NC.addLog(msg);
  NC.advanceHours(2);
};

NC.actions.medical = function (d) {
  var s = NC.state, m, p = s.player, svc = NC.CLINICS[d.k];
  NC.initMind(s); m = s.mind;
  if (!svc || svc.at !== s.location) return;
  if (!NC.isOpen(NC.findPlace(svc.at).place, s.hour)) { NC.addLog('這裡現在沒有營業。'); return; }
  if (!m.ill && !m.chronic && p.health >= 80) { NC.addLog('醫生檢查後說你很健康，不需要治療。'); return; }
  if (!NC.charge(svc.fee, svc.name)) return;
  m.ill = null;
  NC.change('health', svc.health);
  NC.change('mood', 2);
  NC.change('energy', -3);
  if (m.chronic) m.until = s.day + svc.chronic;
  NC.addLog(svc.name + '看完診' + (m.chronic ? '，拿了藥，下次回診期限是第 ' + m.until + ' 天' : '') + '，健康 +' + svc.health + '。');
  NC.advanceHours(svc.hours);
};
