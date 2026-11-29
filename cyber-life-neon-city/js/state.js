window.NC = window.NC || {};
NC.SAVE_KEY = 'cyber-life-neon-city-v1';
NC.state = null;

NC.newState = function () {
  return {
    day: 1,
    hour: 8,
    weather: 'sunny',
    location: 'rental',
    player: { energy: 100, mood: 70, health: 90, reputation: 50, cash: 3000 },
    flags: {},
    log: ['第 1 天，你在舊巷的出租屋醒來，新霓市的霓虹正在窗外閃爍。']
  };
};

NC.clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };

// 體力、心情、健康、聲望限制在 0 到 100，現金不設上限
NC.change = function (key, delta) {
  var p = NC.state.player;
  if (key === 'cash') { p.cash += delta; return; }
  p[key] = NC.clamp(p[key] + delta, 0, 100);
};

NC.addLog = function (text) {
  NC.state.log.unshift(text);
  if (NC.state.log.length > 40) NC.state.log.length = 40;
};

NC.save = function () {
  try { localStorage.setItem(NC.SAVE_KEY, JSON.stringify(NC.state)); } catch (e) { /* 儲存失敗時略過 */ }
};

NC.load = function () {
  try {
    var raw = localStorage.getItem(NC.SAVE_KEY);
    if (!raw) return false;
    NC.state = JSON.parse(raw);
    return true;
  } catch (e) {
    return false;
  }
};

NC.reset = function () {
  NC.state = NC.newState();
  NC.save();
};
