window.NC = window.NC || {};
NC.panels = NC.panels || {};

NC.workPanel = function (placeId) {
  var s = NC.state, p = s.player, job = NC.jobAt(placeId), w, mine, h;
  NC.initWork(s); w = s.work; mine = w.job === job.id;
  h = `<div class='district'><h3>${job.title}・職場</h3>`;
  if (w.job && !mine) {
    return h + `<p class='tag'>你目前在別處任職（${NC.jobById(w.job).title}），辭職後才能來這裡應聘。</p></div>`;
  }
  if (!mine) {
    return h + `<p class='tag'>要求：聲望 ${job.needRep}、技能 ${job.needSkill}（你：聲望 ${p.reputation}、技能 ${Math.round(w.skill)}）· 日薪 ¥${job.pay[0]} 起</p><button data-act='apply' data-id='${job.id}'>投遞簡歷並面試（1 小時）</button></div>`;
  }
  h += `<p>職級 <b>${job.ranks[w.rank]}</b> · 日薪 ¥${NC.fmt(job.pay[w.rank])} · 業績 <b>${Math.round(w.perf)}</b> · 同事好感 <b>${Math.round(w.mate)}</b> · 技能 ${Math.round(w.skill)} · 已上班 ${w.shifts} 天</p>`;
  if (w.event) {
    var ev = NC.WORK_EVENTS[w.event.i];
    h += `<div class='eventbox'><p>${ev.text}</p>`;
    ev.opts.forEach(function (o, i) { h += `<button data-act='workEvent' data-i='${i}'>${o.label}</button> `; });
    return h + `</div></div>`;
  }
  h += `<p><button data-act='work' data-mode='normal'>認真上班（8 小時）</button> <button data-act='work' data-mode='slack'>摸魚划水（8 小時）</button> <button data-act='work' data-mode='overtime'>上班並加班（約 11 小時）</button> <button data-act='chat'>和同事閒聊（1 小時）</button> <button data-act='quitJob'>辭職</button></p>`;
  return h + `<p class='tag'>到崗時間：開門後 3 小時內，每天一班。每滿 7 個工作日有一次升職評估：業績 60% + 人脈 30% + 運氣 10%。</p></div>`;
};

NC.JOBS.forEach(function (j) {
  NC.panels[j.place] = function () { return NC.workPanel(j.place); };
});

NC.panels.rental = function () {
  var s = NC.state, w, job;
  NC.initWork(s); w = s.work; job = NC.jobById(w.job);
  var info = job ? '現職：' + job.title + '（' + job.ranks[w.rank] + '），業績 ' + Math.round(w.perf) + '，同事好感 ' + Math.round(w.mate) : '目前沒有工作，去寫字樓、麵館或瀾核總部投簡歷吧。';
  return `<div class='district'><h3>我的家</h3><p>${info} · 技能 ${Math.round(w.skill)}</p><button data-act='study'>看書進修（2 小時，技能 +3）</button></div>`;
};
