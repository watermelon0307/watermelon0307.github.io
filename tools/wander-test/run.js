/* 餘溫・平行漫遊 WANDER — 自我測試：node tools/wander-test/run.js [天數=3] [種子=7] [--city=beijing]
   產生城市 → 檢查每個地點都走得到 → 讓四位旅人自己玩幾天 → 檢查沒有瞬移、沒有負數的錢、事件照時間排、存檔讀回來結果一樣。
   加 -v 會印出第一天的完整時間線。 */
const path = require('path'), os = path.join(__dirname, '..', '..', 'os');
const D = require(path.join(os, 'wander-data.js')), City = require(path.join(os, 'wander-city.js')), Sim = require(path.join(os, 'wander-sim.js'));
const cityArg = (process.argv.find((a) => a.startsWith('--city=')) || '--city=shanghai').slice(7), argv = process.argv.filter((a) => !a.startsWith('--city='));
const days = +argv[2] || 3, seed = argv[3] || '7', verbose = argv.includes('-v');
if (!D.cities[cityArg]) { console.log('沒有這座城市：' + cityArg + '（有：' + Object.keys(D.cities).join('、') + '）'); process.exit(2); }
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('  ✗ ' + m); } };

const t0 = Date.now(), city = City.build(D.cities[cityArg], { season: 'winter' });
console.log('城市：' + (Date.now() - t0) + ' ms', JSON.stringify({ verts: city.stats.verts, tris: city.stats.tris, nodes: city.stats.nodes, pois: city.stats.pois, trees: city.stats.trees }));
const inn = city.poi.inn; city.pois.forEach((p) => ok(city.route(inn.door, p.door), '走不到：' + p.id));
for (let i = 0; i < city.mesh.n * 3; i++) if (!isFinite(city.mesh.pos[i])) { ok(false, '網格有 NaN'); break; }

const chars = [{ id: 'a', name: '角色 A', partner: 'b' }, { id: 'b', name: '角色 B', partner: 'a' }, { id: 'c', name: '角色 C' }, { id: 'd', name: '角色 D' }];
const sim = Sim.create(city, { chars, seed, start: new Date(2026, 11, 3) }), S = sim.S;
let snap = null, snapAt = 0, maxJump = 0, steps = 0; const last = {};
const t1 = Date.now(), end = days * 1440 + 180;
while (S.t < end) {
  sim.advance(0.5); steps++;
  S.chars.forEach((c) => {
    ok(isFinite(c.x) && isFinite(c.z), 'NaN 位置 ' + c.id); ok(c.money >= 0, c.name + ' 的錢變負數 ' + c.money);
    sim.NEED.forEach((n) => ok(c.needs[n] >= 0 && c.needs[n] <= 100, c.name + ' ' + n + ' 超出範圍'));
    const l = last[c.id]; if (l) { const d = Math.hypot(c.x - l[0], c.z - l[1]); if (d > maxJump && c.st !== 'metro' && l[2] !== 'metro') maxJump = d; if (d > 75 && c.st !== 'metro' && l[2] !== 'metro' && c.st !== 'ferry' && l[2] !== 'ferry') ok(false, c.name + ' 在 ' + sim.fmt(S.t) + ' 瞬移了 ' + Math.round(d) + ' 公尺（' + l[2] + '→' + c.st + '，在 ' + (c.at || '路上') + '）'); }
    last[c.id] = [c.x, c.z, c.st];
  });
  if (!snap && S.t > 1440 + 600) { snap = sim.serialize(); snapAt = S.t; }
}
console.log('模擬 ' + days + ' 天：' + (Date.now() - t1) + ' ms，' + steps + ' 步，事件 ' + S.events.length + '，照片 ' + S.photos.length + '，最大位移／步 ' + Math.round(maxJump) + ' m');
for (let i = 1; i < S.events.length; i++) ok(S.events[i].t >= S.events[i - 1].t - 1e-6, '事件沒有照時間排：' + S.events[i].id);
for (let d = 0; d < days; d++) {
  const ev = sim.eventsOf(d), ty = {}; ev.forEach((e) => { ty[e.ty] = (ty[e.ty] || 0) + 1; });
  const j = S.journal[d]; ok(ev.length > 60, '第 ' + (d + 1) + ' 天事件太少：' + ev.length); ok(j, '第 ' + (d + 1) + ' 天沒有日誌');
  console.log('第 ' + (d + 1) + ' 天：事件 ' + ev.length + ' ' + JSON.stringify(ty) + (j ? '；步行 ' + (j.dist / 1000).toFixed(1) + ' km；花費 ¥' + j.spend + '；去過 ' + j.places.length + ' 處' : ''));
}
S.chars.forEach((c) => { console.log('  ' + c.name + '：¥' + c.money + '｜去過 ' + Object.keys(c.visited).length + ' 處｜背包 ' + c.inv.map((i) => i.n).join('、')); });
// 存檔讀回來，再跑到同一個時間，結果要一樣
const s2 = Sim.load(city, snap); ok(s2, '存檔讀不回來');
if (s2) { while (s2.S.t < end - 1e-9) s2.advance(0.5); ok(s2.S.events.length === S.events.length && s2.S.events[s2.S.events.length - 1].text === S.events[S.events.length - 1].text, '讀檔後結果不同：' + s2.S.events.length + ' vs ' + S.events.length); }
console.log('存檔大小：' + Math.round(sim.serialize().length / 1024) + ' KB');
if (verbose) sim.eventsOf(0).forEach((e) => console.log(sim.fmt(e.t) + ' [' + e.ty + '] ' + e.text + (e.q ? '  「' + e.q.text + '」' : '')));
console.log(fail ? '有 ' + fail + ' 項沒過' : '全部通過'); process.exit(fail ? 1 : 0);
