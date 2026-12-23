// 第一次把整張圖排開：先排「群」，再把每一群攤開，一層一層往下。
// 直接從亂數位置開始推，五千個節點常會打結；由粗到細先決定大局，又快又不會糾纏。
// 都寫成 generator：沒有 Worker 時可以每一格畫面只算一點點。
import { Body } from './body.mjs';
import { louvain, rng } from './network.mjs';

const GOLDEN = 2.399963229728653;
const REACH = 30;                                // 攤開時一個節點大約佔的半徑
export const tidy = (v) => Math.round(v * 1000) / 1000;      // 三角函數最後一位在不同瀏覽器會差一點，取到千分之一結果才一致
const drain = (gen) => { while (!gen.next().done); };

// ctx = { body, graph（indexGraph 的結果）, local（graph 的索引 → body 的索引）, deg, options }
export function* arrange(ctx, anchors) {
  const { body } = ctx, small = body.n <= 80 && body.links > 0 && body.links <= 160;
  body.mob.fill(1); body.still(); body.free = true;
  const staged = small ? yield* pickCleanest(ctx, anchors) : yield* lay(ctx, ctx.options.seed, anchors);
  body.still();
  return small ? 0.12 : staged ? 0.55 : 1;       // 接下來從多熱開始微調
}

// 小圖（人物關係、局部圖）看得出每一條線，多排幾次，挑交叉最少的
function* pickCleanest(ctx, anchors) {
  const { body, options } = ctx, tries = body.n <= 40 ? 8 : 4;
  let best = null;
  for (let t = 0; t < tries && !(best?.score < 0.5); t++) {
    yield* lay(ctx, options.seed + t * 101, anchors);
    for (let k = 0, alpha = 1; k < 220; k++, alpha *= 0.976) {
      drain(body.step(alpha, options));
      if ((k & 15) === 15) yield;
    }
    const score = body.tangle();
    if (!best || score < best.score) best = { score, x: body.x.slice(), y: body.y.slice() };
  }
  body.x.set(best.x); body.y.set(best.y);
  return true;
}

function* lay(ctx, seed, anchors) {
  const { body, graph, deg } = ctx, turn = rng(seed)() * 2 * Math.PI, linked = [];
  for (let i = 0; i < body.n; i++) if (deg[i]) linked.push(i);
  const levels = linked.length > 24 ? groupLevels(ctx, louvain(graph, { tries: 1 }).levels) : [];
  yield;
  let spot = null;                               // 上一層決定的位置
  for (let l = levels.length - 1; l >= 0; l--) spot = yield* placeGroups(ctx, levels[l], spot, turn);
  for (const ids of levels[0] || [linked]) spread(ctx, ids, spot, turn);
  halo(ctx, turn);
  for (const p of anchors) { body.x[p.i] = p.x; body.y[p.i] = p.y; }
  return levels.length > 0;
}

// 分群結果的每一層 → 成員清單；跟上一層差不多的層略過，不用重複排
function groupLevels({ local, deg }, levels) {
  const out = [];
  levels.forEach((l, k) => {
    if (l.count < 2 || (k && l.count > levels[k - 1].count * 0.9)) return;
    const bins = Array.from({ length: l.count }, () => []);
    l.of.forEach((c, i) => { if (deg[local[i]]) bins[c].push(local[i]); });
    const real = bins.filter((m) => m.length);
    if (real.length > 1) out.push(real);
  });
  return out;
}

// 把每一群當成一個大圓來排
function* placeGroups({ body, options }, bins, spot, turn) {
  const s = options.spacing, big = new Body(bins.length), of = new Int32Array(body.n).fill(-1);
  bins.forEach((ids, c) => {
    let q = 0;
    for (const i of ids) { of[i] = c; q += body.q[i]; }
    big.q[c] = q; big.r[c] = REACH * s * Math.sqrt(ids.length); big.mob[c] = 1;
  });
  linkGroups(body, big, bins, of, s);
  if (spot) startNearParent(big, bins, spot, turn); else startSpiral(big, bins, turn);
  big.free = true; big.unit = 5 * s;
  const flat = { ...options, cluster: 0, padding: 0 }, rounds = spot ? 90 : 260, cool = spot ? 0.95 : 0.9824;
  for (let t = 0, alpha = spot ? 0.4 : 1; t < rounds; t++, alpha *= cool) {
    yield* big.step(alpha, flat);
    if (big.n > 200 || (t & 15) === 15) yield;
  }
  const out = { x: new Float64Array(body.n), y: new Float64Array(body.n) };
  of.forEach((c, i) => { if (c >= 0) { out.x[i] = big.x[c]; out.y[i] = big.y[c]; } });
  return out;
}

// 群與群之間的拉力＝成員連線拉力的總和，分攤到每個成員
function linkGroups(body, big, bins, of, s) {
  const sums = new Map(), k = bins.length;
  for (let e = 0; e < body.links; e++) {
    const a = of[body.a[e]], b = of[body.b[e]];
    if (a < 0 || b < 0 || a === b) continue;
    const lo = Math.min(a, b), hi = Math.max(a, b), key = lo * k + hi;
    const p = sums.get(key) || { a: lo, b: hi, ka: 0, kb: 0 };
    p.ka += a === lo ? body.ka[e] : body.kb[e]; p.kb += a === lo ? body.kb[e] : body.ka[e];
    sums.set(key, p);
  }
  const pull = (sum, c) => Math.min(0.6, (sum / bins[c].length) * 2);
  big.link([...sums.values()], (p) => (big.r[p.a] + big.r[p.b]) * 0.95 + 20 * s, (p) => pull(p.ka, p.a), (p) => pull(p.kb, p.b));
}

function startNearParent(big, bins, spot, turn) {
  bins.forEach((ids, c) => {
    let x = 0, y = 0;
    for (const i of ids) { x += spot.x[i]; y += spot.y[i]; }
    const t = c * GOLDEN + turn, d = big.r[c] * 0.6;
    big.x[c] = tidy(x / ids.length + Math.cos(t) * d); big.y[c] = tidy(y / ids.length + Math.sin(t) * d);
  });
}
function startSpiral(big, bins, turn) {
  const order = bins.map((_, i) => i).sort((i, j) => bins[j].length - bins[i].length || i - j);
  let area = 0;
  order.forEach((c, k) => {
    const t = k * GOLDEN + turn, d = Math.sqrt(area) * 1.1;
    big.x[c] = tidy(Math.cos(t) * d); big.y[c] = tidy(Math.sin(t) * d);
    area += big.r[c] ** 2;
  });
}

// 群的位置定了，成員照「連線多的在中間」螺旋攤開
function spread({ body, deg, options }, ids, spot, turn) {
  const list = [...ids].sort((i, j) => deg[j] - deg[i] || i - j);
  list.forEach((i, k) => {
    const t = k * GOLDEN + turn, d = REACH * options.spacing * Math.sqrt(k);
    body.x[i] = tidy((spot ? spot.x[i] : 0) + Math.cos(t) * d); body.y[i] = tidy((spot ? spot.y[i] : 0) + Math.sin(t) * d);
  });
}

// 沒有任何連線的節點：均勻放在外圍，像一圈光暈，不去擠中間
function halo({ body, deg, options }, turn) {
  const s = options.spacing;
  let far = 0, k = 0;
  for (let i = 0; i < body.n; i++) if (deg[i]) far = Math.max(far, Math.sqrt(body.x[i] ** 2 + body.y[i] ** 2));
  const base = far ? far + REACH * s : 0;
  for (let i = 0; i < body.n; i++) {
    if (deg[i]) continue;
    const t = k * GOLDEN + turn, d = Math.sqrt(base * base + (far ? k + 0.5 : k) * (REACH * s) ** 2);
    body.x[i] = tidy(Math.cos(t) * d); body.y[i] = tidy(Math.sin(t) * d);
    k++;
  }
}
