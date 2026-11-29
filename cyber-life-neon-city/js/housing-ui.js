window.NC = window.NC || {};

NC.homeInfoPanel = function () {
  var s = NC.state, h, hm, own, ev, html;
  NC.initHome(s); h = s.home; hm = NC.homeById(h.cur);
  own = h.owned[hm.id] !== undefined;
  html = `<div class='district'><h3>居住・${hm.name}</h3><p>${own ? '自有房產，不用付租金' : '租金 ¥' + NC.fmt(hm.rent) + '／天'} · 每晚心情 +${hm.mood} · 房價指數 ${Math.round(h.idx * 100)}</p>`;
  if (h.event) {
    ev = NC.HOME_EVENTS[h.event.i];
    html += `<div class='eventbox'><p>【家裡出事】${ev.text}</p><button data-act='homeFix' data-how='self'>自己動手修（體力 -15）</button> <button data-act='homeFix' data-how='pro'>請師傅（¥${ev.fix}）</button> <button data-act='homeFix' data-how='skip'>先不管</button></div>`;
  }
  html += `<p>家具：` + NC.FURNITURE.map(function (f) {
    var has = h.furn.indexOf(f.id) >= 0;
    return has ? `<button class='mini here' disabled>${f.name}（已擁有）</button>` : `<button class='mini' data-act='buyFurn' data-id='${f.id}'>${f.name} ¥${NC.fmt(f.cost)}</button>`;
  }).join(' ') + `</p><p class='tag'>` + NC.FURNITURE.map(function (f) { return f.name + '：' + f.desc; }).join(' · ') + `</p></div>`;
  return html;
};

NC.homeMarketPanel = function () {
  var s = NC.state, h, html;
  NC.initHome(s); h = s.home;
  html = `<div class='district'><h3>房產與搬家</h3><p class='tag'>房價指數 ${Math.round(h.idx * 100)}（跟著地產新聞漲跌）· 搬家費 ¥${NC.fmt(300 + h.furn.length * 100)}，傢俱會一起搬走 · 租金每天自動扣款，連續 5 天欠租會被趕回舊巷</p><div class='places'>`;
  NC.HOMES.forEach(function (hm) {
    var cur = h.cur === hm.id, owned = h.owned[hm.id] !== undefined, val = hm.price ? NC.homeValue(hm) : 0, btn = '';
    if (!cur) btn += `<button class='mini' data-act='moveHome' data-id='${hm.id}'>搬進去${owned ? '（自有）' : '（租）'}</button> `;
    if (hm.price && !owned) btn += `<button class='mini' data-act='buyHome' data-id='${hm.id}'>購買 ¥${NC.fmt(val)}</button> `;
    if (owned && !cur) btn += `<button class='mini' data-act='sellHome' data-id='${hm.id}'>出售 ¥${NC.fmt(val)}</button>`;
    html += `<div class='homecard'><b>${hm.name}</b>${cur ? ' · 目前居住' : ''}${owned ? ' · 自有' : ''}<span class='small'>${hm.desc}</span><p>租金 ¥${NC.fmt(hm.rent)}／天${hm.price ? ' · 市價 ¥' + NC.fmt(val) : ' · 不出售'}${owned ? ' · 買入價 ¥' + NC.fmt(h.owned[hm.id]) : ''}</p><p>${btn}</p></div>`;
  });
  return html + `</div></div>`;
};

NC.addPanel('rental', NC.homeInfoPanel);
NC.addPanel('rental', NC.homeMarketPanel);
NC.addPanel('villa', NC.homeMarketPanel);
