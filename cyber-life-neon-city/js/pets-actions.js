window.NC = window.NC || {};
NC.actions = NC.actions || {};

NC.petById = function (id) {
  var l = NC.state.pets.list;
  for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
  return null;
};
// 在家照顧：人要在家，且寵物沒有走失
NC.petAtHome = function (d) {
  var s = NC.state, p;
  NC.initPets(s);
  if (s.location !== 'rental') return null;
  p = NC.petById(parseInt(d.id, 10));
  return p && !p.lost ? p : null;
};

NC.actions.petAdopt = function (d) {
  var s = NC.state, t = NC.petType(d.type), p;
  NC.initPets(s);
  if (!t.where || s.location !== t.where) return;
  if (s.pets.list.length >= NC.MAX_PETS) { NC.addLog('最多只能養 ' + NC.MAX_PETS + ' 隻寵物。'); return; }
  if (s.player.cash < t.cost) { NC.addLog('領養' + t.name + '需要 ¥' + NC.fmt(t.cost) + '，現金不足。'); return; }
  NC.change('cash', -t.cost); NC.change('mood', 5); NC.change('energy', -3);
  p = NC.makePet(t.id);
  NC.addLog('你把' + p.name + '帶回了家' + (t.cost ? '，花費 ¥' + NC.fmt(t.cost) : '') + '。記得每天餵食、陪玩。');
  NC.advanceHours(1);
};

NC.actions.petFeed = function (d) {
  var s = NC.state, p = NC.petAtHome(d), cost, mech;
  if (!p) return;
  if (p.fed === s.day) { NC.addLog(p.name + '今天已經照顧過了。'); return; }
  mech = p.type === 'mech';
  cost = mech ? 100 : 30;
  if (s.player.cash < cost) { NC.addLog('現金不足，' + (mech ? '保養' : '飼料') + '要 ¥' + cost + '。'); return; }
  NC.change('cash', -cost); NC.change('mood', 1);
  p.fed = s.day; p.hunger = 0; p.bond = NC.clamp(p.bond + 1, 0, 100);
  NC.addLog((mech ? '幫' + p.name + '做了保養' : '餵了' + p.name) + '，花費 ¥' + cost + '。');
};

NC.actions.petPlay = function (d) {
  var s = NC.state, p = NC.petAtHome(d), gain;
  if (!p) return;
  if (p.played === s.day) { NC.addLog(p.name + '今天已經玩夠了。'); return; }
  if (p.sick) { NC.addLog(p.name + '生病了，先看獸醫吧。'); return; }
  if (s.player.energy < 3) { NC.addLog('體力不足，先休息一下。'); return; }
  gain = s.player.mood < 50 ? 6 : 3;
  p.played = s.day; p.bond = NC.clamp(p.bond + 3, 0, 100);
  NC.change('mood', gain); NC.change('energy', -3);
  NC.addLog('你陪' + p.name + '玩了一小時，心情 +' + gain + (gain > 3 ? '（壓力大時摸寵物回血更快）' : '') + '。');
  NC.advanceHours(1);
};

NC.actions.petGroom = function (d) {
  var s = NC.state, p = NC.petAtHome(d);
  if (!p) return;
  if (p.groomed === s.day) { NC.addLog(p.name + '今天已經梳理過了。'); return; }
  p.groomed = s.day; p.bond = NC.clamp(p.bond + 2, 0, 100);
  NC.change('mood', 1); NC.change('energy', -2);
  NC.addLog('你幫' + p.name + (p.type === 'mech' ? '擦亮了外殼' : '梳理了毛髮') + '。');
  NC.advanceHours(1);
};

NC.actions.petVet = function (d) {
  var s = NC.state, p = NC.petAtHome(d), fee;
  if (!p || !p.sick) return;
  fee = NC.petType(p.type).vet;
  if (s.player.cash < fee) { NC.addLog('現金不足，獸醫出診要 ¥' + NC.fmt(fee) + '。'); return; }
  NC.change('cash', -fee);
  p.sick = false; p.sickDays = 0; p.hunger = 0; p.bond = NC.clamp(p.bond + 3, 0, 100);
  NC.addLog('獸醫上門把' + p.name + '治好了，花費 ¥' + NC.fmt(fee) + '。');
  NC.advanceHours(1);
};

NC.actions.petRelease = function (d) {
  var s = NC.state, p = NC.petAtHome(d);
  if (!p) return;
  if (!confirm('確定要把' + p.name + '送養嗎？')) return;
  s.pets.list = s.pets.list.filter(function (x) { return x.id !== p.id; });
  NC.change('mood', -4);
  NC.addLog('你把' + p.name + '送給了愛心人家，家裡一下子安靜了。');
};

NC.actions.petWalk = function (d) {
  var s = NC.state, p, t;
  NC.initPets(s);
  if (s.location !== 'plaza' && s.location !== 'beach') return;
  p = NC.petById(parseInt(d.id, 10));
  if (!p || p.lost) return;
  t = NC.petType(p.type);
  if (!t.walk) return;
  if (p.walked === s.day) { NC.addLog(p.name + '今天已經遛過了。'); return; }
  if (p.sick) { NC.addLog(p.name + '生病了，先看獸醫吧。'); return; }
  if (s.player.energy < 5) { NC.addLog('體力不足，先休息一下。'); return; }
  p.walked = s.day; p.bond = NC.clamp(p.bond + 3, 0, 100);
  NC.change('energy', -5); NC.change('health', 1); NC.change('mood', 2);
  NC.addLog('你帶' + p.name + '散了兩小時步，親密度提升到 ' + Math.round(p.bond) + '。');
  if (Math.random() < 0.25) { NC.change('mood', 2); NC.addLog('一位路人湊過來逗' + p.name + '，你們聊得很開心。'); }
  NC.advanceHours(2);
};

NC.actions.petSearch = function (d) {
  var s = NC.state, p;
  NC.initPets(s);
  if (s.location !== 'plaza' && s.location !== 'beach') return;
  p = NC.petById(parseInt(d.id, 10));
  if (!p || !p.lost) return;
  if (s.player.energy < 4) { NC.addLog('體力不足，先休息一下。'); return; }
  NC.change('energy', -4);
  if (Math.random() < 0.5) {
    p.lost = false; p.lostDays = 0; p.bond = NC.clamp(p.bond + 2, 0, 100);
    NC.change('mood', 6);
    NC.addLog('找到了！' + p.name + '正縮在路邊等你，你鬆了一口氣。');
  } else {
    NC.change('mood', -2);
    NC.addLog('找了兩個小時，沒有看到' + p.name + '的影子。');
  }
  NC.advanceHours(2);
};

NC.actions.petBeach = function () {
  var s = NC.state, r, p;
  NC.initPets(s);
  if (s.location !== 'beach') return;
  if (s.player.energy < 3) { NC.addLog('體力不足，先休息一下。'); return; }
  NC.change('energy', -3);
  r = Math.random();
  if (r < 0.1 && s.pets.list.length < NC.MAX_PETS) {
    p = NC.makePet('shell');
    NC.change('mood', 8);
    NC.addLog('你在潮間帶撿到一隻發著微光的小生物，把牠帶回了家，取名「' + p.name + '」。');
  } else if (r < 0.35) {
    NC.change('mood', 1);
    NC.addLog('你撿到幾枚漂亮的貝殼。');
  } else {
    NC.addLog('潮水退得很遠，只撿到一些海草。');
  }
  NC.advanceHours(1);
};
