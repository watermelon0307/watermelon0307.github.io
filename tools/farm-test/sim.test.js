/* 小小田園 · 規則引擎測試：node tools/farm-test/sim.test.js */
'use strict';
const D = require('../../os/farm-data.js'), S = require('../../os/farm-sim.js');
let pass = 0, failed = 0;
function ok(c, name, extra) { if (c) { pass++; console.log('  ✓ ' + name); } else { failed++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); } }
function act(s, id, a) { return S.act(s, id, a); }
function stand(s, a, x, y) { a.x = x + 0.5; a.y = y + 0.5; }
function slotOf(a, id) { return a.inv.findIndex((sl) => sl && sl.id === id); }
function hold(s, a, id) { const i = slotOf(a, id); if (i >= D.HOTBAR) { S.act(s, a.id, { t: 'swap', a: i, b: 7 }); a.slot = 7; } else a.slot = i; }

console.log('資料表');
ok(Object.keys(D.CROPS).length === 18 && Object.keys(D.FISH).length === 20, '18 種作物、20 種魚');
ok(Object.keys(D.CROPS).every((id) => D.ITEMS[id] && D.ITEMS['seed_' + id]), '每種作物都有作物和種子兩個物品');
ok(Object.keys(D.RECIPES).concat(Object.keys(D.CRAFTS)).every((id) => D.ITEMS[id]), '每個食譜、手工的成品都是物品');
ok(Object.values(D.RECIPES).concat(Object.values(D.CRAFTS)).every((r) => Object.keys(r.need).every((k) => k[0] === '@' || D.ITEMS[k])), '食譜的材料都存在');
ok(D.SEASONS.every((se) => D.SHOPS.seed.stock(se.id).filter((x) => /^seed_/.test(x)).length >= 4), '每一季種子行至少賣 4 種種子');
ok(D.SEASONS.every((se) => ['river', 'pond', 'sea'].every((w) => Object.values(D.FISH).some((f) => f.water.includes(w) && (!f.seasons.length || f.seasons.includes(se.id)) && !f.weather && f.time[0] <= 360 && f.time[1] >= 1560))), '每一季、每種水域，整天都至少有一種魚');

console.log('六種地形');
for (const type of Object.keys(D.FARM_TYPES)) {
  const s = S.newWorld({ seed: 7, type, owner: { id: 'p1', name: '測試' } });
  const m = s.maps.farm, p = S.path(s, 'farm', 24, 7, 54, 18), field = S.path(s, 'farm', 24, 8, 14, 13);
  const water = m.g.filter((g) => g === D.G.WATER || g === D.G.SEA).length;
  ok(!!p && !!field && water > 20, D.FARM_TYPES[type].name + '：家門口走得到村莊出口和田，有水可以釣魚', { p: !!p, field: !!field, water });
}
ok(JSON.stringify(S.newWorld({ seed: 7, type: 'river' }).maps.farm.g) !== JSON.stringify(S.newWorld({ seed: 7, type: 'field' }).maps.farm.g), '不同地形的地圖真的不一樣');
ok(S.serialize(S.newWorld({ seed: 3 })) === S.serialize(S.newWorld({ seed: 3 })), '同一個種子生成一樣的世界');

console.log('種植');
let s = S.newWorld({ seed: 11, type: 'field', owner: { id: 'p1', name: '小田' } }), a = s.actors.p1;
ok(a.map === 'house' && slotOf(a, 'hoe') >= 0 && S.count(a, 'seed_turnip') === 15 && s.gold === 500, '新玩家在家裡，有工具、15 顆蕪菁種子、500 金幣');
ok(act(s, 'p1', { t: 'warp', x: 6, y: 9 }).ok === false, '離門太遠不能出門');
stand(s, a, 6, 8); let r = act(s, 'p1', { t: 'warp', x: 6, y: 9 });
ok(r.ok && a.map === 'farm', '走到門口就能出門到農場');
stand(s, a, 12, 12); hold(s, a, 'hoe');
ok(S.hint(s, 'p1', 12, 13).use === '鋤地', '提示：拿鋤頭對著泥土是「鋤地」');
r = act(s, 'p1', { t: 'use', x: 12, y: 13 }); ok(r.ok && s.maps.farm.soil[13 * 56 + 12] && a.energy === 98, '鋤地：變成田、扣 2 體力');
ok(act(s, 'p1', { t: 'use', x: 12, y: 13 }).code === 'ALREADY', '同一格不能再鋤');
ok(act(s, 'p1', { t: 'use', x: 30, y: 13 }).code === 'FAR', '太遠的格子鋤不到');
hold(s, a, 'seed_turnip'); r = act(s, 'p1', { t: 'use', x: 12, y: 13 });
ok(r.ok && S.count(a, 'seed_turnip') === 14 && s.maps.farm.soil[13 * 56 + 12].c.id === 'turnip', '播種：種子少一顆、田裡有蕪菁');
ok(act(s, 'p1', { t: 'interact', x: 12, y: 13 }).ok === false, '還沒熟不能採');
hold(s, a, 'can'); r = act(s, 'p1', { t: 'use', x: 12, y: 13 }); ok(r.ok && a.water === 19 && s.maps.farm.soil[13 * 56 + 12].w === 1, '澆水：水少一格、田變濕');
// 沒澆水的那一格不長
hold(s, a, 'hoe'); act(s, 'p1', { t: 'use', x: 13, y: 13 }); hold(s, a, 'seed_turnip'); act(s, 'p1', { t: 'use', x: 13, y: 13 });
const soil = (x, y) => s.maps.farm.soil[y * 56 + x];
function nextDay(water) { s.weather = 'sun'; s.tomorrow = 'sun'; if (water) { hold(s, a, 'can'); a.map = 'farm'; stand(s, a, 12, 12); a.water = 20; a.asleep = false; act(s, 'p1', { t: 'use', x: 12, y: 13 }); } a.map = 'house'; return act(s, 'p1', { t: 'sleep' }); }
r = nextDay(false);
ok(r.ok && s.day === 1 && r.ev.some((e) => e.t === 'day') && a.energy === 100, '睡覺：到隔天、體力回滿');
ok(soil(12, 13).c.st === 1 && soil(13, 13).c.st === 0, '有澆水的長了一階，沒澆的沒長');
for (let i = 0; i < 3; i++) nextDay(true);
ok(soil(12, 13).c.st === 4, '蕪菁 4 天成熟', soil(12, 13).c);
a.map = 'farm'; stand(s, a, 12, 12);
ok(S.hint(s, 'p1', 12, 13).interact === '採收', '提示：成熟了是「採收」');
r = act(s, 'p1', { t: 'interact', x: 12, y: 13 });
ok(r.ok && S.count(a, 'turnip') === 1 && !soil(12, 13).c && a.xp.farm > 0, '採收：拿到蕪菁、田空出來、有農業經驗');
// 換季枯掉、會再結的作物
s.day = 27; hold(s, a, 'seed_turnip'); act(s, 'p1', { t: 'use', x: 12, y: 13 }); nextDay(true);
ok(S.season(s) === 'summer' && soil(12, 13).c.dead === 1, '換季：不是這一季的作物枯掉');
hold(s, a, 'scythe'); a.map = 'farm'; stand(s, a, 12, 12); ok(act(s, 'p1', { t: 'use', x: 12, y: 13 }).ok && !soil(12, 13).c, '鐮刀清掉枯掉的作物');
hold(s, a, 'seed_turnip'); ok(act(s, 'p1', { t: 'use', x: 12, y: 13 }).code === 'SEASON', '夏天種不了蕪菁');
S.addItem(a, 'seed_tomato', 1); hold(s, a, 'seed_tomato'); act(s, 'p1', { t: 'use', x: 12, y: 13 });
for (let i = 0; i < 8; i++) nextDay(true);
a.map = 'farm'; stand(s, a, 12, 12); r = act(s, 'p1', { t: 'interact', x: 12, y: 13 });
ok(r.ok && soil(12, 13).c && soil(12, 13).c.st === 5, '番茄採完還留在田裡等下一次');
for (let i = 0; i < 3; i++) nextDay(true);
ok(soil(12, 13).c.st === 4, '3 天後番茄又能採');
// 雨天
s.tomorrow = 'rain'; a.map = 'house'; act(s, 'p1', { t: 'sleep' });
ok(s.weather === 'rain' && soil(12, 13).w === 1, '雨天整片田自動變濕');

console.log('出貨與商店');
a.map = 'farm'; stand(s, a, 12, 12); act(s, 'p1', { t: 'interact', x: 12, y: 13 });
const gold0 = s.gold, ti = slotOf(a, 'tomato'), price = S.sellPrice(a.inv[ti]) * a.inv[ti].n;
r = act(s, 'p1', { t: 'ship', i: ti, n: 99 }); ok(r.ok && s.bin.length === 1 && slotOf(a, 'tomato') < 0, '放進出貨箱');
a.map = 'house'; r = act(s, 'p1', { t: 'sleep' });
ok(s.gold === gold0 + price && s.lastSale.total === price && s.bin.length === 0, '隔天早上結算，金幣增加 ' + price);
a.map = 'village'; s.min = 400; ok(act(s, 'p1', { t: 'buy', shop: 'seed', item: 'seed_tomato', n: 2 }).code === 'CLOSED', '還沒開門不能買');
s.min = 600; r = act(s, 'p1', { t: 'buy', shop: 'seed', item: 'seed_tomato', n: 2 });
ok(r.ok && s.gold === gold0 + price - 110 && S.count(a, 'seed_tomato') === 2, '開門後買 2 包番茄種子，扣 110');
ok(act(s, 'p1', { t: 'buy', shop: 'seed', item: 'seed_turnip', n: 1 }).code === 'NOSTOCK', '夏天不賣蕪菁種子');
ok(act(s, 'p1', { t: 'buy', shop: 'seed', item: 'seed_melon', n: 999 }).code === 'GOLD', '錢不夠買不了');

console.log('砍樹、敲石頭、割草');
s = S.newWorld({ seed: 5, type: 'forest', owner: { id: 'p1', name: '小田' } }); a = s.actors.p1; a.map = 'farm';
const m = s.maps.farm, find = (k) => { const key = Object.keys(m.o).find((i) => m.o[i].k === k && !m.o[i].fixed); return [key % 56, Math.floor(key / 56), +key]; };
let [tx, ty, tk] = find('tree'); a.x = tx + 0.5; a.y = ty + 1.5; hold(s, a, 'axe');
for (let i = 0; i < 5; i++) r = act(s, 'p1', { t: 'use', x: tx, y: ty });
ok(m.o[tk].k === 'stump' && S.count(a, 'wood') >= 6 && a.energy === 90, '砍 5 下樹倒了：留下樹樁、拿到木材', { wood: S.count(a, 'wood'), e: a.energy });
let [rx, ry] = find('rock'); a.x = rx + 0.5; a.y = ry + 1.5; hold(s, a, 'pick'); act(s, 'p1', { t: 'use', x: rx, y: ry }); act(s, 'p1', { t: 'use', x: rx, y: ry });
ok(S.count(a, 'stone') >= 2 && !S.objAt(s, 'farm', rx, ry), '石頭敲 2 下碎掉，拿到石頭');
let [wx, wy] = find('weed'); a.x = wx + 0.5; a.y = wy + 1.5; hold(s, a, 'scythe'); const e0 = a.energy; act(s, 'p1', { t: 'use', x: wx, y: wy });
ok(S.count(a, 'fiber') >= 1 && a.energy === e0, '割草不花體力，拿到草纖維');
a.energy = 1; let [t2x, t2y] = find('tree'); a.x = t2x + 0.5; a.y = t2y + 1.5; hold(s, a, 'axe'); ok(act(s, 'p1', { t: 'use', x: t2x, y: t2y }).code === 'TIRED', '沒體力就砍不動');
S.addItem(a, 'salad', 1); r = act(s, 'p1', { t: 'eat', i: slotOf(a, 'salad') }); ok(r.ok && a.energy === 46, '吃沙拉回 45 體力');

console.log('釣魚');
a.energy = 100; const wi = m.g.findIndex((g) => g === D.G.WATER), fx = wi % 56, fy = Math.floor(wi / 56); a.x = fx + 0.5; a.y = fy - 1.5; hold(s, a, 'hoe');
ok(act(s, 'p1', { t: 'cast', x: fx, y: fy }).code === 'NOROD', '沒拿釣竿不能拋');
hold(s, a, 'rod'); ok(act(s, 'p1', { t: 'cast', x: fx, y: fy - 1 }).code === 'NOWATER', '浮標沒落在水裡不算');
r = act(s, 'p1', { t: 'cast', x: fx, y: fy }); const bite = r.ok && r.ev.find((e) => e.t === 'bite');
ok(bite && D.FISH[bite.fish].water.includes('pond') && bite.wait > 0 && a.energy === 97, '拋到池塘：有池塘的魚上鉤', bite);
r = act(s, 'p1', { t: 'reel', ok: true, perfect: true }); ok(r.ok && S.count(a, bite.fish) === 1 && a.xp.fish > 0 && s.stats.caught[bite.fish] === 1, '拉起來：背包多一條魚、有釣魚經驗');
ok(act(s, 'p1', { t: 'reel', ok: true }).code === 'NOFISH', '沒有魚上鉤時不能憑空拉到魚');
act(s, 'p1', { t: 'cast', x: fx, y: fy }); r = act(s, 'p1', { t: 'reel', ok: false }); ok(r.ok && r.ev[0].t === 'escape' && S.count(a, bite.fish) <= 1 + (bite.fish === r.ev[0].fish ? 0 : 0), '沒拉好魚就跑了');
const seen = new Set(); s.min = 400; for (let i = 0; i < 300; i++) { a.energy = 100; const rr = act(s, 'p1', { t: 'cast', x: fx, y: fy }); seen.add(rr.ev[0].fish); a.fishing = null; }
ok(seen.size >= 2 && [...seen].every((id) => D.FISH[id].water.includes('pond')), '春天早上的池塘釣得到 ' + [...seen].map((id) => D.FISH[id].name).join('、'));

console.log('料理與製作');
a.map = 'house'; S.addItem(a, bite.fish, 1);
ok(S.recipeOk(s, 'p1', 'cook', 'sashimi').locked, '料理等級不夠的食譜鎖著');
const fishN = S.countKey(a, '@fish'); r = act(s, 'p1', { t: 'cook', id: 'grilledfish' }); ok(r.ok && S.count(a, 'grilledfish') === 1 && S.countKey(a, '@fish') === fishN - 1, '鹽烤魚：用掉一條魚');
ok(act(s, 'p1', { t: 'cook', id: 'salad' }).code === 'NEED', '沒有蔬菜做不了沙拉');
S.addItem(a, 'wood', 30); const w0 = S.count(a, 'wood'); r = act(s, 'p1', { t: 'craft', id: 'chest' }); ok(r.ok && S.count(a, 'chest') === 1 && S.count(a, 'wood') === w0 - 30, '木箱：用掉 30 木材');
a.map = 'farm'; stand(s, a, 22, 9); hold(s, a, 'chest'); r = act(s, 'p1', { t: 'use', x: 22, y: 10 }); const ck = 10 * 56 + 22;
ok(r.ok && m.o[ck].k === 'chest' && !S.walkable(s, 'farm', 22, 10), '木箱放到地上，會擋路');
r = act(s, 'p1', { t: 'chest', key: ck, op: 'put', i: slotOf(a, 'wood'), n: 5 }); ok(r.ok && m.o[ck].inv[0].n === 5, '放 5 個木材進箱子');
hold(s, a, 'pick'); ok(act(s, 'p1', { t: 'use', x: 22, y: 10 }).code === 'NOTEMPTY', '箱子裡有東西時收不起來');
r = act(s, 'p1', { t: 'chest', key: ck, op: 'take', i: 0 }); ok(r.ok && m.o[ck].inv.length === 0, '拿回來');

console.log('多人、權限、AI');
s = S.newWorld({ seed: 9, owner: { id: 'p1', name: '主人' } });
for (let i = 2; i <= 8; i++) S.addActor(s, { id: 'p' + i, kind: 'player', name: '玩家' + i });
ok(s.order.length === 8 && S.addActor(s, { id: 'p9', kind: 'player', name: '第九位' }) === null, '最多 8 位玩家');
const ai = S.addActor(s, { id: 'ai1', kind: 'ai', name: '零號', charId: 'c1' }); ok(ai && ai.kind === 'ai' && slotOf(ai, 'hoe') >= 0, 'AI 居民是真的角色：有位置、物品欄、工具');
s.roles.p3 = 'guest'; const g = s.actors.p3; g.map = 'farm'; stand(s, g, 12, 12); hold(s, g, 'hoe');
ok(act(s, 'p3', { t: 'use', x: 12, y: 13 }).code === 'PERM', '訪客預設不能動農場');
s.perm.guestFarm = true; ok(act(s, 'p3', { t: 'use', x: 12, y: 13 }).ok, '所有者開放後訪客可以種');
ok(!S.can(s, 'p2', 'build') && S.can(s, 'p2', 'chest') && S.can(s, 'p1', 'build'), '成員：能用倉庫、不能建造（預設）；所有者都可以');
ok(S.removeActor(s, 'p1') === false && S.removeActor(s, 'p8') === true, '所有者不能被移除，成員可以');
s.actors.p1.map = 'house'; r = act(s, 'p1', { t: 'sleep' }); ok(r.ok && s.day === 0 && r.ev.some((e) => e.t === 'waiting'), '有人還醒著時不換日');
s.order.forEach((id) => { const b = s.actors[id]; if (b.kind === 'player' && !b.asleep) { b.map = 'house'; act(s, id, { t: 'sleep' }); } });
ok(s.day === 1, '所有玩家都睡了才換日');
const ev = S.tick(s, 1300); ok(s.day === 2 && ev.some((e) => e.t === 'day' && e.forced) && s.actors.p1.energy === 50, '撐到凌晨兩點強制換日，體力只回一半');
const back = S.parse(S.serialize(s)); ok(S.serialize(back) === S.serialize(s) && S.walkable(back, 'farm', 24, 8), '存檔讀回來一模一樣，還能繼續算');

console.log('\n結果：' + pass + ' 項通過，' + failed + ' 項失敗');
process.exit(failed ? 1 : 0);
