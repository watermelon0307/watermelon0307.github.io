window.NC = window.NC || {};
NC.actions = NC.actions || {};

NC.actions.apply = function (d) {
  var s = NC.state, p = s.player, job = NC.jobById(d.id), w;
  NC.initWork(s); w = s.work;
  if (!job || w.job || s.location !== job.place) return;
  if (!NC.isOpen(NC.findPlace(job.place).place, s.hour)) { NC.addLog('現在不是面試時間。'); return; }
  if (w.tried[job.id] === s.day) { NC.addLog('今天已經面試過了，明天再來吧。'); return; }
  w.tried[job.id] = s.day;
  var chance = NC.clamp(0.35 + (p.reputation - job.needRep) / 200 + (w.skill - job.needSkill) / 200, 0.1, 0.9);
  NC.change('energy', -4);
  if (Math.random() < chance) {
    w.job = job.id; w.rank = 0; w.perf = 30; w.sincePromo = 0; w.shifts = 0; w.lastShift = s.day - 1;
    NC.change('mood', 6);
    NC.addLog('面試通過！你成為了' + job.title + '，日薪 ¥' + job.pay[0] + '。');
  } else {
    NC.change('mood', -3);
    NC.addLog(job.title + '的面試沒有通過，提升聲望與技能再來試試。');
  }
  NC.advanceHours(1);
};

NC.actions.work = function (d) {
  var s = NC.state, p = s.player, w, job, pl;
  NC.initWork(s); w = s.work; job = NC.jobById(w.job);
  if (!job || s.location !== job.place) return;
  pl = NC.findPlace(job.place).place;
  if (w.event) { NC.addLog('先處理眼前的突發狀況。'); return; }
  if (w.lastShift === s.day) { NC.addLog('今天已經上過班了。'); return; }
  if (s.hour < pl.open[0] || s.hour > pl.open[0] + 3) { NC.addLog('到崗時間是 ' + pl.open[0] + ':00 到 ' + (pl.open[0] + 3) + ':00 之間。'); return; }
  if (p.energy < 10) { NC.addLog('體力太低，先休息再來。'); return; }
  w.lastShift = s.day;
  if (p.health < 30) {
    NC.change('health', 5);
    w.perf = NC.clamp(w.perf - 2, 0, 100);
    NC.addLog('你身體不適，請了病假，今天沒有工資。');
    return;
  }
  var mode = d.mode, hours = Math.min(mode === 'overtime' ? 11 : 8, 23 - s.hour);
  var eff = NC.clamp((p.energy + p.mood) / 200, 0.2, 1), base = job.pay[w.rank], pay = base, gain = 0, msg = '';
  if (mode === 'slack') {
    NC.change('energy', -8); NC.change('mood', 3);
    msg = '你摸魚划水度過了一天。';
    if (Math.random() < 0.18) {
      gain = -8;
      NC.change('reputation', -3);
      w.mate = NC.clamp(w.mate - 3, 0, 100);
      msg = '摸魚被主管抓個正著，被當眾批評。';
    }
  } else if (mode === 'overtime') {
    gain = Math.round(3 + 8 * eff + Math.random() * 2);
    pay = Math.round(base * 1.4);
    NC.change('energy', -40); NC.change('health', -2); NC.change('mood', -4);
    msg = '你加班到很晚，成果不錯。';
  } else {
    gain = Math.round(2 + 5 * eff + Math.random() * 2);
    NC.change('energy', -25); NC.change('mood', -1);
    msg = '你認真完成了今天的工作。';
  }
  if (mode !== 'slack' && eff < 0.45 && Math.random() < 0.4) {
    gain -= 4;
    NC.change('mood', -4);
    msg += '但狀態太差出了失誤，被罵了一頓。';
  }
  w.perf = NC.clamp(w.perf + gain, 0, 100);
  w.shifts += 1; w.sincePromo += 1;
  w.skill = NC.clamp(w.skill + 0.5, 0, 100);
  NC.change('cash', pay);
  NC.addLog(msg + '（業績 ' + (gain >= 0 ? '+' : '') + gain + '，工資 ¥' + NC.fmt(pay) + '）');
  NC.advanceHours(hours);
  if (Math.random() < 0.35) w.event = { i: Math.floor(Math.random() * NC.WORK_EVENTS.length) };
};

NC.actions.workEvent = function (d) {
  var w = NC.state.work, ev = w && w.event && NC.WORK_EVENTS[w.event.i];
  if (!ev) return;
  var o = ev.opts[parseInt(d.i, 10)];
  if (!o) return;
  var fx = o.fx, note = o.note;
  if (o.risk && Math.random() < o.risk.p) { fx = o.risk.fx; note = o.risk.note; }
  NC.applyFx(fx);
  NC.addLog(note);
  w.event = null;
};

NC.actions.chat = function () {
  var s = NC.state, w, job, pl;
  NC.initWork(s); w = s.work; job = NC.jobById(w.job);
  if (!job || s.location !== job.place) return;
  pl = NC.findPlace(job.place).place;
  if (!NC.isOpen(pl, s.hour)) return;
  w.mate = NC.clamp(w.mate + 4 + Math.floor(Math.random() * 5), 0, 100);
  NC.change('mood', 2); NC.change('energy', -2);
  NC.addLog(NC.GOSSIP[Math.floor(Math.random() * NC.GOSSIP.length)]);
  NC.advanceHours(1);
};

NC.actions.quitJob = function () {
  var s = NC.state, w, job;
  NC.initWork(s); w = s.work; job = NC.jobById(w.job);
  if (!job) return;
  if (!confirm('確定要辭職嗎？')) return;
  w.job = null; w.rank = 0; w.perf = 30; w.sincePromo = 0; w.event = null;
  NC.change('mood', -2);
  NC.addLog('你辭去了' + job.title + '的工作。');
};

NC.actions.study = function () {
  var s = NC.state, w;
  NC.initWork(s); w = s.work;
  if (s.location !== 'rental') return;
  if (s.player.energy < 8) { NC.addLog('太累了，先睡一覺再看書吧。'); return; }
  w.skill = NC.clamp(w.skill + 3, 0, 100);
  NC.change('energy', -6); NC.change('mood', -1);
  NC.addLog('你看了兩小時專業書，技能提升到 ' + Math.round(w.skill) + '。');
  NC.advanceHours(2);
};
