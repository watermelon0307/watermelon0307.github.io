window.NC = window.NC || {};

NC.wardrobePanel = function () {
  var s = NC.state, st, o, h;
  NC.initStyle(s);
  st = s.style;
  o = NC.outfit(st.wear);
  h = `<div class='district'><h3>衣櫃與形象</h3><p>目前穿著 <b>${o.name}</b> · 形象分 <b>${NC.imageScore(s)}</b> · 髮型 ${st.hair > 0 ? '還能維持 ' + st.hair + ' 天' : '沒有造型'} · 妝容 ${st.makeup ? '已化' : '素顏'} · 皮膚 ${Math.round(st.skin)}</p><p>`;
  NC.OUTFITS.forEach(function (x) {
    if (!st.owned[x.id]) return;
    h += `<button class='mini ${st.wear === x.id ? 'here' : ''}' data-act='styleWear' data-id='${x.id}' ${st.wear === x.id ? 'disabled' : ''}>${x.name}</button> `;
  });
  h += `</p><p><button class='mini' data-act='styleSelfMakeup' ${st.makeup || s.location !== 'rental' ? 'disabled' : ''}>在家自己化妝（免費，1 小時）</button></p>`;
  h += `<p class='tag'>` + NC.OUTFITS.filter(function (x) { return st.owned[x.id]; }).map(function (x) { return x.name + '：' + x.desc; }).join(' · ') + `</p>`;
  if (st.skin < 40) h += `<p class='tag'>皮膚狀態偏差，面試會被扣分，可以去星耀百貨做護膚療程。</p>`;
  if (st.makeupStreak >= 2) h += `<p class='tag'>連續化妝 ${st.makeupStreak} 天了，再連續下去皮膚會變差。</p>`;
  return h + `</div>`;
};

NC.outfitShop = function (at) {
  var s = NC.state, st, h, any = false;
  NC.initStyle(s);
  st = s.style;
  h = `<div class='district'><h3>${at === 'mall' ? '星耀百貨・服飾' : '舊貨市場・二手衣'}</h3><div class='places'>`;
  NC.OUTFITS.forEach(function (x) {
    var price;
    if (!x.cost || st.owned[x.id]) return;
    if (at === 'flea' && !x.flea) return;
    price = at === 'flea' ? Math.round(x.cost * 0.5) : x.cost;
    any = true;
    h += `<button data-act='styleBuy' data-id='${x.id}' data-at='${at}' ${s.player.cash < price ? 'disabled' : ''}>${x.name} ¥${NC.fmt(price)}<span class='small'>${x.desc}</span></button>`;
  });
  if (!any) h += `<p class='tag'>這裡能買的都買齊了。</p>`;
  return h + `</div></div>`;
};

NC.salonPanel = function () {
  var s = NC.state, h;
  NC.initStyle(s);
  h = `<div class='district'><h3>美髮美妝店</h3><div class='places'>`;
  Object.keys(NC.SALON).forEach(function (k) {
    var x = NC.SALON[k], note = k === 'hair' ? '維持 ' + x.days + ' 天' : (k === 'makeup' ? '今天有效' : '皮膚 +' + x.skin);
    h += `<button data-act='stylePro' data-k='${k}' ${s.player.cash < x.cost ? 'disabled' : ''}>${x.name} ¥${x.cost}<span class='small'>${x.hours} 小時 · ${note}</span></button>`;
  });
  return h + `</div></div>`;
};

NC.addPanel('rental', NC.wardrobePanel);
NC.addPanel('mall', NC.wardrobePanel);
NC.addPanel('mall', function () { return NC.outfitShop('mall'); });
NC.addPanel('mall', NC.salonPanel);
NC.addPanel('flea', function () { return NC.outfitShop('flea'); });
