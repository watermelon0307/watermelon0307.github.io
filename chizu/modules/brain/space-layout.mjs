// 立體地圖的排法（純函式，在 worker 裡跑）：連在一起的靠近，同一群的聚成一團，沒有連線的散在外圍。
// 起點由編號決定、過程不用亂數，所以同一份資料每次打開都長一樣；只多了幾則時從原本的位置接著排，不會整張換位子。
const LEN = 60, PUSH = LEN ** 3, CROWD = 1500;                                // LEN：兩個相連的節點大約隔多遠
const hash = (s, seed) => { let h = 2166136261 ^ seed; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };

/** 編號 → 球裡固定的一點 */
function scatter(id, ball, p, at) {
  const y = 1 - 2 * hash(id, 1), a = hash(id, 2) * Math.PI * 2, flat = Math.sqrt(1 - y * y), r = ball * Math.cbrt(0.15 + 0.85 * hash(id, 3));
  p[at] = Math.cos(a) * flat * r; p[at + 1] = y * r; p[at + 2] = Math.sin(a) * flat * r;
}
/** 大部分的位置都知道：新來的放在它連到的旁邊 */
function besideFriends(ids, from, to, before, p) {
  const sum = new Map(); const see = (i, j) => { if (before[ids[i]] || !before[ids[j]]) return; const s = sum.get(i) || [0, 0, 0, 0], q = before[ids[j]]; s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; s[3]++; sum.set(i, s); };
  from.forEach((a, k) => { see(a, to[k]); see(to[k], a); });
  for (const [i, s] of sum) for (let c = 0; c < 3; c++) p[i * 3 + c] = s[c] / s[3] + (hash(ids[i], 4 + c) - 0.5) * LEN;
}

// ---------- 互相推開 ----------
// 力量隨距離平方變小，配上往中心的拉力，整顆會是疏密平均的一團，不會中間擠成一坨
function pushAll(p, v, n) {
  for (let i = 0; i < n; i++) {
    const a = i * 3, x = p[a], y = p[a + 1], z = p[a + 2]; let vx = 0, vy = 0, vz = 0;
    for (let b = a + 3; b < n * 3; b += 3) { const dx = x - p[b], dy = y - p[b + 1], dz = z - p[b + 2], q = dx * dx + dy * dy + dz * dz + 4, f = PUSH / (q * Math.sqrt(q)), fx = dx * f, fy = dy * f, fz = dz * f; vx += fx; vy += fy; vz += fz; v[b] -= fx; v[b + 1] -= fy; v[b + 2] -= fz; }
    v[a] += vx; v[a + 1] += vy; v[a + 2] += vz;
  }
}
// 很多的時候切成小格：隔壁格的一個一個推，遠的整格當成一個，時間才不會跟著平方長
function pushFar(p, v, n) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < n * 3; i++) { const c = i % 3; if (p[i] < low[c]) low[c] = p[i]; if (p[i] > high[c]) high[c] = p[i]; }
  const across = Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2], 1), side = Math.max(4, Math.round(Math.cbrt(n / Math.sqrt(n / 27)))), size = across / side + 1e-6, cells = new Map(), at = new Int32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = i * 3, cx = at[a] = Math.floor((p[a] - low[0]) / size), cy = at[a + 1] = Math.floor((p[a + 1] - low[1]) / size), cz = at[a + 2] = Math.floor((p[a + 2] - low[2]) / size), key = (cx * 64 + cy) * 64 + cz;
    let c = cells.get(key); if (!c) cells.set(key, c = { cx, cy, cz, x: 0, y: 0, z: 0, list: [] }); c.x += p[a]; c.y += p[a + 1]; c.z += p[a + 2]; c.list.push(a);
  }
  const all = [...cells.values()]; for (const c of all) { c.x /= c.list.length; c.y /= c.list.length; c.z /= c.list.length; }
  for (let a = 0; a < n * 3; a += 3) {
    const x = p[a], y = p[a + 1], z = p[a + 2]; let vx = 0, vy = 0, vz = 0;
    for (const c of all) {
      if (Math.abs(c.cx - at[a]) < 2 && Math.abs(c.cy - at[a + 1]) < 2 && Math.abs(c.cz - at[a + 2]) < 2) { for (const b of c.list) { if (b === a) continue; const dx = x - p[b], dy = y - p[b + 1], dz = z - p[b + 2], q = dx * dx + dy * dy + dz * dz + 4, f = PUSH / (q * Math.sqrt(q)); vx += dx * f; vy += dy * f; vz += dz * f; } continue; }
      const dx = x - c.x, dy = y - c.y, dz = z - c.z, q = dx * dx + dy * dy + dz * dz + 4, f = (PUSH * c.list.length) / (q * Math.sqrt(q)); vx += dx * f; vy += dy * f; vz += dz * f;
    }
    v[a] += vx; v[a + 1] += vy; v[a + 2] += vz;
  }
}

// ---------- 拉在一起 ----------
function pullLinks(p, v, from, to, weight) {
  for (let k = 0; k < from.length; k++) { const a = from[k] * 3, b = to[k] * 3, dx = p[a] - p[b], dy = p[a + 1] - p[b + 1], dz = p[a + 2] - p[b + 2], f = (Math.sqrt(dx * dx + dy * dy + dz * dz) / LEN) * Math.min(2, Math.sqrt(weight?.[k] || 1)); v[a] -= dx * f; v[a + 1] -= dy * f; v[a + 2] -= dz * f; v[b] += dx * f; v[b + 1] += dy * f; v[b + 2] += dz * f; }
}
function gather(p, v, n, group, teams) {
  const g = 0.9; for (const t of teams) { t.x = t.y = t.z = 0; }
  for (let i = 0; i < n; i++) { const t = teams[group[i]]; if (t) { t.x += p[i * 3] / t.n; t.y += p[i * 3 + 1] / t.n; t.z += p[i * 3 + 2] / t.n; } }
  for (let i = 0, a = 0; i < n; i++, a += 3) { const t = teams[group[i]], k = t ? t.pull : 0; v[a] -= p[a] * g - (k && (t.x - p[a]) * k); v[a + 1] -= p[a + 1] * g - (k && (t.y - p[a + 1]) * k); v[a + 2] -= p[a + 2] * g - (k && (t.z - p[a + 2]) * k); }
}

/**
 * layout3({ ids, from, to, weight, group }, before) → Float32Array [x,y,z, x,y,z…]，中心在原點
 * from、to 是 ids 裡的第幾個；group 是第幾群（-1 沒有）；before 是 { 編號: [x,y,z] }，上一次的位置
 */
export function layout3({ ids, from, to, weight, group = [] }, before = null) {
  const n = ids.length, p = new Float64Array(n * 3), v = new Float64Array(n * 3), ball = LEN * Math.cbrt(n) * 0.62, teams = []; if (!n) return new Float32Array(0);
  for (const g of group) if (g >= 0) (teams[g] ||= { n: 0, x: 0, y: 0, z: 0 }).n++; for (let g = 0; g < teams.length; g++) { teams[g] ||= { n: 1, x: 0, y: 0, z: 0 }; teams[g].pull = teams[g].n > 1 ? 1.1 : 0; }
  let known = 0; ids.forEach((id, i) => { const old = before?.[id]; if (old) { known++; p.set(old, i * 3); } else scatter(id, ball, p, i * 3); });
  const warm = known > n * 0.6; if (warm && known < n) besideFriends(ids, from, to, before, p);
  const rounds = warm ? 24 : n > 3000 ? 45 : n > 1200 ? 70 : n > 400 ? 140 : 240, heat = LEN * (warm ? 0.13 : 1.6);
  for (let t = 0; t < rounds; t++) {
    v.fill(0); (n > CROWD ? pushFar : pushAll)(p, v, n); pullLinks(p, v, from, to, weight); gather(p, v, n, group, teams);
    const most = heat * (1 - t / rounds) ** 1.4 + 0.15;
    for (let a = 0; a < n * 3; a += 3) { const d = Math.sqrt(v[a] * v[a] + v[a + 1] * v[a + 1] + v[a + 2] * v[a + 2]) || 1, k = Math.min(1, most / d); p[a] += v[a] * k; p[a + 1] += v[a + 1] * k; p[a + 2] += v[a + 2] * k; }
  }
  const mid = [0, 0, 0]; for (let i = 0; i < n * 3; i++) mid[i % 3] += p[i] / n; return Float32Array.from(p, (x, i) => x - mid[i % 3]);
}
