window.NC = window.NC || {};

NC.petsHome = function () {
  var s = NC.state, h;
  NC.initPets(s);
  h = `<div class='district'><h3>寵物</h3>`;
  if (!s.pets.list.length) return h + `<p class='tag'>你還沒有寵物。舊貨市場可以領養貓、狗和買鸚鵡，瀾核義體改造中心有機械寵物；寵物能穩定心情，壓力大時陪玩回血更快。</p></div>`;
  h += `<div class='places'>`;
  s.pets.list.forEach(function (p) {
    var t = NC.petType(p.type), fed = p.fed === s.day, mech = p.type === 'mech', verb = mech ? '保養' : '餵食';
    if (p.lost) {
      h += `<div class='homecard'><b>${p.name}</b> · 走失中<span class='small'>已走失 ${p.lostDays} 天，到中央廣場或海邊尋找，超過 6 天就找不回來了</span></div>`;
      return;
    }
    h += `<div class='homecard'><b>${p.name}</b>（${t.name}）${p.sick ? ' · 生病' : ''}<span class='small'>親密度 ${Math.round(p.bond)} · 今天${fed ? '已' : '還沒'}${verb}</span><p>`
      + `<button class='mini' data-act='petFeed' data-id='${p.id}' ${fed ? 'disabled' : ''}>${mech ? '保養 ¥100' : '餵食 ¥30'}</button> `
      + `<button class='mini' data-act='petPlay' data-id='${p.id}' ${p.played === s.day ? 'disabled' : ''}>陪玩（1 小時）</button> `
      + `<button class='mini' data-act='petGroom' data-id='${p.id}' ${p.groomed === s.day ? 'disabled' : ''}>梳理（1 小時）</button> `
      + (p.sick ? `<button class='mini' data-act='petVet' data-id='${p.id}'>看獸醫 ¥${t.vet}</button> ` : '')
      + `<button class='mini' data-act='petRelease' data-id='${p.id}'>送養</button></p></div>`;
  });
  return h + `</div></div>`;
};

NC.petAdoptPanel = function (loc) {
  var s = NC.state, full, h;
  NC.initPets(s);
  full = s.pets.list.length >= NC.MAX_PETS;
  h = `<div class='district'><h3>領養寵物</h3><p class='tag'>已養 ${s.pets.list.length}/${NC.MAX_PETS} 隻</p><div class='places'>`;
  NC.PET_TYPES.forEach(function (t) {
    if (t.where !== loc) return;
    h += `<button data-act='petAdopt' data-type='${t.id}' ${full || s.player.cash < t.cost ? 'disabled' : ''}>${t.name}${t.cost ? ' ¥' + NC.fmt(t.cost) : '（免費領養）'}<span class='small'>${t.desc}</span></button>`;
  });
  return h + `</div></div>`;
};

NC.petOutPanel = function () {
  var s = NC.state, btns = '';
  NC.initPets(s);
  s.pets.list.forEach(function (p) {
    var t = NC.petType(p.type);
    if (p.lost) btns += `<button class='mini' data-act='petSearch' data-id='${p.id}'>尋找走失的${p.name}（2 小時）</button> `;
    else if (t.walk) btns += `<button class='mini' data-act='petWalk' data-id='${p.id}' ${p.walked === s.day ? 'disabled' : ''}>遛${p.name}（2 小時）</button> `;
  });
  return btns ? `<div class='district'><h3>寵物外出</h3><p>${btns}</p></div>` : '';
};

NC.petBeachPanel = function () {
  return `<div class='district'><h3>潮間帶</h3><button data-act='petBeach'>在潮間帶翻找（1 小時）</button><p class='tag'>偶爾能撿到奇怪的發光小生物。</p></div>`;
};

NC.addPanel('rental', NC.petsHome);
NC.addPanel('flea', function () { return NC.petAdoptPanel('flea'); });
NC.addPanel('cyborg', function () { return NC.petAdoptPanel('cyborg'); });
NC.addPanel('plaza', NC.petOutPanel);
NC.addPanel('beach', NC.petOutPanel);
NC.addPanel('beach', NC.petBeachPanel);
