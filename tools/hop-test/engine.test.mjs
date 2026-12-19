// 兔兔跳跳：規則引擎測試（node tools/hop-test/engine.test.mjs）
// 跳躍物理、平台生成（可以跳得到、不重疊、同種子同賽道）、落點判定、計分、特殊平台、AI 等級、關卡、挑戰碼重播。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../../os/hop-engine.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✘ ' + m); } };
const near = (a, b, eps, m) => ok(Math.abs(a - b) <= eps, m + '（得到 ' + a + '，應為 ' + b + ' ± ' + eps + '）');
const sect = (t) => console.log('▸ ' + t);
const hyp = (x, z) => Math.hypot(x, z);

// 把下一個平台改成想要的樣子（測試用）
function rigNext(tr, idx, patch) {
  const p = E.plat(tr, idx);
  Object.assign(p, patch);
  if (p.shape === 'round') { delete p.w; delete p.d; }
  p.pr = Math.max(0.16, Math.min(0.34, p.shape === 'round' ? p.r * 0.3 : Math.min(p.w, p.d) * 0.17));
  return p;
}
// 從跑者現在的位置瞄準某一點要用多少力道
function powerTo(tr, run, t, x, z) { const f = E.where(tr, run, t); return hyp(x - f.x, z - f.z) / E.D_MAX; }

sect('同一顆種子＝同一條賽道');
{
  const a = E.track({ seed: 7, theme: 'sweet' }), b = E.track({ seed: 7, theme: 'sweet' }), c = E.track({ seed: 8, theme: 'sweet' });
  const sig = (tr) => Array.from({ length: 60 }, (_, i) => { const p = E.plat(tr, i); return [p.kind, p.special, p.x.toFixed(3), p.z.toFixed(3)].join(); }).join('|');
  ok(sig(a) === sig(b), '同種子平台完全一樣');
  ok(sig(a) !== sig(c), '不同種子不一樣');
  // 問的順序不影響結果
  const d = E.track({ seed: 7, theme: 'sweet' }); E.plat(d, 59); ok(sig(d) === sig(a), '先問第 59 個再從頭問，結果一樣');
}

sect('每一個平台都跳得到、不重疊、不跑出路線');
for (const theme of E.THEMES) for (const mode of ['classic', 'dream', 'casual']) for (let seed = 1; seed <= 12; seed++) {
  const tr = E.track({ seed: seed * 101 + theme.length, theme, mode });
  let bad = '';
  for (let i = 1; i < 160 && !bad; i++) {
    const a = E.plat(tr, i - 1), b = E.plat(tr, i);
    const dist = hyp(b.x - a.x, b.z - a.z);
    if (dist > E.D_MAX - 0.4 + 1e-9) bad = '第 ' + i + ' 個太遠：' + dist.toFixed(2);
    if (b.special === 'ice' && dist > E.D_MAX - 1.2 + 1e-9) bad = '冰塊太遠：' + dist.toFixed(2);
    if (!(b.x < a.x - 0.01 && Math.abs(b.z - a.z) < 1e-9) && !(b.z < a.z - 0.01 && Math.abs(b.x - a.x) < 1e-9)) bad = '第 ' + i + ' 個不是往 -x 或 -z 走';
    const lat = (b.x - b.z) / Math.SQRT2; if (Math.abs(lat) > 3 + 7.6) bad = '偏離中線太多：' + lat.toFixed(2);
    // 兩個平台之間至少留一點空隙（會動的平台：最壞情況）
    const ext = (p, dir) => p.special === 'spin' ? p.w / 2 : p.shape === 'round' ? p.r : p.shape === 'poly' ? Math.max(...p.poly.map((q) => Math.abs(dir === 'x' ? q[0] : q[1]))) : (dir === 'x' ? p.w / 2 : p.d / 2);
    if (dist < ext(a, b.dir) + ext(b, b.dir) + 0.3) bad = '第 ' + i + ' 個跟前一個太近／重疊';
    if (a.special && b.special && b.special !== 'goal') bad = '連續兩個特殊平台：' + a.special + '→' + b.special;
  }
  ok(!bad, theme + ' ' + mode + ' 種子 ' + seed + '：' + bad);
}

sect('難度隨進度上升：平台變小、間距變大');
{
  let small0 = 0, small1 = 0, gap0 = 0, gap1 = 0, n = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const tr = E.track({ seed, theme: 'neon' });
    for (let i = 2; i < 12; i++) { const p = E.plat(tr, i); small0 += p.shape === 'round' ? p.r : (p.w || 0) / 2; const q = E.plat(tr, i - 1); gap0 += hyp(p.x - q.x, p.z - q.z); n++; }
    for (let i = 120; i < 130; i++) { const p = E.plat(tr, i); small1 += p.shape === 'round' ? p.r : (p.w || 0) / 2; const q = E.plat(tr, i - 1); gap1 += hyp(p.x - q.x, p.z - q.z); }
  }
  ok(small1 < small0 * 0.8, '後段平台明顯比較小（' + (small1 / n).toFixed(2) + ' < ' + (small0 / n).toFixed(2) + '）');
  ok(E.diffAt(E.track({ seed: 1 }), 150) > 0.9 && E.diffAt(E.track({ seed: 1 }), 0) === 0, '難度從 0 慢慢接近 1');
}

sect('落點判定：Perfect、站穩、踩邊、掉下去、落回原地');
{
  const tr = E.track({ seed: 3, theme: 'sweet' });
  const tgt = rigNext(tr, 1, { shape: 'round', r: 1, special: '', x: -4, z: 0 });
  const run = E.runner();
  let r = E.predict(tr, run, powerTo(tr, run, 0, tgt.x, tgt.z), 0);
  ok(r.kind === 'land' && r.perfect, '瞄準中心＝站穩＋Perfect');
  near(r.dur, E.flight(r.p), 1e-9, '空中時間跟力道一致');
  r = E.predict(tr, run, powerTo(tr, run, 0, tgt.x + 0.6, 0), 0);
  ok(r.kind === 'land' && !r.perfect, '差 0.6：站穩但不是 Perfect');
  r = E.predict(tr, run, powerTo(tr, run, 0, tgt.x - 1.12, 0), 0);
  ok(r.kind === 'edge', '出了邊緣 0.12：踩邊（' + r.kind + '）');
  r = E.predict(tr, run, powerTo(tr, run, 0, tgt.x - 1.6, 0), 0);
  ok(r.kind === 'fall' && !r.short, '跳太遠：掉下去（往前）');
  r = E.predict(tr, run, powerTo(tr, run, 0, -2.2, 0), 0);
  ok(r.kind === 'fall' && r.short, '跳太近、兩個平台中間：掉下去（往後）');
  r = E.predict(tr, run, 0.05, 0);
  ok(r.kind === 'stay' && r.idx === 0, '輕輕一點：落回原本的平台');
  // 方塊平台：角落
  const tr2 = E.track({ seed: 4, theme: 'neon' });
  const b = rigNext(tr2, 1, { shape: 'box', w: 2, d: 2, special: '', x: -4, z: 0 });
  const run2 = E.runner();
  r = E.predict(tr2, run2, powerTo(tr2, run2, 0, b.x + 0.95, 0), 0);
  ok(r.kind === 'land', '方塊靠近前緣還站得住');
  // 多邊形（星星）：尖角之間的凹處是空的
  const tr3 = E.track({ seed: 5, theme: 'star' });
  const st = rigNext(tr3, 1, { shape: 'poly', poly: E.polyPts('star', 1.3), special: '', x: -4, z: 0 });
  const inR = Math.min(...st.poly.map((q, i, a) => { const n = a[(i + 1) % a.length]; const vx = n[0] - q[0], vz = n[1] - q[1], L = vx * vx + vz * vz, t = Math.max(0, Math.min(1, -(q[0] * vx + q[1] * vz) / L)); return hyp(q[0] + vx * t, q[1] + vz * t); }));
  ok(E.sdLocal(st, 0, 0) < 0 && E.sdLocal(st, 0, 0) >= -inR - 1e-9, '星星中心在裡面');
  ok(E.sdLocal(st, 0, -1.25) < 0, '星星往上的尖角在裡面');
  ok(E.sdLocal(st, Math.cos(-Math.PI / 2 + Math.PI / 5) * 1.0, Math.sin(-Math.PI / 2 + Math.PI / 5) * 1.0) > 0, '兩個尖角之間的凹處在外面');
}

sect('計分：Perfect 連擊 2、4、6，普通 1 分並中斷連擊，彩虹 ×2');
{
  const tr = E.track({ seed: 11, theme: 'sweet' });
  for (let i = 1; i <= 6; i++) rigNext(tr, i, { shape: 'round', r: 1, special: '', x: -4 * i, z: 0 });
  const run = E.runner(); let t = 0;
  const go = (dx) => { const n = E.plat(tr, run.idx + 1); const r = E.jump(tr, run, powerTo(tr, run, t, n.x + dx, n.z), t); t = r.t1 + 0.5; return r; };
  let r = go(0); ok(r.perfect && r.points === 2 && run.combo === 1, '第一個 Perfect：2 分');
  r = go(0); ok(r.points === 4 && run.combo === 2, '第二個連續 Perfect：4 分');
  r = go(0); ok(r.points === 6, '第三個：6 分');
  r = go(0.6); ok(!r.perfect && r.points === 1 && run.combo === 0, '普通落地：1 分、連擊歸零');
  ok(run.score === 13 && run.perfects === 3 && run.maxCombo === 3, '總分 13、Perfect 3 次、最高連擊 3（' + run.score + '）');
  rigNext(tr, 5, { special: 'rainbow' });
  r = go(0); ok(r.points === 4, '彩虹上的第一個 Perfect：2 × 2 ＝ 4（' + r.points + '）');
  rigNext(tr, 6, { special: 'rainbow' });
  r = go(0.6); ok(r.points === 2, '彩虹上普通落地：1 × 2 ＝ 2');
}

sect('特殊平台');
{
  // 寶箱：只開一次
  const tr = E.track({ seed: 21, theme: 'sweet' });
  rigNext(tr, 1, { shape: 'box', w: 2, d: 2, special: 'chest', x: -4, z: 0 });
  const run = E.runner();
  let r = E.jump(tr, run, powerTo(tr, run, 0, -4.5, 0), 0);
  ok(r.kind === 'land' && r.bonus && r.bonus.chest >= 3 && r.bonus.chest <= 8 && r.points === 6, '寶箱：+5 分和 3～8 顆糖果（' + JSON.stringify(r.bonus) + '）');
  ok(run.candy === r.bonus.chest && E.plat(tr, 1).opened, '糖果記在跑者身上、寶箱打開了');
  // 音樂盒：站 2 秒
  const tr2 = E.track({ seed: 22, theme: 'sweet' });
  rigNext(tr2, 1, { shape: 'box', w: 2, d: 2, special: 'music', x: -4, z: 0 });
  const run2 = E.runner();
  r = E.jump(tr2, run2, powerTo(tr2, run2, 0, -4, 0), 0);
  ok(E.stayBonus(tr2, run2, r.t1 + 1.5) === 0, '音樂盒：站 1.5 秒還沒有');
  ok(E.stayBonus(tr2, run2, r.t1 + 2.01) === 10 && run2.score === 12, '站滿 2 秒：+10');
  ok(E.stayBonus(tr2, run2, r.t1 + 5) === 0, '同一次只給一次');
  // 彈簧：自動彈到下一個平台中心
  const tr3 = E.track({ seed: 23, theme: 'sweet' });
  rigNext(tr3, 1, { shape: 'round', r: 0.8, special: 'spring', x: -4, z: 0 });
  rigNext(tr3, 2, { shape: 'round', r: 1, special: '', x: -4, z: -4 });
  const run3 = E.runner();
  r = E.jump(tr3, run3, powerTo(tr3, run3, 0, -4, 0), 0);
  ok(r.chain && r.chain.kind === 'land' && r.chain.perfect && run3.idx === 2, '彈簧：自動彈到下一個平台');
  ok(r.chain && r.chain.off < 1e-6 && r.chain.points === 2, '自動彈的落點正中央、+2');
  ok(run3.jumps === 1, '自動彈的那一下不算玩家跳的次數');
  // 冰塊：會滑；瞄準靠近的那一邊才停在中間
  const tr4 = E.track({ seed: 24, theme: 'sea' });
  rigNext(tr4, 1, { shape: 'box', w: 2, d: 2, special: 'ice', x: -4, z: 0 });
  const run4 = E.runner();
  let p = powerTo(tr4, run4, 0, -4, 0);
  r = E.predict(tr4, run4, p, 0);
  ok(r.kind === 'land' && r.slide && !r.perfect, '冰塊：瞄中心會滑過頭，不是 Perfect');
  // 解 p：p × D + slide(p) ＝ 4
  const target = 4; let q = target / E.D_MAX; for (let i = 0; i < 6; i++) q = (target - E.slideOf(q)) / E.D_MAX;
  r = E.predict(tr4, run4, q, 0);
  ok(r.kind === 'land' && r.perfect, '冰塊：算好滑行距離就停在中間＝Perfect（off ' + (r.off || 0).toFixed(3) + '）');
  r = E.predict(tr4, run4, powerTo(tr4, run4, 0, -4.9, 0), 0);
  ok(r.kind === 'slip' || r.kind === 'edge', '冰塊：落在遠的那一邊就滑出去（' + r.kind + '）');
  // 傳送門：換主題
  const tr5 = E.track({ seed: 25, theme: 'sweet' });
  for (let i = 0; i < 200; i++) { const pp = E.plat(tr5, i); if (pp.special === 'portal') { ok(E.themeAt(tr5, i + 1) === pp.to && pp.to !== pp.theme && E.plat(tr5, i + 1).theme === pp.to, '傳送門之後換成另一個主題（' + pp.theme + ' → ' + pp.to + '）'); break; } if (i === 199) ok(false, '200 個平台裡沒有傳送門'); }
  // 移動平台：跟著時間動
  const tr6 = E.track({ seed: 26, theme: 'neon' });
  const mv = rigNext(tr6, 1, { shape: 'box', w: 1.6, d: 1.6, special: 'move', x: -4, z: 0, amp: 1, ax: 0, az: 1, ph: 0, spd: Math.PI });
  near(E.pose(mv, 0).z, 0, 1e-9, '移動平台 t=0 在原位');
  near(E.pose(mv, 0.5).z, 1, 1e-9, '移動平台 t=0.5 在最右邊');
  const run6 = E.runner();
  // t=0 放開、落地時（約 0.5 秒）平台在最右邊 → 掉下去；挑落地時剛好回到原位的時機
  r = E.predict(tr6, run6, powerTo(tr6, run6, 0, -4, 0), 0);
  ok(r.kind !== 'land', '沒抓時機：落地時平台已經移開（' + r.kind + '）');
  const pp = powerTo(tr6, run6, 0, -4, 0), fl = E.flight(E.qp(pp));
  const tRel = E.qt(2 - fl);   // 落地在 t=2：sin(2π)=0，平台回到原位
  r = E.predict(tr6, run6, pp, tRel);
  ok(r.kind === 'land', '抓好時機：落地時平台剛好在路線上（' + r.kind + '）');
  // 站在移動平台上：跟著平台走
  const runM = E.runner(); E.jump(tr6, runM, pp, tRel);
  const w1 = E.where(tr6, runM, tRel + 1), w2 = E.where(tr6, runM, tRel + 1.5);
  ok(Math.abs(w1.z - w2.z) > 0.5, '站在移動平台上會跟著平台走');
  // 旋轉長板：站上去之後跟著轉
  const tr7 = E.track({ seed: 27, theme: 'cat' });
  const run7 = E.runner(), p7 = E.qp(powerTo(E.track({ seed: 27, theme: 'cat' }), E.runner(), 0, -4.9, 0));
  rigNext(tr7, 1, { shape: 'box', w: 3, d: 0.86, special: 'spin', x: -4, z: 0, rot0: -E.flight(p7), spd: 1 });   // 落地那一刻長板剛好順著路線
  r = E.jump(tr7, run7, p7, 0);
  ok(r.kind === 'land', '長板沿著路線時，落在長板一端也站得住');
  const a = E.where(tr7, run7, r.t1), b2 = E.where(tr7, run7, r.t1 + Math.PI / 2);
  ok(hyp(a.x - b2.x, a.z - b2.z) > 0.8, '站在長板一端會跟著轉');
  near(hyp(b2.x + 4, b2.z), hyp(a.x + 4, a.z), 1e-6, '離長板中心的距離不變');
}

sect('掉下去：經典結束、限時和休閒會重生');
{
  for (const [mode, alive] of [['classic', false], ['timed', true], ['casual', true], ['level', false], ['race', true]]) {
    const tr = E.track({ seed: 31, theme: 'sweet', mode });
    const run = E.runner();
    const r = E.jump(tr, run, 1, 0);
    ok(r.kind === 'fall' && run.alive === alive, mode + '：按滿跳出去 → ' + (alive ? '可以重生' : '結束'));
    if (alive) { E.respawn(tr, run, 3); ok(run.alive && run.idx === 0 && run.rel.x === 0, mode + '：重生在最後站穩的平台中間'); }
  }
  const tr = E.track({ seed: 32, theme: 'sweet', mode: 'casual' });
  const run = E.runner(); const n = E.plat(tr, 1);
  const r = E.jump(tr, run, powerTo(tr, run, 0, n.x, n.z), 0);
  ok(r.points === 0 && run.score === 0, '休閒模式不計分');
}

sect('AI：等級越高跳越遠，專家幾乎不掉');
{
  const avg = {};
  for (let lv = 1; lv <= 5; lv++) {
    let sum = 0, jumps = 0, perf = 0;
    for (let k = 0; k < 24; k++) {
      const s = E.simulate({ seed: 1000 + k, theme: E.THEMES[k % 6], mode: 'classic' }, E.prof(lv, 'cool'), E.rng(77 + k * 13 + lv), 200);
      sum += s.score; jumps += s.jumps; perf += s.perfects;
    }
    avg[lv] = { score: sum / 24, jumps: jumps / 24, perf: perf / Math.max(1, jumps) };
  }
  console.log('    平均：' + [1, 2, 3, 4, 5].map((lv) => E.AI_LEVELS[lv].zh + ' ' + avg[lv].jumps.toFixed(1) + ' 跳／' + avg[lv].score.toFixed(0) + ' 分／Perfect ' + (avg[lv].perf * 100).toFixed(0) + '%').join('、'));
  ok(avg[1].jumps < avg[3].jumps && avg[3].jumps < avg[5].jumps, '跳的次數：新手 < 熟練 < 專家');
  ok(avg[1].jumps < 25, '新手平均不到 25 跳就掉（' + avg[1].jumps.toFixed(1) + '）');
  ok(avg[5].jumps > 60, '專家平均超過 60 跳（' + avg[5].jumps.toFixed(1) + '）');
  ok(avg[5].perf > avg[2].perf, '專家的 Perfect 比例比普通高');
  // 人格：三無型比天然呆穩
  let ku = 0, te = 0;
  for (let k = 0; k < 24; k++) {
    ku += E.simulate({ seed: 2000 + k, theme: 'sweet' }, E.prof(3, 'kuudere'), E.rng(5 + k), 200).jumps;
    te += E.simulate({ seed: 2000 + k, theme: 'sweet' }, E.prof(3, 'tennen'), E.rng(5 + k), 200).jumps;
  }
  ok(ku > te, '同等級：三無型比天然呆跳得遠（' + (ku / 24).toFixed(1) + ' > ' + (te / 24).toFixed(1) + '）');
  ok(E.persona('個性溫柔體貼', 'x') === 'gentle' && E.persona('傲嬌又嘴硬', 'x') === 'tsundere', '從角色設定猜人格');
  ok(Object.keys(E.PERSONAS).every((k) => E.SKILLS[E.PERSONAS[k].skill]), '每個人格都有技能');
}

sect('關卡：300 關、6 章、有終點');
{
  ok(E.LEVELS === 300, '300 關');
  const themes = new Set(); let lastCount = 0, grows = 0;
  for (let n = 1; n <= 300; n++) { const s = E.levelSpec(n); themes.add(s.theme); if (s.count >= lastCount) grows++; lastCount = s.count; if (n % 50 === 1) ok(s.theme === E.CHAPTERS[(n - 1) / 50], '第 ' + n + ' 關是第 ' + ((n - 1) / 50 + 1) + ' 章'); }
  ok(themes.size === 6, '6 個主題各一章');
  ok(E.levelSpec(1).allow.length === 0 && E.levelSpec(300).allow.length === 9, '第 1 關沒有特殊平台、最後一章全部都有');
  for (const n of [1, 7, 60, 123, 250, 300]) {
    const spec = E.levelSpec(n), tr = E.track({ mode: 'level', level: spec });
    ok(E.plat(tr, spec.count).special === 'goal' && E.plat(tr, spec.count + 1) === null, '第 ' + n + ' 關：第 ' + spec.count + ' 個是終點、後面沒有了');
    const bad = []; for (let i = 1; i < spec.count; i++) { const p = E.plat(tr, i); if (p.special && spec.allow.indexOf(p.special) < 0) bad.push(p.special); }
    ok(!bad.length, '第 ' + n + ' 關只出現這一章開放的特殊平台（' + bad.join() + '）');
    // 專家 AI 過得了關
    const s = E.simulate({ mode: 'level', level: spec }, E.prof(5, 'kuudere'), E.rng(n), 100);
    ok(s.idx === spec.count, '第 ' + n + ' 關：專家走得到終點（停在 ' + s.idx + '／' + spec.count + '）');
  }
  const st = E.levelSpec(10); ok(st.stars(10, 5) === 3 && st.stars(10, 3) === 2 && st.stars(10, 0) === 1, '星數：Perfect 一半 3 星、四分之一 2 星');
  ok(E.COOP_LEVELS === 30 && E.coopSpec(30).count > E.coopSpec(1).count && E.coopSpec(1).sizeMul > 1, '合作 30 關、平台比較大');
}

sect('雙人競速：兩條一模一樣的路線、不會撞在一起');
{
  const A = E.track({ seed: 55, theme: 'star', mode: 'race', lane: 0 }), B = E.track({ seed: 55, theme: 'star', mode: 'race', lane: 1 });
  let same = true, minGap = Infinity;
  const G = E.MODES.race.goal;
  for (let i = 0; i <= G; i++) {
    const a = E.plat(A, i), b = E.plat(B, i);
    if (Math.abs((b.x - a.x) - E.RACE_GAP / Math.SQRT2) > 1e-6 || Math.abs((b.z - a.z) + E.RACE_GAP / Math.SQRT2) > 1e-6 || a.kind !== b.kind || a.special !== b.special) same = false;
    for (let j = 0; j <= G; j++) { const c = E.plat(B, j); minGap = Math.min(minGap, hyp(a.x - c.x, a.z - c.z)); }
  }
  ok(same, '第二條路線＝第一條往右平移');
  ok(E.plat(A, G).special === 'goal' && E.plat(B, G).special === 'goal' && !E.plat(A, G + 1), '第 ' + G + ' 格是終點，後面沒有平台');
  ok(minGap > 4, '兩條路線的平台中心至少隔 4（' + minGap.toFixed(2) + '）');
}

sect('挑戰碼：編碼、解碼、重播分數一致');
{
  for (let k = 0; k < 8; k++) {
    const theme = E.THEMES[k % 6];
    const s = E.simulate({ seed: 9000 + k, theme, mode: 'classic' }, E.prof(4, 'cool'), E.rng(k + 1), 80);
    const code = E.encodeGhost({ mode: 'classic', theme, seed: 9000 + k, score: s.score, name: '小兔' + k, jumps: s.log });
    const g = E.decodeGhost('來挑戰我：' + code + ' ！');
    ok(g && g.seed === 9000 + k && g.theme === theme && g.name === '小兔' + k && g.jumps.length === s.log.length, '第 ' + k + ' 局：解得回來（' + code.length + ' 字）');
    const rp = E.replay(g);
    ok(rp.ok && rp.score === s.score, '第 ' + k + ' 局：重播分數一樣（' + rp.score + ' ＝ ' + s.score + '）');
  }
  const s = E.simulate({ seed: 4242, theme: 'neon' }, E.prof(5, 'cool'), E.rng(9), 60);
  const code = E.encodeGhost({ mode: 'classic', theme: 'neon', seed: 4242, score: s.score, name: 'A', jumps: s.log });
  const broken = code.slice(0, -3) + (code.slice(-3, -2) === 'A' ? 'B' : 'A') + code.slice(-2);
  ok(E.decodeGhost(broken) === null || !E.replay(E.decodeGhost(broken)).ok, '改過的挑戰碼：檢查碼或重播對不上');
  const fake = E.encodeGhost({ mode: 'classic', theme: 'neon', seed: 4242, score: s.score + 50, name: 'A', jumps: s.log });
  ok(E.decodeGhost(fake) && !E.replay(E.decodeGhost(fake)).ok, '亂報分數：重播對不上');
  ok(E.decodeGhost('HOP1-亂打') === null && E.decodeGhost('') === null, '亂打的字串不當成挑戰碼');
  const emoji = E.decodeGhost(E.encodeGhost({ mode: 'race', theme: 'sea', seed: 1, score: 0, name: '🐰兔兔', jumps: [] }));
  ok(emoji && emoji.name === '🐰兔兔' && emoji.mode === 'race', '名字可以有表情符號');
}

console.log('\n兔兔跳跳引擎：' + pass + ' 項通過' + (fail ? '，' + fail + ' 項失敗' : ''));
process.exit(fail ? 1 : 0);
