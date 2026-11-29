window.NC = window.NC || {};

NC.el = function (id) { return document.getElementById(id); };
NC.pad = function (n) { return n < 10 ? '0' + n : '' + n; };

NC.renderStatus = function () {
  var s = NC.state, p = s.player;
  NC.el('statusbar').innerHTML = `
    <span class='stat'>第 <b>${s.day}</b> 天 · ${NC.seasonName(s.day)} · ${NC.weatherName(s.weather)} · <b>${NC.pad(s.hour)}:00</b></span>
    <span class='stat'>體力 <b>${p.energy}</b></span>
    <span class='stat'>心情 <b>${p.mood}</b></span>
    <span class='stat'>健康 <b>${p.health}</b></span>
    <span class='stat'>聲望 <b>${p.reputation}</b></span>
    ${NC.stressChip ? NC.stressChip() : ''}
    <span class='stat'>現金 <b>¥${p.cash.toLocaleString()}</b></span>`;
};

NC.renderMain = function () {
  var s = NC.state;
  var here = NC.findPlace(s.location) || NC.findPlace('rental');
  var html = `<h2>目前位置：${here.place.name}</h2>
    <p class='tag'>${here.district.name} · ${here.place.desc}</p>
    <p><button class='primary' data-act='sleep'>睡覺，進入下一天</button> <button data-act='reset'>重新開始</button></p>`;
  NC.DISTRICTS.forEach(function (d) {
    if (!NC.isVisible(d.lock)) return;
    html += `<div class='district'><h3>${d.name}</h3><span class='tag'>${d.tag}</span><div class='places'>`;
    d.places.forEach(function (pl) {
      if (!NC.isVisible(pl.lock)) return;
      var open = NC.isOpen(pl, s.hour);
      var cls = pl.id === s.location ? 'here' : '';
      var note = open ? pl.desc : '休息中 · ' + pl.open[0] + ':00 開門';
      html += `<button class='${cls}' data-act='travel' data-id='${pl.id}' ${open ? '' : 'disabled'}>${pl.name}<span class='small'>${note}</span></button>`;
    });
    html += '</div></div>';
  });
  var extra = (NC.panels && NC.panels[s.location]) ? NC.panels[s.location]() : '';
  NC.el('panel-main').innerHTML = html.replace(`<div class='district'>`, function (m) { return extra + m; });
};

NC.renderLog = function () {
  NC.el('log').innerHTML = NC.state.log.map(function (t) { return '<li>' + t + '</li>'; }).join('');
};

NC.render = function () {
  (NC.preRender || []).forEach(function (fn) { fn(); });
  NC.renderStatus();
  NC.renderMain();
  if (NC.renderNews) NC.renderNews();
  NC.renderLog();
  NC.save();
};

document.addEventListener('click', function (e) {
  var btn = e.target.closest('button[data-act]');
  if (!btn || btn.disabled) return;
  var act = btn.dataset.act;
  if (act === 'travel') NC.travel(btn.dataset.id);
  else if (act === 'sleep') NC.sleep(false);
  else if (act === 'reset') {
    if (!confirm('確定要重新開始嗎？目前進度會被清除。')) return;
    NC.reset();
  } else return;
  NC.render();
});

(function boot() {
  if (!NC.load()) NC.reset();
  NC.render();
})();
