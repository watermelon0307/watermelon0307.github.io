window.NC = window.NC || {};

NC.entHeader = function (e) {
  return `<p>階段 <b>${NC.ENT_STAGES[e.stage]}</b> · 粉絲 <b>${NC.fmt(e.fans)}</b> · 聲樂 ${Math.round(e.vocal)} · 舞蹈 ${Math.round(e.dance)} · 表演 ${Math.round(e.act)}</p>`;
};

NC.crisisBox = function (e) {
  if (!e.scandal) return '';
  var sc = NC.SCANDALS[e.scandal.i];
  var h = `<div class='eventbox'><p>【黑料危機】${sc.name}，要在 ${2 - e.scandal.days} 天內表態，否則會被當成默認。</p>`;
  sc.opts.forEach(function (o, i) { h += `<button data-act='entCrisis' data-o='${i}'>${o.label}</button> `; });
  return h + `</div>`;
};

NC.addPanel('media', function () {
  var s = NC.state, e, h;
  NC.initEnt(s); e = s.ent;
  h = `<div class='district'><h3>星曜傳媒大樓・演藝之路</h3>` + NC.entHeader(e) + NC.crisisBox(e);
  if (e.stage < 2) {
    if (e.audit < 0) {
      h += `<p><button data-act='entRegister'>報名《霓虹之星》選秀</button></p>`;
    } else {
      h += `<p class='tag'>選秀進度：` + NC.AUDITION.map(function (n, i) { return (i < e.audit ? '✔ ' : '') + n; }).join(' → ') + `</p><p><button data-act='entAudition' ${e.tried === s.day ? 'disabled' : ''}>參加${NC.AUDITION[e.audit]}（每天一次，2 小時）</button></p>`;
    }
    if (s.flags.scout && e.stage === 0) h += `<p><button data-act='entSign' data-how='scout'>接受星探簽約（直接進入公演關卡）</button></p>`;
    if (e.fans >= 500) h += `<p><button data-act='entSign' data-how='streamer'>以網紅身分簽約出道（粉絲已達 500）</button></p>`;
  }
  h += `<p>基礎訓練${e.stage === 0 ? '（學費 ¥150）' : '（免費）'}：` + Object.keys(NC.SKILLS).map(function (k) {
    return `<button class='mini' data-act='entTrain' data-k='${k}'>${NC.SKILLS[k]}課 3 小時</button>`;
  }).join(' ') + `</p>`;
  return h + `</div>`;
});

NC.addPanel('studio', function () {
  var s = NC.state, e, h;
  NC.initEnt(s); e = s.ent;
  h = `<div class='district'><h3>錄音棚／攝影棚・通告</h3>` + NC.entHeader(e) + NC.crisisBox(e);
  if (e.stage < 1) return h + `<p class='tag'>你還不是藝人，先去星曜傳媒大樓報名選秀。</p></div>`;
  h += `<div class='places'>`;
  NC.GIGS.forEach(function (g) {
    var ok = e.stage >= g.stage && e.lastGig !== s.day;
    h += `<button data-act='entGig' data-id='${g.id}' ${ok ? '' : 'disabled'}>${g.name}<span class='small'>約 ¥${g.pay} · 粉絲 +${g.fans} · ${g.hours} 小時${e.stage < g.stage ? ' · 需' + NC.ENT_STAGES[g.stage] : ''}</span></button>`;
  });
  return h + `</div><p class='tag'>每天只能趕一個通告；超過三天沒有通告，粉絲會慢慢流失。</p></div>`;
});

NC.addPanel('arena', function () {
  var s = NC.state, e, h;
  NC.initEnt(s); e = s.ent;
  h = `<div class='district'><h3>霓虹體育館・演唱會</h3>` + NC.entHeader(e);
  if (e.stage < 2) return h + `<p class='tag'>出道後才能開演唱會。</p></div>`;
  h += `<div class='places'>`;
  NC.CONCERTS.forEach(function (c, i) {
    var ok = e.fans >= c.fans && s.player.cash >= c.cost && e.concertDay !== s.day;
    h += `<button data-act='entConcert' data-i='${i}' ${ok ? '' : 'disabled'}>${c.name}<span class='small'>需粉絲 ${NC.fmt(c.fans)} · 場地費 ¥${NC.fmt(c.cost)} · 票價 ¥${c.price}</span></button>`;
  });
  return h + `</div><p class='tag'>演唱會 4 小時、體力 -40，需在 20:00 前到場；已開 ${e.concerts} 場。</p></div>`;
});

NC.addPanel('plaza', function () {
  return `<div class='district'><h3>街頭表演</h3><button data-act='entBusk'>街頭表演（2 小時，賺打賞並累積路人粉）</button></div>`;
});

NC.addPanel('rental', function () {
  var s = NC.state, e;
  NC.initEnt(s); e = s.ent;
  return `<div class='district'><h3>直播與演藝</h3>` + NC.entHeader(e) + NC.crisisBox(e) + `<button data-act='entLive'>開直播（2 小時，累積粉絲）</button></div>`;
});
