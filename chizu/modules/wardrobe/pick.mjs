// 今天穿什麼：從衣櫃裡挑一套。看天氣、場合、顏色合不合、最近穿過沒有。純函式，衣服與情況都從外面給。
import { toLch } from '../../core/color.mjs';
import { diffDays } from '../../core/time.mjs';
import { cutOf } from './kinds.mjs';

export const FEELS = [{ v: 'hot', label: '熱', low: 26, high: 33 }, { v: 'nice', label: '舒服', low: 20, high: 26 }, { v: 'cool', label: '涼', low: 15, high: 20 }, { v: 'cold', label: '冷', low: 8, high: 14 }];
/** 體感 → 上半身大概要多暖（上衣暖度＋外套暖度） */
export function needWarm({ low, high }) { const t = low * 0.45 + high * 0.55; return t >= 28 ? 1 : t >= 25 ? 1.5 : t >= 22 ? 2.5 : t >= 19 ? 4 : t >= 16 ? 5 : t >= 12 ? 6.500 : t >= 7 ? 8 : 9; }
const warmOf = (g) => g.warm ?? cutOf(g.cut).warm, fitsOf = (g) => (g.fits?.length ? g.fits : cutOf(g.cut).fits);
const since = (g, day) => (g.lastWorn ? diffDays(g.lastWorn, day) : null);

const OCC = [['正式', /面試|婚禮|喜宴|典禮|頒獎|正式|發表會|音樂會/], ['運動', /運動|健身|跑步|慢跑|瑜珈|瑜伽|重訓|游泳|爬山|登山|羽球|籃球|球賽|騎車/], ['約會', /約會|紀念日|情人/], ['上班', /會議|開會|簡報|提案|客戶|上班|面談|公司|報告/], ['休閒', /聚餐|吃飯|逛街|看電影|旅行|野餐|露營|展覽/]];
/** 今天的行程 → 最需要顧到的場合。正式的優先 */
export function occasionOf(titles, weekday) { for (const [o, re] of OCC) { const t = titles.find((x) => re.test(x)); if (t) return { occasion: o, because: t }; } return { occasion: weekday >= 6 ? '休閒' : '上班', because: null }; }
const fit = (g, o) => { const f = fitsOf(g); return f.includes(o) ? 1 : o === '約會' ? (f.includes('正式') || f.includes('約會') ? 0.8 : 0.4) : o === '正式' ? (f.includes('上班') ? 0.35 : -0.8) : o === '上班' ? (f.includes('正式') ? 0.7 : -0.1) : f.includes('休閒') ? 0.6 : -0.3; };

/** 兩個顏色合不合：黑白灰米配什麼都行；同色系、相鄰色、對比色好看；其他就普通 */
export function harmony(a, b) {
  if (!a || !b) return { score: 0.4, how: '' }; const [l1, c1, h1] = toLch(a), [l2, c2, h2] = toLch(b), plain1 = c1 < 0.05, plain2 = c2 < 0.05, gap = Math.abs(l1 - l2);
  if (plain1 && plain2) return { score: gap > 0.18 ? 0.85 : 0.6, how: gap > 0.18 ? '乾淨俐落' : '很素雅' };
  if (plain1 || plain2) return { score: 0.9, how: '很耐看' };
  const d = Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2)); if (d < 28) return { score: gap > 0.12 ? 0.95 : 0.55, how: '是同色系' };
  return d < 62 ? { score: 0.7, how: '顏色相近' } : d > 148 ? { score: 0.72, how: '對比亮眼' } : { score: 0.25, how: '' };
}
const fresh = (g, day) => { const n = since(g, day); return n === null ? 0.25 : n <= 1 ? -1.4 : n <= 3 ? -0.7 : n <= 7 ? -0.15 : n > 60 ? 0.35 : n > 21 ? 0.2 : 0; };
const top = (list, score, n) => list.map((g) => [score(g), g]).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]);

/** → [{ items:[衣服], score, why:[一句話] }]，最好的在前面。湊不出來回空陣列 */
export function outfits(clothes, ctx, count = 6) {
  const { day, low, high, wet = false, occasion = '休閒', recent = [], keep = [] } = ctx, need = needWarm({ low, high }), own = clothes.filter((g) => !g.state || g.state === 'in'), of = (t) => own.filter((g) => g.type === t), kept = (t) => keep.map((id) => own.find((g) => g.id === id)).find((g) => g?.type === t);
  const base = (g) => fit(g, occasion) * 1.5 + fresh(g, day) - (warmOf(g) >= 3 && high >= 25 ? 0.8 : 0), legs = (g) => (warmOf(g) === 0 ? (high >= 27 ? 0.5 : high < 23 ? -3 : -0.4) : warmOf(g) >= 2 ? (high >= 31 ? -0.5 : low < 17 ? 0.4 : 0) : low < 14 ? -0.8 : 0);
  const choose = (t, score, n) => (kept(t) ? [kept(t)] : top(of(t), score, n));
  const tops = choose('top', (g) => base(g) - Math.max(0, warmOf(g) - need) * 0.7, 10), bottoms = choose('bottom', (g) => base(g) + legs(g), 10), dresses = kept('top') || kept('bottom') ? [] : choose('dress', base, 4), outers = [null, ...top(of('outer'), (g) => fit(g, occasion) - Math.abs(warmOf(g) - Math.max(1, need - 2)) * 0.4, 5)], keepOuter = kept('outer');
  const pairs = [...(kept('dress') ? [] : tops.flatMap((t) => bottoms.map((b) => [t, b]))), ...dresses.map((d) => [d])], worn = new Set(recent.map((r) => [...r].sort().join())), out = [];
  for (const pair of pairs) for (const outer of keepOuter ? [keepOuter] : outers) {
    const [a, b] = pair, total = warmOf(a) + (outer ? warmOf(outer) : 0), off = total - need, look = b ? harmony(a.hex, b.cut === 'jeans' ? '#8b8f96' : b.hex) : { score: 0.75, how: '' }, layer = outer ? harmony(outer.hex, a.hex) : { score: 0.6 };
    let s = pair.reduce((n, g) => n + base(g), 0) / pair.length * 1.2 + look.score * 1.1 + layer.score * 0.45 + (b ? legs(b) : low < 14 ? -0.5 : 0) - (off > 0 ? off * 0.75 : -off * 0.6); if (outer) s += fit(outer, occasion) * 0.4 - 0.1;
    if (worn.has(pair.map((g) => g.id).sort().join())) s -= 0.8; out.push({ items: outer ? [...pair, outer] : [...pair], score: s, look, off, outer, total });
  }
  const seen = new Map(), best = []; out.sort((x, y) => y.score - x.score);
  for (const o of out) { const key = o.items[0].id, n = seen.get(key) || 0; if (n >= 2 || best.length >= count) { if (best.length >= count) break; continue; } seen.set(key, n + 1); best.push(o); }
  const shoeScore = (o) => (g) => base(g) * 0.7 + harmony(g.hex, (o.items[1] || o.items[0]).hex).score * 0.6 + (g.cut === 'sandals' && (high < 26 || wet) ? -2 : 0) + (wet && g.cut === 'boots' ? 0.8 : 0) + (warmOf(g) >= 3 && high > 24 ? -1.5 : 0);
  return best.map((o) => {
    const shoe = choose('shoes', shoeScore(o), 1)[0], bag = kept('bag') || top(of('bag'), (g) => fit(g, occasion) + harmony(g.hex, o.items[0].hex).score * 0.3, 1)[0], scarf = need >= 6.5 && of('acc').find((g) => g.cut === 'scarf');
    return { items: [...o.items, shoe, bag, scarf, ...keep.map((id) => own.find((g) => g.id === id)).filter((g) => g?.type === 'acc')].filter((g, i, l) => g && l.indexOf(g) === i), score: o.score, why: reasons(o, ctx, need) };
  });
}
function reasons(o, { day, low, high, wet, occasion, because, guess }, need) {
  const out = [], t = `${low}–${high}°`;
  out.push(o.outer ? `${guess ? '' : t + '，'}${o.outer.title}穿起來剛好` : need <= 2.5 ? `${guess ? '' : t + '，'}不用外套` : o.off < -1.5 ? `${guess ? '' : t + '，'}可能會冷，多帶一件` : `${guess ? '' : t + '，'}這樣就夠暖`);
  if (because) out.push(`有「${because}」，挑${occasion}一點的`); if (wet) out.push('會下雨，記得帶傘');
  if (o.look.how && o.items[1]) out.push(`${o.items[0].title}配${o.items[1].title}${o.look.how}`); const old = o.items.map((g) => [g, since(g, day)]).filter((x) => x[1] > 45).sort((a, b) => b[1] - a[1])[0]; if (old) out.push(`${old[0].title}${old[1]} 天沒穿了`);
  return out.slice(0, 3);
}

/** 出門幾天要帶哪些衣服：上衣一天一件（最多 5 件輪流）、下身兩天換一件、外套看冷熱 */
export function packFor(clothes, { days, low, high, wet = false, occasions = ['休閒'], day }) {
  const own = clothes.filter((g) => !g.state || g.state === 'in'), need = needWarm({ low, high }), of = (t) => own.filter((g) => g.type === t), score = (g) => Math.max(...occasions.map((o) => fit(g, o))) + ((g.worn || 0) > 5 ? 0.2 : 0) - Math.max(0, warmOf(g) - need) * 0.5, out = [];
  const colors = (g) => { const [, c] = toLch(g.hex || '#cccccc'); return c < 0.05 ? 0.3 : 0; };                 // 素色好互搭，出門優先
  out.push(...top(of('bottom'), (g) => score(g) + colors(g) + (warmOf(g) === 0 ? (high >= 26 ? 0.4 : -3) : 0), Math.min(3, Math.ceil(days / 2))), ...top(of('top'), (g) => score(g) + colors(g), Math.min(5, Math.max(1, days))));
  if (need > 2) out.push(...top(of('outer'), (g) => score(g) - Math.abs(warmOf(g) - Math.max(1, need - 3)) * 0.5, need > 7 ? 2 : 1)); if (occasions.includes('正式')) out.push(...top(of('dress'), score, 1));
  out.push(...top(of('shoes'), (g) => score(g) + (g.cut === 'sneakers' ? 0.5 : 0) + (wet && g.cut === 'boots' ? 0.4 : 0), days > 3 ? 2 : 1), ...top(of('bag'), score, 1)); if (need >= 6.5) out.push(...of('acc').filter((g) => g.cut === 'scarf').slice(0, 1)); if (high >= 28) out.push(...of('acc').filter((g) => ['cap', 'glasses'].includes(g.cut)).slice(0, 2));
  return out.filter((g, i, l) => l.indexOf(g) === i);
}
export const idleDays = (g, day) => (g.lastWorn ? diffDays(g.lastWorn, day) : g.bought ? diffDays(g.bought, day) : g.createdAt ? diffDays(g.createdAt.slice(0, 10), day) : 0);
export const perWear = (g) => (g.price && g.worn ? g.price / g.worn : null);
