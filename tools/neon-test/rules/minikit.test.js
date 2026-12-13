/* 新霓市・小遊戲工具（os/neon/mini/kit.js）的規則測試——不用瀏覽器
 *   node tools/neon-test/rules.js minikit
 * 測的是純規則：結算要套用的 fx 怎麼組（花費＋成品＋技能經驗＋薪水＋門檻獎勵）、門檻、快速完成的分數、
 * 對單（orderMatch）、分數小工具、存檔資料的修補與上限、載入器、def 的檢查。
 * 外殼（說明卡、暫停、離開、結算卡）要有畫面，在瀏覽器測：node tools/neon-test/minismoke.mjs <遊戲名>
 */
'use strict';

module.exports = async function (t) {
  const KIT = 'os/neon/mini/kit.js';
  const mk = (o, files) => t.world(Object.assign({}, o, { files: (files || ['os/neon/lib.js']).concat([KIT]) }));
  const j = (v) => JSON.parse(JSON.stringify(v));
  // 物件的鍵排好再比（fx 裡鍵的先後不重要）
  const srt = (v) => (Array.isArray(v) ? v.map(srt) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => { o[k] = srt(v[k]); return o; }, {}) : v);

  t.section('檔案的共同規則');
  t.lint(KIT);
  {
    const src = t.read(KIT);
    t.ok(!/\b(let|const)\s/.test(src.replace(/\/\/[^\n]*/g, '').replace(/'[^'\n]*'/g, "''")) && !/=>/.test(src.replace(/'[^'\n]*'/g, "''").replace(/\/\/[^\n]*/g, '')), 'ES5 寫法：沒有 let／const／箭頭函式');
    t.ok(/^\(function \(\) \{\n {2}'use strict';/m.test(src), "包在 IIFE 裡，第一行就是 'use strict'");
  }

  t.section('在沒有 document 的環境載入；不動原本的東西');
  const w = mk({}, ['os/neon/lib.js', 'os/neon/mini-toast.js', 'os/neon/mini-drink.js']);
  const NM = w.window.NeonMini, K = NM.kit, R = K.R;
  t.eq(w.warns.concat(w.errors), [], '載入時沒有警告或錯誤');
  t.ok(K && K.v === 1 && typeof NM.load === 'function' && typeof NM.has === 'function', 'NeonMini.kit、NeonMini.load、NeonMini.has 都在');
  t.ok(NM.toast && typeof NM.toast.open === 'function' && NM.drink && typeof NM.drink.open === 'function' && NM._kit, '原本的 toast、drink、_kit 都還在');
  {
    const toast = NM.toast, old = NM._kit, kit = NM.kit;
    require('vm').runInContext(t.read(KIT), w.ctx, { filename: KIT });
    t.ok(NM.kit === kit && NM.toast === toast && NM._kit === old, '同一頁載兩次：第二次什麼都不做');
    t.ok(w.mods.filter((m) => m.id === 'mini2').length === 1, "本體模組 'mini2' 只登記一次");
  }
  t.ok(w.window.NeonMini.kit.run('x', { modes: { a: { n: 'a', make() {} } } }, {}) === null, '沒有畫面的環境：kit.run 回傳 null，不會出錯');

  t.section('小工具：clamp、hash、seq（同一個種子同一串數字）');
  t.eq([K.clamp(5, 0, 3), K.clamp(-1, 0, 3), K.clamp('x', 2, 3), K.clamp(2.5, 0, 3)], [3, 0, 2, 2.5], 'clamp');
  t.ok(K.hash('abc') === K.hash('abc') && K.hash('abc') !== K.hash('abd') && /^[0-9a-z]{7}$/.test(K.hash('abc')), 'hash：7 碼、同字串同結果');
  {
    const a = K.seq('seed-1'), b = K.seq('seed-1'), c = K.seq('seed-2');
    const A = [a(), a(), a(), a()], B = [b(), b(), b(), b()], C = [c(), c(), c(), c()];
    t.eq(A, B, 'seq：同一個種子每次一樣');
    t.ok(JSON.stringify(A) !== JSON.stringify(C) && A.every((v) => v >= 0 && v < 1), 'seq：不同種子不一樣；數字在 0–1');
    const r = K.seq('x'); let ok = true; const seen = {};
    for (let i = 0; i < 300; i++) { const v = r.int(3, 7); if (v < 3 || v > 7 || Math.round(v) !== v) ok = false; seen[v] = 1; }
    t.ok(ok && Object.keys(seen).length === 5, 'seq.int(3, 7)：整數、兩端都會出現');
    const arr = [1, 2, 3, 4, 5, 6], sh = r.shuffle(arr), sm = r.sample(arr, 3);
    t.ok(arr.join() === '1,2,3,4,5,6' && sh.slice().sort().join() === '1,2,3,4,5,6' && sm.length === 3 && new Set(sm).size === 3 && sm.every((v) => arr.indexOf(v) >= 0), 'seq.shuffle／sample：不改原陣列、不重複');
    t.ok(arr.indexOf(r.pick(arr)) >= 0 && r.pick([]) === undefined && r.chance(1) === true && r.chance(0) === false, 'seq.pick／chance');
    // 有沒有世界引擎，同一個種子都要出同一串（題目不會因為載入順序不同而變）
    const solo = t.fake.makeWorld({}); solo.load(KIT);
    const s1 = solo.window.NeonMini.kit.seq('seed-1');
    t.eq([s1(), s1(), s1(), s1()], A, '沒有 NeonWorld 時 seq 出來的數字跟有的時候一樣');
    t.ok(solo.window.NeonMini.kit.rec('work', 'cashier').n === 0 && solo.window.NeonMini.kit.unlock('a', 'b') === true && solo.H.ext('mini2').u['a.b'] === 1, '沒有 NeonWorld 時：存檔直接走本體的 ext／setExt');
  }

  t.section('技能、評語、快速完成的分數');
  t.eq([R.lv(0), R.lv(11), R.lv(12), R.lv(48), R.lv(12 * 99 * 99), R.lv(1e9)], [1, 1, 2, 3, 100, 100], '技能等級＝1＋floor(sqrt(xp／12))，最高 100');
  t.eq([0, 12, 108, 191, 192].map((xp) => R.lv(xp)), [0, 12, 108, 191, 192].map((xp) => t.fake.skillLv(xp)), '跟本體算的等級一樣');
  t.eq([R.skillKeys('biz'), R.skillKeys(['biz', 'lang']), R.skillKeys({ cook: 0.7, craft: 0.3 }), R.skillKeys('nope'), R.skillKeys(null)], [{ biz: 1 }, { biz: 1, lang: 1 }, { cook: 0.7, craft: 0.3 }, {}, {}], 'skillKeys：字串／陣列／權重；不認得的丟掉');
  t.eq([R.skillLv({ skill: { biz: 48 } }, 'biz'), R.skillLv({}, 'biz'), R.skillLv({ skill: { cook: 300 } }, { cook: 0.7, craft: 0.3 })], [3, 1, 6], 'skillLv：看第一個技能');
  t.eq([100, 90, 89, 75, 74, 55, 54, 35, 34, 0].map((s) => R.grade(s).k), ['S', 'S', 'A', 'A', 'B', 'B', 'C', 'C', 'D', 'D'], '評語門檻：90／75／55／35');
  t.eq([[1, 80], [5, 80], [9, 80], [20, 80], [5, 29], [5, 14], [1, 5], [0, 80], [1, undefined]].map((a) => R.quickScore(a[0], a[1])), [44, 60, 75, 75, 50, 40, 24, 44, 44], '快速完成：40＋4×等級（最高 75）；精力 <30 扣 10、<15 再扣 10');
  t.ok([1, 3, 8, 30, 100].every((lv) => [0, 10, 50, 100].every((en) => { const s = R.quickScore(lv, en); return s >= 20 && s <= 75 && Math.round(s) === s; })), '快速完成的分數永遠在 20–75');

  t.section('技能經驗');
  t.eq([R.xpBase({ min: 30 }), R.xpBase({ min: 5 }), R.xpBase({ min: 240 }), R.xpBase({ xp: 25, min: 30 }), R.xpBase({ xp: 999 }), R.xpBase({ xp: 0, min: 60 }), R.xpBase({})], [12, 4, 40, 25, 60, 0, 4], '基本經驗：分鐘 × 0.4（4–40），或自己指定 xp（最多 60）');
  const M30 = { min: 30, skill: 'biz' };
  t.eq([100, 50, 5, 4, 0].map((s) => R.xpFor(M30, s, false, 1)), [{ biz: 12 }, { biz: 8 }, { biz: 5 }, {}, {}], '照分數打折：100 分全拿、50 分 70%、不到 5 分沒有');
  t.eq([R.xpFor(M30, 100, true, 1), R.xpFor(M30, 100, false, 3), R.xpFor(M30, 100, true, 3)], [{ biz: 6 }, { biz: 16 }, { biz: 8 }], '快速完成減半；難度每高一級多 15%');
  t.eq(R.xpFor({ min: 60, skill: { cook: 0.7, craft: 0.3 } }, 100, false, 1), { cook: 17, craft: 7 }, '兩個技能照權重分');
  t.eq([R.xpFor({ min: 30 }, 100, false, 1), R.xpFor({ xp: 0, skill: 'biz' }, 100, false, 1), R.xpFor({ xp: 60, skill: 'biz' }, 100, false, 9)], [{}, {}, { biz: 60 }], '沒有技能就沒有經驗；單次最多 60');

  t.section('門檻獎勵 tiers');
  {
    const tiers = [[80, { coin: 50, inv: { 'cvs.bento': 1 } }], [50, { coin: 20 }], [0, { coin: 5 }]];
    t.eq([100, 80, 79, 50, 49, 0].map((s) => R.tierFx(tiers, s)), [tiers[0][1], tiers[0][1], tiers[1][1], tiers[1][1], tiers[2][1], tiers[2][1]], '拿「分數達到的最高那一檔」');
    t.eq([R.tierFx([[60, { coin: 9 }]], 59), R.tierFx(null, 100), R.tierFx([[50, 'x'], ['a']], 100)], [null, null, null], '沒達到任何一檔、沒有 tiers、格式不對 → 沒有');
    t.eq(R.tierFx([[0, { coin: 5 }], [80, { coin: 50 }], [50, { coin: 20 }]], 90), { coin: 50 }, '順序亂寫也一樣');
    const got = R.tierFx(tiers, 100); got.coin = 999; got.inv['cvs.bento'] = 9;
    t.eq(tiers[0][1], { coin: 50, inv: { 'cvs.bento': 1 } }, '回傳的是複本，不會改到原本的設定');
  }

  t.section('fx 的合併、夾值、上限檢查');
  t.eq(R.mergeFx({ coin: -20, min: 30, inv: { a: -1 } }, { coin: 50, skill: { biz: 5 }, inv: { a: 1, b: 2 } }, null, { flags: { 'x.y': 1 } }, { flags: { 'x.y': 2 }, items: [{ id: 'i1', n: '一' }] }, { items: [{ id: 'i1', n: '重複' }, { id: 'i2', n: '二' }] }),
    { coin: 30, min: 30, inv: { b: 2 }, skill: { biz: 5 }, flags: { 'x.y': 2 }, items: [{ id: 'i1', n: '一' }, { id: 'i2', n: '二' }] }, 'mergeFx：數字相加、加到 0 的拿掉、flags 後蓋前、items 不重複');
  {
    const a = { coin: 5, inv: { x: 1 } }, b = { coin: 1, inv: { x: 2 } }; R.mergeFx(a, b);
    t.eq([a, b], [{ coin: 5, inv: { x: 1 } }, { coin: 1, inv: { x: 2 } }], 'mergeFx 不改到傳進來的物件');
  }
  t.eq(R.clampFx({ coin: 99999, en: 80, food: -99, min: 999, ap: 7, skill: { biz: 500, cook: 0 }, attr: { cha: 9 }, rep: { core: -99 }, inv: { a: 99, b: 0 }, fans: 1e9, clues: 9 }),
    { coin: 20000, en: 40, food: -40, min: 240, ap: 3, skill: { biz: 60 }, attr: { cha: 3 }, rep: { core: -10 }, inv: { a: 30 }, fans: 50000, clues: 3 }, 'clampFx：拿到的夾在本體單次上限內');
  t.eq(R.clampFx({ coin: -25000, inv: { a: -99 } }), { coin: -25000, inv: { a: -99 } }, 'clampFx：要扣的不會偷偷變少（扣太多交給本體拒絕）');
  {
    const samples = [{}, { coin: 20000 }, { coin: 20001 }, { coin: -20000 }, { coin: 1.5 }, { en: 40 }, { en: 41 }, { food: -40.5 }, { mood: 'x' }, { min: 240 }, { min: 241 }, { min: -1 }, { ap: 3 }, { ap: 4 }, { ap: -1 }, { fans: 50000 }, { fans: 50001 }, { clues: 3 }, { clues: 4 },
      { skill: { biz: 60 } }, { skill: { biz: 61 } }, { skill: { nope: 1 } }, { skill: { biz: -1 } }, { skill: [] }, { attr: { cha: 3 } }, { attr: { cha: 4 } }, { attr: { zzz: 1 } }, { rep: { core: 10 } }, { rep: { core: 11 } }, { rep: { mars: 1 } }, { ta: { yan: 10 } }, { ta: { yan: 11 } },
      { inv: { 'a.b': 30 } }, { inv: { 'a.b': 31 } }, { inv: { 'bad id': 1 } }, { inv: { a: 1.5 } }, { inv: Object.fromEntries(Array.from({ length: 13 }, (_, i) => ['k' + i, 1])) }, { inv: Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['k' + i, 1])) },
      { items: [{ id: 'i1', n: '一' }] }, { items: [{ id: 'i1' }] }, { items: [1, 2, 3, 4, 5, 6].map((i) => ({ id: 'i' + i, n: 'x' })) }, { itemsDel: ['i1'] }, { flags: { 'a.b': true } }, { flags: { '9bad': 1 } }, { flags: { 'a.b': { x: 1 } } }, { zzz: 1 }];
    const diff = samples.filter((fx) => (R.fxErr(fx) === '') !== (t.fake.fxErr(fx) === ''));
    t.eq(diff, [], 'fxErr 跟本體的單次上限判斷一致（' + samples.length + ' 個例子，過與不過都一樣）');
    t.ok(R.fxErr(null) !== '' && R.fxErr([]) !== '', 'fxErr：不是物件就說不對');
  }

  t.section('花費 costFx、成品 itemFx');
  t.eq(R.costFx({ min: 30, ap: 1, cost: { coin: 20, inv: { 'bread.white': 1, 'x.y': 0 } } }), { min: 30, ap: 1, coin: -20, inv: { 'bread.white': -1 } }, '花費：時間、行動力、霓幣（負的）、材料（負的）');
  t.eq([R.costFx({}), R.costFx({ min: 999, ap: 9 }), R.costFx({ min: 30 }, { min: 45, ap: 2 }), R.costFx({ min: 30, cost: { coin: 5 } }, { cost: { coin: 9 } })], [{}, { min: 240, ap: 3 }, { min: 45, ap: 2 }, { min: 30, coin: -9 }], '沒寫就不花；超過上限夾住；呼叫端可以蓋掉 min／ap／cost');
  t.eq([R.costFx({ min: 10, cost: (c) => ({ coin: c.level * 10 }) }, null, { level: 3 }), R.costFx({ min: 10, cost: () => { throw new Error('x'); } })], [{ min: 10, coin: -30 }, { min: 10 }], '花費可以是函式（看難度…）；函式出錯就當沒有');
  t.eq(R.itemFx({ id: 'cvs.bento', n: 2 }), { inv: { 'cvs.bento': 2 } }, '成品預設進背包');
  t.eq(R.itemFx([{ id: 'a.b' }, { id: 'a.b', n: 99 }, null, { n: 3 }]), { inv: { 'a.b': 31 } }, '成品陣列：同一樣加起來；沒有代號的略過');
  t.eq(R.itemFx({ id: 'art.sunset', unique: true, name: '夕陽', cat: '畫作', note: '第一張' }, '畫室'), { items: [{ id: 'art.sunset', n: '夕陽', cat: '畫作', from: '畫室', note: '第一張', rare: '' }] }, 'unique: true → 進收藏（items）');
  t.eq(Object.keys(R.itemFx([1, 2, 3, 4, 5, 6].map((i) => ({ id: 'k.' + i }))).inv).length, 4, '一次最多 4 樣成品');

  t.section('一次結算要套用的 fx：buildFx');
  const MODE = { n: '做便當', min: 30, ap: 1, skill: 'cook', cost: { coin: 20, inv: { 'bread.white': 1 } }, tiers: [[80, { mood: 6 }], [0, { mood: 2 }]] };
  {
    const calls = [];
    const b = R.buildFx({ mode: MODE, score: 85, level: 2, modeKey: 'bento', result: { score: 85, item: { id: 'cvs.bento', n: 1 }, fx: { food: 5 } }, reward: (s, info) => { calls.push([s, info]); return { coin: s * 2 }; }, tiers: [[80, { fans: 3 }], [50, { fans: 1 }]] });
    t.eq(srt(b.fx), srt({ coin: 150, mood: 6, food: 5, fans: 3, ap: 1, min: 30, inv: { 'bread.white': -1, 'cvs.bento': 1 }, skill: { cook: 13 } }), '花費＋成品＋技能經驗＋reward(分數)＋模式的門檻＋呼叫端的門檻＋遊戲自己的 fx，合成一份');
    t.eq(b.cost, { min: 30, ap: 1, coin: -20, inv: { 'bread.white': -1 } }, 'cost 是純花費（說明卡用）');
    t.eq(srt(b.gain), srt({ coin: 170, mood: 6, food: 5, fans: 3, inv: { 'cvs.bento': 1 }, skill: { cook: 13 } }), 'gain 是拿到的');
    t.eq(calls, [[85, { quick: false, level: 2, mode: 'bento' }]], 'reward 只呼叫一次：reward(分數, { quick, level, mode })');
    t.eq(R.fxErr(b.fx), '', '組出來的 fx 在本體單次上限內');
    const q = R.buildFx({ mode: MODE, score: 48, quick: true, level: 1, result: { score: 48 }, reward: (s) => ({ coin: s * 2 }) });
    t.eq(srt(q.fx), srt({ coin: 76, mood: 2, ap: 1, min: 30, inv: { 'bread.white': -1 }, skill: { cook: 4 } }), '快速完成：分數低所以薪水、門檻都少，技能經驗再減半；花費一樣');
    t.eq(srt(R.buildFx({ mode: MODE, score: 0, result: {} }).fx), srt({ coin: -20, mood: 2, ap: 1, min: 30, inv: { 'bread.white': -1 } }), '0 分：花費照扣、沒有技能經驗');
    t.eq(R.buildFx({ mode: { min: 10 }, score: 90, reward: () => { throw new Error('壞掉的 reward'); } }).fx, { min: 10 }, 'reward 出錯：當成沒有獎勵，不會讓結算壞掉');
    t.ok(w.warns.some((x) => x.indexOf('reward') >= 0), 'reward 出錯會印警告'); w.warns.length = 0;
    t.eq(R.buildFx({ mode: { min: 10 }, score: 90, reward: () => 'x' }).fx, { min: 10 }, 'reward 回傳的不是物件：忽略');
    t.eq(srt(R.buildFx({ mode: { min: 10, skill: 'biz', xp: 60 }, score: 100, level: 3, reward: () => ({ coin: 99999, skill: { biz: 60 } }) }).fx), srt({ coin: 20000, min: 10, skill: { biz: 60 } }), '拿太多會夾在單次上限（霓幣 20000、技能 60）');
    t.eq([R.buildFx({ mode: MODE, score: 250 }).fx.skill, R.buildFx({ mode: MODE, score: -5 }).fx.skill, R.buildFx({ mode: MODE, score: 'x' }).fx.skill], [{ cook: 12 }, undefined, undefined], '分數先夾在 0–100');
    t.eq(R.buildFx({ mode: MODE, over: { min: 60, ap: 0, cost: {} }, score: 100 }).cost, { min: 60 }, '呼叫端蓋掉花費');
    t.eq(R.buildFx(), { fx: {}, cost: {}, gain: {} }, '什麼都沒給：空的，不會出錯');
  }

  t.section('組出來的 fx 交給（假）本體：一次結算、全有或全無');
  {
    const w2 = mk({ coin: 500, inv: { 'bread.white': 2 } }), R2 = w2.window.NeonMini.kit.R, W2 = w2.W;
    const fx = j(R2.buildFx({ mode: MODE, score: 85, level: 1, result: { item: { id: 'cvs.bento', n: 1 } }, reward: (s) => ({ coin: s }) }).fx);
    const s0 = w2.H.snap(), n0 = w2.applied.length;
    t.eq(W2.can(fx), { ok: true, err: '' }, 'NeonWorld.can：付得起');
    t.eq(j(w2.H.snap()), j(s0), 'can 只是檢查，什麼都沒變');
    t.eq(W2.apply(fx, '小遊戲・做便當', 'mini'), { ok: true, err: '' }, 'NeonWorld.apply 成功');
    const s1 = w2.H.snap();
    t.eq([s1.coin - s0.coin, s1.min - s0.min, s0.ap - s1.ap, s1.inv['bread.white'], s1.inv['cvs.bento'], s1.skill.cook - (s0.skill.cook || 0)], [65, 30, 1, 1, 1, 11], '霓幣 +65（−20＋85）、時間 +30、行動力 −1、吐司 −1、便當 +1、料理經驗 +11');
    t.eq(w2.applied.length - n0, 1, '本體只收到一筆 H.apply');
    const led = W2.store('world').get().led; t.ok(led.length && led[led.length - 1].memo === '小遊戲・做便當' && led[led.length - 1].amt === 65 && led[led.length - 1].src === 'mini', '帳本記了一筆（備註、金額、來源 mini）');
    // 材料不夠：整筆不生效
    W2.apply({ inv: { 'bread.white': -1 } }, '', 'test');
    const s2 = w2.H.snap(), bad = W2.can(fx);
    t.ok(!bad.ok && bad.err, '材料不夠：can 說不行，而且有原因（' + bad.err + '）');
    const r = W2.apply(fx, 'x', 'mini');
    t.ok(!r.ok && r.err && JSON.stringify(w2.H.snap()) === JSON.stringify(s2), '硬要 apply 也失敗：霓幣、時間、技能全都沒動');
    // 太晚
    const w3 = mk({ min: 1425 }), f3 = j(w3.window.NeonMini.kit.R.buildFx({ mode: { min: 30, skill: 'biz' }, score: 90 }).fx), r3 = w3.W.can(f3);
    t.ok(!r3.ok && /太晚/.test(r3.err), '23:45 做 30 分鐘的事：本體說太晚了（' + r3.err + '）');
  }

  t.section('結算卡、說明卡上的文字');
  {
    const names = { 'bread.white': '白吐司', 'cvs.bento': '便當' }, nameOf = (id) => names[id] || '';
    const lines = R.fxLines({ coin: 150, ap: 1, min: 30, inv: { 'bread.white': -1, 'cvs.bento': 1, 'x.y': 2 }, skill: { cook: 13 }, mood: 6, food: -3, fans: 3, clues: 1, rep: { core: 2 }, attr: { cre: 1 }, items: [{ id: 'art.a', n: '夕陽' }] }, nameOf);
    t.eq(lines.map((l) => [l.k, l.id, l.v, l.label, l.text, l.tone]), [
      ['min', '', 30, '花的時間', '30 分鐘', 'down'], ['ap', '', 1, '行動力', '−1', 'down'], ['coin', '', 150, '霓幣', '+150 NC', 'up'],
      ['inv', 'bread.white', -1, '白吐司', '−1', 'down'], ['inv', 'cvs.bento', 1, '便當', '+1', 'up'], ['inv', 'x.y', 2, 'x.y', '+2', 'up'], ['items', 'art.a', 1, '夕陽', '收藏 +1', 'up'],
      ['skill', 'cook', 13, '料理經驗', '+13', 'up'], ['food', '', -3, '飽食', '−3', 'down'], ['mood', '', 6, '心情', '+6', 'up'], ['fans', '', 3, '粉絲', '+3', 'up'], ['clues', '', 1, '線索', '+1', 'up'], ['rep', 'core', 2, '霓虹中心聲望', '+2', 'up'], ['attr', 'cre', 1, '創意', '+1', 'up']], 'fxLines：每一種變化一行（名稱、正負號、拿到或花掉）');
    t.eq([R.fxLines({}), R.fxLines(null), R.fxLines({ coin: -20 })[0].text], [[], [], '−20 NC'], '空的 fx 沒有行；扣錢寫 −20 NC');
    t.eq([R.costText({ min: 30, ap: 1, coin: -20, inv: { 'bread.white': -1, 'q.z': -2 } }, nameOf), R.costText({}), R.costText(null)], [['⏱ 30 分鐘', '行動力 1', '20 NC', '白吐司 ×1', 'q.z ×2'], [], []], 'costText：說明卡上「會花掉」的短說明');
  }

  t.section('分數小工具');
  t.eq([R.accuracy(3, 4), R.accuracy(5, 4), R.accuracy(-1, 4), R.accuracy(1, 0)], [0.75, 1, 0, 0], 'accuracy');
  t.eq([R.timing(0), R.timing(40), R.timing(-41), R.timing(90), R.timing(160), R.timing(161), R.timing(0.3, [[0.1, 1], [0.5, 0.5]]), R.timing(0.6, [[0.1, 1], [0.5, 0.5]])], [1, 1, 0.7, 0.7, 0.4, 0, 0.5, 0], 'timing：照誤差落在哪一級');
  t.eq([R.speed(10, 20, 40), R.speed(20, 20, 40), R.speed(30, 20, 40), R.speed(40, 20, 40), R.speed(99, 20, 40), R.speed(30, 20)], [1, 1, 0.5, 0, 0, 0.5], 'speed：≤ par 滿分、≥ slow 零分、中間線性（沒給 slow 就是 par 的兩倍）');
  t.eq([R.blend(1, 1), R.blend(1, 0), R.blend(0.5, 1), R.blend(0, 1), R.blend(1, 0.5, 0.6), R.blend(1), R.blend(2, 2), R.blend(0.333, 1)], [100, 80, 50, 0, 80, 100, 100, 33], 'blend：正確率為主（預設 80%），速度加成其餘的');
  t.eq([[0.9, 3], [0.3, 3], [0.9, 10], [0.3, 10], [0.5, 4], [1, 7], [0, 7], [0.9, 0], [2, 5]].map((a) => R.nGood(a[0], a[1])), [3, 1, 9, 3, 2, 7, 0, 0, 5], 'nGood：auto(品質) 要做對幾題');
  t.ok(K.score.accuracy === R.accuracy && K.score.blend === R.blend && K.score.orderMatch === R.orderMatch && K.score.quick === R.quickScore && K.orderMatch === R.orderMatch, 'kit.score 是同一組函式');

  t.section('對單 orderMatch');
  {
    const order = { want: '大杯半糖去冰，加珍珠', spec: { size: 'L', sugar: 'half', ice: 'none', top: ['pearl'], shots: 2, hot: false, note: null } };
    const all = R.orderMatch(order, { size: 'drink.l', sugar: 'HALF', ice: 'none', top: ['top.pearl'], shots: 2, hot: 0, extra: 'x' });
    t.ok(all.match && all.ratio === 1 && all.rows.length === 6, '全部符合：字串不分大小寫、可帶「前綴.」；spec 寫 null 的鍵不比；多做的鍵不管');
    const m = R.orderMatch(order, { size: 'M', sugar: 'half', ice: 'none', top: ['pearl', 'jelly'], shots: 3, hot: true });
    t.eq([m.match, m.ratio, m.rows.map((r) => r[3])], [false, 2 / 6, [false, true, true, false, false, false]], '一項一項比：尺寸錯、多加料（整組要一樣）、數字不對、布林不對');
    t.eq(m.rows[0], ['size', 'L', 'M', false], 'rows＝[名稱, 客人要, 你做的, 對不對]');
    t.eq(R.orderMatch(order, { size: 'L', sugar: 'half', ice: 'none', top: ['pearl', 'jelly'], shots: 2, hot: false }, { loose: ['top'] }).match, true, 'opt.loose：陣列有包含就好');
    t.eq(R.orderMatch({ spec: { temp: 60 } }, { temp: 63 }, { tol: { temp: 5 } }).match, true, 'opt.tol：數字容許誤差');
    t.eq([R.orderMatch({ spec: { temp: 60 } }, { temp: 66 }, { tol: { temp: 5 } }).match, R.orderMatch({ spec: { temp: 60 } }, {}).match, R.orderMatch({ spec: { temp: 0 } }, { temp: '' }).match], [false, false, false], '超過誤差、沒做、空字串都不算');
    const lab = R.orderMatch({ spec: { size: 'L', top: [] } }, { size: 'L', top: [] }, { labels: { size: '尺寸', top: '加料' }, text: (k, v) => (k === 'size' ? { L: '大杯' }[v] : null) });
    t.eq(lab.rows, [['尺寸', '大杯', '大杯', true], ['加料', '不加', '不加', true]], 'opt.labels、opt.text：給玩家看的名稱');
    t.eq([R.orderMatch(null, {}), R.orderMatch({}, {}), R.orderMatch({ spec: {} }, {}), R.orderMatch({ spec: { a: null } }, { a: 1 }), R.orderMatch({ spec: 'x' }, {})], [null, null, null, null, null], '沒有單、沒有 spec、沒有可以比的鍵 → null');
    t.eq(R.orderMatch({ spec: { a: 'x' } }, null), { match: false, ratio: 0, rows: [['a', 'x', '不要', false]] }, '什麼都沒做：不會出錯，全部不符合');
    t.eq([R.orderScore(80, { ratio: 1 }), R.orderScore(80, { ratio: 0.5 }), R.orderScore(80, null), R.orderScore(80, { ratio: 0 }, 0.25), R.orderScore(150, null)], [90, 65, 80, 60, 100], 'orderScore：手藝和符合程度各半（可調）；沒有單只看手藝');
  }

  t.section("存檔資料（'mini2'）的修補與上限");
  t.eq(R.blank(), { v: 1, g: {}, u: {}, m: {}, p: [] }, '空白資料');
  t.eq([R.norm(null), R.norm('x'), R.norm([]), R.norm({ g: 5, u: [], m: 'x', p: {} })], [R.blank(), R.blank(), R.blank(), R.blank()], '壞掉的資料 → 空白資料');
  {
    const d = R.norm({ g: { 'work.cashier': { b: 88.4, n: 3, q: 1, d: 2 }, 'BAD KEY': { b: 1 }, 'work.x': 'str', 'a.b': { b: 999, n: -5, q: 'x', d: 1e12 } }, u: { 'nail.gold': 1, 'x': 1, 'a.b': 0 }, m: { garden: { pot: 2 }, big: { s: 'x'.repeat(1300) }, 'Bad': { a: 1 }, arr: [1] },
      p: [{ i: 'made.cake1', n: '草莓蛋糕', c: '料理', p: 80.6, k: 99, u: { food: 99, mood: 5, zzz: 1 }, ds: '自己做的', a: 3 }, { i: 'noprefix', n: 'x' }, { i: 'made.x' }, 'str'] });
    t.eq(d.g, { 'work.cashier': { b: 88, n: 3, q: 1, d: 2 }, 'a.b': { b: 100, n: 0, q: 0, d: 999999 } }, 'g：鍵要是「遊戲.模式」、數字夾在範圍內');
    t.eq([d.u, Object.keys(d.m)], [{ 'nail.gold': 1 }, ['garden']], 'u：只留有效的；m：太大（>1200 字元）或鍵不對的丟掉');
    t.eq(d.p, [{ i: 'made.cake1', n: '草莓蛋糕', c: '料理', p: 81, k: 30, u: { food: 40, mood: 5 }, ds: '自己做的', a: 3 }], 'p：自訂成品要有「前綴.代號」和名稱；效果夾在 ±40');
    t.eq(R.norm({ p: Array.from({ length: 80 }, (_, i) => ({ i: 'made.p' + i, n: 'P' + i })) }).p.length, 50, '自訂成品最多留 50 樣');
  }
  {
    const d = R.blank();
    t.eq([R.record(d, 'work', 'cashier', 70, false, 3), R.record(d, 'work', 'cashier', 60, true, 4), R.record(d, 'work', 'cashier', 91.6, false, 5)], [{ best: 70, isBest: true, plays: 1 }, { best: 70, isBest: false, plays: 2 }, { best: 92, isBest: true, plays: 3 }], 'record：最佳、次數、是不是新紀錄');
    t.eq(d.g, { 'work.cashier': { b: 92, n: 3, q: 1, d: 5 } }, '記的是 { b 最佳, n 次數, q 快速完成次數, d 最後一次第幾天 }');
    t.eq(R.record(d, 'work', 'mail', 0, false, 1), { best: 0, isBest: false, plays: 1 }, '0 分不算新紀錄');
  }
  {
    const d = R.blank(), P = (i, a) => R.productOf('made.p' + i, { n: 'P' + i, cat: '料理', p: 10, keep: 2, use: { food: 20 }, desc: 'x' }, a);
    t.eq(P(1, 7), { i: 'made.p1', n: 'P1', c: '料理', p: 10, k: 2, u: { food: 20 }, ds: 'x', a: 7 }, 'productOf：存檔裡的精簡格式');
    for (let i = 0; i < 50; i++) R.remember(d, P(i, i));
    R.remember(d, P(3, 99));
    t.ok(d.p.length === 50 && d.p[49].i === 'made.p3' && d.p[49].a === 99, '同一樣再做一次：更新、移到最後，不會變兩筆');
    R.remember(d, P(100, 100), { 'made.p0': 2 });
    t.ok(d.p.length === 50 && d.p.some((x) => x.i === 'made.p0') && !d.p.some((x) => x.i === 'made.p1') && d.p.some((x) => x.i === 'made.p100'), '滿了：先丟「背包裡已經沒有、最舊」的；背包裡還有的留著');
    t.eq([R.cleanUse({ food: 99, mood: -99, en: 3.4, min: 999, coin: 5 }), R.cleanUse(null), R.cleanUse({ min: -5 })], [{ food: 40, mood: -40, en: 3, min: 60 }, {}, {}], 'cleanUse：成品的效果只留 food／mood／en／min，夾在範圍內');
  }

  t.section('存檔真的寫進本體；重新整理後還在');
  {
    const w4 = mk({}), K4 = w4.window.NeonMini.kit;
    t.eq([K4.rec('work', 'cashier'), K4.best('work', 'cashier'), K4.plays('work', 'cashier'), K4.unlocked('nail', 'gold')], [{ b: 0, n: 0, q: 0, d: 0 }, 0, 0, false], '還沒玩過：都是 0');
    t.eq([K4.unlock('nail', 'gold'), K4.unlock('nail', 'gold'), K4.unlocked('nail', 'gold')], [true, false, true], 'unlock：第一次 true、已經有了 false');
    const mem = K4.mem('garden');
    t.eq([mem.get(), mem.set({ pots: [1, 2], seed: 'abc' }), mem.get(), mem.set('x'), mem.set({ big: 'x'.repeat(1300) })], [{}, true, { pots: [1, 2], seed: 'abc' }, false, false], 'mem：小遊戲自己的小資料（太大就不存，回傳 false）');
    t.ok(w4.warns.some((x) => x.indexOf('太大') >= 0), '資料太大會印警告'); w4.warns.length = 0;
    const got = mem.get(); got.pots.push(9); t.eq(mem.get().pots, [1, 2], 'mem.get() 給的是複本');
    t.eq(j(w4.H.ext('mini2')), { v: 1, g: {}, u: { 'nail.gold': 1 }, m: { garden: { pots: [1, 2], seed: 'abc' } }, p: [] }, "資料放在本體的 ext('mini2')");
    // 自訂成品：寫進存檔之後重新整理，物品目錄裡還認得
    const d = j(w4.H.ext('mini2')); d.p.push({ i: 'made.cake1', n: '草莓蛋糕', c: '料理', p: 80, k: 2, u: { food: 30 }, ds: '自己做的', a: 1 }); d.g['work.cashier'] = { b: 77, n: 2, q: 0, d: 1 };
    w4.W.store('mini2').drop(); w4.H.setExt('mini2', d);
    t.eq([K4.best('work', 'cashier'), K4.restore(), w4.window.NeonCatalog.name('made.cake1')], [77, 1, '草莓蛋糕'], 'restore：把存檔裡的自訂成品登記回物品目錄');
    const w5 = w4.reload(), K5 = w5.window.NeonMini.kit;
    t.eq([K5.best('work', 'cashier'), K5.plays('work', 'cashier'), K5.unlocked('nail', 'gold'), K5.mem('garden').get().seed, w5.window.NeonCatalog.name('made.cake1')], [77, 2, true, 'abc', '草莓蛋糕'], '重新整理（讀檔）後：紀錄、解鎖、小資料、自訂成品的名字都還在');
    w5.newLife();
    t.eq([w5.window.NeonMini.kit.best('work', 'cashier'), w5.window.NeonMini.kit.unlocked('nail', 'gold')], [0, false], '開新人生：紀錄清空（跟著這段人生）');
    // 壞掉的存檔
    const w6 = mk({ ext: { mini2: { g: 'x', p: 5, u: null } } });
    t.eq([w6.window.NeonMini.kit.best('a', 'b'), w6.window.NeonMini.kit.unlock('a', 'b'), w6.errors], [0, true, []], '壞掉的舊資料：當成空白，照樣能用');
  }

  t.section('載入器 NeonMini.load／has');
  {
    const rej = async (name) => NM.load(name).then(() => 'ok', (e) => e.message);
    t.eq([await rej('nope'), await rej('kit'), await rej('load'), await rej('../x'), await rej('Work'), await rej(''), await rej(null), await rej('a'.repeat(17))], ['沒有這個小遊戲：nope', '沒有這個小遊戲：kit', '沒有這個小遊戲：load', '沒有這個小遊戲：../x', '沒有這個小遊戲：Work', '沒有這個小遊戲：', '沒有這個小遊戲：', '沒有這個小遊戲：' + 'a'.repeat(17)], '不存在、保留字、奇怪的名字：reject，訊息說清楚');
    t.eq([NM.has('nope'), NM.has('kit'), NM.has('work'), NM.has('toast'), NM.has('toast', 'x')], [false, false, false, true, false], 'has：還沒載的是 false；原本就在的 toast 是 true');
    const g = await NM.load('work');
    t.ok(g === NM.work && typeof g.open === 'function' && w.lazy.indexOf('os/neon/mini/work.js') >= 0, "load('work')：經由 NeonWorld.load 載入 mini/work.js");
    t.eq([NM.has('work'), NM.has('work', 'cashier'), NM.has('work', 'nope'), (await NM.load('work')) === g], [true, true, false, true], '載好之後 has 看得到模式；再 load 一次拿到同一個');
    t.eq(await K.open('work', { mode: 'cashier' }).then(() => 'ok', (e) => e.message), '小遊戲現在打不開', 'kit.open：沒有畫面的環境開不起來 → reject（不會丟出全域錯誤）');
    t.eq(w.errors, [], '整個過程沒有錯誤');
  }

  t.section('def 的檢查 kit.lint 與登記 kit.define');
  {
    const good = { title: '測試', modes: { a: { n: '甲', how: '點一下', min: 10, make() { return { mount() {} }; } } } };
    t.eq(K.lint('demo', good), [], '好的 def：沒有問題');
    const probs = K.lint('Demo!', { modes: { 'Bad-Key': { n: 'x', how: 'x', make() {} }, b: { how: [], min: 999, ap: 9, skill: 'nope', tiers: [[80, { coin: 99999 }]], cost: { coin: 30000 } }, c: 'str', d: { n: 'd', how: 'x', make() {}, tiers: 'x', min: 1.5 } } });
    const has = (s) => probs.some((p) => p.indexOf(s) >= 0);
    t.ok(has('名稱要是小寫英數') && has('沒有 title') && has('Bad-Key：模式鍵要是小寫英數') && has('b：沒有名稱 n') && has('b：沒有 make(ctx)') && has('b：沒有玩法說明 how') && has('b：min 要是 0–240 的整數') && has('b：ap 要是 0–3 的整數') && has('b：skill 不是 12 種技能之一') && has('b：tiers 格式') && has('b：花費超出單次上限') && has('c：不是物件') && has('d：tiers 格式') && has('d：min 要是'), 'lint 挑得出：名稱、title、模式鍵、n、make、how、min、ap、skill、tiers、花費', probs);
    t.eq([K.lint('x', null), K.lint('x', { title: 't', modes: {} })], [['沒有 modes'], ['沒有 modes']], '沒有 modes');
    const g = K.define('demo', Object.assign({ R: { hi: 1 }, icon: '🎲' }, good));
    t.ok(g === NM.demo && g.v === 1 && g.title === '測試' && g.R.hi === 1 && typeof g.open === 'function', 'define：NeonMini.demo＝{ v, title, modes, open, R, def }');
    t.eq(g.modes, { a: { n: '甲', sub: '', icon: '🎲', min: 10, ap: 0, skill: null, levels: 0 } }, 'modes 是給外面看的摘要');
    t.eq([NM.has('demo', 'a'), g.open({ mode: 'a' }), K.lint('demo')], [true, null, []], '登記後 has 看得到；沒有畫面時 open 回傳 null；lint 可以只給名字');
    const before = NM.load;
    t.eq([K.define('load', good), K.define('kit', good), K.define('x', null), NM.load === before], [null, null, null, true], '保留字（load、kit…）和空的 def 不能登記，原本的函式沒被蓋掉');
    K.define('demo2', { title: 'x', modes: { a: { n: 'x', how: 'x', make() {}, min: 999 } } });
    t.ok(w.warns.some((x) => x.indexOf('demo2 的設定有問題') >= 0), 'define 時有問題會印警告'); w.warns.length = 0;
  }

  t.section('聲音與計時器（沒有畫面也不會出錯）');
  {
    t.eq([K.sound(), K.beep('ok'), K.beep('nope'), K.beep.log.slice(-2)], [true, false, false, ['ok', 'nope']], '沒有畫面：beep 不出聲、不出錯，但有記下來（測試可以看）');
    t.eq([K.sound(false), K.sound(), w.H.opt('mini.sound'), K.sound(true), K.sound()], [false, false, false, true, true], '聲音開關記在本機設定 mini.sound');
    w.window.NeonPhone = { sound: () => false }; t.eq(K.sound(), false, '手機設成靜音：小遊戲跟著靜音'); delete w.window.NeonPhone;
    t.eq(K.reduced(), false, '沒有 matchMedia：當成沒有開「減少動態」');
    const ticks = []; let ended = 0;
    const tm = K.timer(260, (left, used) => ticks.push([Math.round(left), Math.round(used)]), () => { ended++; }, { step: 40 });
    await new Promise((r) => setTimeout(r, 110));
    tm.pause('test'); const at = tm.left(), n0 = ticks.length;
    await new Promise((r) => setTimeout(r, 160));
    t.ok(Math.abs(tm.left() - at) < 1 && ticks.length === n0 && !tm.running() && ended === 0, '計時器暫停：時間不走、不呼叫 onTick');
    tm.resume('test'); t.ok(tm.running(), '繼續');
    await new Promise((r) => setTimeout(r, 330));
    t.ok(ended === 1 && tm.left() === 0 && ticks[ticks.length - 1][0] === 0 && !tm.running(), '時間到：onEnd 剛好一次、最後一次 onTick 是 0');
    await new Promise((r) => setTimeout(r, 120));
    t.eq(ended, 1, '時間到之後不會再觸發');
    let e2 = 0; const t2 = K.timer(80, null, () => { e2++; }, { step: 20 }); t2.add(60); t.ok(t2.left() > 130, 'add：加時間'); t2.stop();
    await new Promise((r) => setTimeout(r, 200));
    t.eq(e2, 0, 'stop：之後不會再觸發');
  }
  t.eq(w.errors, [], '整份測試沒有錯誤');
};
