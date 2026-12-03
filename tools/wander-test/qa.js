/* 餘溫・平行漫遊 WANDER — 穿模檢查：node tools/wander-test/qa.js [-v] [--mid|--low] [--city=beijing]
   產生城市（debug 模式會多回傳建築外框、樹、路邊小物的位置），然後直接量成品：
     1. 樹：樹幹有沒有種在房子裡或貼著牆；樹冠的頂點有沒有插進牆裡
     2. 路燈：有沒有立在房子裡
     3. 路邊小物（車、車亭、單車、花箱、長椅、紅綠燈、樹幹、燈桿）：彼此有沒有疊在一起、有沒有插進房子
     4. 人走的線：人行道上那條線有沒有穿過房子、樹幹、燈桿、車亭；門口／公園小徑有沒有穿過別的房子
     5. 樹和路燈有沒有站在車道上或水裡
   任何一項不是 0 就以非 0 結束（-v 會列出位置，方便去看）。這支只查「算出來的位置」；手工擺的造型（城堡、地標）要看截圖。 */
const path = require('path'), os = path.join(__dirname, '..', '..', 'os');
const D = require(path.join(os, 'wander-data.js')), City = require(path.join(os, 'wander-city.js'));
const verbose = process.argv.includes('-v'), detail = process.argv.includes('--low') ? 0 : process.argv.includes('--mid') ? 0.5 : 1;
const cityArg = (process.argv.find((a) => a.startsWith('--city=')) || '--city=shanghai').slice(7);
if (!D.cities[cityArg]) { console.log('沒有這座城市：' + cityArg); process.exit(2); }
const city = City.build(D.cities[cityArg], { season: 'winter', debug: true, detail }), G = city.dbg, B = G.boxes, BS = 9, NB = B.length / BS, ST = City.ST;   // 外框每筆 9 格：x, z, cos, sin, 半寬, 半深, 牆頂, 底, 剪切
let fail = 0; const where = (x, z) => { const p = city.toPlan(x, z); return city.districtAt(x, z) + ' 平面(' + p[0].toFixed(0) + ',' + p[1].toFixed(0) + ')'; };
function report(name, list, note) { const n = list.length; if (n) fail++; console.log((n ? '  ✗ ' : '  ✓ ') + name + '：' + n + (note ? '　' + note : '')); if (n && verbose) list.slice(0, 14).forEach((l) => console.log('        ' + l)); }

// 建築外框的格子索引
const CELL = 24, grid = new Map(), key = (i, j) => i * 100003 + j;
for (let b = 0; b < NB; b++) { const o = b * BS, x = B[o], z = B[o + 1], r = Math.hypot(B[o + 4] + Math.abs(B[o + 8]) * B[o + 5], B[o + 5]) + 8; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); } }
const near = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || [];
/* 到一個外框的距離（裡面是負的）。外框是平行四邊形（跟著地圖的變形歪過），先歪回去再當矩形量 */
function sd(b, x, z) { const o = b * BS, dx = x - B[o], dz = z - B[o + 1], ca = B[o + 2], sa = B[o + 3], lz = -dx * sa + dz * ca, lx = Math.abs(dx * ca + dz * sa - B[o + 8] * lz) - B[o + 4], az = Math.abs(lz) - B[o + 5]; return lx > 0 || az > 0 ? Math.hypot(Math.max(lx, 0), Math.max(az, 0)) : Math.max(lx, az); }
/* 最近的牆：minTop＝比這矮的不算；ground＝只看落地的（底高過 2.6 m 的懸空量體不擋路） */
function wall(x, z, minTop, ground) { let best = 99, bb = -1; const L = near(x, z); for (let i = 0; i < L.length; i++) { const o = L[i] * BS; if (B[o + 6] < (minTop || 0) || (ground && B[o + 7] > 2.6)) continue; const d = sd(L[i], x, z); if (d < best) { best = d; bb = L[i]; } } return [best, bb]; }
function rpts(r, n) { const o = []; for (let i = -n; i <= n; i++) for (let j = -2; j <= 2; j++) o.push([r[0] + r[2] * r[4] * i / n - r[3] * r[5] * j / 2, r[1] + r[3] * r[4] * i / n + r[2] * r[5] * j / 2]); return o; }
function hit(a, b) {   // 兩個小矩形（[x, z, ca, sa, hl, hw]）有沒有重疊：把 b 的格點丟進 a，反過來再一次（和產生器裡的分離軸寫法不同，互相驗證）
  function inside(r, x, z) { const dx = x - r[0], dz = z - r[1]; return Math.abs(dx * r[2] + dz * r[3]) < r[4] - 0.02 && Math.abs(-dx * r[3] + dz * r[2]) < r[5] - 0.02; }
  return rpts(b, 2).some((p) => inside(a, p[0], p[1])) || rpts(a, 2).some((p) => inside(b, p[0], p[1]));
}
function inWall(r) { return rpts(r, Math.max(2, Math.ceil(r[4] / 0.5))).some((p) => wall(p[0], p[1])[0] < -0.02); }   // 小矩形有沒有哪一點在房子裡

console.log('穿模檢查（細節 ' + detail + '）　頂點 ' + city.stats.verts + '　三角形 ' + city.stats.tris + '　樹 ' + city.stats.trees + '　路燈 ' + city.stats.lamps + '　建築外框 ' + NB);

// 1. 樹
{ const T = G.trees, out = []; for (let t = 0; t < T.length; t += 4) { const w = wall(T[t], T[t + 1]); if (w[0] < 0.6) out.push((w[0] < 0 ? '在房子裡 ' : '貼牆 ') + w[0].toFixed(2) + ' m　' + where(T[t], T[t + 1])); } report('樹幹在房子裡或貼著牆（< 0.6 m）', out);
  const M = city.mesh, leaf = []; let nLeaf = 0;
  for (let i = 0; i < M.n; i++) { if (M.mat[i * 4] !== ST.leaf) continue; nLeaf++; const x = M.pos[i * 3], y = M.pos[i * 3 + 1], z = M.pos[i * 3 + 2], L = near(x, z); for (let k = 0; k < L.length; k++) { const b = L[k]; if (y < B[b * BS + 6] + 0.2 && y > B[b * BS + 7] - 0.2 && sd(b, x, z) < 0.05) { leaf.push('樹冠頂點 y=' + y.toFixed(1) + '（牆頂 ' + B[b * BS + 6].toFixed(1) + '）　' + where(x, z)); break; } } }
  report('樹冠頂點插進牆裡', leaf, '共 ' + nLeaf + ' 個樹冠頂點');
}
// 2. 路燈
{ const L = city.lamps, out = []; for (let i = 0; i < L.length; i += 4) { const w = wall(L[i], L[i + 2], 3); if (w[0] < 0.2) out.push('y=' + L[i + 1].toFixed(1) + '　牆頂 ' + B[w[1] * BS + 6].toFixed(0) + '　' + where(L[i], L[i + 2])); } report('路燈在房子裡', out); }
// 3. 路邊小物
const P = G.props, NP = P.length / 7, props = []; for (let i = 0; i < NP; i++) props.push({ k: P[i * 7], r: [P[i * 7 + 1], P[i * 7 + 2], P[i * 7 + 3], P[i * 7 + 4], P[i * 7 + 5], P[i * 7 + 6]] });
{ const pg = new Map(), out = [], inb = [], cnt = {};
  props.forEach((p, i) => { cnt[p.k] = (cnt[p.k] || 0) + 1; const k = key(Math.floor(p.r[0] / 8), Math.floor(p.r[1] / 8)); if (!pg.has(k)) pg.set(k, []); pg.get(k).push(i); });
  props.forEach((p, i) => {
    const ci = Math.floor(p.r[0] / 8), cj = Math.floor(p.r[1] / 8);
    for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) (pg.get(key(a, b)) || []).forEach((j) => { if (j <= i) return; if (hit(p.r, props[j].r)) out.push(p.k + ' × ' + props[j].k + '　' + where(p.r[0], p.r[1])); });
    if (inWall(p.r)) inb.push(p.k + '　' + where(p.r[0], p.r[1]));
  });
  report('路邊小物互相重疊', out, Object.keys(cnt).map((k) => k + ' ' + cnt[k]).join('、')); report('路邊小物插進房子', inb);
}
// 4. 人走的線
{ const WALK = { ave: 1, st: 1, lane: 1, ped: 1 }, SIDE = 1.75, inB = [], onP = [], pg = new Map();
  props.forEach((p, i) => { if (p.k === 'car' || p.k === 'planter' || p.k === 'bench') return; const k = key(Math.floor(p.r[0] / 8), Math.floor(p.r[1] / 8)); if (!pg.has(k)) pg.set(k, []); pg.get(k).push(i); });
  let total = 0, narrow = 0, sides = 0;
  city.edges.forEach((e) => {
    if (e.dead || !WALK[e.type]) return; const A = city.nodes[e.a], Bn = city.nodes[e.b], len = e.len; if (len < 4) return;
    const dx = (Bn.x - A.x) / len, dz = (Bn.z - A.z) / len, ta = Math.min(len * 0.4, A.maxW / 2 + SIDE), tb = Math.min(len * 0.4, Bn.maxW / 2 + SIDE);
    [-1, 1].forEach((sd2, si) => { let inRun = 0, prRun = 0; const so = e.so ? e.so[si] : SIDE, off = e.type === 'ped' ? e.w * 0.2 : e.w / 2 + so; sides++; if (e.type !== 'ped' && !e.bridge && so < SIDE - 0.01) narrow++;
      for (let s = ta; s <= len - tb; s += 0.5) { total++; const x = A.x + dx * s - dz * off * sd2, z = A.z + dz * s + dx * off * sd2, w = wall(x, z, 0, true);
        if (w[0] < 0.3) { if (!inRun) inB.push(e.type + '「' + (e.name || '') + '」離牆 ' + w[0].toFixed(2) + ' m（這一側離路緣 ' + so + '）　' + where(x, z)); inRun = 1; } else inRun = 0;
        let ph = null; const ci = Math.floor(x / 8), cj = Math.floor(z / 8); for (let a = ci - 1; a <= ci + 1 && !ph; a++) for (let b = cj - 1; b <= cj + 1 && !ph; b++) (pg.get(key(a, b)) || []).forEach((j) => { if (!ph && hit([x, z, 1, 0, 0.06, 0.06], props[j].r)) ph = props[j].k; });
        if (ph) { if (!prRun) onP.push(e.type + '「' + (e.name || '') + '」撞到 ' + ph + '（這一側離路緣 ' + so + '）　' + where(x, z)); prRun = 1; } else prRun = 0; }
    });
  });
  report('人行道上人走的線貼著或穿過房子（< 0.3 m）', inB, '量了 ' + total + ' 個點；' + sides + ' 個路側裡有 ' + narrow + ' 個因為房子靠太近而往路緣收'); report('人走的線穿過樹幹、燈桿、車亭、單車', onP);
  const cross = [];
  city.edges.forEach((e) => {
    if (e.dead || (e.type !== 'door' && e.type !== 'path')) return; const A = city.nodes[e.a], Bn = city.nodes[e.b], len = Math.hypot(A.x - Bn.x, A.z - Bn.z), n = Math.max(2, Math.round(len / 0.75)), ins = [];
    for (let i = 0; i <= n; i++) { const t = i / n; ins.push(wall(A.x + (Bn.x - A.x) * t, A.z + (Bn.z - A.z) * t, 0, true)[0] < -0.1 ? 1 : 0); }
    let a = 0, b = n; while (a <= n && ins[a]) a++; while (b >= 0 && ins[b]) b--;   // 兩端各自所在的那棟房子不算（從門口走進去、走出來）
    let m = 0; for (let i = a; i <= b; i++) m += ins[i]; if (m * 0.75 > 0.5) cross.push(e.type + '　穿過 ' + (m * 0.75).toFixed(0) + ' m／全長 ' + len.toFixed(0) + ' m　' + A.kind + ' ' + where(A.x, A.z) + ' → ' + Bn.kind + ' ' + where(Bn.x, Bn.z));
  });
  report('門口／小徑穿過別的房子', cross);
}
// 5. 車道與水
{ const road = [], T = G.trees, L = city.lamps, eg = new Map(), RC = 40;
  city.edges.forEach((e, id) => { if (e.dead || e.bridge || (e.type !== 'ave' && e.type !== 'st' && e.type !== 'lane')) return; const A = city.nodes[e.a], Bn = city.nodes[e.b], n = Math.ceil(e.len / RC) + 1; for (let i = 0; i <= n; i++) { const t = i / n, ci = Math.floor((A.x + (Bn.x - A.x) * t) / RC), cj = Math.floor((A.z + (Bn.z - A.z) * t) / RC); for (let a = ci - 1; a <= ci + 1; a++) for (let b = cj - 1; b <= cj + 1; b++) { const k = key(a, b); if (!eg.has(k)) eg.set(k, new Set()); eg.get(k).add(id); } } });
  function onRoad(x, z) { const S2 = eg.get(key(Math.floor(x / RC), Math.floor(z / RC))); if (!S2) return 0; for (const id of S2) { const e = city.edges[id], A = city.nodes[e.a], Bn = city.nodes[e.b], dx = Bn.x - A.x, dz = Bn.z - A.z, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - A.x - dx * t, z - A.z - dz * t); if (d < e.w / 2 - 0.35) return e.w / 2 - d; } return 0; }
  for (let t = 0; t < T.length; t += 4) { const d = onRoad(T[t], T[t + 1]); if (d) road.push('樹 進車道 ' + d.toFixed(1) + ' m　' + where(T[t], T[t + 1])); }
  for (let i = 0; i < L.length; i += 4) { const d = onRoad(L[i], L[i + 2]); if (d > 0.5) road.push('路燈 進車道 ' + d.toFixed(1) + ' m　' + where(L[i], L[i + 2])); }
  report('樹或路燈站在車道上', road);
}
console.log(fail ? '\n有 ' + fail + ' 項沒過' + (verbose ? '' : '（加 -v 看位置）') : '\n全部通過');
process.exit(fail ? 1 : 0);
