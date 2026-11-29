window.NC = window.NC || {};

NC.LOVE_HINTS = {
  friend: '好感 25 以上可以約會（傍晚到咖啡店、麵館、沙灘等地邀 TA），好感 40 以上在 TA 所在地可以表白。',
  dating: '好感 70 以上可以在家邀請 TA 同居；生日記得送禮，太久不聯絡好感會下降。',
  living: '好感 85 以上、準備 ¥5,000 戒指，可以在家求婚。同居時 TA 分擔 40% 租金，每晚心情 +2。',
  married: '婚後每晚心情 +3，感情依然需要經營。'
};

NC.lovePanel = function (loc) {
  var s = NC.state, L, t, pr, here, sp, h, b = '', ok, w;
  NC.initLove(s); L = s.love; t = L.ta;
  if (!t) {
    if (NC.MEET_SPOTS.indexOf(loc) < 0) return '';
    return `<div class='district'><h3>邂逅</h3><p><button class='mini' data-act='loveMeet' ${L.meetDay === s.day || s.day < L.cool ? 'disabled' : ''}>留意身邊的人（1 小時）</button></p><p class='tag'>咖啡店、沙灘、酒吧、廣場和麵館都有機會認識新的人，形象分越高、心情越好越容易。${s.day < L.cool ? '你還在調整心情，第 ' + L.cool + ' 天起才有心思認識新的人。' : ''}</p></div>`;
  }
  pr = NC.persona(t.pid);
  here = NC.taSpot(s) === loc;
  sp = NC.SPOTS[loc];
  if (!here && !sp && loc !== 'rental' && loc !== 'mall') return '';
  h = `<div class='district'><h3>感情・${t.name}</h3><p>${pr.name} · <b>${NC.STAGE_NAMES[t.stage]}</b>${t.engaged ? '（已訂婚）' : ''} · 好感 <b>${Math.round(t.aff)}</b>/100 · ${here ? '<b>TA 就在這裡</b>' : 'TA ' + NC.taWhere(s)}${t.bdayDay === s.day ? ' · 今天是 TA 的生日' : ''}</p><p>`;
  b += `<button class='mini' data-act='loveText' ${t.textDay === s.day ? 'disabled' : ''}>傳訊息（免費，好感 +2）</button> `;
  if (here) {
    b += `<button class='mini' data-act='loveChat' ${t.chatDay === s.day && t.chatN >= 2 ? 'disabled' : ''}>聊天（1 小時）</button> `;
    if (t.stage === 'friend' && t.aff >= 40) b += `<button class='mini' data-act='loveConfess' ${t.confessDay === s.day ? 'disabled' : ''}>表白</button> `;
  }
  if (sp && t.aff >= 25) {
    ok = s.hour >= 18 && s.hour <= 20 && t.dateDay !== s.day && s.player.cash >= sp.cost && NC.isOpen(NC.findPlace(loc).place, s.hour);
    b += `<button class='mini' data-act='loveDate' ${ok ? '' : 'disabled'}>邀 TA 約會（3 小時${sp.cost ? '，¥' + NC.fmt(sp.cost) : ''}，18:00–20:00 出發）</button> `;
  }
  if (loc === 'mall') {
    Object.keys(NC.GIFTS).forEach(function (k) {
      var g = NC.GIFTS[k];
      b += `<button class='mini' data-act='loveGift' data-k='${k}' ${t.giftDay === s.day || s.player.cash < g.cost ? 'disabled' : ''}>送${g.name} ¥${NC.fmt(g.cost)}</button> `;
    });
  }
  if (loc === 'rental') {
    if (t.stage === 'dating' && t.aff >= 70) b += `<button class='mini' data-act='loveMoveIn'>邀請 TA 同居</button> `;
    if (t.stage === 'living' && t.aff >= 85 && !t.engaged) b += `<button class='mini' data-act='loveProposal' ${s.player.cash < 5000 ? 'disabled' : ''}>求婚（戒指 ¥5,000）</button> `;
    b += `<button class='mini' data-act='loveBreak'>結束關係</button> `;
  }
  w = NC.WEDDINGS[loc];
  if (w && t.engaged && t.stage !== 'married') {
    b += `<button class='mini' data-act='loveWedding' data-k='${loc}' ${s.hour > 15 || s.player.cash < w.cost ? 'disabled' : ''}>籌辦${w.name}（¥${NC.fmt(w.cost)}，6 小時，15:00 前開始）</button> `;
  }
  return h + b + `</p><p class='tag'>${NC.LOVE_HINTS[t.stage]}${loc === 'mall' ? ' 每種人設有喜歡與討厭的禮物，送錯會扣分；生日當天送禮加倍。' : ''}</p></div>`;
};

NC.DISTRICTS.forEach(function (d) {
  d.places.forEach(function (pl) {
    NC.addPanel(pl.id, function () { return NC.lovePanel(pl.id); });
  });
});
