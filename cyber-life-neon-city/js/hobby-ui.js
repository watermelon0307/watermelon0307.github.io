window.NC = window.NC || {};

NC.hobbyPanel = function (loc) {
  var s = NC.state, list = [], h;
  NC.initHobby(s);
  NC.HOBBIES.forEach(function (x) { if (x.at.indexOf(loc) >= 0) list.push(x); });
  if (!list.length) return '';
  h = `<div class='district'><h3>興趣</h3>`;
  if (s.hobby.tags.length) h += `<p class='tag'>人格標籤：${s.hobby.tags.join('、')}</p>`;
  h += `<div class='places'>`;
  list.forEach(function (x) {
    var lv = NC.hobbyLv(x.id), xp = s.hobby.xp[x.id] || 0, need = x.gear && !s.hobby.gear[x.id], done = s.hobby.last[x.id] === s.day;
    var next = lv < 5 ? ' · 下一級需 ' + NC.HOBBY_LV[lv + 1] : ' · 已滿級';
    var note = need ? '需要' + x.gear.name + '（星耀百貨 ¥' + NC.fmt(x.gear.cost) + '）' : x.desc;
    h += `<button data-act='hobby' data-k='${x.id}' ${need || done ? 'disabled' : ''}>${x.name} Lv.${lv}<span class='small'>${note}</span><span class='small'>經驗 ${xp}${next}${done ? ' · 今天練過了' : ''}</span></button>`;
  });
  return h + `</div></div>`;
};

NC.hobbyMallPanel = function () {
  var s = NC.state, h;
  NC.initHobby(s);
  h = `<div class='district'><h3>興趣用品</h3><div class='places'>`;
  NC.HOBBIES.forEach(function (x) {
    if (!x.gear) return;
    var own = s.hobby.gear[x.id];
    h += `<button data-act='hobbyBuy' data-k='${x.id}' ${own || s.player.cash < x.gear.cost ? 'disabled' : ''}>${x.gear.name}${own ? '（已擁有）' : ' ¥' + NC.fmt(x.gear.cost)}<span class='small'>${x.name}用</span></button>`;
  });
  return h + `</div></div>`;
};

['rental', 'plaza', 'beach', 'pier'].forEach(function (id) {
  NC.addPanel(id, function () { return NC.hobbyPanel(id); });
});
NC.addPanel('mall', NC.hobbyMallPanel);
