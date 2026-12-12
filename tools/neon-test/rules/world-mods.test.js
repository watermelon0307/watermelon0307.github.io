// 世界引擎：修正值 W.mods／W.mod 與場景擴充 W.decor（world-systems.md §1）
module.exports = async function (t) {
  t.section('修正值');
  const w = t.world({ coin: 1000, dist: 'core', age: 24 });
  const W = w.W;
  t.eq(W.mod('price', { dist: 'core' }), 1, '沒有人提供時是 1');
  W.mods.push(function (key, ctx) { return key === 'price' && ctx.dist === 'core' ? 0.8 : null; });
  W.mods.push(function (key) { return key === 'price' ? 0.5 : null; });
  t.eq(W.mod('price', { dist: 'core' }), 0.4, '多個提供者相乘');
  t.eq(W.mod('price', { dist: 'sea' }), 0.5, '條件不符的不算');
  t.eq(W.mod('wage'), 1, '別的 key 不受影響');
  W.mods.push(function (key) { return key === 'rent' ? 100 : null; });
  W.mods.push(function (key) { return key === 'sell' ? 0.001 : null; });
  t.eq([W.mod('rent'), W.mod('sell')], [4, 0.25], '結果限制在 0.25–4');
  W.mods.push(function (key) { if (key === 'crowd') throw new Error('boom'); return null; });
  W.mods.push(function (key) { return key === 'crowd' ? NaN : null; });
  W.mods.push(function (key) { return key === 'crowd' ? -3 : null; });
  t.eq(W.mod('crowd', {}), 1, '出錯、NaN、負數都略過');

  t.section('技能經驗的修正值');
  const w2 = t.world({ coin: 0, age: 24 });
  const xpOf = function (k) { const v = w2.H.snap().skill[k]; return v == null ? 0 : (typeof v === 'number' ? v : v.xp); };
  const xp0 = xpOf('cook');
  t.eq(w2.W.apply({ skill: { cook: 10 } }, '煮飯', 'test').ok, true, '沒有修正值時照原本的給');
  const xp1 = xpOf('cook');
  t.eq(xp1 - xp0, 10, '+10');
  w2.W.mods.push(function (key, ctx) { return key === 'xp' && ctx.skill === 'cook' ? 1.5 : null; });
  w2.W.apply({ skill: { cook: 10, paint: 10 } }, '煮飯', 'test');
  t.eq([xpOf('cook') - xp1, xpOf('paint')], [15, 10], '只有指定的技能乘 1.5');
  w2.W.mods.push(function (key) { return key === 'xp' ? 4 : null; });
  const before = xpOf('paint');
  t.eq(w2.W.apply({ skill: { paint: 50 } }, '畫畫', 'test').ok, true, '乘完超過上限也不會被本體退回');
  t.eq(xpOf('paint') - before, 60, '單次最多 60');

  t.section('場景擴充');
  const w3 = t.world({ age: 24 });
  t.eq(w3.W.decorOf('home.rooms', 'bed'), [], '沒有人提供時是空的');
  w3.W.decor.push(function (venueId, roomKey) { return venueId === 'home.rooms' && roomKey === 'bed' ? [{ code: 'X-1', name: '小夜燈', sprite: 'lamp' }, { code: 'X-1', name: '重複的' }, null, { name: '沒代號' }] : []; });
  w3.W.decor.push(function () { throw new Error('boom'); });
  w3.W.decor.push(function (venueId) { return venueId === 'home.rooms' ? [{ code: 'X-2', name: '貓', sprite: 'pet' }] : null; });
  t.eq(w3.W.decorOf('home.rooms', 'bed').map(function (o) { return o.code; }), ['X-1', 'X-2'], '合併、去重、略過壞資料與出錯的提供者');
  t.eq(w3.W.decorOf('core.mall', '1f'), [], '別的場所不受影響');
};
