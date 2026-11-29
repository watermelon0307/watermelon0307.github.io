window.NC = window.NC || {};
NC.PET_TYPES = [
  { id: 'cat', name: '貓', cost: 0, where: 'flea', walk: true, vet: 300, desc: '舊貨市場旁的流浪貓，領養免費' },
  { id: 'dog', name: '狗', cost: 800, where: 'flea', walk: true, vet: 400, desc: '活潑黏人，每天要遛，偶爾被鄰居嫌吵' },
  { id: 'parrot', name: '鸚鵡', cost: 1500, where: 'flea', walk: false, vet: 350, desc: '會學你說話，也會把秘密說出去' },
  { id: 'mech', name: '機械寵物', cost: 6000, where: 'cyborg', walk: false, vet: 800, desc: '瀾核限量款，不吃飯但要定期保養' },
  { id: 'shell', name: '海邊小生物', cost: 0, where: null, walk: false, vet: 250, desc: '在潮間帶撿到的發光小東西' }
];
NC.MAX_PETS = 3;
NC.petType = function (id) {
  for (var i = 0; i < NC.PET_TYPES.length; i++) if (NC.PET_TYPES[i].id === id) return NC.PET_TYPES[i];
  return NC.PET_TYPES[0];
};
NC.initPets = function (s) { if (!s.pets) s.pets = { list: [], n: 0 }; };
NC.makePet = function (typeId, prefix) {
  var s = NC.state, t = NC.petType(typeId), p;
  NC.initPets(s);
  s.pets.n += 1;
  p = { id: s.pets.n, type: typeId, name: (prefix || '') + t.name + s.pets.n, bond: 30, fed: s.day, groomed: 0, played: 0, walked: 0, hunger: 0, sick: false, sickDays: 0, lost: false, lostDays: 0, age: 0 };
  s.pets.list.push(p);
  return p;
};

// 每日結算：餵食與飢餓、生病、走失、鄰居投訴、生寶寶，以及寵物帶來的心情加成
NC.dayHooks.push(function (s) {
  NC.initPets(s);
  var lines = [], cheer = 0, born = [], pets = s.pets.list;
  pets.forEach(function (p) {
    var t = NC.petType(p.type), r = Math.random();
    if (p.lost) {
      p.lostDays += 1;
      if (p.lostDays >= 6) { p.gone = true; lines.push(p.name + '失蹤太久，再也沒有回來。'); }
      return;
    }
    p.age += 1;
    p.hunger = p.fed === s.day - 1 ? 0 : p.hunger + 1;
    if (p.hunger >= 2) { p.bond = NC.clamp(p.bond - 3, 0, 100); lines.push(p.name + '餓著肚子，對你有點失望。'); }
    if (p.hunger >= 3 && !p.sick) { p.sick = true; p.sickDays = 0; lines.push(p.name + '餓出病來了，快請獸醫。'); }
    if (p.sick) { p.sickDays += 1; p.bond = NC.clamp(p.bond - 2, 0, 100); cheer -= 1; }
    else if (p.bond >= 30) cheer += 1;
    if (r < 0.04) {
      if (!p.sick) { p.sick = true; p.sickDays = 0; lines.push(p.name + '病懨懨的，好像生病了。'); }
    } else if (r < 0.07 && t.walk) {
      p.lost = true; p.lostDays = 0;
      lines.push(p.name + '跑丟了！去中央廣場或海邊找找。');
    } else if (r < 0.10 && (p.type === 'dog' || p.type === 'parrot')) {
      NC.change('reputation', -1); NC.change('mood', -2);
      lines.push('鄰居投訴' + p.name + '太吵，你被敲了門。');
    } else if (r < 0.12 && p.bond >= 70 && t.walk && pets.length + born.length < NC.MAX_PETS) {
      born.push(p.type);
      lines.push(p.name + '生了一窩小寶寶，你留下了一隻。');
    }
    if (p.type === 'mech' && p.bond >= 60 && !s.flags.mech_secret) {
      s.flags.mech_secret = true;
      s.flags.found_backdoor = true;
      lines.push('機械寵物的核心閃了一下，內建序號指向瀾核科技園區的數據機房後門。你解鎖了新地點。');
    }
    if (p.bond <= 0) { p.gone = true; lines.push(p.name + '對你徹底失望，被鄰居領走了。'); }
  });
  born.forEach(function (ty) { NC.makePet(ty, '小'); });
  s.pets.list = s.pets.list.filter(function (p) { return !p.gone; });
  if (cheer) NC.change('mood', NC.clamp(cheer, -3, 3));
  return lines;
});
