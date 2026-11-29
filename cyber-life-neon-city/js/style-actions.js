window.NC = window.NC || {};
NC.actions = NC.actions || {};

NC.actions.styleBuy = function (d) {
  var s = NC.state, o = NC.outfit(d.id), price;
  NC.initStyle(s);
  if (o.id !== d.id || !o.cost || s.style.owned[o.id]) return;
  if (d.at === 'mall' && s.location === 'mall') price = o.cost;
  else if (d.at === 'flea' && s.location === 'flea' && o.flea) price = Math.round(o.cost * 0.5);
  else return;
  if (s.player.cash < price) { NC.addLog('現金不足，' + o.name + '要 ¥' + NC.fmt(price) + '。'); return; }
  NC.change('cash', -price);
  NC.change('mood', 3);
  s.style.owned[o.id] = true;
  NC.addLog('買下了' + o.name + '（¥' + NC.fmt(price) + (d.at === 'flea' ? '，二手' : '') + '），記得回家或到試衣間換上。');
  NC.advanceHours(1);
};

NC.actions.styleWear = function (d) {
  var s = NC.state, o = NC.outfit(d.id);
  NC.initStyle(s);
  if (o.id !== d.id || !s.style.owned[o.id] || s.style.wear === o.id) return;
  if (s.location !== 'rental' && s.location !== 'mall') { NC.addLog('只能在家或星耀百貨的試衣間換衣服。'); return; }
  s.style.wear = o.id;
  NC.addLog('你換上了' + o.name + '，形象分 ' + NC.imageScore(s) + '。');
};

NC.actions.stylePro = function (d) {
  var s = NC.state, st, k = NC.SALON[d.k];
  NC.initStyle(s);
  st = s.style;
  if (!k || s.location !== 'mall') return;
  if (s.player.cash < k.cost) { NC.addLog('現金不足，' + k.name + '要 ¥' + NC.fmt(k.cost) + '。'); return; }
  NC.change('cash', -k.cost);
  if (d.k === 'hair') {
    st.hair = k.days;
    NC.change('mood', 4);
    NC.addLog('做了新造型（¥' + k.cost + '），能維持 ' + k.days + ' 天，心情很好。');
  } else if (d.k === 'makeup') {
    st.makeup = true;
    NC.change('mood', 2);
    NC.addLog('化了專業妝容（¥' + k.cost + '），今天形象加分。');
  } else {
    st.skin = NC.clamp(st.skin + k.skin, 0, 100);
    NC.change('mood', 2);
    NC.addLog('做了護膚療程（¥' + k.cost + '），皮膚狀態提升到 ' + Math.round(st.skin) + '。');
  }
  NC.advanceHours(k.hours);
};

NC.actions.styleSelfMakeup = function () {
  var s = NC.state;
  NC.initStyle(s);
  if (s.location !== 'rental' || s.style.makeup) return;
  s.style.makeup = true;
  NC.change('energy', -2);
  NC.addLog('你在家自己化了妝（免費），今天形象加分。');
  NC.advanceHours(1);
};

// 面試：把穿搭加減分暫時折算成聲望點，交給原本的錄取率公式，結束後還原
var _applyBase = NC.actions.apply;
NC.actions.apply = function (d) {
  var s = NC.state, p = s.player, pts, tried;
  NC.initStyle(s);
  NC.initWork(s);
  pts = NC.interviewPts(d.id);
  tried = s.work.tried[d.id];
  p.reputation += pts;
  if (_applyBase) _applyBase(d);
  p.reputation -= pts;
  if (s.work.tried[d.id] === s.day && tried !== s.day) {
    NC.addLog('面試時你穿著' + NC.wearing().name + '，形象分 ' + NC.imageScore(s) + '，對錄取率影響約 ' + (pts >= 0 ? '+' : '') + Math.round(pts / 2) + '%。');
  }
};

// 通告與演唱會：舞台系服裝讓粉絲更買單，穿搭不合適可能被吐槽上熱搜
NC.stagePresence = function (e, what) {
  var o = NC.wearing(), amt;
  if (NC.hasTag(o, 'stage')) {
    amt = Math.max(1, Math.round(e.fans * 0.02));
    e.fans += amt;
    NC.addLog('你的' + what + '造型（' + o.name + '）很亮眼，被時尚號轉發，粉絲 +' + amt + '。');
  } else if (Math.random() < 0.3) {
    amt = Math.max(1, Math.round(e.fans * 0.03));
    e.fans = Math.max(0, e.fans - amt);
    NC.change('mood', -3);
    NC.addLog('你的' + what + '穿搭（' + o.name + '）被娛樂媒體吐槽上了熱搜，粉絲 -' + amt + '。');
  }
  if (NC.entStage) NC.entStage(e);
};

var _gigBase = NC.actions.entGig;
NC.actions.entGig = function (d) {
  var s = NC.state, e, day, before;
  NC.initEnt(s);
  NC.initStyle(s);
  e = s.ent;
  day = s.day;
  before = e.lastGig;
  if (_gigBase) _gigBase(d);
  if (e.lastGig === day && before !== day) NC.stagePresence(e, '通告');
};

var _concertBase = NC.actions.entConcert;
NC.actions.entConcert = function (d) {
  var s = NC.state, e, day, before;
  NC.initEnt(s);
  NC.initStyle(s);
  e = s.ent;
  day = s.day;
  before = e.concertDay;
  if (_concertBase) _concertBase(d);
  if (e.concertDay === day && before !== day) NC.stagePresence(e, '演唱會');
};
