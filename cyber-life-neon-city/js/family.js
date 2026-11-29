window.NC = window.NC || {};
// ok(s, f) 回傳這個事件目前能不能觸發；opts 的 fx 鍵：rel 家人關係，其餘走 NC.change
NC.FAM_EVENTS = [
  { ok: function () { return true; }, text: '媽媽打電話來：這週回家吃飯吧，我燉了你愛喝的湯。', opts: [
    { label: '回家吃飯（3 小時，¥100 伴手禮）', cost: 100, hours: 3, fx: { rel: 8, mood: 6, energy: -3 }, note: '你帶著伴手禮回家，一家人圍著桌子吃了頓飯，聊了很多（家人關係 +8）。' },
    { label: '說太忙了', fx: { rel: -4, mood: -1 }, note: '你說太忙，媽媽說沒關係，語氣卻有點失落（家人關係 -4）。' } ] },
  { ok: function (s) { var t = s.love && s.love.ta; return !t || t.stage === 'friend'; }, text: '媽媽在電話裡催你：「都這個年紀了，還不找個對象嗎？」', opts: [
    { label: '認真聊聊', fx: { rel: 4, mood: -1 }, note: '你耐心跟媽媽聊了聊，她放心了不少（家人關係 +4）。' },
    { label: '敷衍過去', fx: { rel: -2 }, note: '你隨口敷衍了幾句，媽媽嘆了口氣（家人關係 -2）。' },
    { label: '頂嘴吵架', fx: { rel: -8, mood: -4 }, note: '你和媽媽在電話裡吵了起來，掛斷後心裡很悶（家人關係 -8）。' } ] },
  { ok: function (s) { var t = s.love && s.love.ta; return !!t && t.stage === 'living' && !t.engaged; }, text: '爸媽問你：「同居這麼久了，打算什麼時候結婚？」', opts: [
    { label: '說正在規劃', fx: { rel: 3, mood: 1 }, note: '你說正在規劃，爸媽高興地叮囑你別讓對方等太久（家人關係 +3）。' },
    { label: '說還想再等等', fx: { rel: -2 }, note: '你說想再等等，爸媽有點擔心（家人關係 -2）。' } ] },
  { ok: function (s) { return !(s.work && s.work.job) && !s.biz && !(s.ent && s.ent.stage >= 2); }, text: '爸爸問你：「到底什麼時候找份穩定的工作？」', opts: [
    { label: '說正在找，也在進修', fx: { rel: 3 }, note: '你說正在找工作，爸爸點點頭，沒有再多說（家人關係 +3）。' },
    { label: '說這是我自己的事', fx: { rel: -6, mood: -3 }, note: '你頂了一句，電話那頭沉默了很久（家人關係 -6）。' } ] },
  { ok: function (s, f) { return f.rel >= 20 && s.day >= 8; }, text: '弟弟要繳學費，家裡還差 ¥3,000，你能幫忙嗎？', opts: [
    { label: '轉帳幫忙（¥3,000）', cost: 3000, fx: { rel: 10, mood: 2 }, note: '你轉了 ¥3,000 過去，媽媽在電話裡連聲道謝（家人關係 +10）。' },
    { label: '手頭也緊，婉拒', fx: { rel: -6 }, note: '你說手頭也緊，媽媽說沒事，語氣卻很勉強（家人關係 -6）。' } ] },
  { ok: function (s, f) { return !!s.ent && s.ent.stage >= 1 && f.rel >= 60; }, text: '爸媽偷偷看了你的演出，說要給你一點加油費。', opts: [
    { label: '收下並感謝', fx: { cash: 1500, rel: 4, mood: 4 }, note: '你收下了 ¥1,500 加油費，爸媽說會一直支持你（家人關係 +4）。' },
    { label: '婉拒，說自己賺得到', fx: { rel: 6, mood: 2 }, note: '你婉拒了，說自己能養活自己，爸媽又驕傲又心疼（家人關係 +6）。' } ] },
  { ok: function (s) { return !!(s.flags.found_underground || s.flags.joined_syndicate); }, text: '家人聽說你和灰線有牽連，要你馬上斷乾淨。', opts: [
    { label: '保證不再來往', fx: { rel: 3, mood: -1 }, note: '你向家人保證會小心，他們稍稍安心（家人關係 +3）。' },
    { label: '說這是我的選擇', fx: { rel: -8, mood: -3 }, note: '你堅持自己的選擇，家人氣得掛了電話（家人關係 -8）。' } ] }
];

NC.initFam = function (s) { if (!s.family) s.family = { rel: 50, event: null, last: 0, cut: false, loanDay: -99 }; };

// 每日結算：未回應的來電過期、關係冰點斷絕往來、隨機來電
NC.dayHooks.push(function (s) {
  var f, lines = [], list = [];
  NC.initFam(s); f = s.family;
  if (f.event) {
    f.event.age += 1;
    if (f.event.age >= 2) {
      f.rel = NC.clamp(f.rel - 4, 0, 100);
      f.event = null; f.last = s.day;
      lines.push('家裡的來電你一直沒有回應，家人有點寒心（家人關係 -4）。');
    }
  }
  if (!f.cut && f.rel <= 0) {
    f.cut = true; f.event = null;
    NC.change('mood', -10);
    lines.push('你和家人的關係降到了冰點，對方說不想再聯絡了（斷絕往來）。回到家可以試著備禮求和。');
  }
  if (f.cut) return lines;
  if (!f.event && s.day - f.last >= 4 && Math.random() < 0.3) {
    NC.FAM_EVENTS.forEach(function (ev, i) { if (ev.ok(s, f)) list.push(i); });
    if (list.length) {
      f.event = { i: NC.pick(list), age: 0 };
      lines.push('家裡來電了：' + NC.FAM_EVENTS[f.event.i].text);
    }
  }
  if (f.rel >= 80 && s.player.mood < 40 && Math.random() < 0.2) {
    NC.change('mood', 4);
    lines.push('家人傳來問候，你心裡暖了一點。');
  }
  return lines;
});

NC.actions = NC.actions || {};

NC.actions.famEvent = function (d) {
  var s = NC.state, f, ev, o;
  NC.initFam(s); f = s.family;
  if (!f.event || s.location !== 'rental') return;
  ev = NC.FAM_EVENTS[f.event.i];
  o = ev.opts[parseInt(d.i, 10)];
  if (!o) return;
  if (o.cost && s.player.cash < o.cost) { NC.addLog('現金不足，這個選擇要 ¥' + NC.fmt(o.cost) + '。'); return; }
  if (o.cost) NC.change('cash', -o.cost);
  Object.keys(o.fx || {}).forEach(function (k) {
    if (k === 'rel') f.rel = NC.clamp(f.rel + o.fx.rel, 0, 100);
    else NC.change(k, o.fx[k]);
  });
  NC.addLog(o.note);
  f.event = null; f.last = s.day;
  if (o.hours) NC.advanceHours(o.hours);
};

NC.actions.famBorrow = function () {
  var s = NC.state, f;
  NC.initFam(s); f = s.family;
  if (s.location !== 'rental' || f.cut || f.rel < 50) return;
  if (s.player.cash >= 2000) { NC.addLog('你手頭還過得去，不好意思向家人開口。'); return; }
  if (s.day - f.loanDay < 10) { NC.addLog('才剛向家裡借過錢，過幾天再說吧。'); return; }
  f.loanDay = s.day;
  f.rel = NC.clamp(f.rel - 6, 0, 100);
  NC.change('cash', 3000); NC.change('mood', -2);
  NC.addLog('你硬著頭皮向家人開了口，他們二話不說轉來 ¥3,000（家人關係 -6）。');
};

NC.actions.famReconcile = function () {
  var s = NC.state, f;
  NC.initFam(s); f = s.family;
  if (s.location !== 'rental' || !f.cut) return;
  if (s.player.cash < 2000) { NC.addLog('備禮要 ¥2,000，現金不足。'); return; }
  NC.change('cash', -2000); NC.change('mood', 5); NC.change('energy', -5);
  f.cut = false; f.rel = 25; f.last = s.day;
  NC.addLog('你帶著禮物回家道歉，父母沉默了很久，最後還是讓你進了門（家人關係回到 25）。');
  NC.advanceHours(3);
};

NC.famPanel = function () {
  var s = NC.state, f, ev, h;
  NC.initFam(s); f = s.family;
  h = `<div class='district'><h3>家人</h3><p>家人關係 <b>${Math.round(f.rel)}</b>/100${f.cut ? ' · 已斷絕往來' : ''}</p>`;
  if (f.cut) return h + `<button class='mini' data-act='famReconcile' ${s.player.cash < 2000 ? 'disabled' : ''}>備禮回家求和（¥2,000，3 小時）</button><p class='tag'>回去道歉並修復關係，關係會回到 25。</p></div>`;
  if (f.event) {
    ev = NC.FAM_EVENTS[f.event.i];
    h += `<div class='eventbox'><p>【家裡來電】${ev.text}（還有 ${2 - f.event.age} 天可以回應）</p>`;
    ev.opts.forEach(function (o, i) { h += `<button data-act='famEvent' data-i='${i}'>${o.label}</button> `; });
    h += `</div>`;
  }
  h += `<p><button class='mini' data-act='famBorrow' ${f.rel < 50 || s.player.cash >= 2000 || s.day - f.loanDay < 10 ? 'disabled' : ''}>向家人借 ¥3,000（關係 -6）</button></p>`;
  return h + `<p class='tag'>家人偶爾會來電：約吃飯、催婚、催找工作、要錢或支持你，要在家裡回應。關係歸零會斷絕往來；關係夠好、手頭很緊時能向家人借錢。</p></div>`;
};
NC.addPanel('rental', NC.famPanel);
