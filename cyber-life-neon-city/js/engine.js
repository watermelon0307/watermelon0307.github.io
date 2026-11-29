window.NC = window.NC || {};
// 每日結算掛鉤：各玩法模組用 NC.dayHooks.push(function (state) { return ['日報文字']; }) 加入
NC.dayHooks = NC.dayHooks || [];

NC.seasonName = function (day) {
  return ['春', '夏', '秋', '冬'][Math.floor((day - 1) / 30) % 4];
};

NC.weatherName = function (id) {
  for (var i = 0; i < NC.WEATHERS.length; i++) {
    if (NC.WEATHERS[i].id === id) return NC.WEATHERS[i].name;
  }
  return id;
};

NC.pickWeather = function () {
  var total = 0, i;
  for (i = 0; i < NC.WEATHERS.length; i++) total += NC.WEATHERS[i].w;
  var r = Math.random() * total;
  for (i = 0; i < NC.WEATHERS.length; i++) {
    r -= NC.WEATHERS[i].w;
    if (r < 0) return NC.WEATHERS[i].id;
  }
  return NC.WEATHERS[0].id;
};

NC.findPlace = function (id) {
  for (var i = 0; i < NC.DISTRICTS.length; i++) {
    var d = NC.DISTRICTS[i];
    for (var j = 0; j < d.places.length; j++) {
      if (d.places[j].id === id) return { place: d.places[j], district: d };
    }
  }
  return null;
};

NC.isOpen = function (place, hour) { return hour >= place.open[0] && hour < place.open[1]; };
NC.isVisible = function (lock) { return !lock || !!NC.state.flags[lock]; };

NC.advanceHours = function (n) {
  NC.state.hour += n;
  if (NC.state.hour >= 24) {
    NC.addLog('午夜了，你累得直接睡著。');
    NC.sleep(true);
  }
};

NC.travel = function (placeId) {
  var s = NC.state, found = NC.findPlace(placeId);
  if (!found || placeId === s.location) return;
  if (!NC.isOpen(found.place, s.hour)) { NC.addLog(found.place.name + ' 現在沒有營業。'); return; }
  if (s.player.energy < 3) { NC.addLog('體力不足，先回家休息吧。'); return; }
  s.location = placeId;
  NC.change('energy', -3);
  NC.addLog(NC.pad(s.hour) + ':00 前往 ' + found.place.name + '。');
  NC.advanceHours(1);
};

// 睡覺：推進到下一天，forced 代表熬到午夜被迫入睡（恢復較少、扣健康與心情）
NC.sleep = function (forced) {
  var s = NC.state, p = s.player, lines = [];
  s.day += 1;
  s.hour = 8;
  s.location = 'rental';
  s.weather = NC.pickWeather();
  if (forced) {
    p.energy = 70;
    NC.change('health', -2);
    NC.change('mood', -3);
  } else {
    p.energy = 100;
    NC.change('mood', 2);
  }
  NC.dayHooks.forEach(function (fn) {
    var out = fn(s);
    if (out) lines = lines.concat(out);
  });
  lines.slice().reverse().forEach(function (t) { NC.addLog(t); });
  NC.addLog('第 ' + s.day + ' 天 · ' + NC.seasonName(s.day) + ' · ' + NC.weatherName(s.weather) + '。');
};
