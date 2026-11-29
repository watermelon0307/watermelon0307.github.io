window.NC = window.NC || {};

NC.mindHomePanel = function () {
  var s = NC.state, m, tags, notes = [];
  NC.initMind(s); m = s.mind;
  tags = NC.mindTags(m);
  if (m.ins) notes.push('失眠：昨晚沒睡好，體力被扣掉一截。');
  if (m.anx) notes.push('焦慮：上班容易出錯，業績額外 -2。');
  if (m.dep) notes.push('抑鬱：不想出門、拒絕社交、容易衝動消費，去心理諮商所談 2 次可緩解。');
  if (m.ill) notes.push('感冒：已 ' + m.ill.days + ' 天，每天扣健康與體力，看醫生好得快。');
  if (m.chronic) notes.push('慢性病：回診期限第 ' + m.until + ' 天，逾期每天健康 -2。');
  if (s.player.cash < 0) notes.push('欠款中：每天 1% 利息，壓力上升。');
  return `<div class='district'><h3>身心狀態</h3><p>壓力 <b>${Math.round(m.stress)}</b> / 100 · ${tags.length ? tags.join('、') : '狀態良好'}</p>${notes.length ? `<p class='tag'>${notes.join(' · ')}</p>` : ''}<p class='tag'>壓力來自加班、負債、低心情、店鋪虧損與黑料；冥想、散步、傾訴、養寵物和心理諮商都能降壓。</p></div>`;
};

NC.reliefPanel = function (loc) {
  var s = NC.state, m, h, any = false;
  NC.initMind(s); m = s.mind;
  h = `<div class='district'><h3>放鬆與療癒</h3><p>壓力 <b>${Math.round(m.stress)}</b></p><div class='places'>`;
  Object.keys(NC.RELIEF).forEach(function (k) {
    var r = NC.RELIEF[k], done = m.did[k] === s.day, poor = r.cost && s.player.cash < r.cost;
    if (r.at.indexOf(loc) < 0) return;
    any = true;
    h += `<button data-act='relief' data-k='${k}' ${done || poor ? 'disabled' : ''}>${r.name}<span class='small'>${r.hours} 小時 · 壓力 ${r.stress}${r.cost ? ' · ¥' + r.cost : ''}${done ? ' · 今天做過了' : ''}</span></button>`;
  });
  return any ? h + `</div></div>` : '';
};

NC.counselPanel = function () {
  var s = NC.state, m, done;
  NC.initMind(s); m = s.mind;
  done = m.did.counsel === s.day;
  return `<div class='district'><h3>心理諮商所</h3><p>壓力 <b>${Math.round(m.stress)}</b> · 已諮商 ${m.therapy} 次${m.dep ? ' · 抑鬱中（再諮商 ' + Math.max(0, 2 - m.dt) + ' 次可緩解）' : ''}</p><button data-act='counsel' ${done || s.player.cash < 600 ? 'disabled' : ''}>預約心理諮商（2 小時，¥600，壓力 -${m.dep ? 35 : 25}）</button><p class='tag'>每天最多一次。壓力、失眠、焦慮、抑鬱都可以在這裡談。</p></div>`;
};

NC.medicalPanel = function (place) {
  var s = NC.state, m, h, healthy;
  NC.initMind(s); m = s.mind;
  healthy = !m.ill && !m.chronic && s.player.health >= 80;
  h = `<div class='district'><h3>${place === 'hospital' ? '市立醫院' : '社區診所'}</h3><p>健康 <b>${s.player.health}</b>${m.ill ? ' · 感冒中' : ''}${m.chronic ? ' · 慢性病，回診期限第 ' + m.until + ' 天' : ''} · 現金 ¥${NC.fmt(s.player.cash)}</p><div class='places'>`;
  Object.keys(NC.CLINICS).forEach(function (k) {
    var c = NC.CLINICS[k];
    if (c.at !== place) return;
    h += `<button data-act='medical' data-k='${k}' ${healthy ? 'disabled' : ''}>${c.name} ¥${NC.fmt(c.fee)}<span class='small'>${c.desc} · ${c.hours} 小時 · 健康 +${c.health}${m.chronic ? ' · 回診 +' + c.chronic + ' 天' : ''}</span></button>`;
  });
  return h + `</div><p class='tag'>現金不足可以先記入欠款（額度 ¥5,000，每天 1% 利息，欠款會讓壓力上升）。健康 80 以上且沒有病時不需要看診。</p></div>`;
};

NC.addPanel('rental', NC.mindHomePanel);
['rental', 'beach', 'noodle', 'cafe'].forEach(function (id) {
  NC.addPanel(id, function () { return NC.reliefPanel(id); });
});
NC.addPanel('counsel', NC.counselPanel);
NC.addPanel('hospital', function () { return NC.medicalPanel('hospital'); });
NC.addPanel('clinic', function () { return NC.medicalPanel('clinic'); });
// 新地點的手機面板已由 phone-ui.js 依 NC.DISTRICTS 自動加入，這裡不用再掛
