/* WARMTH DRINK LAB 調飲實驗室
   空杯 → 選料（快速 +50ml／精準 ±10ml）→ 沖泡茶葉 → 分層與混合 → 配料 → ICE STUDIO → 奶泡與拉花（含手繪）→ 裝飾 → 封裝 → 完成
   每一步都是事件（可復原、重做、重播）；配方書有資料夾與版本、可匯出匯入 JSON；16 維風味向量與雷達圖；角色委託用風味吻合度評分；
   「做好了」才建立一杯飲料實例（資產事件，不在復原紀錄裡，不會因為復原重做多出一杯）。所有原料與工具免費，全部是虛擬無酒精飲品。 */
import { T, makeStage, buildDish, disposeDeep } from './eats-3d.js';
import './eats-dishes.js';
import { TEX, LATTE } from './eats-tex.js';
import * as S from './eats-store.js';
import { eat as chew, sfx } from './eats-sfx.js';

export const DIMS = ['甜', '酸', '苦', '鹹', '鮮', '奶香', '茶香', '果香', '花香', '焙香', '可可', '清爽', '濃郁', '氣泡', '冰涼', 'Q彈'];
const D = Object.fromEntries(DIMS.map((d, i) => [d, i]));
const vec = (o) => { const v = new Array(16).fill(0); Object.entries(o).forEach(([k, x]) => { v[D[k]] = x; }); return v; };
export const LIQ = [
  ['black', '紅茶', '#9C4A1E', 'tea', { 苦: 2, 茶香: 7, 焙香: 2, 清爽: 2 }], ['green', '綠茶', '#C9D98A', 'tea', { 苦: 2, 茶香: 6, 清爽: 6, 花香: 2 }, 1],
  ['oolong', '烏龍茶', '#C98A3E', 'tea', { 茶香: 7, 焙香: 4, 花香: 3, 清爽: 3 }, 1], ['tgy', '鐵觀音', '#8A5A2A', 'tea', { 茶香: 7, 焙香: 6, 苦: 3, 濃郁: 2 }],
  ['jasmine', '茉莉綠茶', '#E2E6A8', 'tea', { 茶香: 5, 花香: 7, 清爽: 6 }, 1], ['matcha', '抹茶', '#7DA34A', 'tea', { 茶香: 8, 苦: 4, 鮮: 3, 清爽: 2 }],
  ['milk', '鮮奶', '#F6F0E6', 'milk', { 奶香: 8, 濃郁: 4, 甜: 2 }], ['oat', '燕麥奶', '#EADBC2', 'milk', { 奶香: 5, 焙香: 2, 濃郁: 3, 甜: 2 }],
  ['coco', '椰奶', '#FFF8EC', 'milk', { 奶香: 5, 果香: 2, 濃郁: 4, 甜: 3 }], ['yogurt', '優格', '#FFF4F4', 'milk', { 酸: 5, 奶香: 5, 清爽: 3 }],
  ['espresso', '濃縮咖啡', '#3A2214', 'coffee', { 苦: 8, 焙香: 8, 濃郁: 5 }], ['cocoa', '可可', '#5A3324', 'coffee', { 可可: 8, 甜: 4, 濃郁: 6, 苦: 2 }],
  ['straw', '草莓汁', '#E8455E', 'juice', { 果香: 8, 甜: 5, 酸: 4 }], ['mango', '芒果汁', '#FFB43A', 'juice', { 果香: 8, 甜: 6, 濃郁: 3 }],
  ['peach', '白桃汁', '#F7B38A', 'juice', { 果香: 7, 甜: 5, 花香: 2 }], ['lemon', '檸檬汁', '#F7E36A', 'juice', { 酸: 9, 果香: 4, 清爽: 7 }, 1],
  ['grapefruit', '葡萄柚汁', '#F28A7A', 'juice', { 酸: 6, 苦: 2, 果香: 6, 清爽: 5 }], ['banana', '香蕉牛奶', '#FFE9A0', 'milk', { 甜: 5, 奶香: 6, 果香: 4 }],
  ['butterfly', '蝶豆花茶', '#3E4FC9', 'tea', { 花香: 4, 清爽: 5, 茶香: 2 }, 1], ['soda', '氣泡水', '#EAF6FF', 'soda', { 氣泡: 9, 清爽: 7 }, 1],
  ['brown', '黑糖糖漿', '#5A2E14', 'syrup', { 甜: 9, 焙香: 3, 濃郁: 4 }], ['honey', '蜂蜜', '#E0A22E', 'syrup', { 甜: 8, 花香: 3, 濃郁: 2 }],
  ['rose', '玫瑰糖漿', '#E8A0B8', 'syrup', { 花香: 8, 甜: 6 }], ['taro', '芋泥', '#B79CD6', 'other', { 甜: 4, 濃郁: 7, 奶香: 2, 焙香: 1 }]
].map(([id, n, c, cat, f, clear]) => ({ id, n, c, cat, f: vec(f), clear: !!clear }));
const L = Object.fromEntries(LIQ.map((x) => [x.id, x]));
export const TOPS = [
  ['pearl', '珍珠', '#2A1712', '', 0.12, 2, { Q彈: 8, 甜: 2 }], ['boba', '波霸', '#2A1712', '', 0.17, 4, { Q彈: 9, 甜: 2 }], ['cocoj', '椰果', '#F6F2E0', 'cube', 0.11, 2, { Q彈: 5, 果香: 2, 清爽: 2 }],
  ['grass', '仙草凍', '#2A2420', 'cube', 0.13, 3, { Q彈: 4, 苦: 2, 清爽: 3 }], ['pud', '布丁', '#FFD86E', 'cube', 0.16, 5, { 甜: 4, 奶香: 4, 濃郁: 3 }], ['tarob', '芋圓', '#B79CD6', '', 0.14, 3, { Q彈: 7, 甜: 2 }],
  ['crystal', '寒天晶球', '#F4F0E8', 'crystal', 0.1, 1, { Q彈: 4, 清爽: 4 }], ['jstar', '星星果凍', '#FFE38A', 'star', 0.13, 3, { Q彈: 3, 甜: 3, 果香: 2 }], ['jheart', '愛心果凍', '#FF8AB4', 'heart', 0.13, 3, { Q彈: 3, 甜: 3, 果香: 2 }],
  ['bits', '草莓果粒', '#D8203A', 'cube', 0.12, 3, { 果香: 5, 酸: 2 }], ['sago', '西米露', '#FFFDF4', 'crystal', 0.06, 0.5, { Q彈: 3 }]
].map(([id, n, c, kind, r, disp, f]) => ({ id, n, c, kind, r, disp, f: vec(f) }));
const TP = Object.fromEntries(TOPS.map((x) => [x.id, x]));
export const ICE = [['cube', '方冰', 18], ['ball', '球冰', 22], ['heart', '愛心冰', 15], ['star', '星星冰', 15], ['gem', '寶石冰', 16], ['bear', '小熊冰', 18], ['petal', '花瓣冰', 18]];
export const CUPS = [['tall', '透明杯', 700], ['glass', '玻璃杯', 500], ['bear', '小熊杯', 550], ['heart', '愛心杯', 480], ['goblet', '高腳杯', 400], ['mug', '馬克杯', 350], ['teacup', '茶杯', 240], ['milkbox', '牛奶盒', 450], ['jar', '玻璃罐', 600], ['rose', '玫瑰杯', 300]];
const CAP = Object.fromEntries(CUPS.map((c) => [c[0], c[2]]));
const FOAMS = [['none', '不要'], ['milk', '奶泡'], ['cheese', '芝士奶蓋'], ['cloud', '雲朵奶霜'], ['cream', '鮮奶油']];
const FRUITS = [['', '不要'], ['lemon', '檸檬'], ['orange', '柳橙'], ['lime', '萊姆'], ['peach', '白桃'], ['strawberry', '草莓'], ['kiwi', '奇異果'], ['grapefruit', '葡萄柚']];
const LIDS = [['', '不封'], ['film', '封膜'], ['dome', '圓頂蓋'], ['flat', '平蓋'], ['bear', '奶油圓帽'], ['cap', '棒球帽']];
const LEAVES = [['black', '紅茶葉'], ['green', '綠茶葉'], ['oolong', '烏龍茶葉'], ['tgy', '鐵觀音'], ['jasmine', '茉莉花茶']];
const EVT = new Set(['cup', 'add', 'brew', 'ml', 'del', 'top', 'ice', 'icecol', 'foam', 'art', 'mix', 'sugar', 'fruit', 'lid', 'straw', 'film', 'name', 'temp']);

const R0 = () => ({ cup: 'tall', liq: [], tops: {}, ice: { shape: 'cube', n: 0, c: '#F0FAFF' }, foam: 'none', art: 'heart', mix: 0.15, sugar: 50, fruit: '', lid: '', straw: '#F2A6C2', film: '', name: '', hot: 0 });
// 事件 → 配方
export function reduce(evs) {
  const r = R0();
  evs.forEach((e) => {
    switch (e.type) {
      case 'cup': r.cup = CAP[e.v] ? e.v : 'tall'; break;
      case 'add': { const last = r.liq[r.liq.length - 1]; if (last && last.id === e.id && !e.brew) last.ml += e.ml; else r.liq.push({ id: e.id, ml: e.ml }); break; }
      case 'brew': r.liq.push({ id: 'brew', leaf: e.leaf, t: e.t, min: e.min, ml: e.ml }); break;
      case 'ml': if (r.liq[e.i]) r.liq[e.i].ml = Math.max(0, e.ml); r.liq = r.liq.filter((x) => x.ml > 0); break;
      case 'del': r.liq.splice(e.i, 1); break;
      case 'top': r.tops[e.id] = Math.max(0, Math.min(40, (r.tops[e.id] || 0) + e.d)); if (!r.tops[e.id]) delete r.tops[e.id]; break;
      case 'ice': r.ice.shape = e.shape || r.ice.shape; r.ice.n = Math.max(0, Math.min(8, e.n)); break;
      case 'icecol': r.ice.c = e.c; break;
      case 'foam': r.foam = e.v; break; case 'art': r.art = e.v; break;
      case 'mix': r.mix = Math.max(0, Math.min(1, e.v)); break; case 'sugar': r.sugar = Math.max(0, Math.min(100, e.v)); break;
      case 'fruit': r.fruit = e.v; break; case 'lid': r.lid = e.v; break; case 'straw': r.straw = e.v; break; case 'film': r.film = String(e.v || '').slice(0, 8); break;
      case 'name': r.name = String(e.v || '').slice(0, 16); break; case 'temp': r.hot = e.v ? 1 : 0; break;
    }
  });
  return r;
}
function brewLiq(x) {   // 茶葉 × 水溫 × 時間 → 茶色與苦澀
  const base = L[x.leaf] || L.black, k = Math.min(1.6, (x.min / 3) * (0.6 + (x.t - 75) / 50)), c = TEX && shade(base.c, Math.max(-0.45, Math.min(0.35, (1 - k) * 0.4)));
  const f = base.f.slice(); f[D['苦']] = Math.min(10, f[D['苦']] * k * 1.3); f[D['茶香']] = Math.min(10, f[D['茶香']] * (0.6 + k * 0.4));
  return { n: (LEAVES.find((l) => l[0] === x.leaf) || ['', '茶'])[1] + ' ' + x.t + '°C ' + x.min + '分', c, f, clear: base.clear || k < 0.8 };
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = (c) => Math.max(0, Math.min(255, Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join(''); }
const liqOf = (x) => (x.id === 'brew' ? brewLiq(x) : L[x.id]);
export function measure(r) {
  const liquid = r.liq.reduce((a, x) => a + x.ml, 0), disp = Object.entries(r.tops).reduce((a, [id, n]) => a + (TP[id] ? TP[id].disp * n : 0), 0) + r.ice.n * ((ICE.find((i) => i[0] === r.ice.shape) || [0, 0, 18])[2]) + (r.foam !== 'none' ? 40 : 0);
  const cap = CAP[r.cup] || 500; return { liquid, disp, total: liquid + disp, cap, over: liquid + disp > cap, level: Math.min(1, (liquid + disp * 0.6) / cap) };
}
export function flavor(r) {
  const v = new Array(16).fill(0), tot = r.liq.reduce((a, x) => a + x.ml, 0) || 1;
  r.liq.forEach((x) => { const q = liqOf(x); if (q) q.f.forEach((f, i) => { v[i] += f * x.ml / tot; }); });
  Object.entries(r.tops).forEach(([id, n]) => { const t = TP[id]; if (t) t.f.forEach((f, i) => { v[i] += f * Math.min(1, n / 20) * 0.6; }); });
  v[D['甜']] += (r.sugar / 100) * 4; v[D['冰涼']] += r.hot ? 0 : Math.min(9, 2 + r.ice.n * 1.2); if (r.hot) v[D['冰涼']] = 0;
  if (r.foam !== 'none') { v[D['奶香']] += 2; v[D['濃郁']] += 1.5; }
  return v.map((x) => +Math.min(10, x).toFixed(2));
}
export function modelOf(r) {
  const layers = r.liq.map((x) => { const q = liqOf(x); return { c: q ? q.c : '#ccc', h: x.ml }; }), m = measure(r);
  const balls = Object.entries(r.tops).map(([id, n]) => { const t = TP[id]; return { n, c: t.c, r: t.r, kind: t.kind || undefined }; });
  const anyClear = r.liq.length && r.liq.every((x) => { const q = liqOf(x); return q && q.clear; });
  const d = { layers: layers.length ? layers : [{ c: '#EAF6FF', h: 1 }], level: r.liq.length ? Math.max(0.04, m.level) : 0, mix: r.mix, balls, clearLiquid: anyClear ? 1 : 0, bubbles: r.liq.some((x) => x.id === 'soda') ? 1 : 0,
    ice: r.ice.n && !r.hot ? { n: r.ice.n, shape: r.ice.shape, c: r.ice.c, s: 0.34 } : null, fruit: r.fruit ? { kind: r.fruit, n: 3 } : null, lid: r.lid, straw: r.lid === 'flat' || r.cup === 'mug' || r.cup === 'teacup' ? '' : r.straw, strawStripe: r.cup === 'bear' ? 1 : 0,
    film: r.lid === 'film' ? { bg: '#FFFFFF', mark: r.film || 'LAB', ink: '#7C6CFF', size: 64 } : null };
  if (r.foam === 'milk') d.foam = { c: '#FFF4E4', h: 0.25, art: r.art === 'none' ? null : (r.art === 'draw' ? artTex : r.art), base: '#B7804E' };
  if (r.foam === 'cheese') d.foam = { c: '#FFF6E0', h: 0.5, dust: '#E8C98A' };
  if (r.foam === 'cloud') d.foam = { c: '#FFFFFF', h: 0.42 };
  if (r.foam === 'cream') d.cream = '#FFFBF4';
  return { c: 'cup', cp: { kind: r.cup }, cold: r.hot ? 0 : 1, hot: r.hot, L: [['drink', d]] };
}
let artTex = null;   // 手繪拉花（這次調飲用）

// ---------------------------------------------------------------- 配方書
const RK = 'warmth.eats.recipes';
export function book() { try { const b = JSON.parse(localStorage.getItem(RK) || 'null'); return Array.isArray(b) ? b : []; } catch (e) { return []; } }
function putBook(b) { try { localStorage.setItem(RK, JSON.stringify(b.slice(0, 60))); return true; } catch (e) { return false; } }
export function saveRecipe(id, name, folder, evs) {
  const b = book(); let x = b.find((q) => q.id === id);
  if (!x) { x = { id: id || 'R' + Date.now().toString(36).toUpperCase(), n: name || '未命名', folder: folder || '我的配方', vers: [] }; b.unshift(x); }
  x.n = name || x.n; x.folder = folder || x.folder; x.vers.push({ v: x.vers.length + 1, at: Date.now(), evs: clean(evs) }); x.vers = x.vers.slice(-10); x.at = Date.now();
  return putBook(b) ? x : null;
}
export function delRecipe(id) { putBook(book().filter((q) => q.id !== id)); }
export function clean(evs) {   // 匯入／存檔前把事件整理成合法的樣子
  return (Array.isArray(evs) ? evs : []).filter((e) => e && EVT.has(e.type)).slice(0, 300).map((e) => {
    const o = { type: e.type }; ['v', 'id', 'shape', 'c', 'leaf'].forEach((k) => { if (typeof e[k] === 'string') o[k] = e[k].slice(0, 40); });
    ['ml', 'i', 'd', 'n', 't', 'min'].forEach((k) => { if (typeof e[k] === 'number' && isFinite(e[k])) o[k] = Math.max(-1000, Math.min(2000, e[k])); });
    if (typeof e.v === 'number') o.v = Math.max(0, Math.min(100, e.v)); if (e.type === 'art' && e.v === 'draw') o.v = 'heart';
    return o;
  });
}
export function exportJSON(name, evs) { return JSON.stringify({ type: 'warmth-drink', v: 1, n: name || '我的調飲', evs: clean(evs) }); }
export function importJSON(txt) { const o = JSON.parse(txt); if (!o || o.type !== 'warmth-drink' || !Array.isArray(o.evs)) throw new Error('不是餘溫調飲配方'); return { n: String(o.n || '匯入的配方').slice(0, 16), evs: clean(o.evs) }; }

// ---------------------------------------------------------------- 角色委託
const TAGDIM = { 甜: ['甜'], 苦: ['苦'], 茶: ['茶香'], 抹茶: ['茶香', '鮮'], 咖啡: ['焙香', '苦'], 草莓: ['果香', '酸'], 奶: ['奶香'], 蛋糕: ['甜', '奶香'], 湯: ['鮮', '濃郁'], 麵: ['濃郁'], 熱: ['濃郁'], 辣: ['鹹'], 花: ['花香'], 水果: ['果香'], 清爽: ['清爽'], 冰: ['冰涼'], Q: ['Q彈'] };
export function request(c, like) {
  const v = new Array(16).fill(1), want = [];
  like.forEach((t) => (TAGDIM[t] || []).forEach((d) => { v[D[d]] += 5; if (!want.includes(d)) want.push(d); }));
  if (!want.length) { ['茶香', '清爽'].forEach((d) => { v[D[d]] += 5; want.push(d); }); }
  v[D['冰涼']] += like.includes('熱') ? -1 : 4;
  return { who: c.n, cid: c.id, v, txt: c.n + '想喝一杯「' + want.slice(0, 3).join('、') + '」' + (like.includes('熱') ? '，熱的就好' : '，冰冰的') + '。' };
}
export function match(a, b) { let d = 0, na = 0, nb = 0; for (let i = 0; i < 16; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? Math.round(100 * d / Math.sqrt(na * nb)) : 0; }
export function notes(v) { const top = v.map((x, i) => [x, DIMS[i]]).sort((a, b) => b[0] - a[0]).filter((x) => x[0] >= 2).slice(0, 4).map((x) => x[1]); return top.length ? '入口是' + top[0] + (top[1] ? '，接著是' + top[1] : '') + (top[2] ? '，最後留下' + top[2] : '') + '。' : '味道很淡，像一杯水。'; }
export function radarSVG(v, size = 150, target) {
  const c = size / 2, R = c - 18, pt = (i, val) => { const a = -Math.PI / 2 + i / 16 * Math.PI * 2, r = R * Math.min(10, val) / 10; return [c + Math.cos(a) * r, c + Math.sin(a) * r]; };
  const ring = (k) => DIMS.map((_, i) => pt(i, k).join(',')).join(' ');
  const poly = (vv) => vv.map((x, i) => pt(i, x).join(',')).join(' ');
  return '<svg class="radar" viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="風味雷達圖">' + [3.3, 6.6, 10].map((k) => '<polygon points="' + ring(k) + '" fill="none" stroke="currentColor" stroke-opacity=".14"/>').join('') +
    (target ? '<polygon points="' + poly(target.map((x) => Math.min(10, x))) + '" fill="none" stroke="#9B7BEA" stroke-dasharray="3 3" stroke-width="1.4"/>' : '') +
    '<polygon points="' + poly(v) + '" fill="rgba(224,74,63,.22)" stroke="#E04A3F" stroke-width="1.6"/>' + DIMS.map((d, i) => { const [x, y] = pt(i, 11.6); return '<text x="' + x.toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="middle" font-size="7.5" fill="currentColor" fill-opacity=".7">' + d + '</text>'; }).join('') + '</svg>';
}

// ---------------------------------------------------------------- 介面
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STEPS = [['cup', '杯子'], ['liq', '液體'], ['top', '配料'], ['ice', '冰塊'], ['foam', '奶泡'], ['deco', '裝飾'], ['seal', '封裝'], ['done', '完成']];
export function mountLab(host, ui) {
  let evs = [], cur = 0, step = 'cup', mode = 'quick', asmr = false, rid = '', req = null, replayT = 0, stage = null, raf = 0, alive = true, rot = 0.5, drag = null, buildT = 0;
  const rec = () => reduce(evs.slice(0, cur));
  function push(e, snd) { evs = evs.slice(0, cur); evs.push(e); cur = evs.length; if (snd) snd(); draw(); }
  function undo() { if (cur > 0) { cur--; sfx.tap(); draw(); } }
  function redo() { if (cur < evs.length) { cur++; sfx.tap(); draw(); } }
  host.innerHTML = '<div class="lab' + (asmr ? ' asmr' : '') + '"><div class="lab-stage"><canvas class="lab-cv"></canvas><div class="lab-gauge"></div><div class="lab-radar"></div><button class="lab-asmr" data-l="asmr" aria-pressed="false">專心模式</button></div><div class="lab-bar"><div class="seg lab-mode"></div><span class="grow"></span><button class="ic" data-l="undo" aria-label="復原">↶</button><button class="ic" data-l="redo" aria-label="重做">↷</button><button class="ic" data-l="replay" aria-label="重播配方">▶</button><button class="ic" data-l="photo" aria-label="拍照">◉</button></div><nav class="lab-steps"></nav><section class="lab-panel"></section></div>';
  const $ = (s) => host.querySelector(s), cv = $('.lab-cv');
  stage = makeStage(cv, { keep: true, shadow: 1024, shadowOp: 0.2 });
  let model = null;
  function rebuild() { clearTimeout(buildT); buildT = setTimeout(() => { if (!alive) return; stage.clear(); const g = buildDish({ id: 'lab', m: modelOf(rec()) }); stage.root.add(g); stage.orbit.phi = 1.18; stage.frame(g, 1.15); model = g; }, 30); }
  function resize() { const r = $('.lab-stage').getBoundingClientRect(); stage.resize(Math.max(1, r.width), Math.max(1, r.height)); cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'; }
  const ro = new ResizeObserver(resize); ro.observe($('.lab-stage')); resize();
  const loop = () => { if (!alive) return; raf = requestAnimationFrame(loop); if (!drag) rot += 0.0016; stage.orbit.theta = rot; stage.render(); }; raf = requestAnimationFrame(loop);
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, r: rot }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (drag) rot = drag.r - (e.clientX - drag.x) * 0.01; });
  cv.addEventListener('pointerup', (e) => { if (drag && Math.abs(e.clientX - drag.x) < 6 && asmr) { quickPour(); } drag = null; });
  function quickPour() { const r = rec(), last = r.liq[r.liq.length - 1]; push({ type: 'add', id: last ? last.id : 'milk', ml: 50 }, sfx.pour); }
  function chips(list, cur2, act, extra = '') { return '<div class="chips">' + list.map((x) => '<button class="chip" data-l="' + act + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (x[0] === cur2) + '"' + extra + '>' + esc(x[1]) + '</button>').join('') + '</div>'; }
  function panel(r) {
    const m = measure(r);
    if (step === 'cup') return '<p class="hint">先挑一個空杯。容量決定能裝多少，冰塊與配料會占掉體積。</p><div class="cups">' + CUPS.map((c) => '<button class="cupb" data-l="cup" data-v="' + c[0] + '" aria-pressed="' + (r.cup === c[0]) + '"><b>' + c[1] + '</b><small>' + c[2] + ' ml</small></button>').join('') + '</div>' + '<div class="row"><span>溫度</span>' + chips([['0', '冰的'], ['1', '熱的']], String(r.hot), 'temp') + '</div>';
    if (step === 'liq') return '<div class="layers">' + (r.liq.length ? r.liq.map((x, i) => { const q = liqOf(x); return '<div class="lay"><i style="background:' + q.c + '"></i><span>' + esc(q.n) + '</span>' + (mode === 'precise' ? '<button class="ic" data-l="ml" data-i="' + i + '" data-d="-10" aria-label="少 10ml">−</button><b>' + x.ml + ' ml</b><button class="ic" data-l="ml" data-i="' + i + '" data-d="10" aria-label="多 10ml">＋</button>' : '<b>' + x.ml + ' ml</b>') + '<button class="ic" data-l="del" data-i="' + i + '" aria-label="倒掉這層">✕</button></div>'; }).join('') : '<p class="hint">杯子是空的。點下面的原料倒進去：先倒的在底層，' + (mode === 'precise' ? '每次 10 ml，可以逐層微調' : '每點一下倒 50 ml') + '。</p>') + '</div>' +
      ['tea', 'milk', 'coffee', 'juice', 'soda', 'syrup', 'other'].map((cat) => '<div class="ings">' + LIQ.filter((x) => x.cat === cat).map((x) => '<button class="ing" data-l="add" data-v="' + x.id + '"><i style="background:' + x.c + '"></i>' + x.n + '</button>').join('') + '</div>').join('') +
      '<details class="brew"><summary>用茶葉沖一壺</summary><div class="row"><span>茶葉</span>' + chips(LEAVES, ui.brew.leaf, 'leaf') + '</div><div class="row"><span>水溫 ' + ui.brew.t + '°C</span><input type="range" min="75" max="100" step="5" value="' + ui.brew.t + '" data-r="t" aria-label="水溫"></div><div class="row"><span>時間 ' + ui.brew.min + ' 分</span><input type="range" min="1" max="6" step="1" value="' + ui.brew.min + '" data-r="min" aria-label="浸泡時間"></div><button class="btn" data-l="brew">倒入 ' + (mode === 'precise' ? 100 : 150) + ' ml 現泡茶</button></details>' +
      '<div class="row"><span>混合 ' + Math.round(r.mix * 100) + '%</span><input type="range" min="0" max="100" value="' + Math.round(r.mix * 100) + '" data-r="mix" aria-label="混合程度"><button class="btn sm" data-l="shake">搖一搖</button></div><div class="row"><span>甜度 ' + r.sugar + '%</span><input type="range" min="0" max="100" step="10" value="' + r.sugar + '" data-r="sugar" aria-label="甜度"></div>';
    if (step === 'top') return '<p class="hint">配料會沉在杯底，每一顆都占一點體積。</p><div class="tops">' + TOPS.map((t) => '<div class="tp"><i style="background:' + t.c + '"></i><span>' + t.n + '</span><button class="ic" data-l="top" data-v="' + t.id + '" data-d="-4" aria-label="少一點' + t.n + '">−</button><b>' + (r.tops[t.id] || 0) + '</b><button class="ic" data-l="top" data-v="' + t.id + '" data-d="4" aria-label="多一點' + t.n + '">＋</button></div>').join('') + '</div>';
    if (step === 'ice') return '<p class="hint">ICE STUDIO：挑形狀和顏色，一顆約占 15–22 ml。熱飲不放冰。</p>' + chips(ICE.map((i) => [i[0], i[1]]), r.ice.shape, 'iceshape') + '<div class="row"><span>' + r.ice.n + ' 顆</span><input type="range" min="0" max="8" value="' + r.ice.n + '" data-r="icen" aria-label="冰塊數量"' + (r.hot ? ' disabled' : '') + '></div><div class="row"><span>冰的顏色</span>' + chips([['#F0FAFF', '透明'], ['#FFE3EC', '粉紅'], ['#E8F0FF', '淡藍'], ['#FFF4D0', '淡黃'], ['#E6FFF2', '薄荷']], r.ice.c, 'icecol') + '</div>';
    if (step === 'foam') return chips(FOAMS, r.foam, 'foam') + (r.foam === 'milk' ? '<p class="hint">拉花圖樣，或選「手繪」自己畫。</p>' + chips(Object.keys(LATTE).map((k) => [k, { heart: '愛心', tulip: '鬱金香', leaf: '葉子', swan: '天鵝', bear: '小熊', bunny: '兔子', cat: '貓咪', rose: '玫瑰', sakura: '櫻花', snow: '雪花', rosetta: '千層葉', none: '不拉花' }[k] || k]).concat([['draw', '手繪']]), r.art, 'art') + (r.art === 'draw' ? '<div class="drawpad"><canvas class="pad" width="256" height="256" aria-label="手繪拉花畫布"></canvas><div class="row"><button class="btn sm" data-l="padclear">清掉重畫</button><button class="btn sm" data-l="padok">用這個圖</button></div></div>' : '') : '');
    if (step === 'deco') return '<div class="row"><span>杯壁水果片</span>' + chips(FRUITS, r.fruit, 'fruit') + '</div><div class="row"><span>吸管</span>' + chips([['#F2A6C2', '粉'], ['#9FD3FF', '藍'], ['#FFE38A', '黃'], ['#1C1C24', '黑'], ['#FFFFFF', '白']], r.straw, 'straw') + '</div>';
    if (step === 'seal') return '<div class="row"><span>杯蓋</span>' + chips(LIDS.filter((l) => r.cup === 'bear' || (l[0] !== 'bear' && l[0] !== 'cap')), r.lid, 'lid') + '</div>' + (r.lid === 'film' ? '<div class="row"><span>封膜文字</span><input class="in" maxlength="8" value="' + esc(r.film) + '" data-t="film" placeholder="例如：LAB"></div>' : '');
    // 完成
    const v = flavor(r), sc = req ? match(v, req.v) : null;
    return '<div class="row"><span>名字</span><input class="in" maxlength="16" value="' + esc(r.name) + '" data-t="name" placeholder="幫這杯取名"></div>' +
      '<p class="taste">' + esc(notes(v)) + '</p>' + (req ? '<p class="req">委託：' + esc(req.txt) + '<br><b>吻合度 ' + sc + '%</b></p>' : '') +
      (m.over ? '<p class="warn">杯子滿出來了：總共 ' + Math.round(m.total) + ' ml，容量 ' + m.cap + ' ml。先倒掉一些或少放冰。</p>' : '') +
      '<div class="acts"><button class="btn primary" data-l="make"' + (m.over || !r.liq.length ? ' disabled' : '') + '>做好了，放到餐桌</button><button class="btn" data-l="save">存進配方書</button><button class="btn" data-l="book">配方書</button><button class="btn" data-l="export">匯出</button><button class="btn" data-l="import">匯入</button><button class="btn" data-l="order">接角色委託</button></div>' +
      '<p class="fine">所有原料和工具都免費；全部是虛擬無酒精飲品。做好的那一杯才會進到餐桌，復原、重做不會多出一杯。</p>';
  }
  function draw() {
    const r = rec(), m = measure(r), v = flavor(r);
    $('.lab').classList.toggle('asmr', asmr); $('.lab-asmr').setAttribute('aria-pressed', String(asmr));
    $('.lab-mode').innerHTML = [['quick', '快速'], ['precise', '精準'], ['free', '自由']].map((x) => '<button data-l="mode" data-v="' + x[0] + '" aria-pressed="' + (mode === x[0]) + '">' + x[1] + '</button>').join('');
    $('.lab-gauge').innerHTML = '<div class="gbar' + (m.over ? ' over' : '') + '"><i style="height:' + Math.min(100, m.total / m.cap * 100).toFixed(1) + '%"></i></div><b>' + Math.round(m.total) + '</b><small>/ ' + m.cap + ' ml</small>' + (m.disp ? '<small>配料冰塊 ' + Math.round(m.disp) + ' ml</small>' : '');
    $('.lab-radar').innerHTML = radarSVG(v, 132, req && req.v);
    $('.lab-steps').innerHTML = STEPS.map((s) => '<button data-l="step" data-v="' + s[0] + '" aria-current="' + (s[0] === step ? 'step' : 'false') + '">' + s[1] + '</button>').join('');
    $('.lab-panel').innerHTML = panel(r);
    host.querySelector('[data-l="undo"]').disabled = cur === 0; host.querySelector('[data-l="redo"]').disabled = cur >= evs.length;
    if (step === 'foam' && r.art === 'draw') pad();
    rebuild();
  }
  function pad() {
    const c = host.querySelector('.pad'); if (!c) return; const g = c.getContext('2d'); g.fillStyle = '#B7804E'; g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill(); let d = false;
    const p = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 256, (e.clientY - r.top) / r.height * 256]; };
    c.addEventListener('pointerdown', (e) => { d = true; c.setPointerCapture(e.pointerId); const [x, y] = p(e); g.beginPath(); g.moveTo(x, y); });
    c.addEventListener('pointermove', (e) => { if (!d) return; const [x, y] = p(e); g.strokeStyle = '#FFF4E4'; g.lineWidth = 12; g.lineCap = 'round'; g.lineTo(x, y); g.stroke(); });
    c.addEventListener('pointerup', () => { d = false; });
  }
  host.addEventListener('input', (e) => {
    const t = e.target, k = t.getAttribute('data-r'); if (k) { const v = +t.value;
      if (k === 't' || k === 'min') { ui.brew[k] = v; t.previousElementSibling.textContent = k === 't' ? '水溫 ' + v + '°C' : '時間 ' + v + ' 分'; return; }
      clearTimeout(t._t); t._t = setTimeout(() => { if (k === 'mix') push({ type: 'mix', v: v / 100 }); if (k === 'sugar') push({ type: 'sugar', v }); if (k === 'icen') push({ type: 'ice', n: v }, sfx.ice); }, 160); }
    const tk = t.getAttribute('data-t'); if (tk) { clearTimeout(t._t); t._t = setTimeout(() => { evs = evs.slice(0, cur); evs.push({ type: tk, v: t.value }); cur = evs.length; }, 300); }
  });
  host.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-l]'); if (!b || b.disabled) return; const a = b.getAttribute('data-l'), v = b.getAttribute('data-v'), r = rec();
    if (a === 'step') { step = v; sfx.tap(); draw(); }
    else if (a === 'mode') { mode = v; draw(); }
    else if (a === 'asmr') { asmr = !asmr; if (asmr) ui.toast('專心模式：點杯子就倒 50 ml，再點一次右上角回來'); draw(); }
    else if (a === 'undo') undo(); else if (a === 'redo') redo();
    else if (a === 'cup') push({ type: 'cup', v }, sfx.clink);
    else if (a === 'temp') push({ type: 'temp', v: v === '1' ? 1 : 0 }, sfx.tap);
    else if (a === 'add') push({ type: 'add', id: v, ml: mode === 'precise' ? 10 : 50 }, sfx.pour);
    else if (a === 'ml') { const i = +b.getAttribute('data-i'), d = +b.getAttribute('data-d'); push({ type: 'ml', i, ml: (r.liq[i] ? r.liq[i].ml : 0) + d }, sfx.tap); }
    else if (a === 'del') push({ type: 'del', i: +b.getAttribute('data-i') }, sfx.stir);
    else if (a === 'leaf') { ui.brew.leaf = v; draw(); }
    else if (a === 'brew') push({ type: 'brew', leaf: ui.brew.leaf, t: ui.brew.t, min: ui.brew.min, ml: mode === 'precise' ? 100 : 150 }, sfx.pour);
    else if (a === 'shake') push({ type: 'mix', v: Math.min(1, r.mix + 0.3) }, () => { sfx.stir(); if (r.ice.n) sfx.ice(); });
    else if (a === 'top') push({ type: 'top', id: v, d: +b.getAttribute('data-d') }, () => chew('chewy'));
    else if (a === 'iceshape') push({ type: 'ice', shape: v, n: Math.max(1, r.ice.n) }, sfx.ice);
    else if (a === 'icecol') push({ type: 'icecol', c: v }, sfx.ice);
    else if (a === 'foam') push({ type: 'foam', v }, sfx.pour);
    else if (a === 'art') push({ type: 'art', v }, sfx.tap);
    else if (a === 'padclear') draw();
    else if (a === 'padok') { const c = host.querySelector('.pad'); artTex = new T.CanvasTexture(c); artTex.colorSpace = T.SRGBColorSpace; artTex.needsUpdate = true; ui.toast('手繪拉花已經放到奶泡上'); rebuild(); }
    else if (a === 'fruit') push({ type: 'fruit', v }, sfx.tap);
    else if (a === 'straw') push({ type: 'straw', v }, sfx.tap);
    else if (a === 'lid') push({ type: 'lid', v }, v === 'film' ? sfx.pierce : sfx.pop);
    else if (a === 'photo') { stage.render(); cv.toBlob((bl) => { if (!bl) return; sfx.shutter(); const u = URL.createObjectURL(bl), aa = document.createElement('a'); aa.href = u; aa.download = (r.name || 'warmth-drink') + '.png'; aa.click(); setTimeout(() => URL.revokeObjectURL(u), 3000); }, 'image/png'); }
    else if (a === 'replay') replay();
    else if (a === 'save') { const x = saveRecipe(rid, r.name || '未命名調飲', req ? '角色委託' : '我的配方', evs.slice(0, cur)); if (x) { rid = x.id; ui.toast('已存成「' + x.n + '」第 ' + x.vers.length + ' 版'); } else ui.toast('存不進去：儲存空間已滿'); }
    else if (a === 'book') openBook();
    else if (a === 'export') { const j = exportJSON(r.name, evs.slice(0, cur)); try { await navigator.clipboard.writeText(j); ui.toast('配方 JSON 已複製'); } catch (er) { ui.sheet('匯出配方', '<textarea class="in json" readonly>' + esc(j) + '</textarea><p class="fine">長按全選後複製。</p>'); } }
    else if (a === 'import') ui.sheet('匯入配方', '<textarea class="in json" placeholder="貼上配方 JSON"></textarea><button class="btn primary" data-l2="doimport">匯入</button>', (sh) => sh.querySelector('[data-l2="doimport"]').addEventListener('click', () => { try { const o = importJSON(sh.querySelector('textarea').value); evs = o.evs.concat([{ type: 'name', v: o.n }]); cur = evs.length; rid = ''; ui.close(); step = 'done'; draw(); ui.toast('已匯入「' + o.n + '」'); } catch (er) { ui.toast('匯入失敗：' + er.message); } }));
    else if (a === 'order') { const cs = await S.chars(); ui.sheet('接一份角色委託', '<p class="fine">委託只看口味吻合度，和好感度、花費都沒有關係。</p><div class="chips">' + cs.map((c) => '<button class="chip" data-c="' + esc(c.id) + '">' + esc(c.n) + '</button>').join('') + '</div>', (sh) => sh.addEventListener('click', (ev) => { const cb2 = ev.target.closest('[data-c]'); if (!cb2) return; const c = cs.find((q) => q.id === cb2.getAttribute('data-c')); req = request(c, S.prefs(c).like); req.c = c; ui.close(); ui.toast(req.txt); step = 'liq'; draw(); })); }
    else if (a === 'make') make(r);
  });
  function replay() { clearTimeout(replayT); const all = evs.slice(0, cur); if (!all.length) return; let i = 0; cur = 0; draw(); const tick = () => { if (!alive) return; cur = ++i; draw(); if (i < all.length) replayT = setTimeout(tick, 520); }; replayT = setTimeout(tick, 400); }
  function openBook() {
    const b = book(), folders = [...new Set(b.map((x) => x.folder))];
    ui.sheet('配方書', b.length ? folders.map((f) => '<h4>' + esc(f) + '</h4>' + b.filter((x) => x.folder === f).map((x) => '<div class="bk"><span><b>' + esc(x.n) + '</b><small>' + x.vers.length + ' 個版本 · ' + new Date(x.at).toLocaleDateString('zh-TW') + '</small></span><button class="btn sm" data-b="load" data-id="' + x.id + '">打開</button><button class="btn sm" data-b="del" data-id="' + x.id + '" aria-label="刪除' + esc(x.n) + '">刪除</button></div>').join('')).join('') : '<p class="hint">還沒有存過配方。調好之後在「完成」按「存進配方書」。</p>', (sh) => sh.addEventListener('click', (ev) => {
      const q = ev.target.closest('[data-b]'); if (!q) return; const id = q.getAttribute('data-id');
      if (q.getAttribute('data-b') === 'del') { delRecipe(id); ui.close(); openBook(); return; }
      const x = book().find((y) => y.id === id); if (!x) return; const last = x.vers[x.vers.length - 1]; evs = clean(last.evs); cur = evs.length; rid = x.id; ui.close(); step = 'done'; draw(); ui.toast('打開「' + x.n + '」第 ' + last.v + ' 版');
    }));
  }
  function make(r) {
    const v = flavor(r), m = modelOf(r), name = r.name || '我的調飲';
    if (m.L[0][1].foam && m.L[0][1].foam.art && m.L[0][1].foam.art.isTexture) m.L[0][1].foam.art = 'heart';   // 手繪圖樣不跟著存檔
    const x = S.newInst('lab:' + (rid || 'x') + ':' + Date.now().toString(36), null, '', Date.now(), ''); x.custom = { n: name, m, tg: [], d: notes(v), vec: v }; x.unboxed = 1; x.temp = r.hot ? 70 : 5; x.src = 'lab';
    S.addInst(x); sfx.coin();
    const ev = { type: 'tasting', v: 1, drink: name, recipe: rid || null, vector: Object.fromEntries(DIMS.map((d, i) => [d, v[i]])), notes: notes(v), score: req ? match(v, req.v) : null, to: req ? req.who : null, at: new Date().toISOString() };
    ui.made(x, ev, req);
    req = null;
  }
  draw();
  return { dispose() { alive = false; clearTimeout(replayT); cancelAnimationFrame(raf); ro.disconnect(); stage.dispose(); } };
}
