window.NC = window.NC || {};
NC.JOBS = [
  { id: 'clerk', place: 'tower', title: '寫字樓職員', sector: 'fin', ranks: ['職員', '資深職員', '部門主管'], pay: [700, 1000, 1500], needRep: 30, needSkill: 10 },
  { id: 'waiter', place: 'noodle', title: '麵館服務員', sector: 'food', ranks: ['服務員', '領班', '店長'], pay: [400, 550, 800], needRep: 0, needSkill: 0 },
  { id: 'researcher', place: 'lancore', title: '瀾核研究員', sector: 'tech', ranks: ['助理研究員', '研究員', '首席研究員'], pay: [1000, 1500, 2300], needRep: 45, needSkill: 30 }
];

NC.jobById = function (id) {
  for (var i = 0; i < NC.JOBS.length; i++) if (NC.JOBS[i].id === id) return NC.JOBS[i];
  return null;
};
NC.jobAt = function (place) {
  for (var i = 0; i < NC.JOBS.length; i++) if (NC.JOBS[i].place === place) return NC.JOBS[i];
  return null;
};

// perf 業績 0-100、mate 同事好感 0-100、skill 技能 0-100、lastShift 最近一次上班的日期
NC.initWork = function (s) {
  if (s.work) return;
  s.work = { job: null, rank: 0, perf: 30, mate: 40, skill: 0, shifts: 0, sincePromo: 0, lastShift: 0, tried: {}, event: null };
};

NC.GOSSIP = [
  '同事壓低聲音：聽說下個月有裁員名單。',
  '同事抱怨：老闆最近心情不好，大家小心點。',
  '同事神秘地說：聽說瀾核在做真人AI實驗。',
  '同事感嘆：舊巷那邊的房租又要漲了。',
  '同事小聲說：隔壁部門有人的辦公室戀情被發現了。'
];

// fx 的鍵：energy mood health reputation cash 走 NC.change，perf 與 mate 是職場專屬；risk 是賭一把失敗時的結果
NC.WORK_EVENTS = [
  { text: '同事請你幫忙趕一份報表，要答應嗎？', opts: [
    { label: '答應幫忙', fx: { energy: -8, mate: 8, perf: 1 }, note: '你幫同事趕完了報表，對方欠你一個人情。' },
    { label: '婉拒', fx: { mate: -5 }, note: '你婉拒了，同事臉色有點難看。' } ] },
  { text: '老闆突然抽查你的工作進度。', opts: [
    { label: '坦白匯報', fx: { perf: 3, mood: -2 }, note: '你如實匯報，老闆點了點頭。' },
    { label: '包裝一下數據', fx: { perf: 6 }, note: '你的匯報很漂亮，老闆很滿意。', risk: { p: 0.4, fx: { perf: -8, reputation: -3 }, note: '數據被識破了，老闆當眾批評你。' } } ] },
  { text: '臨時加了一個緊急項目，要接下嗎？', opts: [
    { label: '接下', fx: { energy: -10, perf: 6, mood: -3 }, note: '你扛下了項目，累，但老闆記住了你。' },
    { label: '推掉', fx: { perf: -2, mate: -2 }, note: '你推掉了項目，老闆有點不高興。' } ] },
  { text: '有同事把自己的失誤甩到你頭上。', opts: [
    { label: '先認下', fx: { perf: -3, mate: 4 }, note: '你認下了這個鍋，同事很感激。' },
    { label: '據理力爭', fx: { reputation: 1, mate: -6 }, note: '你講清了事實，但和那位同事鬧僵了。' } ] },
  { text: '開會時輪到你發言。', opts: [
    { label: '積極發言', fx: { perf: 3 }, note: '你的想法得到了認可。', risk: { p: 0.3, fx: { mood: -5, perf: -2 }, note: '你說錯了數據，場面有點尷尬。' } },
    { label: '保持沉默', fx: {}, note: '你安靜地開完了會。' } ] }
];

NC.applyFx = function (fx) {
  var w = NC.state.work;
  Object.keys(fx).forEach(function (k) {
    if (k === 'perf') w.perf = NC.clamp(w.perf + fx[k], 0, 100);
    else if (k === 'mate') w.mate = NC.clamp(w.mate + fx[k], 0, 100);
    else NC.change(k, fx[k]);
  });
};

// 每日結算：未處理的事件過期、缺勤與裁員、升職評估
NC.dayHooks.push(function (s) {
  NC.initWork(s);
  var w = s.work, job = NC.jobById(w.job), lines = [];
  if (!job) return lines;
  if (w.event) {
    w.event = null;
    w.perf = NC.clamp(w.perf - 2, 0, 100);
    lines.push('昨天的突發狀況沒處理好，上司有點不滿。');
  }
  var absent = s.day - 1 - w.lastShift;
  var secNews = NC.sectorEffects ? (NC.sectorEffects(s)[job.sector] || 0) : 0;
  var risk = 0.005 + (w.perf < 20 ? 0.07 : 0) + (secNews <= -10 ? 0.05 : 0);
  if (absent >= 7 || Math.random() < risk) {
    w.job = null; w.rank = 0; w.perf = 30; w.sincePromo = 0;
    NC.change('reputation', -3);
    NC.change('mood', -10);
    lines.push(absent >= 7 ? '你長期曠職，被公司開除了。' : '公司裁員，你的名字在名單上。' + (secNews <= -10 ? '（行業不景氣）' : ''));
    return lines;
  }
  if (absent >= 3) {
    w.perf = NC.clamp(w.perf - 3, 0, 100);
    lines.push('連續缺勤，上司開始不滿。');
  }
  if (w.sincePromo >= 7 && w.rank < job.ranks.length - 1) {
    var score = w.perf * 0.6 + w.mate * 0.3 + Math.random() * 10;
    if (score >= 45 + w.rank * 10) {
      w.rank += 1; w.perf = 30; w.sincePromo = 0;
      NC.change('reputation', 3);
      NC.change('mood', 8);
      lines.push('升職評估通過！你晉升為' + job.ranks[w.rank] + '，日薪 ¥' + NC.fmt(job.pay[w.rank]) + '。');
    } else {
      w.sincePromo = 4;
      lines.push('升職評估沒有通過，業績與人脈還要再加把勁。');
    }
  }
  return lines;
});
