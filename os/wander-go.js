/* 餘溫・平行漫遊 WANDER — 出發（ES module，用 WARMTH 3D ENGINE：os/w3d.js）
   新的旅行開始之前的一段：整理行李 → 貼名牌貼紙掛吊飾 → 登機 → 飛行 → 抵達 → 旅館開箱。全部是真的 3D 場景，用手指拖。
   window.WanderGo.run(容器, { city（城市設定）, season, chars:[{ id, name, avatar }], from（從哪座城市出發的名字，可無） })
     → Promise<trip>：{ lead, pack:{ [角色 id]:{ items:[名稱…], forgot:名稱|null, umbrella:bool, style } }, meal:{ [id]:餐名 }, transport:'metro'|'taxi'|'bus', cash:數字, look:{ color, stickers, charm } }
     旅程把這包東西交給模擬（WanderSim.create 的 opts.trip）：誰帶了什麼、忘了什麼、飛機餐選了什麼、怎麼進市區、換了多少現金，之後的事件跟著它走
     （忘了帶充電線的人，到了旅館會發現，隔天自己去便利商店買）。
   玩家動手整理的是第一位旅人的行李；同行的人照自己的習慣收（每個人的習慣由 id 決定，固定不變）。每一段右上角都能跳過，跳過的部分照習慣自動完成。
   上一次的行李外觀（顏色、貼紙、吊飾）存在 localStorage 'warmth.wander.case'，下一趟沿用。 */
import W3D from './w3d.js';
const T = W3D.T, PI = Math.PI;
const $ = (s, r) => (r || document).querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SEASON = { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' };

/* ── 行李裡可以帶的東西。w＝長邊、d＝短邊、h＝厚（公尺）；fw／fd／fh＝摺起來之後；kg＝重量；t＝什麼天氣需要（any＝一定要帶）；need＝忘了帶的話，到當地要去買的東西 ── */
const ITEMS = [
  { id: 'tee1', n: '短袖上衣', tab: 'top', zone: 'main', kind: 'shirt', c: '#e9e3d6', w: .30, d: .34, h: .02, fw: .20, fd: .24, fh: .045, kg: .2, t: 'hot' },
  { id: 'tee2', n: '條紋短袖', tab: 'top', zone: 'main', kind: 'shirt', c: '#9db6c8', stripe: '#f1eee6', w: .30, d: .34, h: .02, fw: .20, fd: .24, fh: .045, kg: .2, t: 'hot' },
  { id: 'shirt', n: '長袖襯衫', tab: 'top', zone: 'main', kind: 'shirt', long: 1, c: '#c8d2dc', w: .30, d: .36, h: .02, fw: .20, fd: .25, fh: .05, kg: .3, t: 'mild' },
  { id: 'sweater', n: '毛衣', tab: 'top', zone: 'main', kind: 'shirt', long: 1, c: '#b88e69', w: .32, d: .36, h: .035, fw: .22, fd: .26, fh: .08, kg: .6, t: 'cold' },
  { id: 'pants', n: '長褲', tab: 'bottom', zone: 'main', kind: 'pants', c: '#55607a', w: .50, d: .22, h: .02, fw: .26, fd: .20, fh: .05, kg: .5, t: 'any' },
  { id: 'shorts', n: '短褲', tab: 'bottom', zone: 'main', kind: 'pants', short: 1, c: '#c3b591', w: .26, d: .24, h: .02, fw: .20, fd: .14, fh: .04, kg: .25, t: 'hot' },
  { id: 'socks', n: '襪子', tab: 'bottom', zone: 'main', kind: 'bundle', c: '#d9d3c5', w: .12, d: .10, h: .05, kg: .15, t: 'any', need: '襪子' },
  { id: 'under', n: '貼身衣物', tab: 'bottom', zone: 'main', kind: 'bundle', c: '#e7d6d1', w: .16, d: .12, h: .05, kg: .2, t: 'any' },
  { id: 'down', n: '羽絨外套', tab: 'outer', zone: 'main', kind: 'coat', puff: 1, c: '#5c7085', w: .36, d: .42, h: .07, fw: .26, fd: .30, fh: .13, kg: .9, t: 'cold' },
  { id: 'jacket', n: '薄外套', tab: 'outer', zone: 'main', kind: 'coat', c: '#8b9b7c', w: .34, d: .40, h: .03, fw: .24, fd: .28, fh: .07, kg: .5, t: 'mild' },
  { id: 'scarf', n: '圍巾', tab: 'outer', zone: 'main', kind: 'roll', c: '#a9514b', w: .20, d: .12, h: .10, kg: .2, t: 'cold' },
  { id: 'hat', n: '遮陽帽', tab: 'outer', zone: 'main', kind: 'hat', c: '#e3d0a7', w: .26, d: .26, h: .09, kg: .1, t: 'hot' },
  { id: 'sneak', n: '運動鞋', tab: 'shoes', zone: 'shoes', kind: 'shoes', c: '#efefeb', w: .30, d: .22, h: .11, kg: .7, t: 'any' },
  { id: 'slip', n: '拖鞋', tab: 'shoes', zone: 'shoes', kind: 'shoes', flat: 1, c: '#6e8e9e', w: .27, d: .20, h: .05, kg: .25 },
  { id: 'wash', n: '盥洗包', tab: 'wash', zone: 'wash', kind: 'pouch', c: '#7ea299', w: .20, d: .10, h: .09, kg: .4, t: 'any' },
  { id: 'brush', n: '牙刷牙膏', tab: 'wash', zone: 'wash', kind: 'brush', c: '#f2f0e9', w: .20, d: .05, h: .05, kg: .1, t: 'any', need: '牙刷' },
  { id: 'sun', n: '防曬乳', tab: 'wash', zone: 'wash', kind: 'tube', c: '#f3d489', w: .14, d: .05, h: .05, kg: .15, t: 'hot', need: '防曬乳' },
  { id: 'cam', n: '相機', tab: 'tech', zone: 'tech', kind: 'cam', c: '#2f3338', w: .13, d: .08, h: .09, kg: .5 },
  { id: 'chg', n: '充電器', tab: 'tech', zone: 'tech', kind: 'chg', c: '#f3f3f1', w: .06, d: .06, h: .04, kg: .1, t: 'any' },
  { id: 'cable', n: '充電線', tab: 'tech', zone: 'tech', kind: 'cable', c: '#e6e6e2', w: .09, d: .09, h: .02, kg: .05, t: 'any', need: '充電線' },
  { id: 'bank', n: '行動電源', tab: 'tech', zone: 'tech', kind: 'bank', c: '#3e4b5d', w: .14, d: .08, h: .02, kg: .25 },
  { id: 'umb', n: '摺疊傘', tab: 'misc', zone: 'main', kind: 'umb', c: '#3f5873', w: .26, d: .07, h: .06, kg: .3, t: 'rain', need: '雨傘' },
  { id: 'book', n: '沒看完的小說', tab: 'misc', zone: 'main', kind: 'book', c: '#7b505b', w: .20, d: .14, h: .03, kg: .3 },
  { id: 'warm', n: '暖暖包', tab: 'misc', zone: 'main', kind: 'pack', c: '#e8a04f', w: .16, d: .12, h: .02, kg: .1, t: 'cold' }
];
const TABS = [['top', '上衣'], ['bottom', '下身'], ['outer', '外套配件'], ['shoes', '鞋'], ['wash', '盥洗'], ['tech', '電子'], ['misc', '其他']];
const ZONE_NAME = { main: '衣物那一半', shoes: '鞋袋', wash: '盥洗袋', tech: '電子用品袋' };
const CASE_COLORS = ['#c9a37a', '#7d98a8', '#a3b08c', '#c98f86', '#5b6676', '#e3d6bd'];
const STICKERS = ['star', 'plane', 'hill', 'wave', 'sun', 'heart', 'paw', 'boat'];
const CHARMS = [['none', '不掛'], ['bell', '小鈴鐺'], ['pom', '毛球'], ['wood', '小木牌']];
const STYLES = [   // 同行的人怎麼收行李：說明、忘東西的機率、會不會帶傘、會多帶什麼
  { k: 'list', say: '前一晚就列好清單，一樣一樣打勾', forget: .05, umb: .9, extra: ['行動電源', '暖暖包'] },
  { k: 'neat', say: '每件都摺得方方正正，疊成一落', forget: .16, umb: .7, extra: ['沒看完的小說'] },
  { k: 'roll', say: '衣服全部捲成一卷一卷的塞進去', forget: .28, umb: .5, extra: ['相機'] },
  { k: 'toss', say: '想到什麼丟什麼，最後坐在行李箱上才拉得起拉鍊', forget: .5, umb: .3, extra: ['拖鞋', '遮陽帽'] }
];
const MEALS = ['雞肉飯', '牛肉麵', '素食餐', '海鮮義大利麵'];
const WAYS = [   // 進市區的方式：時間（分鐘）、費用
  { k: 'metro', n: '地鐵', min: 55, fare: 30, say: '便宜，要轉一次車' },
  { k: 'bus', n: '機場巴士', min: 70, fare: 45, say: '有位子坐，一路看風景' },
  { k: 'taxi', n: '計程車', min: 40, fare: 180, say: '最快，直接到旅館門口' }
];

function climate(o) {
  const cl = (o.city && o.city.climate) || {}, tp = (cl.temp || {})[o.season] || [14, 24], avg = (tp[0] + tp[1]) / 2, wx = (cl.wx || {})[o.season] || [];
  let wet = 0, all = 0; wx.forEach((q) => { all += q[1]; if (/drizzle|rain|storm|snow/.test(q[0])) wet += q[1]; });
  return { lo: tp[0], hi: tp[1], cls: avg < 10 ? 'cold' : avg > 22 ? 'hot' : 'mild', rain: all ? wet / all > 0.11 : false };
}
function wanted(it, C) { return it.t === 'any' || it.t === C.cls || (it.t === 'mild' && C.cls === 'cold') || (it.t === 'rain' && C.rain); }
function habit(id) { return STYLES[hash('pack' + id) % STYLES.length]; }
/* 照習慣自己收：回傳 { items, forgot, umbrella, style } */
function autoPack(ch, C, seedStr) {
  const S = habit(ch.id), r = rng(hash(seedStr + ch.id)), items = [], miss = [];
  ITEMS.forEach((it) => { if (!wanted(it, C)) return; if (it.need && it.id !== 'umb' && r() < S.forget * 0.5) { miss.push(it.need); return; } if (it.id === 'umb') return; items.push(it.n); });
  const umb = r() < S.umb * (C.rain ? 1 : 0.6); if (umb) items.push('摺疊傘');
  S.extra.forEach((n) => { if (items.indexOf(n) < 0) items.push(n); });
  return { items, forgot: miss.length ? miss[Math.floor(r() * miss.length)] : null, umbrella: umb, style: S.k };
}

/* ── 小零件 ── */
const mesh = (g, m, p, r) => { const o = new T.Mesh(g, m); if (p) o.position.set(p[0], p[1], p[2]); if (r) o.rotation.set(r[0], r[1], r[2]); o.castShadow = o.receiveShadow = true; return o; };
const rb = (w, h, d, r) => W3D.geo.roundedBox(w, h, d, Math.max(0.001, Math.min(r == null ? 0.008 : r, w / 2 - 0.0005, h / 2 - 0.0005, d / 2 - 0.0005)), 3);
const cyl = (r0, r1, h, n) => new T.CylinderGeometry(r0, r1, h, n || 18);
const cloth = (c) => W3D.mat.felt({ color: c, repeat: 2 });
const plas = (c, o) => W3D.mat.plastic(Object.assign({ color: c }, o || {}));
const shade = (hex, k) => '#' + new T.Color(hex).multiplyScalar(k).getHexString();
function label(str, size, o) { return W3D.geo.text(str, Object.assign({ size: size, color: '#3b3a37', weight: 600 }, o || {})); }

/* 一樣東西的模型：回傳 { open, fold }（fold 只有衣服有）。原點在底面中心，長邊沿 x */
function itemMesh(it) {
  const g = new T.Group(), f = it.fw ? new T.Group() : null, m = cloth(it.c), dk = cloth(shade(it.c, 0.86));
  const add = (grp, geo, mat, p, r) => grp.add(mesh(geo, mat, p, r));
  if (it.kind === 'shirt' || it.kind === 'coat') {   // 攤開：身體＋兩隻袖子＋領口；外套多一條拉鍊
    const bw = it.w * 0.62, sl = it.long || it.kind === 'coat' ? it.d * 0.72 : it.d * 0.34, sw = it.w * 0.21;
    add(g, rb(bw, it.h, it.d, it.h * 0.45), m, [0, it.h / 2, 0]);
    [-1, 1].forEach((s) => add(g, rb(sw, it.h * 0.9, sl, it.h * 0.4), m, [s * (bw / 2 + sw * 0.42), it.h * 0.45, -it.d / 2 + sl / 2 + 0.01], [0, s * -0.22, 0]));
    add(g, rb(bw * 0.4, it.h * 1.15, it.d * 0.07, 0.004), dk, [0, it.h * 0.6, -it.d / 2 + it.d * 0.045]);
    if (it.kind === 'coat') add(g, rb(0.008, it.h * 1.08, it.d * 0.9, 0.002), plas('#d9d6cf'), [0, it.h * 0.56, 0.01]);
    if (it.puff) for (let i = 1; i < 5; i++) add(g, rb(bw * 1.01, it.h * 0.2, 0.006, 0.002), dk, [0, it.h * 0.94, -it.d / 2 + it.d * i / 5]);
    if (it.stripe) for (let i = 0; i < 5; i++) add(g, rb(bw * 1.005, it.h * 1.04, it.d * 0.045, 0.002), cloth(it.stripe), [0, it.h / 2, -it.d * 0.36 + i * it.d * 0.17]);
  } else if (it.kind === 'pants') {   // 攤開：腰＋兩條褲管（長邊沿 x）
    const lg = it.short ? it.w * 0.5 : it.w * 0.8;
    add(g, rb(it.w - lg, it.h, it.d, it.h * 0.45), m, [-it.w / 2 + (it.w - lg) / 2, it.h / 2, 0]);
    [-1, 1].forEach((s) => add(g, rb(lg, it.h * 0.95, it.d * 0.46, it.h * 0.42), m, [it.w / 2 - lg / 2, it.h * 0.48, s * it.d * 0.26]));
    add(g, rb(0.012, it.h * 1.1, it.d * 1.0, 0.003), dk, [-it.w / 2 + 0.008, it.h * 0.55, 0]);
  } else if (it.kind === 'bundle') { add(g, rb(it.w, it.h, it.d, it.h * 0.45), m, [0, it.h / 2, 0]); add(g, rb(it.w * 0.2, it.h * 1.04, it.d * 1.03, 0.004), dk, [0, it.h / 2, 0]); }
  else if (it.kind === 'roll') { add(g, cyl(it.h / 2, it.h / 2, it.w, 20), m, [0, it.h / 2, 0], [0, 0, PI / 2]); add(g, cyl(it.h * 0.2, it.h * 0.2, it.w * 1.01, 12), dk, [0, it.h / 2, 0], [0, 0, PI / 2]); }
  else if (it.kind === 'hat') { add(g, cyl(it.w / 2, it.w / 2, 0.008, 28), m, [0, 0.004, 0]); add(g, cyl(it.w * 0.24, it.w * 0.28, it.h, 24), m, [0, it.h / 2, 0]); add(g, cyl(it.w * 0.285, it.w * 0.285, 0.02, 24), cloth('#8a6f5a'), [0, 0.022, 0]); }
  else if (it.kind === 'umb') { add(g, cyl(it.h * 0.42, it.h * 0.5, it.w * 0.78, 14), m, [it.w * 0.08, it.h / 2, 0], [0, 0, PI / 2]); add(g, cyl(0.012, 0.012, it.w * 0.2, 10), plas('#2a2c30'), [-it.w * 0.4, it.h / 2, 0], [0, 0, PI / 2]); }
  else if (it.kind === 'book') { add(g, rb(it.w, it.h, it.d, 0.003), W3D.mat.paper({ color: it.c }), [0, it.h / 2, 0]); add(g, rb(it.w * 0.97, it.h * 0.8, it.d * 0.96, 0.002), W3D.mat.paper({ color: '#f1ebdc' }), [0.004, it.h / 2, 0]); add(g, rb(it.w * 0.5, 0.002, it.d * 0.12, 0.001), W3D.mat.paper({ color: '#e7dcc0' }), [0, it.h + 0.0005, -it.d * 0.2]); }
  else if (it.kind === 'pack') { add(g, rb(it.w, it.h, it.d, 0.006), plas(it.c, { roughness: 0.6 }), [0, it.h / 2, 0]); add(g, rb(it.w * 0.5, 0.002, it.d * 0.4, 0.001), plas('#f6e7c8'), [0, it.h + 0.0005, 0]); }
  else if (it.kind === 'shoes') {   // 一雙：鞋底、鞋身、鞋頭
    [-1, 1].forEach((s) => { const z = s * it.d * 0.26, sw = it.d * 0.44;
      add(g, rb(it.w, 0.018, sw, 0.008), plas('#d9d5cc'), [0, 0.009, z]);
      if (it.flat) add(g, rb(it.w * 0.34, it.h * 0.55, sw * 1.02, 0.01), plas(it.c), [it.w * 0.12, 0.018 + it.h * 0.28, z]);
      else { add(g, rb(it.w * 0.96, it.h * 0.5, sw * 0.94, 0.02), m, [0, 0.018 + it.h * 0.25, z]); add(g, rb(it.w * 0.46, it.h * 0.52, sw * 0.9, 0.02), m, [-it.w * 0.24, 0.018 + it.h * 0.6, z]); add(g, rb(it.w * 0.3, 0.006, sw * 0.5, 0.002), cloth('#8fa0ae'), [it.w * 0.06, 0.018 + it.h * 0.51, z]); }
    });
  }
  else if (it.kind === 'pouch') { add(g, rb(it.w, it.h, it.d, 0.02), m, [0, it.h / 2, 0]); add(g, rb(it.w * 0.9, 0.006, 0.008, 0.002), plas('#d7d2c6'), [0, it.h + 0.001, 0]); add(g, rb(0.02, 0.01, 0.012, 0.003), W3D.mat.brushedMetal({ color: '#c9c4b8' }), [it.w * 0.4, it.h + 0.004, 0]); }
  else if (it.kind === 'brush') { add(g, cyl(0.011, 0.011, it.w * 0.9, 10), plas('#8fb7c9'), [0, 0.013, -0.012], [0, 0, PI / 2]); add(g, rb(0.03, 0.012, 0.012, 0.003), plas('#fbfbf8'), [it.w * 0.4, 0.02, -0.012]); add(g, cyl(0.016, 0.02, it.w * 0.66, 14), plas(it.c), [-0.02, 0.02, 0.012], [0, 0, PI / 2]); add(g, cyl(0.012, 0.012, 0.022, 12), plas('#d86a5a'), [it.w * 0.32, 0.02, 0.012], [0, 0, PI / 2]); }
  else if (it.kind === 'tube') { add(g, cyl(0.024, 0.02, it.w * 0.8, 16), plas(it.c), [-0.012, 0.025, 0], [0, 0, PI / 2]); add(g, cyl(0.017, 0.017, it.w * 0.18, 14), plas('#fbfaf4'), [it.w * 0.4, 0.025, 0], [0, 0, PI / 2]); }
  else if (it.kind === 'cam') { add(g, rb(it.w, it.h * 0.7, it.d * 0.55, 0.008), plas(it.c, { roughness: 0.5 }), [0, it.h * 0.35, -it.d * 0.1]); add(g, cyl(0.03, 0.032, it.d * 0.6, 22), plas('#1d1f22'), [0.012, it.h * 0.34, it.d * 0.28], [PI / 2, 0, 0]); add(g, cyl(0.022, 0.022, 0.004, 20), W3D.mat.clearGlass({ tint: '#4a6072' }), [0.012, it.h * 0.34, it.d * 0.585], [PI / 2, 0, 0]); add(g, rb(0.03, it.h * 0.16, 0.03, 0.004), plas('#3a3d42'), [-0.03, it.h * 0.78, -it.d * 0.1]); add(g, cyl(0.008, 0.008, 0.008, 10), W3D.mat.brushedMetal({ color: '#c9c4b8' }), [0.04, it.h * 0.73, -it.d * 0.1]); }
  else if (it.kind === 'chg') { add(g, rb(it.w, it.h, it.d, 0.008), plas(it.c), [0, it.h / 2, 0]); [-1, 1].forEach((s) => add(g, rb(0.016, 0.003, 0.006, 0.001), W3D.mat.brushedMetal({ color: '#d5d2c9' }), [it.w / 2 + 0.007, it.h / 2, s * 0.012])); }
  else if (it.kind === 'cable') { add(g, new T.TorusGeometry(it.w * 0.36, 0.006, 8, 28), plas(it.c), [0, 0.007, 0], [PI / 2, 0, 0]); add(g, new T.TorusGeometry(it.w * 0.27, 0.006, 8, 24), plas(it.c), [0, 0.012, 0], [PI / 2, 0, 0]); add(g, rb(0.022, 0.008, 0.01, 0.002), plas('#fbfbf8'), [it.w * 0.38, 0.009, 0.012]); }
  else if (it.kind === 'bank') { add(g, rb(it.w, it.h, it.d, 0.008), plas(it.c, { roughness: 0.35 }), [0, it.h / 2, 0]); for (let i = 0; i < 4; i++) add(g, cyl(0.003, 0.003, 0.002, 8), W3D.mat.emissive({ color: i < 3 ? '#9fe0b0' : '#56616a', intensity: 0.7 }), [-it.w * 0.3 + i * 0.012, it.h + 0.0005, it.d * 0.3]); }
  if (f) {   // 摺好的：方方正正一疊，中間一道摺線，領口露在上面
    add(f, rb(it.fw, it.fh, it.fd, Math.min(0.012, it.fh * 0.4)), m, [0, it.fh / 2, 0]); add(f, rb(it.fw * 1.004, 0.004, it.fd * 1.004, 0.002), dk, [0, it.fh * 0.5, 0]);
    if (it.kind !== 'pants') add(f, rb(it.fw * 0.42, 0.006, it.fd * 0.1, 0.002), dk, [0, it.fh + 0.001, -it.fd * 0.4]);
    if (it.stripe) for (let i = 0; i < 3; i++) add(f, rb(it.fw * 1.006, it.fh * 1.02, it.fd * 0.06, 0.002), cloth(it.stripe), [0, it.fh / 2, -it.fd * 0.2 + i * it.fd * 0.24]);
    if (it.kind === 'coat') add(f, rb(0.008, 0.006, it.fd * 0.9, 0.002), plas('#d9d6cf'), [0, it.fh + 0.001, 0]);
  }
  return { open: g, fold: f };
}

/* 貼紙的圖（自己畫的幾個簡單圖形） */
function stickerTex(k) {
  return W3D.assets.canvasTex('wg.st.' + k, 128, 128, (c, w) => {
    c.clearRect(0, 0, w, w); c.lineJoin = 'round'; c.lineCap = 'round';
    const disc = (col) => { c.fillStyle = '#fbf7ee'; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(64, 64, 50, 0, 7); c.fill(); };
    if (k === 'star') { disc('#34495e'); c.fillStyle = '#f3d27a'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, r = i % 2 ? 15 : 34; c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } c.fill(); }
    else if (k === 'plane') { disc('#8fb6cf'); c.fillStyle = '#fbf7ee'; c.beginPath(); c.moveTo(30, 70); c.lineTo(98, 40); c.lineTo(78, 92); c.lineTo(66, 72); c.closePath(); c.fill(); c.strokeStyle = '#8fb6cf'; c.lineWidth = 4; c.beginPath(); c.moveTo(66, 72); c.lineTo(98, 40); c.stroke(); }
    else if (k === 'hill') { disc('#f1dfc0'); c.fillStyle = '#7fa087'; c.beginPath(); c.moveTo(20, 92); c.lineTo(52, 44); c.lineTo(72, 72); c.lineTo(86, 56); c.lineTo(108, 92); c.closePath(); c.fill(); c.fillStyle = '#e89a6a'; c.beginPath(); c.arc(86, 36, 9, 0, 7); c.fill(); }
    else if (k === 'wave') { disc('#3f6f8f'); c.strokeStyle = '#fbf7ee'; c.lineWidth = 7; for (let j = 0; j < 3; j++) { c.beginPath(); for (let x = 24; x <= 104; x += 4) c.lineTo(x, 48 + j * 18 + Math.sin(x / 9 + j) * 6); c.stroke(); } }
    else if (k === 'sun') { disc('#f6e3a5'); c.fillStyle = '#e8894f'; c.beginPath(); c.arc(64, 64, 20, 0, 7); c.fill(); c.strokeStyle = '#e8894f'; c.lineWidth = 6; for (let i = 0; i < 8; i++) { const a = i * PI / 4; c.beginPath(); c.moveTo(64 + Math.cos(a) * 28, 64 + Math.sin(a) * 28); c.lineTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); c.stroke(); } }
    else if (k === 'heart') { disc('#f3d8d2'); c.fillStyle = '#cf6a66'; c.beginPath(); c.moveTo(64, 96); c.bezierCurveTo(16, 62, 40, 26, 64, 50); c.bezierCurveTo(88, 26, 112, 62, 64, 96); c.fill(); }
    else if (k === 'paw') { disc('#dfe6dd'); c.fillStyle = '#7a6a5e'; c.beginPath(); c.ellipse(64, 78, 20, 16, 0, 0, 7); c.fill(); [[40, 54], [56, 40], [74, 40], [90, 54]].forEach((p) => { c.beginPath(); c.ellipse(p[0], p[1], 8, 10, 0, 0, 7); c.fill(); }); }
    else { disc('#bcd6e2'); c.fillStyle = '#f8f4ea'; c.beginPath(); c.moveTo(28, 76); c.lineTo(100, 76); c.lineTo(86, 94); c.lineTo(42, 94); c.closePath(); c.fill(); c.fillStyle = '#d98a6a'; c.beginPath(); c.moveTo(62, 30); c.lineTo(62, 72); c.lineTo(92, 72); c.closePath(); c.fill(); }
  });
}
/* 關起來、立著的行李箱（裝飾、行李轉盤用）。原點在輪子底、正面朝 +z。look＝{ color, stickers:[{ k, x, y, r }], charm, name } */
function caseModel(look, plain) {
  const g = new T.Group(), W = .46, H = .68, D = .28, m = plas(look.color, { roughness: 0.42 }), dk = plas(shade(look.color, 0.8), { roughness: 0.5 }), metal = W3D.mat.brushedMetal({ color: '#cfcac0' });
  g.add(mesh(rb(W, H, D, 0.045), m, [0, 0.05 + H / 2, 0]));
  for (let i = 0; i < 5; i++) [-1, 1].forEach((s) => g.add(mesh(rb(0.03, H * 0.86, 0.012, 0.005), dk, [-W * 0.36 + i * W * 0.18, 0.05 + H / 2, s * (D / 2 + 0.002)])));
  g.add(mesh(rb(W * 1.006, H * 1.004, 0.012, 0.004), plas('#4b4f55'), [0, 0.05 + H / 2, 0]));   // 拉鍊那一圈
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((q) => { g.add(mesh(cyl(0.024, 0.024, 0.022, 16), plas('#2c2e32'), [q[0] * W * 0.38, 0.024, q[1] * D * 0.32], [0, 0, PI / 2])); g.add(mesh(rb(0.03, 0.03, 0.03, 0.006), dk, [q[0] * W * 0.38, 0.05, q[1] * D * 0.32])); });
  [-1, 1].forEach((s) => g.add(mesh(cyl(0.008, 0.008, 0.2, 10), metal, [s * 0.09, 0.05 + H + 0.1, -D * 0.3])));
  g.add(mesh(rb(0.22, 0.026, 0.03, 0.01), plas('#3b3e44'), [0, 0.05 + H + 0.2, -D * 0.3]));
  g.add(mesh(rb(0.14, 0.022, 0.03, 0.009), plas('#3b3e44'), [0, 0.05 + H + 0.016, 0.02]));   // 上提把
  if (!plain) {
    const tag = new T.Group(); tag.add(mesh(rb(0.075, 0.05, 0.004, 0.006), W3D.mat.leather({ color: '#8a5f43' }), [0, -0.05, 0])); const nm = label(look.name || '', 0.02, { color: '#f4ecdd', maxChars: 6 }); nm.position.set(0, -0.05, 0.0032); tag.add(nm);
    tag.add(mesh(cyl(0.002, 0.002, 0.05, 6), plas('#5a4636'), [0, -0.012, 0])); tag.position.set(-0.05, 0.05 + H + 0.012, 0.045); tag.rotation.z = 0.12; g.add(tag);
    (look.stickers || []).forEach((s, i) => { const p = mesh(new T.CircleGeometry(0.052, 28), new T.MeshStandardMaterial({ map: stickerTex(s.k), transparent: true, roughness: 0.6 }), [s.x, s.y, D / 2 + 0.0105 + i * 0.0004]); p.rotation.z = s.r; p.castShadow = false; p.userData.sticker = i; g.add(p); });
    const ch = look.charm, cg = new T.Group();
    if (ch === 'bell') { cg.add(mesh(new T.SphereGeometry(0.018, 16, 12), W3D.mat.brass({ polish: 0.8 }), [0, -0.06, 0])); cg.add(mesh(rb(0.012, 0.004, 0.02, 0.001), plas('#3a2f24'), [0, -0.072, 0])); }
    else if (ch === 'pom') cg.add(mesh(new T.SphereGeometry(0.026, 16, 12), W3D.mat.velvet({ color: '#e6b8a8' }), [0, -0.066, 0]));
    else if (ch === 'wood') { cg.add(mesh(rb(0.04, 0.05, 0.006, 0.006), W3D.mat.oak({ repeat: 1 }), [0, -0.07, 0])); cg.add(mesh(cyl(0.006, 0.006, 0.007, 10), plas('#c96f5a'), [0, -0.07, 0.001], [PI / 2, 0, 0])); }
    if (ch && ch !== 'none') { cg.add(mesh(cyl(0.0015, 0.0015, 0.05, 6), plas('#b9a27a'), [0, -0.022, 0])); cg.position.set(0.055, 0.05 + H + 0.012, 0.05); g.add(cg); }
  }
  return g;
}
/* 攤開的行李箱：左半（local x<0）是衣物那一半，右半是蓋子那一半（鞋袋、盥洗袋、電子用品袋）。原點在兩半中間的底面。lid＝可以轉的那一半 */
function openCase(color) {
  const g = new T.Group(), m = plas(color, { roughness: 0.42 }), lin = cloth('#3f444c'), band = cloth('#5a606a'), HW = .46, HD = .68, HH = .14;
  function half(sign) {
    const h = new T.Group();
    h.add(mesh(rb(HW, 0.02, HD, 0.008), m, [0, 0.01, 0]));
    [[-HW / 2 + 0.006, HH / 2, 0, 0.012, HH, HD], [HW / 2 - 0.006, HH / 2, 0, 0.012, HH, HD], [0, HH / 2, -HD / 2 + 0.006, HW, HH, 0.012], [0, HH / 2, HD / 2 - 0.006, HW, HH, 0.012]].forEach((q) => h.add(mesh(rb(q[3], q[4], q[5], 0.005), m, [q[0], q[1], q[2]])));
    const fl = mesh(new T.PlaneGeometry(HW - 0.026, HD - 0.026), lin, [0, 0.0212, 0], [-PI / 2, 0, 0]); fl.castShadow = false; h.add(fl);
    return h;
  }
  const L = half(-1); L.position.x = -HW / 2 - 0.005; g.add(L);
  [-0.12, 0.12].forEach((z) => { const s = mesh(rb(HW - 0.03, 0.003, 0.03, 0.001), band, [-HW / 2 - 0.005, 0.0235, z]); s.castShadow = false; g.add(s); });   // 束帶
  const lid = new T.Group(); lid.position.set(0, HH, 0); const R = half(1); R.position.set(HW / 2 + 0.005, -HH, 0); lid.add(R); g.add(lid);
  // 蓋子那一半的隔層：鞋袋（z>0）、盥洗袋與電子用品袋（z<0，左右各一）
  const div = (x, z, w, d) => { const b = mesh(rb(w, 0.05, d, 0.003), band, [HW / 2 + 0.005 + x, -HH + 0.045, z]); lid.add(b); };
  div(0, 0, HW - 0.03, 0.008); div(0, -HD / 4, 0.008, HD / 2 - 0.03);
  [['鞋', 0, .31], ['盥洗', -.108, -.31], ['電子', .108, -.31]].forEach((q) => { const t = label(q[0], 0.022, { color: '#aeb4bd' }); t.rotation.set(-PI / 2, 0, PI / 2); t.position.set(HW / 2 + 0.005 + q[1] + 0.085, -HH + 0.0225, q[2] > 0 ? 0.03 : -0.03); lid.add(t); });
  return { g, lid, HW, HD, HH };
}

/* ── 主流程 ── */
function loading(host) {
  const status = document.createElement('span');
  status.className = 'wg-loading';
  status.setAttribute('role', 'status');
  status.textContent = '正在準備行李場景…';
  host.appendChild(status);
  return status;
}
async function run(root, o) {
  const chars = o.chars || [], lead = chars[0], C = climate(o), seedStr = (o.city.id || '') + ':' + new Date().toDateString();
  let saved = {}; try { saved = JSON.parse(localStorage.getItem('warmth.wander.case') || '{}') || {}; } catch (e) { saved = {}; }
  const look = { color: saved.color || CASE_COLORS[hash(lead.id) % CASE_COLORS.length], stickers: Array.isArray(saved.stickers) ? saved.stickers.slice(0, 6) : [], charm: saved.charm || 'none', name: lead.name };
  const trip = { lead: lead.id, pack: {}, meal: {}, transport: 'metro', cash: 3000, look: look };
  chars.forEach((c) => { trip.pack[c.id] = autoPack(c, C, seedStr); const r = rng(hash(seedStr + 'meal' + c.id)); trip.meal[c.id] = MEALS[Math.floor(r() * MEALS.length)]; });
  if (!document.getElementById('wg-css')) { const l = document.createElement('link'); l.id = 'wg-css'; l.rel = 'stylesheet'; l.href = new URL('./wander-go.css', import.meta.url).href; document.head.appendChild(l); }
  const ui = document.createElement('div'); ui.id = 'wg';
  ui.style.cssText = 'position:absolute;inset:0;z-index:60';
  ui.innerHTML = '<div class="wg-stage" style="position:absolute;left:0;top:0;width:100%;height:100%"></div><div class="wg-top"><div class="wg-step"></div><span class="wg-skips"><button type="button" class="wg-skip">跳過這一段</button><button type="button" class="wg-skip all">直接到城市</button></span></div><div class="wg-hint"></div><div class="wg-sheet"></div><div class="wg-card"></div><div class="wg-fade"></div>';
  root.appendChild(ui);
  const ready = W3D.env.prepareRoom?.();
  if (ready) {
    // 光照還沒到時可以直接進城市，遲到的請求不能再建立行李舞台。
    const status = loading($('.wg-stage', ui));
    const next = $('.wg-skip', ui), skip = $('.wg-skip.all', ui);
    next.hidden = true;
    const skipped = await Promise.race([ready, new Promise(done => { skip.onclick = () => done(true); })]);
    skip.onclick = null;
    if (skipped || !ui.isConnected) { ui.remove(); return trip; }
    next.hidden = false;
    status.remove();
  }
  return new Promise((resolve) => {
    const sheet = $('.wg-sheet', ui), hintEl = $('.wg-hint', ui), card = $('.wg-card', ui), fadeEl = $('.wg-fade', ui);
    let stage; try { stage = W3D.stage($('.wg-stage', ui), { fov: 44, bg: '#d9d2c5', env: 'warm-room', shadows: true, controls: false, near: 0.05, far: 80 }); } catch (e) { ui.remove(); resolve(trip); return; }
    const scene = stage.scene; let offs = [], world = null, skipFn = null, hintT = 0, done = false;
    function hint(s, ms) { hintEl.textContent = s; hintEl.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => hintEl.classList.remove('on'), ms || 2600); }
    function step(i, name) { $('.wg-step', ui).innerHTML = ['行李', '登機', '飛行', '抵達', '旅館'].map((n, j) => '<i class="' + (j === i ? 'on' : j < i ? 'did' : '') + '">' + n + '</i>').join('') + '<b>' + esc(name) + '</b>'; }
    function clear() { offs.forEach((f) => { try { f(); } catch (e) { /* 略過 */ } }); offs = []; if (world) { scene.remove(world); W3D.disposeTree(world); } world = new T.Group(); scene.add(world); card.className = 'wg-card'; card.innerHTML = ''; sheet.innerHTML = ''; }
    async function fade(fn) { fadeEl.classList.add('on'); await wait(380); await fn(); await wait(60); fadeEl.classList.remove('on'); }
    function lights(warm) { world.add(W3D.light.key({ pos: [1.6, 3.4, 2.2], target: [0, 0, 0], intensity: warm ? 2.3 : 2.0, color: warm ? '#fff1dc' : '#f4f6ff', area: 2.6 })); world.add(W3D.light.fill({ sky: '#f3efe6', ground: '#b9a98f', intensity: 0.75 })); }
    function cam(pos, look2, fov, ms) { const p = { pos: pos, look: look2, fov: fov || 44 }; return ms ? stage.rig.flyTo(p, ms) : (stage.rig.jump(p), Promise.resolve()); }
    function pickItem(e, roots) { const hit = stage.pick(e.x, e.y, roots, { recursive: true }); if (!hit) return null; let n = hit.object; while (n && !n.userData.it) n = n.parent; return n ? n.userData.it : null; }
    $('.wg-skip', ui).onclick = () => { if (skipFn) skipFn(); };
    $('.wg-skip.all', ui).onclick = () => { finish(); };
    function finish() { if (done) return; done = true; try { localStorage.setItem('warmth.wander.case', JSON.stringify({ color: look.color, stickers: look.stickers, charm: look.charm })); } catch (e) { /* 略過 */ } fadeEl.classList.add('on'); setTimeout(() => { try { stage.dispose(); } catch (e) { /* 略過 */ } ui.remove(); resolve(trip); }, 420); }

    /* ═══ 一、整理行李 ═══ */
    function sPack() {
      return new Promise((next) => {
        clear(); step(0, '幫' + lead.name + '收行李'); lights(true);
        const bed = mesh(rb(2.6, 0.2, 3.2, 0.06), cloth('#e7dfd0'), [0, -0.1, 0.1]); bed.castShadow = false; world.add(bed);
        world.add(mesh(rb(2.7, 0.02, 0.9, 0.01), cloth('#c9b79a'), [0, 0.01, 1.35]));
        const oc = openCase(look.color); oc.g.position.set(0, 0, -0.3); oc.g.rotation.y = PI / 2; world.add(oc.g);
        cam([0, 2.5, 2.15], [0, 0, 0.62], 46);
        // 衣物那一半的高度圖（行李箱自己的座標：x 往蓋子那邊、z 沿長邊）
        const CELL = 0.0435, NX = 10, NZ = 15, X0 = -0.005 - 0.447, Z0 = -0.327, FLOOR = 0.0215, HMAX = 0.2, hm = new Float32Array(NX * NZ);
        const POCK = { shoes: [[.125, .165], [.345, .165]], wash: [[.126, -.265], [.126, -.17], [.126, -.09]], tech: [[.29, -.245], [.29, -.09], [.40, -.245], [.40, -.09]] }, used = { shoes: [], wash: [], tech: [] };
        const items = ITEMS.map((d) => { const mm = itemMesh(d), g = new T.Group(); g.add(mm.open); if (mm.fold) { g.add(mm.fold); mm.fold.visible = false; } const it = { d, g, mm, folded: false, rot: 0, where: 'tray', slot: -1, order: 0 }; g.userData.it = it; world.add(g); g.visible = false; return it; });
        let tab = 'top', sel = null, order = 1, drag = null;
        const dims = (it) => { const w = it.folded ? it.d.fw : it.d.w, d = it.folded ? it.d.fd : it.d.d, h = it.folded ? it.d.fh : it.d.h; return it.rot ? { x: d, z: w, h } : { x: w, z: d, h }; };   // 世界座標：x 寬、z 深
        function setFold(it, f) { if (!it.mm.fold) return; it.folded = f; it.mm.open.visible = !f; it.mm.fold.visible = f; }
        function trayPos(it) { const L = items.filter((q) => q.d.tab === it.d.tab), i = L.indexOf(it), n = L.length, cols = n > 2 ? 2 : n, c = i % cols, r = Math.floor(i / cols); return [cols === 1 ? 0 : (c - (cols - 1) / 2) * 0.42, 0.021, 0.36 + r * 0.36]; }
        function showTab() { items.forEach((it) => { if (it.where === 'tray') { it.g.visible = it.d.tab === tab; if (it.g.visible && it !== drag) { const p = trayPos(it); it.g.position.set(p[0], p[1], p[2]); it.g.rotation.set(0, it.rot ? PI / 2 : 0, 0); } } }); }
        function rebuild() { hm.fill(0); items.filter((q) => q.where === 'main').sort((a, b) => a.order - b.order).forEach((q) => { for (let i = q.cell[0]; i < q.cell[0] + q.cell[2]; i++) for (let j = q.cell[1]; j < q.cell[1] + q.cell[3]; j++) hm[i * NZ + j] = Math.max(hm[i * NZ + j], q.top); }); }
        function isFree(it) { if (it.where !== 'main') return true; return !items.some((q) => q !== it && q.where === 'main' && q.order > it.order && q.cell[0] < it.cell[0] + it.cell[2] && q.cell[0] + q.cell[2] > it.cell[0] && q.cell[1] < it.cell[1] + it.cell[3] && q.cell[1] + q.cell[3] > it.cell[1]); }
        /* 放進衣物那一半：lx、lz＝行李箱座標的落點。放不下回傳原因 */
        function placeMain(it, lx, lz) {
          let dm = dims(it), sx = dm.z, sz = dm.x;   // 行李箱座標：x 對世界的 z、z 對世界的 x
          if (Math.ceil(sx / CELL - 0.15) > NX || Math.ceil(sz / CELL - 0.15) > NZ) { it.rot = it.rot ? 0 : 1; dm = dims(it); sx = dm.z; sz = dm.x; if (Math.ceil(sx / CELL - 0.15) > NX || Math.ceil(sz / CELL - 0.15) > NZ) { it.rot = it.rot ? 0 : 1; return '攤開放不進去，先摺起來'; } }
          const cx = Math.max(1, Math.ceil(sx / CELL - 0.15)), cz = Math.max(1, Math.ceil(sz / CELL - 0.15));
          const ix = Math.max(0, Math.min(NX - cx, Math.round((lx - X0) / CELL - cx / 2))), iz = Math.max(0, Math.min(NZ - cz, Math.round((lz - Z0) / CELL - cz / 2)));
          let base = 0; for (let i = ix; i < ix + cx; i++) for (let j = iz; j < iz + cz; j++) base = Math.max(base, hm[i * NZ + j]);
          if (base + dm.h > HMAX + 0.001) return base > 0.001 ? '疊太高了，蓋子會蓋不起來' : '這件太厚，摺好再放';
          it.where = 'main'; it.cell = [ix, iz, cx, cz]; it.top = base + dm.h; it.order = order++;
          for (let i = ix; i < ix + cx; i++) for (let j = iz; j < iz + cz; j++) hm[i * NZ + j] = it.top;
          oc.g.add(it.g); it.g.position.set(X0 + (ix + cx / 2) * CELL, FLOOR + base, Z0 + (iz + cz / 2) * CELL); it.g.rotation.set(0, (it.rot ? PI / 2 : 0) - PI / 2, 0); it.g.visible = true; return '';
        }
        function placePocket(it) {
          const z = it.d.zone, S = POCK[z], k = S.findIndex((q, i) => !used[z][i]); if (k < 0) return ZONE_NAME[z] + '滿了';
          used[z][k] = it; it.where = z; it.slot = k; setFold(it, false);
          oc.lid.add(it.g); it.g.position.set(0.005 + S[k][0], -oc.HH + FLOOR, S[k][1]); it.g.rotation.set(0, z === 'tech' ? PI / 2 : 0, 0); it.g.visible = true; return '';   // 鞋、盥洗用品長邊沿行李箱的 x；電子用品長邊沿 z
        }
        function takeOut(it) { if (it.where === 'main') { it.where = 'tray'; rebuild(); } else if (it.where !== 'tray') { used[it.where][it.slot] = null; it.where = 'tray'; } world.add(it.g); it.g.visible = it.d.tab === tab; const p = trayPos(it); it.g.position.set(p[0], p[1], p[2]); it.g.rotation.set(0, it.rot ? PI / 2 : 0, 0); }
        function putIn(it, wx, wz) {   // 世界座標的落點 → 判斷落在哪一格
          const l = oc.g.worldToLocal(new T.Vector3(wx, 0, wz)), inCase = Math.abs(l.z) < 0.36 && Math.abs(l.x) < 0.48;
          if (!inCase) return 'out';
          if (it.d.zone === 'main') { if (l.x > 0.02) return it.d.n + '放衣物那一半'; return placeMain(it, l.x, l.z); }
          if (l.x < -0.02) return it.d.n + '收在' + ZONE_NAME[it.d.zone];
          return placePocket(it);
        }
        function stats() {
          let vol = 0, kg = 3.2, n = 0; items.forEach((it) => { if (it.where === 'tray') return; n++; kg += it.d.kg; if (it.where === 'main') { const dm = dims(it); vol += dm.x * dm.z * dm.h; } });
          const pk = used.shoes.filter(Boolean).length + used.wash.filter(Boolean).length + used.tech.filter(Boolean).length;
          return { cap: Math.min(1, vol / (0.435 * 0.655 * HMAX) * 0.72 + pk / 9 * 0.28), kg, n };
        }
        function draw() {
          const s = stats(), rec = ITEMS.filter((d) => wanted(d, C)), inb = (id) => items.find((q) => q.d.id === id).where !== 'tray';
          sheet.innerHTML = '<div class="wg-row wg-meta"><span>' + esc(o.city.name) + '・' + SEASON[o.season] + ' ' + C.lo + '–' + C.hi + '°C' + (C.rain ? '・常下雨' : '') + '</span><span class="wg-bars"><em>容量</em><i><b style="width:' + Math.round(s.cap * 100) + '%"></b></i><em class="' + (s.kg > 20 ? 'bad' : '') + '">' + s.kg.toFixed(1) + ' / 20 kg</em></span></div>' +
            '<div class="wg-chips"><em>建議帶</em>' + rec.map((d) => '<i class="' + (inb(d.id) ? 'ok' : '') + '" data-rec="' + d.id + '">' + esc(d.n) + '</i>').join('') + '</div>' +
            '<div class="wg-tabs">' + TABS.map((t) => { const L = items.filter((q) => q.d.tab === t[0]), k = L.filter((q) => q.where !== 'tray').length; return '<button type="button" data-tab="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + (k ? '<sup>' + k + '</sup>' : '') + '</button>'; }).join('') + '</div>' +
            '<div class="wg-row wg-act">' + (sel ? '<b>' + esc(sel.d.n) + '</b>' + (sel.mm.fold ? '<button type="button" data-a="fold">' + (sel.folded ? '攤開' : '摺起來') + '</button>' : '') + '<button type="button" data-a="rot">轉個方向</button>' + (sel.where !== 'tray' ? '<button type="button" data-a="out">拿出來</button>' : '') : '<span class="dim">拖一樣東西到行李箱裡；點一下可以摺、可以轉方向</span>') + '</div>' +
            '<div class="wg-row wg-btns"><button type="button" class="wg-btn" data-a="auto">幫我收剩下的</button><button type="button" class="wg-btn pri" data-a="done">收好了</button></div>' +
            '<div class="wg-mates">' + chars.slice(1).map((c) => '<span><b>' + esc(c.name) + '</b>' + esc(habit(c.id).say) + '</span>').join('') + '</div>';
        }
        function select(it) { if (sel && sel !== it) sel.g.scale.setScalar(1); sel = it; if (it) { it.g.scale.setScalar(1.04); if (it.where === 'tray' && it.d.tab !== tab) { tab = it.d.tab; showTab(); } } draw(); }
        function refit(it, fn) {   // 在箱子裡的東西摺／轉之後重新放一次
          if (it.where === 'main') { if (!isFree(it)) { hint('上面還壓著東西，先把上面的拿開'); return; } const p = it.g.position.clone(); it.where = 'tray'; rebuild(); fn(); const why = placeMain(it, p.x, p.z); if (why) { takeOut(it); hint(why); } }
          else { fn(); if (it.where === 'tray') showTab(); }
        }
        sheet.onclick = (ev) => {
          const b = ev.target.closest('[data-tab],[data-a],[data-rec]'); if (!b) return;
          if (b.dataset.tab) { tab = b.dataset.tab; showTab(); draw(); return; }
          if (b.dataset.rec) { const it = items.find((q) => q.d.id === b.dataset.rec); select(it); return; }
          const a = b.dataset.a;
          if (a === 'fold' && sel) { refit(sel, () => setFold(sel, !sel.folded)); draw(); }
          else if (a === 'rot' && sel) { if (sel.where !== 'tray' && sel.where !== 'main') { hint('袋子裡的位置是固定的'); return; } refit(sel, () => { sel.rot = sel.rot ? 0 : 1; }); draw(); }
          else if (a === 'out' && sel) { if (!isFree(sel)) { hint('上面還壓著東西，先把上面的拿開'); return; } takeOut(sel); showTab(); draw(); }
          else if (a === 'auto') { autoRest(); draw(); }
          else if (a === 'done') tryDone();
        };
        function autoRest() {   // 把建議帶、還沒收的照順序放進去（厚的先放、摺好）
          const todo = items.filter((it) => it.where === 'tray' && wanted(it.d, C)).sort((a, b) => (b.d.fh || b.d.h) - (a.d.fh || a.d.h));
          todo.forEach((it) => {
            if (it.d.zone !== 'main') { placePocket(it); return; }
            if (it.mm.fold) setFold(it, true);
            let ok = false; for (let j = 0; j < NZ && !ok; j += 2) for (let i = 0; i < NX && !ok; i += 2) { if (!placeMain(it, X0 + (i + 2) * CELL, Z0 + (j + 2) * CELL)) ok = true; }
            if (!ok) { it.where = 'tray'; }
          });
          showTab();
        }
        function tryDone() {
          const s = stats(); if (s.kg > 20) { hint('超過 20 公斤了，拿掉幾樣再走', 3200); return; }
          if (s.n < 4) { hint('行李箱幾乎是空的，至少放幾件衣服'); return; }
          const inb = items.filter((it) => it.where !== 'tray'), names = inb.map((it) => it.d.n), miss = ITEMS.filter((d) => d.need && wanted(d, C) && names.indexOf(d.n) < 0).map((d) => d.need);
          trip.pack[lead.id] = { items: names, forgot: miss.length ? miss[0] : null, umbrella: names.indexOf('摺疊傘') >= 0, style: 'hand', folded: inb.filter((it) => it.folded).map((it) => it.d.id) };
          trip.packedIds = inb.map((it) => it.d.id);
          closeAndGo();
        }
        async function closeAndGo() { skipFn = null; sheet.innerHTML = ''; select(null); await W3D.anim.tween(oc.lid.rotation, { z: PI }, 900, { ease: 'inOut' }); await wait(250); next(); }
        offs.push(stage.on('drag', (e) => {
          if (e.phase === 'start') { const it = pickItem(e, items.filter((q) => q.g.visible).map((q) => q.g)); if (!it) return; if (!isFree(it)) { hint('上面還壓著東西，先把上面的拿開'); return; } e.capture(); drag = it; drag.from = it.where; if (it.where !== 'tray') { if (it.where === 'main') { it.where = 'tray'; rebuild(); it.where = 'held'; } else { used[it.where][it.slot] = null; it.where = 'held'; } } else it.where = 'held'; world.attach(it.g); it.g.rotation.set(0, it.rot ? PI / 2 : 0, 0); select(it); }
          else if (drag && e.phase === 'move') { const p = stage.pointOnPlane(e.x, e.y, 0.26); if (p) drag.g.position.set(p.x, 0.26, p.z); }
          else if (drag && e.phase === 'end') {
            const it = drag, p = it.g.position; drag = null; it.where = 'tray';
            const why = putIn(it, p.x, p.z);
            if (why) { takeOut(it); if (why !== 'out') hint(why); else if (it.d.tab !== tab) { tab = it.d.tab; } showTab(); }
            draw();
          }
        }));
        offs.push(stage.on('tap', (e) => { const it = pickItem(e, items.filter((q) => q.g.visible).map((q) => q.g)); select(it); }));
        skipFn = () => { autoRest(); const inb = items.filter((it) => it.where !== 'tray'); trip.packedIds = inb.map((it) => it.d.id); closeAndGo(); };
        api._t = { items, placeMain, placePocket, autoRest, tryDone, stats, select, setFold, refit, draw, putIn, takeOut, showTab, setTab: (t) => { tab = t; showTab(); draw(); } };
        showTab(); draw(); hint('拖一件衣服到行李箱裡', 3600);
      });
    }

    /* ═══ 一之二、名牌、貼紙、吊飾 ═══ */
    function sDeco() {
      return new Promise((next) => {
        clear(); step(0, '名牌、貼紙、吊飾'); lights(true);
        world.add(mesh(cyl(0.9, 0.9, 0.02, 48), cloth('#cdbfa6'), [0, 0.01, 0])); const fl = mesh(new T.PlaneGeometry(8, 8), cloth('#d8cfbf'), [0, 0, 0], [-PI / 2, 0, 0]); fl.castShadow = false; world.add(fl);
        let cg = null; const SPOTS = [[-.12, .56], [.1, .47], [-.06, .33], [.13, .24], [-.13, .17], [.03, .62]];
        function build() { if (cg) { world.remove(cg); W3D.disposeTree(cg); } cg = caseModel(look); cg.rotation.y = -0.28; world.add(cg); }
        function draw() {
          sheet.innerHTML = '<div class="wg-row wg-meta"><span>行李條上的名字：' + esc(lead.name) + '</span><span class="dim">到了機場，要靠這些認出自己的箱子</span></div>' +
            '<div class="wg-pal"><em>顏色</em>' + CASE_COLORS.map((c) => '<button type="button" data-col="' + c + '" class="' + (c === look.color ? 'on' : '') + '" style="--c:' + c + '"></button>').join('') + '</div>' +
            '<div class="wg-pal st"><em>貼紙</em>' + STICKERS.map((k) => '<button type="button" data-st="' + k + '" class="' + (look.stickers.some((s) => s.k === k) ? 'on' : '') + '"></button>').join('') + '</div>' +
            '<div class="wg-pal ch"><em>吊飾</em>' + CHARMS.map((c) => '<button type="button" data-ch="' + c[0] + '" class="' + (c[0] === look.charm ? 'on' : '') + '">' + c[1] + '</button>').join('') + '</div>' +
            '<div class="wg-row wg-btns"><button type="button" class="wg-btn pri" data-a="go">拉著行李去機場</button></div>';
          sheet.querySelectorAll('[data-st]').forEach((b) => { try { b.style.backgroundImage = 'url(' + stickerTex(b.dataset.st).image.toDataURL() + ')'; } catch (e) { b.textContent = '★'; } });
        }
        sheet.onclick = (ev) => {
          const b = ev.target.closest('button'); if (!b) return;
          if (b.dataset.col) look.color = b.dataset.col;
          else if (b.dataset.st) { const k = b.dataset.st, i = look.stickers.findIndex((s) => s.k === k); if (i >= 0) look.stickers.splice(i, 1); else if (look.stickers.length >= 6) { hint('最多貼六張'); return; } else { const sp = SPOTS.find((q) => !look.stickers.some((s) => s.x === q[0] && s.y === q[1])); look.stickers.push({ k, x: sp[0], y: sp[1], r: (hash(k) % 60 - 30) / 100 }); } }
          else if (b.dataset.ch) look.charm = b.dataset.ch;
          else if (b.dataset.a === 'go') { skipFn = null; next(); return; }
          build(); draw();
        };
        offs.push(stage.add((dt, t) => { if (cg) cg.rotation.y = -0.28 + Math.sin(t * 0.5) * 0.12; }));
        cam([0.3, 0.75, 3.1], [0, 0.2, 0], 40); build(); draw(); skipFn = () => { skipFn = null; next(); };
      });
    }

    /* ═══ 二、登機：掃登機證 → 進機艙找位子 → 放隨身行李 ═══ */
    const seat = { row: 11 + hash('row' + lead.id + seedStr) % 6, col: 'A' };
    function cabin() {   // 機艙：地板、弧形艙壁、窗、行李櫃、一排排座位。走道沿 z，機頭在 -z。回傳 { rows:[{ z, seats:{A…F} }], bins }
      const g = new T.Group(), wall = plas('#e9e6df', { roughness: 0.7 }), carpet = cloth('#4a5568'), seatM = cloth('#5b6f86'), seatD = cloth('#47586b'), rows = [];
      const fl = mesh(new T.PlaneGeometry(3.6, 12), carpet, [0, 0, -3], [-PI / 2, 0, 0]); fl.castShadow = false; g.add(fl);
      g.add(mesh(new T.PlaneGeometry(0.5, 12), cloth('#6b5d52'), [0, 0.002, -3], [-PI / 2, 0, 0]));
      [-1, 1].forEach((s) => {
        for (let i = 0; i < 6; i++) { const a0 = i / 6 * 1.25, a1 = (i + 1) / 6 * 1.25, R = 1.95, y0 = 0.55 + Math.sin(a0) * R * 0.86, y1 = 0.55 + Math.sin(a1) * R * 0.86, x0 = s * (0.3 + Math.cos(a0) * R * 0.78), x1 = s * (0.3 + Math.cos(a1) * R * 0.78); const p = mesh(new T.PlaneGeometry(12, Math.hypot(x1 - x0, y1 - y0) + 0.01), wall, [(x0 + x1) / 2, (y0 + y1) / 2, -3], [0, s * -PI / 2, 0]); p.rotation.x = 0; p.rotation.order = 'YXZ'; p.rotation.set(-s * Math.atan2(x1 - x0, y1 - y0) * s, s * -PI / 2, 0); p.castShadow = false; g.add(p); }
        g.add(mesh(rb(0.06, 0.55, 12, 0.01), wall, [s * 1.82, 0.275, -3]));
        g.add(mesh(rb(0.62, 0.36, 12, 0.06), plas('#f0ede6', { roughness: 0.6 }), [s * 1.2, 2.0, -3]));   // 行李櫃
        g.add(mesh(rb(0.5, 0.012, 12, 0.004), W3D.mat.emissive({ color: '#fff3dc', intensity: 1.1 }), [s * 0.95, 1.81, -3]));
      });
      g.add(mesh(new T.PlaneGeometry(1.4, 12), new T.MeshBasicMaterial({ color: '#ece8df' }), [0, 2.28, -3], [PI / 2, 0, 0]));
      for (let r = 0; r < 8; r++) {
        const z = -6.2 + r * 0.84, row = { n: 10 + r, z, seats: {} };
        'ABCDEF'.split('').forEach((cL, ci) => {
          const x = (ci < 3 ? -1.66 + ci * 0.47 : 0.72 + (ci - 3) * 0.47), sg = new T.Group();
          sg.add(mesh(rb(0.42, 0.1, 0.44, 0.03), seatM, [0, 0.43, 0])); sg.add(mesh(rb(0.42, 0.62, 0.09, 0.03), seatM, [0, 0.78, 0.2], [0.12, 0, 0])); sg.add(mesh(rb(0.26, 0.16, 0.07, 0.03), seatD, [0, 1.06, 0.235], [0.12, 0, 0]));
          sg.add(mesh(rb(0.36, 0.34, 0.3, 0.02), plas('#3d4651'), [0, 0.21, 0.02])); sg.position.set(x, 0, z); sg.userData.seat = row.n + cL; g.add(sg); row.seats[cL] = sg;
          if (ci === 0 || ci === 5) { const wx = ci === 0 ? -1.86 : 1.86; g.add(mesh(rb(0.03, 0.3, 0.22, 0.05), W3D.mat.emissive({ color: '#cfe6f6', intensity: 0.9 }), [wx, 1.02, z - 0.1])); }
        });
        const t = label(String(row.n), 0.07, { color: '#f7f3ea', bg: '#4a5568', pad: 0.3, radius: 0.3 }); t.position.set(-0.52, 1.74, z); t.rotation.y = 0; g.add(t); rows.push(row);
      }
      g.add(mesh(rb(3.7, 2.4, 0.08, 0.02), wall, [0, 1.2, -7.1]));
      return { g, rows };
    }
    function bag() { const g = new T.Group(), m = cloth('#8a6f52'); g.add(mesh(rb(0.3, 0.4, 0.17, 0.05), m, [0, 0.2, 0])); g.add(mesh(rb(0.22, 0.16, 0.05, 0.03), cloth('#735b43'), [0, 0.14, 0.1])); g.add(mesh(new T.TorusGeometry(0.05, 0.01, 8, 18, PI), cloth('#5c4735'), [0, 0.4, 0])); return g; }
    function sBoard() {
      return new Promise((next) => {
        clear(); step(1, '登機口'); lights(false);
        const fl = mesh(new T.PlaneGeometry(10, 10), W3D.mat.concrete({ color: '#cfd3d6', repeat: 5 }), [0, 0, 0], [-PI / 2, 0, 0]); fl.castShadow = false; world.add(fl);
        world.add(mesh(rb(5, 3, 0.1, 0.02), plas('#dfe3e6', { roughness: 0.8 }), [0, 1.5, -1.6]));
        const gateSign = label('登機口 ' + (12 + hash(seedStr) % 20) + '・' + (o.from ? o.from + ' → ' : '') + o.city.name, 0.09, { color: '#f7f3ea', bg: '#33475b', pad: 0.4, radius: 0.2 }); gateSign.position.set(0, 2.25, -1.54); world.add(gateSign);
        world.add(mesh(rb(1.2, 2.1, 0.05, 0.01), W3D.mat.emissive({ color: '#bfdcf0', intensity: 0.6 }), [0, 1.05, -1.56]));
        const ped = new T.Group(); ped.add(mesh(rb(0.34, 1.0, 0.3, 0.03), plas('#4a5563'), [0, 0.5, 0])); const glass = mesh(rb(0.26, 0.012, 0.2, 0.004), W3D.mat.emissive({ color: '#e8604f', intensity: 0.9 }), [0, 1.008, 0], [0.5, 0, 0]); ped.add(glass); ped.position.set(-0.52, 0, 0.1); world.add(ped);
        const flaps = [-1, 1].map((s) => { const p = new T.Group(); p.add(mesh(rb(0.36, 0.5, 0.03, 0.01), W3D.mat.clearGlass({ tint: '#9fd0e8' }), [s * -0.18, 0, 0])); p.position.set(s * 0.36 + 0.2, 0.8, 0.1); world.add(p); return p; });
        [-1, 1].forEach((s) => world.add(mesh(rb(0.1, 1.0, 0.5, 0.02), plas('#4a5563'), [s * 0.42 + 0.2, 0.5, 0.1])));
        const pass = new T.Group(); pass.add(mesh(rb(0.2, 0.004, 0.09, 0.002), W3D.mat.paper({ color: '#f7f2e6' }), [0, 0, 0])); pass.add(mesh(rb(0.05, 0.0045, 0.09, 0.002), W3D.mat.paper({ color: '#33475b' }), [-0.075, 0, 0]));
        const t1 = label(seat.row + seat.col, 0.03, { color: '#33475b' }); t1.rotation.x = -PI / 2; t1.position.set(0.035, 0.003, 0.012); pass.add(t1); const t2 = label(lead.name, 0.016, { color: '#6b655b', maxChars: 6 }); t2.rotation.x = -PI / 2; t2.position.set(0.03, 0.003, -0.022); pass.add(t2);
        pass.position.set(0.1, 1.0, 0.75); pass.rotation.x = 0.5; pass.userData.it = { pass: 1 }; world.add(pass);
        cam([0.0, 1.9, 2.6], [-0.15, 0.78, 0.1], 44);
        sheet.innerHTML = '<div class="wg-row wg-meta"><span>座位 ' + seat.row + seat.col + '・靠窗</span><span class="dim">把登機證拖到掃描口</span></div>';
        let held = false, scanned = false;
        async function scan() {
          if (scanned) return; scanned = true; skipFn = null; glass.material = W3D.mat.emissive({ color: '#6fd08a', intensity: 1.2 });
          await W3D.anim.tween(pass.position, [-0.52, 1.06, 0.14], 300); hint('嗶——可以登機了'); W3D.anim.tween(flaps[0].rotation, { y: -1.4 }, 500); await W3D.anim.tween(flaps[1].rotation, { y: 1.4 }, 500);
          await cam([0.2, 1.45, 0.4], [0.2, 1.2, -1.5], 42, 800); await fade(async () => { inCabin(); });
        }
        offs.push(stage.on('drag', (e) => {
          if (e.phase === 'start') { if (pickItem(e, [pass])) { e.capture(); held = true; } }
          else if (held && e.phase === 'move') { const p = stage.pointOnPlane(e.x, e.y, 1.05); if (p) pass.position.set(Math.max(-0.9, Math.min(0.9, p.x)), 1.05, Math.max(-0.2, Math.min(1.1, p.z))); }
          else if (held && e.phase === 'end') { held = false; if (Math.hypot(pass.position.x + 0.52, pass.position.z - 0.1) < 0.3) scan(); else hint('掃描口在左邊那台機器上'); }
        }));
        skipFn = scan;
        /* 機艙：找位子、放行李 */
        function inCabin() {
          clear(); step(1, '找到 ' + seat.row + seat.col); lights(false); stage.scene.background = new T.Color('#cfd6dc');
          const cb = cabin(); world.add(cb.g); const row = cb.rows.find((r) => r.n === seat.row), target = row.seats[seat.col];
          const bg = bag(); bg.position.set(-0.05, 0, row.z + 0.9); bg.userData.it = { bag: 1 }; world.add(bg);
          const door = mesh(rb(0.6, 0.34, 0.03, 0.02), plas('#f6f3ec'), [0, -0.17, 0]); const hinge = new T.Group(); hinge.position.set(-0.9, 2.17, row.z); hinge.add(door); hinge.rotation.x = 0; hinge.rotation.z = 0; world.add(hinge);
          cam([0.05, 1.62, row.z + 3.3], [-0.3, 1.0, row.z - 1.5], 50);
          sheet.innerHTML = '<div class="wg-row wg-meta"><span>座位 ' + seat.row + seat.col + '</span><span class="dim">點一下自己的位子（左邊靠窗那一排）</span></div>';
          let phase = 'seat', hb = false;
          const seats = cb.rows.reduce((a, r) => a.concat(Object.values(r.seats)), []);
          async function found() { phase = 'bag'; hint('就是這裡。把背包放上行李櫃'); sheet.innerHTML = '<div class="wg-row wg-meta"><span>座位 ' + seat.row + seat.col + '</span><span class="dim">把背包往上拖進頭頂的行李櫃</span></div>'; hinge.rotation.z = 0; await W3D.anim.tween(hinge.rotation, { x: -1.5 }, 400); await cam([0.35, 1.5, row.z + 1.9], [-0.6, 1.35, row.z], 52, 700); }
          async function stow() { phase = 'sit'; skipFn = null; await W3D.anim.tween(bg.position, [-1.2, 1.86, row.z], 450); await W3D.anim.tween(hinge.rotation, { x: 0 }, 350); hint('坐下，繫好安全帶'); await wait(500); next(); }
          offs.push(stage.on('tap', (e) => { if (phase !== 'seat') return; const hit = stage.pick(e.x, e.y, seats, { recursive: true }); if (!hit) return; let n = hit.object; while (n && !n.userData.seat) n = n.parent; if (!n) return; if (n === target) found(); else hint('那是 ' + n.userData.seat + '，你的位子是 ' + seat.row + seat.col); }));
          offs.push(stage.on('drag', (e) => {
            if (phase !== 'bag') return;
            if (e.phase === 'start') { if (pickItem(e, [bg])) { e.capture(); hb = true; } }
            else if (hb && e.phase === 'move') { bg.position.y = Math.max(0, Math.min(1.9, bg.position.y - e.dy * 0.004)); bg.position.x = -0.05 - bg.position.y * 0.5; }
            else if (hb && e.phase === 'end') { hb = false; if (bg.position.y > 1.2) stow(); else { W3D.anim.tween(bg.position, [-0.05, 0, row.z + 0.9], 300); hint('再往上一點，放進行李櫃'); } }
          }));
          skipFn = async () => { skipFn = null; if (phase === 'seat') await found(); if (phase === 'bag') await stow(); };
          api._t = { found, stow, target };
        }
        api._t = { scan };
      });
    }

    /* ═══ 三、飛行：遮光板、看書、螢幕、選飛機餐、看雲海 ═══ */
    function sFly() {
      return new Promise((next) => {
        clear(); step(2, '飛往' + o.city.name); stage.scene.background = new T.Color('#1d2733');
        world.add(W3D.light.fill({ sky: '#e9eef5', ground: '#6c7684', intensity: 0.55 })); const sun = W3D.light.key({ pos: [1.2, 2.4, 1.0], target: [-0.6, 0.9, -0.3], intensity: 1.7, color: '#ffe9c7', area: 2 }); world.add(sun);
        const wall = plas('#e9e6df', { roughness: 0.7 }), seatM = cloth('#5b6f86');
        world.add(mesh(rb(0.08, 2.4, 3, 0.02), wall, [-1.0, 1.2, 0])); world.add(mesh(new T.PlaneGeometry(3, 3), cloth('#4a5568'), [0, 0, 0], [-PI / 2, 0, 0]));
        // 窗：窗框、窗外的天空與雲、可以拉的遮光板
        const win = new T.Group(); win.position.set(-0.955, 1.14, -0.4);
        win.add(mesh(rb(0.03, 0.5, 0.36, 0.08), plas('#f4f1ea'), [0, 0, 0]));
        const wcv = document.createElement('canvas'); wcv.width = 96; wcv.height = 128; const wtex = new T.CanvasTexture(wcv); wtex.colorSpace = T.SRGBColorSpace;
        const sky = mesh(new T.PlaneGeometry(0.3, 0.42), new T.MeshBasicMaterial({ map: wtex }), [0.018, 0, 0], [0, PI / 2, 0]); sky.castShadow = false; win.add(sky);
        const cl = []; for (let i = 0; i < 11; i++) cl.push({ x: (i * 37) % 130, y: 78 + (i % 5) * 9, r: 14 + (i % 4) * 5, v: 5 + (i % 3) * 2.5 });
        function drawSky(dt) {   // 窗外：上面藍、地平線發白，下面一整片往後流的雲海
          const c = wcv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#4f93d2'); g.addColorStop(0.5, '#b9dcf2'); g.addColorStop(0.62, '#f7f1e2'); g.addColorStop(1, '#e9e2d4'); c.fillStyle = g; c.fillRect(0, 0, 96, 128);
          cl.forEach((q, i) => { q.x -= dt * q.v; if (q.x < -30) q.x = 126; c.fillStyle = i % 2 ? '#ffffff' : '#f4eee2'; c.beginPath(); c.ellipse(q.x, q.y, q.r * 1.7, q.r * 0.62, 0, 0, 7); c.fill(); });
          c.fillStyle = '#c9cdd2'; c.beginPath(); c.moveTo(96, 96); c.lineTo(40, 112); c.lineTo(96, 128); c.closePath(); c.fill();   // 機翼的一角
          wtex.needsUpdate = true;
        }
        const shd = mesh(rb(0.012, 0.44, 0.32, 0.004), plas('#e2ddd2'), [0.03, 0.44, 0]); shd.userData.it = { shade: 1 }; win.add(shd); win.add(mesh(rb(0.02, 0.02, 0.1, 0.006), plas('#c9c3b6'), [0.04, 0.22, 0])); world.add(win);
        let sh = 0.0;   // 0 全開、1 全關
        const setShade = (v) => { sh = Math.max(0, Math.min(1, v)); shd.position.y = 0.44 - sh * 0.44; sun.intensity = 1.7 * (1 - sh * 0.6); };
        // 前座椅背：螢幕、小桌板
        const back = new T.Group(); back.position.set(-0.52, 0, -0.78); back.add(mesh(rb(0.46, 1.0, 0.1, 0.04), seatM, [0, 0.72, 0])); back.add(mesh(rb(0.3, 0.2, 0.08, 0.04), cloth('#47586b'), [0, 1.24, 0]));
        const scv = document.createElement('canvas'); scv.width = 256; scv.height = 160; const stex = new T.CanvasTexture(scv); stex.colorSpace = T.SRGBColorSpace;
        const scr = mesh(rb(0.3, 0.19, 0.012, 0.006), new T.MeshBasicMaterial({ map: stex }), [0, 0.93, 0.056]); scr.userData.it = { screen: 1 }; back.add(scr); back.add(mesh(rb(0.33, 0.22, 0.01, 0.01), plas('#23272c'), [0, 0.93, 0.05]));
        const tray = mesh(rb(0.42, 0.016, 0.26, 0.008), plas('#d9d5cb'), [0, 0.66, 0.2]); back.add(tray); world.add(back);
        const book = new T.Group(); book.add(mesh(rb(0.15, 0.022, 0.2, 0.004), W3D.mat.paper({ color: '#7b505b' }), [0, 0, 0])); book.add(mesh(rb(0.144, 0.018, 0.194, 0.003), W3D.mat.paper({ color: '#f1ebdc' }), [0.004, 0, 0])); book.position.set(-0.6, 0.682, -0.56); book.rotation.y = 0.2; book.userData.it = { book: 1 }; world.add(book);
        const mealG = new T.Group(); mealG.position.set(-0.44, 0.672, -0.57); world.add(mealG);
        world.add(mesh(rb(0.46, 0.1, 0.46, 0.04), seatM, [-0.52, 0.4, 0.2])); world.add(mesh(rb(0.05, 0.2, 0.44, 0.02), plas('#3d4651'), [-0.26, 0.56, 0.2]));
        cam([-0.22, 1.3, 0.62], [-0.72, 0.98, -0.52], 66);
        let mode = 0, prog = 0.3, meal = null;
        function drawScreen(t) {
          const c = scv.getContext('2d'); c.fillStyle = '#10161d'; c.fillRect(0, 0, 256, 160);
          if (mode === 0) {   // 航線圖
            c.fillStyle = '#1c2a38'; c.fillRect(0, 0, 256, 160); c.strokeStyle = '#3b566f'; c.lineWidth = 1; for (let i = 1; i < 8; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, 160); c.stroke(); } for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(0, i * 32); c.lineTo(256, i * 32); c.stroke(); }
            c.strokeStyle = '#e8c58a'; c.lineWidth = 2; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(40, 112); c.quadraticCurveTo(128, 20, 216, 96); c.stroke(); c.setLineDash([]);
            const u = prog, x = (1 - u) * (1 - u) * 40 + 2 * (1 - u) * u * 128 + u * u * 216, y = (1 - u) * (1 - u) * 112 + 2 * (1 - u) * u * 20 + u * u * 96;
            c.fillStyle = '#f7f3ea'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); c.fillStyle = '#e8c58a'; c.beginPath(); c.arc(40, 112, 4, 0, 7); c.arc(216, 96, 4, 0, 7); c.fill();
            c.fillStyle = '#f7f3ea'; c.font = '600 15px sans-serif'; c.fillText(o.city.name, 190, 122); c.font = '12px sans-serif'; c.fillStyle = '#9fb4c8'; c.fillText('還有 ' + Math.max(5, Math.round((1 - prog) * 150)) + ' 分鐘', 14, 22);
          } else if (mode === 1) {   // 一部沒有劇情的片子：會動的色塊
            for (let i = 0; i < 6; i++) { c.fillStyle = ['#e8a87c', '#85a9c9', '#c38d9e', '#9fc7a6', '#f1d48a', '#7f8fb0'][i]; const x = 128 + Math.sin(t * 0.6 + i * 1.7) * 90, y = 80 + Math.cos(t * 0.45 + i * 2.3) * 50, r = 22 + Math.sin(t + i) * 8; c.globalAlpha = 0.8; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } c.globalAlpha = 1;
          } else { c.fillStyle = '#0c0f13'; c.fillRect(0, 0, 256, 160); }
          stex.needsUpdate = true;
        }
        function showMeal(name) {
          while (mealG.children.length) { const k = mealG.children[0]; mealG.remove(k); W3D.disposeTree(k); }
          const cols = { '雞肉飯': ['#f3ead2', '#c98a55'], '牛肉麵': ['#e9d6a8', '#8a5a3c'], '素食餐': ['#d6e3c0', '#7fa06a'], '海鮮義大利麵': ['#f1dfb8', '#e08a70'] }[name] || ['#f3ead2', '#c98a55'];
          mealG.add(mesh(rb(0.3, 0.012, 0.2, 0.006), plas('#ece7dc'), [0, 0, 0])); mealG.add(mesh(rb(0.15, 0.03, 0.12, 0.01), plas('#fbfaf5'), [-0.06, 0.02, 0])); mealG.add(mesh(rb(0.135, 0.008, 0.105, 0.004), cloth(cols[0]), [-0.06, 0.036, 0])); mealG.add(mesh(rb(0.07, 0.012, 0.06, 0.004), cloth(cols[1]), [-0.075, 0.042, 0.01]));
          mealG.add(mesh(cyl(0.028, 0.022, 0.05, 16), W3D.mat.clearGlass({ tint: '#f1c58a' }), [0.09, 0.03, -0.05])); mealG.add(mesh(rb(0.06, 0.02, 0.06, 0.006), plas('#f6efdd'), [0.085, 0.016, 0.05])); book.visible = false;
        }
        function draw() {
          sheet.innerHTML = '<div class="wg-row wg-meta"><span>' + (o.from ? esc(o.from) + ' → ' : '') + esc(o.city.name) + '</span><span class="dim">窗、螢幕、書都可以碰</span></div>' +
            '<div class="wg-row wg-btns"><button type="button" class="wg-btn" data-a="meal">' + (meal ? '飛機餐：' + esc(meal) : '餐車來了，選飛機餐') + '</button><button type="button" class="wg-btn pri" data-a="land"' + (meal ? '' : ' disabled') + '>準備降落</button></div>' +
            '<div class="wg-mates">' + chars.slice(1).map((c) => '<span><b>' + esc(c.name) + '</b>選了' + esc(trip.meal[c.id]) + '</span>').join('') + '</div>';
        }
        function mealCard() { card.className = 'wg-card on'; card.innerHTML = '<h3>今天的飛機餐</h3><p>空服員把餐車推到這一排。</p>' + MEALS.map((m) => '<button type="button" data-meal="' + m + '">' + m + '</button>').join(''); }
        card.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.meal) { meal = b.dataset.meal; trip.meal[lead.id] = meal; showMeal(meal); } card.className = 'wg-card'; draw(); };
        sheet.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.a === 'meal') mealCard(); else if (b.dataset.a === 'land' && meal) { skipFn = null; next(); } };
        let hs = false;
        offs.push(stage.on('drag', (e) => { if (e.phase === 'start') { const it = pickItem(e, [shd, win]); const hit = stage.pick(e.x, e.y, [win], { recursive: true }); if (it || hit) { e.capture(); hs = true; } } else if (hs && e.phase === 'move') setShade(sh + e.dy * 0.006); else if (e.phase === 'end') hs = false; }));
        offs.push(stage.on('tap', (e) => {
          const it = pickItem(e, [scr, book, shd]);
          if (!it) { if (stage.pick(e.x, e.y, [win], { recursive: true })) { hint(sh > 0.5 ? '遮光板拉下來了' : '雲海在機翼下面鋪到天邊'); } return; }
          if (it.screen) { mode = (mode + 1) % 3; hint(['航線圖', '隨便放一部片', '螢幕關掉'][mode]); }
          else if (it.book) { card.className = 'wg-card on'; card.innerHTML = '<h3>翻開書</h3><p>' + esc(o.city.note || ('再過一會兒就到' + o.city.name + '了。書看了兩頁，又抬頭看了一眼窗外。')) + '</p><button type="button">闔上</button>'; }
          else if (it.shade) setShade(sh > 0.5 ? 0 : 1);
        }));
        offs.push(stage.add((dt, t) => { prog = Math.min(0.96, prog + dt * 0.004); drawSky(dt); drawScreen(t); }));
        skipFn = () => { skipFn = null; next(); };
        api._t = { setShade, mealCard, pick: (m) => { meal = m; trip.meal[lead.id] = m; showMeal(m); draw(); }, tapScreen: () => { mode = (mode + 1) % 3; } };
        draw(); hint('遮光板可以上下拉', 3200);
      });
    }

    /* ═══ 四、抵達：領行李、換錢、看怎麼進市區 ═══ */
    function sArrive() {
      return new Promise((next) => {
        clear(); step(3, '領行李'); stage.scene.background = new T.Color('#d5d9dc'); lights(false);
        const fl = mesh(new T.PlaneGeometry(12, 12), W3D.mat.concrete({ color: '#d6d8d8', repeat: 6 }), [0, 0, 0], [-PI / 2, 0, 0]); fl.castShadow = false; world.add(fl);
        // 轉盤：長圓形的輸送帶
        const A = 1.25, Rr = 0.62, belt = new T.Group(), rub = plas('#3a3d42', { roughness: 0.8 });
        const sh2 = new T.Shape(); sh2.moveTo(-A, -Rr - 0.3); sh2.lineTo(A, -Rr - 0.3); sh2.absarc(A, 0, Rr + 0.3, -PI / 2, PI / 2, false); sh2.lineTo(-A, Rr + 0.3); sh2.absarc(-A, 0, Rr + 0.3, PI / 2, PI * 1.5, false);
        const hole = new T.Path(); hole.moveTo(-A, -Rr + 0.3); hole.lineTo(A, -Rr + 0.3); hole.absarc(A, 0, Rr - 0.3, -PI / 2, PI / 2, false); hole.lineTo(-A, Rr - 0.3); hole.absarc(-A, 0, Rr - 0.3, PI / 2, PI * 1.5, false); sh2.holes.push(hole);
        const bm = mesh(new T.ExtrudeGeometry(sh2, { depth: 0.32, bevelEnabled: false, curveSegments: 20 }), rub, [0, 0.32, 0], [PI / 2, 0, 0]); belt.add(bm);
        belt.add(mesh(rb(A * 2 - 0.2, 0.9, Rr * 2 - 0.7, 0.05), W3D.mat.brushedMetal({ color: '#c9ccce' }), [0, 0.45, 0])); world.add(belt);
        const board = label('行李提領・' + o.city.name, 0.09, { color: '#f7f3ea', bg: '#33475b', pad: 0.4, radius: 0.2 }); board.position.set(0, 1.2, 0); world.add(board);
        const LEN = 4 * A + 2 * PI * Rr; const at = (s) => { s = ((s % LEN) + LEN) % LEN; if (s < 2 * A) return [-A + s, Rr, 0]; s -= 2 * A; if (s < PI * Rr) { const a = PI / 2 - s / Rr; return [A + Math.cos(a) * Rr, Math.sin(a) * Rr, -s / Rr]; } s -= PI * Rr; if (s < 2 * A) return [A - s, -Rr, PI]; s -= 2 * A; const a2 = -PI / 2 - s / Rr; return [-A + Math.cos(a2) * Rr, Math.sin(a2) * Rr, PI - s / Rr]; };
        const r = rng(hash(seedStr + 'belt')), others = [];
        const mine = caseModel(look); const mates = chars.slice(1).map((c) => caseModel({ color: CASE_COLORS[hash(c.id) % CASE_COLORS.length], stickers: [], charm: 'none', name: c.name }));
        const all = [mine].concat(mates); for (let i = all.length; i < 7; i++) all.push(caseModel({ color: ['#6b7280', '#2f3338', '#8c7a66', '#52606d', '#9aa39a'][Math.floor(r() * 5)], stickers: [], charm: 'none', name: '' }, true));
        const order2 = all.map((c, i) => i).sort(() => r() - 0.5);
        all.forEach((c, i) => { const w = new T.Group(); c.rotation.x = -PI / 2; c.position.set(0, 0.14, 0.36); w.add(c); w.userData.it = { cs: i }; w.userData.s = order2[i] * (LEN / all.length); c.scale.setScalar(0.9); world.add(w); others.push(w); });
        cam([0, 3.4, 4.1], [0, 0.2, 0.55], 46);
        sheet.innerHTML = '<div class="wg-row wg-meta"><span>行李一件一件轉出來了</span><span class="dim">點自己的那一個（看顏色、貼紙和吊飾）</span></div>';
        let got = false, speed = 0.42;
        offs.push(stage.add((dt) => { others.forEach((w) => { if (w.userData.taken) return; w.userData.s += dt * speed; const p = at(w.userData.s); w.position.set(p[0], 0.33, p[1]); w.rotation.y = p[2]; }); }));
        async function take() {
          if (got) return; got = true; skipFn = null; const w = others[0]; w.userData.taken = 1; hint('找到了，是這一個');
          await W3D.anim.tween(w.position, [0, 0.33, 1.75], 600); W3D.anim.tween(mine.rotation, { x: 0 }, 500); W3D.anim.tween(mine.position, [0, -0.33, 0], 500); await W3D.anim.tween(w.rotation, { y: 0.3 }, 500);
          exchange();
        }
        offs.push(stage.on('tap', (e) => { if (got) return; const it = pickItem(e, others); if (!it) return; if (it.cs === 0) take(); else hint(it.cs <= mates.length ? '那是' + chars[it.cs].name + '的箱子' : '這個不是，再看看貼紙和吊飾'); }));
        function exchange() {
          step(3, '換錢'); const cur = o.city.currency || '¥';
          card.className = 'wg-card on'; card.innerHTML = '<h3>兌換處</h3><p>換一點當地的現金。之後吃飯、搭車、買東西都從這裡扣。</p>' + [1500, 3000, 5000].map((v) => '<button type="button" data-cash="' + v + '">' + cur + ' ' + v + '<small>' + (v === 1500 ? '省著點花' : v === 3000 ? '剛剛好' : '想買就買') + '</small></button>').join('');
        }
        function ways() {
          step(3, '進市區'); card.className = 'wg-card on'; card.innerHTML = '<h3>怎麼去旅館</h3><p>大廳的看板上列著幾種走法。</p>' + WAYS.map((w) => '<button type="button" data-way="' + w.k + '">' + w.n + '<small>' + w.min + ' 分鐘・' + (o.city.currency || '¥') + ' ' + w.fare + '・' + w.say + '</small></button>').join('');
        }
        card.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.cash) { trip.cash = +b.dataset.cash; ways(); } else if (b.dataset.way) { trip.transport = b.dataset.way; card.className = 'wg-card'; next(); } };
        skipFn = () => { skipFn = null; if (!got) { got = true; } card.className = 'wg-card'; next(); };
        api._t = { take, exchange, ways };
      });
    }

    /* ═══ 五、旅館：把東西放進衣櫃、抽屜、浴室、書桌 ═══ */
    function sHotel() {
      return new Promise((next) => {
        clear(); step(4, '旅館房間'); stage.scene.background = new T.Color('#e6dfd2'); lights(true);
        const fl = mesh(new T.PlaneGeometry(8, 8), W3D.mat.oak({ repeat: 16 }), [0, 0, 0], [-PI / 2, 0, 0]); fl.castShadow = false; world.add(fl);
        world.add(mesh(rb(6, 3, 0.1, 0.01), W3D.mat.plaster({ color: '#efe8da' }), [0, 1.5, -1.25]));
        const wood = W3D.mat.walnut({ repeat: 2 }), oak = W3D.mat.oak({ repeat: 2 });
        // 衣櫃（左）：門開著，一根吊桿、一層擱板
        const wr = new T.Group(); wr.position.set(-0.62, 0, -0.9);
        [[0, 0.02, 0, 0.9, 0.04, 0.5], [0, 1.88, 0, 0.9, 0.04, 0.5], [-0.43, 0.95, 0, 0.04, 1.9, 0.5], [0.43, 0.95, 0, 0.04, 1.9, 0.5], [0, 0.95, -0.24, 0.9, 1.9, 0.02], [0, 1.5, 0, 0.82, 0.03, 0.46]].forEach((q) => wr.add(mesh(rb(q[3], q[4], q[5], 0.006), wood, [q[0], q[1], q[2]])));
        wr.add(mesh(cyl(0.012, 0.012, 0.82, 10), W3D.mat.brushedMetal({ color: '#cfcac0' }), [0, 1.36, 0.02], [0, 0, PI / 2]));
        [-1, 1].forEach((s) => wr.add(mesh(rb(0.44, 1.86, 0.03, 0.006), wood, [s * 0.5, 0.95, 0.44], [0, s * -1.45, 0]))); world.add(wr);
        // 抽屜櫃（中）：三個抽屜拉開
        const dr = new T.Group(); dr.position.set(0.52, 0, -0.92); dr.add(mesh(rb(0.8, 0.78, 0.44, 0.01), oak, [0, 0.39, 0]));
        [0, 1, 2].forEach((i) => { const y = 0.14 + i * 0.24; dr.add(mesh(rb(0.72, 0.03, 0.4, 0.004), oak, [0, y - 0.07, 0.24 + i * 0.02])); dr.add(mesh(rb(0.74, 0.18, 0.03, 0.006), oak, [0, y, 0.45 + i * 0.02])); dr.add(mesh(rb(0.12, 0.016, 0.02, 0.006), W3D.mat.brass({ polish: 0.6 }), [0, y, 0.47 + i * 0.02])); }); world.add(dr);
        // 浴室層板與鏡子（抽屜櫃上方）、抽屜櫃的檯面當書桌、鞋墊（衣櫃前面）
        world.add(mesh(rb(0.7, 0.03, 0.2, 0.006), W3D.mat.marble({ tone: 'white', polish: 0.6 }), [0.52, 1.5, -1.08])); world.add(mesh(rb(0.46, 0.5, 0.02, 0.01), plas('#cfdde2', { roughness: 0.12 }), [0.52, 1.9, -1.18])); world.add(mesh(rb(0.5, 0.54, 0.012, 0.01), oak, [0.52, 1.9, -1.19]));
        world.add(mesh(rb(0.6, 0.012, 0.36, 0.004), cloth('#8c8273'), [-0.62, 0.006, -0.2]));
        const ZL = [['wardrobe', '衣櫃', [-0.62, 2.05, -0.66]], ['drawer', '抽屜', [0.52, 0.5, -0.36]], ['bath', '浴室層板', [0.52, 1.68, -1.0]], ['desk', '檯面', [0.9, 0.92, -0.7]], ['mat', '鞋墊', [-0.62, 0.14, 0.06]]];
        ZL.forEach((z) => { const t = label(z[1], 0.1, { color: '#6b5a48', bg: '#f6efdf', pad: 0.3, radius: 0.3 }); t.position.set(z[2][0], z[2][1], z[2][2]); world.add(t); });
        // 行李架上攤開的行李箱與裡面的東西
        const oc = openCase(look.color); oc.g.position.set(0, 0.42, 1.05); oc.g.rotation.y = PI / 2; oc.g.scale.setScalar(0.9); world.add(oc.g);
        world.add(mesh(rb(0.7, 0.04, 0.9, 0.01), wood, [0, 0.4, 1.05])); [[-0.3, -0.38], [0.3, -0.38], [-0.3, 0.38], [0.3, 0.38]].forEach((q) => world.add(mesh(rb(0.03, 0.4, 0.03, 0.006), wood, [q[0], 0.2, 1.05 + q[1]])));
        const ids = trip.packedIds && trip.packedIds.length ? trip.packedIds : ITEMS.filter((d) => trip.pack[lead.id].items.indexOf(d.n) >= 0).map((d) => d.id), foldedIds = trip.pack[lead.id].folded || [];
        const where = (d) => d.zone === 'shoes' ? 'mat' : d.zone === 'wash' ? 'bath' : d.zone === 'tech' || d.id === 'book' ? 'desk' : d.kind === 'shirt' || d.kind === 'coat' || d.id === 'hat' || d.id === 'scarf' || d.id === 'umb' ? 'wardrobe' : 'drawer';
        const cnt = { wardrobe: 0, drawer: 0, bath: 0, desk: 0, mat: 0 }, items = [];
        ids.forEach((id, i) => {
          const d = ITEMS.find((q) => q.id === id), mm = itemMesh(d), g = new T.Group(), fold = !!mm.fold; g.add(fold ? mm.fold : mm.open); const it = { d, g, mm, to: where(d), done: false }; g.userData.it = it;
          const col = i % 3, rowi = Math.floor(i / 3) % 3, lay = Math.floor(i / 9); g.position.set(-0.3 + col * 0.3, 0.46 + lay * 0.07 + rowi * 0.004, 0.82 + rowi * 0.2); g.scale.setScalar(0.85); world.add(g); items.push(it);
        });
        cam([-0.05, 2.2, 4.5], [-0.05, 0.72, 0.2], 54);
        function slot(it) {
          const k = cnt[it.to]++, d = it.d;
          if (it.to === 'wardrobe') { if (d.kind === 'shirt' || d.kind === 'coat') return { p: [-0.92 + (k % 5) * 0.15, 1.36 - d.d * 0.5 - 0.02, -0.88], r: [PI / 2, PI / 2, 0], hang: 1 }; return { p: [-0.88 + (k % 4) * 0.17, 1.53, -0.9], r: [0, 0, 0] }; }
          if (it.to === 'drawer') return { p: [0.34 + (k % 2) * 0.36, 0.1 + Math.floor(k / 2) % 3 * 0.24, -0.68 + Math.floor(k / 2) % 3 * 0.02], r: [0, 0, 0] };
          if (it.to === 'bath') return { p: [0.3 + k * 0.2, 1.515, -1.08], r: [0, 0, 0] };
          if (it.to === 'desk') return { p: [0.24 + (k % 4) * 0.18, 0.78, -1.0 + Math.floor(k / 4) * 0.14], r: [0, 0, 0] };
          return { p: [-0.78 + k * 0.3, 0.012, -0.2], r: [0, PI / 2, 0] };
        }
        async function put(it) {
          if (it.done) return; it.done = true; const s = slot(it);
          if (s.hang) { it.g.remove(it.g.children[0]); it.g.add(it.mm.open); it.g.add(mesh(new T.TorusGeometry(0.02, 0.003, 6, 14, PI), W3D.mat.brushedMetal({ color: '#cfcac0' }), [0, 0.012, -it.d.d / 2 - 0.02], [-PI / 2, 0, 0])); }
          W3D.anim.tween(it.g.rotation, { x: s.r[0], y: s.r[1], z: s.r[2] }, 420); await W3D.anim.tween(it.g.position, s.p, 480, { ease: 'outCubic' }); draw();
          if (items.every((q) => q.done)) { skipFn = null; hint('都放好了'); }
        }
        function draw() {
          const left = items.filter((q) => !q.done).length;
          sheet.innerHTML = '<div class="wg-row wg-meta"><span>' + (left ? '還有 ' + left + ' 樣沒放' : '行李都歸位了') + '</span><span class="dim">拖到衣櫃、抽屜、浴室層板、書桌或鞋墊</span></div>' +
            '<div class="wg-row wg-btns">' + (left ? '<button type="button" class="wg-btn" data-a="all">幫我全部放好</button>' : '') + '<button type="button" class="wg-btn pri" data-a="go">' + (left ? '先這樣，出門' : '放下行李，出門') + '</button></div>';
        }
        sheet.onclick = async (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.a === 'all') { for (const it of items) { if (!it.done) { put(it); await wait(70); } } } else if (b.dataset.a === 'go') { skipFn = null; next(); } };
        let held = null, home = null;
        const zoneAt = (x, y) => { let best = null, bd = 1e9; ZL.forEach((z) => { const s = stage.toScreen(new T.Vector3(z[2][0], z[2][1] - 0.25, z[2][2])), r2 = stage.el.getBoundingClientRect(), d = Math.hypot(s.x + r2.left - x, s.y + r2.top - y); if (d < bd) { bd = d; best = z[0]; } }); return bd < 150 ? best : null; };
        offs.push(stage.on('drag', (e) => {
          if (e.phase === 'start') { const it = pickItem(e, items.filter((q) => !q.done).map((q) => q.g)); if (!it) return; e.capture(); held = it; home = it.g.position.clone(); }
          else if (held && e.phase === 'move') { const p = stage.pointOnPlane(e.x, e.y, 0.95); if (p) held.g.position.set(p.x, 0.95, Math.min(1.5, p.z)); }
          else if (held && e.phase === 'end') { const it = held, z = zoneAt(e.x, e.y); held = null; if (z === it.to) put(it); else { W3D.anim.tween(it.g.position, [home.x, home.y, home.z], 300); const nm = ZL.find((q) => q[0] === it.to)[1]; hint(z ? it.d.n + '放' + nm + '比較好' : '拖到上面的家具那裡'); } }
        }));
        skipFn = () => { skipFn = null; next(); };
        api._t = { items, put, zoneAt };
        draw(); hint('把行李箱裡的東西拖到該放的地方', 3600);
      });
    }

    (async function flow() {
      try {
        await sPack(); await fade(async () => { }); await sDeco(); await fade(async () => { }); await sBoard(); await fade(async () => { }); await sFly(); await fade(async () => { }); await sArrive(); await fade(async () => { }); await sHotel();
      } catch (e) { try { console.error(e); } catch (e2) { /* 略過 */ } }
      skipFn = null; finish();
    })();
    // 軟體繪圖等待第一幀時仍然可以操作上方的跳過按鈕。
    if (stage.canvas.style.visibility === 'hidden') {
      const status = loading(stage.el);
      stage.warm().then(() => status.remove());
    }
    api._trip = trip; api._skipAll = () => { finish(); };
  });
}
const api = { run, ITEMS, climate, autoPack, habit };
window.WanderGo = api;
export default api;
