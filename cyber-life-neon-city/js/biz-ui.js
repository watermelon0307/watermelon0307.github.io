window.NC = window.NC || {};
NC.panels = NC.panels || {};
// 同一個地點可以疊加多個面板
NC.addPanel = function (loc, fn) {
  var prev = NC.panels[loc];
  NC.panels[loc] = function () { return (prev ? prev() : '') + fn(); };
};

NC.bizPanel = function (placeId) {
  var s = NC.state, b = s.biz, p = s.player, site = NC.site(placeId), h, w;
  NC.initWork(s); w = s.work;
  if (!b) {
    h = `<div class='district'><h3>創業・${site.name}</h3><p class='tag'>租金 ¥${site.rent}／天 · 人流 ×${site.traffic} · 啟動資金由個人積蓄支付${s.flags.bizExp ? ' · 有創業經驗，成本打折' : ''}</p><div class='places'>`;
    NC.INDUSTRIES.forEach(function (ind) {
      var cost = NC.startCost(s, ind), ok = p.cash >= cost && p.reputation >= ind.needRep && w.skill >= ind.needSkill;
      var need = (ind.needRep ? ' · 需聲望 ' + ind.needRep : '') + (ind.needSkill ? ' · 需技能 ' + ind.needSkill : '');
      h += `<button data-act='startBiz' data-ind='${ind.id}' data-site='${site.id}' ${ok ? '' : 'disabled'}>${ind.name}<span class='small'>啟動 ¥${NC.fmt(cost)}${need}</span></button>`;
    });
    return h + `</div></div>`;
  }
  if (b.site !== placeId) {
    return `<div class='district'><h3>創業</h3><p class='tag'>你的「${b.name}」開在${NC.site(b.site).name}，到那裡才能經營。</p></div>`;
  }
  var lv = NC.LEVELS[b.level], up = lv.up, m = NC.monthRev(b), last = b.hist[b.hist.length - 1];
  h = `<div class='district'><h3>${b.name}（${lv.name}${b.listed ? '・已上市' : ''}）</h3>`;
  h += `<p>口碑 <b>${Math.round(b.rep)}</b> · 近30天營收 <b>¥${NC.fmt(m)}</b> · 員工 ${b.staff.length}/${lv.staff}（平均能力 ${Math.round(NC.staffQ(b) * 100)}）· 預估每日客流 ${Math.round(NC.shopDemand(s, b))}${last ? ' · 昨日淨利 ¥' + NC.fmt(last.net) : ''}</p>`;
  h += `<p>定價：` + NC.PRICES.map(function (x, i) {
    return `<button class='mini ${b.price === i ? 'here' : ''}' data-act='setPrice' data-v='${i}'>${x.n}</button>`;
  }).join(' ') + ` · 進貨量：` + NC.STOCK_LV.map(function (x, i) {
    return `<button class='mini ${b.stock === i ? 'here' : ''}' data-act='setStock' data-v='${i}'>${x.n}</button>`;
  }).join(' ') + `</p>`;
  h += `<p><button class='mini' data-act='hireStaff'>招聘員工（1 小時）</button> <button class='mini' data-act='fireStaff'>辭退能力最低的員工</button> <button class='mini' data-act='promo' data-kind='flyer'>發傳單 ¥200</button> <button class='mini' data-act='promo' data-kind='star'>找網紅 ¥800</button> <button class='mini' data-act='closeBiz'>關店</button></p>`;
  if (up) {
    var label = b.level === 4 ? '申請上市' : '升級為' + NC.LEVELS[b.level + 1].name;
    h += `<p class='tag'>${label}：近30天營收 ¥${NC.fmt(up.rev)}、口碑 ${up.rep}、資金 ¥${NC.fmt(up.cost)}</p><button data-act='upgradeBiz'>${label}</button>`;
  }
  return h + `<p class='tag'>每天自動結算（營收 − 進貨 − 薪水 − 租金），你不在線也會照常營業。進貨量太少會缺貨，太多會浪費，人手不足也會流失客人。連續虧損 5 天或欠債過多會破產。</p></div>`;
};

['plaza', 'flea', 'beach'].forEach(function (id) {
  NC.addPanel(id, function () { return NC.bizPanel(id); });
});
