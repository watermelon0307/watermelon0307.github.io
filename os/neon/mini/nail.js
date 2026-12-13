// 新霓市・美甲小遊戲（NeonMini.nail）：free 自由設計、order 接客人的單
// 用法：NeonMini.nail.open({ H, mode: 'order', arg: { level: 1–3 }, order: { want, who: { n, face }, spec }, reward: function (score) { return { coin: 工資 }; }, onDone: function (res) {} })
//   free   真的設計器：五片指甲，選甲型、底色（色卡＋凝膠色盤混色）、漸層與技法（法式、貓眼、玻璃感）、彩繪筆刷、貼紙與立體飾品、亮粉、封層，
//          最後放進美甲燈固化。作品存進 NeonLib.works（kind 'nail'，data 是參數，不存圖），分數看完成度。arg.work＝從哪一件作品接著改。
//   order  預約本選客人（呼叫端有給 order 就用那一位）→ 讀需求（顏色、款式、預算、時間，難度高還有重點指、不要的東西、甲型、封層）→
//          限時設計 → 固化 → 顧客評價 → 整理工作台 → 結帳（工資由呼叫端的 reward(score) 發）。分數＝手藝 45%＋符合度 55%。
//   order.spec 的鍵（都可省略）：color／color2（pink red orange yellow green blue purple white nude black）、style（solid grad cat french bow pearl star glass jirai sweet custom）、
//          shape（round square oval almond coffin stiletto）、top（gloss matte jelly）、avoid（glitter 3d dark）、accent { finger 0–4, item 飾品鍵 }、budget（NC）、time（秒）。
// 外殼（說明卡、暫停、離開、結算）由 mini/kit.js 處理；這個檔只有規則（R，純函式）、畫圖和操作。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : this;
  var NM = W.NeonMini = W.NeonMini || {}, K = NM.kit;
  if (!K) { if (W.console) console.warn('[新霓市小遊戲] mini/nail.js 需要先載入 mini/kit.js'); return; }
  var KR = K.R, clamp = K.clamp, TAU = Math.PI * 2;
  function el(t, a, k) { return K.el(t, a, k); }
  function mmss(sec) { sec = Math.max(0, Math.ceil(Number(sec) || 0)); return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
  function int(v, a, b) { v = Math.round(Number(v)); if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }

  // ===================== 規則（純函式；Node 測試也能跑） =====================
  var R = {};
  var A64 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_', A16 = '0123456789abcdef';
  var FINGERS = ['拇指', '食指', '中指', '無名指', '小指'];
  // 指甲色卡：[色碼, 名稱, 色系]
  var PAL = [['#FFC2D6', '櫻花粉', 'pink'], ['#FF8FB3', '蜜桃粉', 'pink'], ['#FF4F9A', '桃紅', 'pink'], ['#E0314B', '莓果紅', 'red'], ['#8E1B3A', '酒紅', 'red'], ['#FF8A5C', '珊瑚橘', 'orange'], ['#FFE08A', '奶油黃', 'yellow'], ['#9BE3C3', '薄荷綠', 'green'],
    ['#8FD0FF', '天空藍', 'blue'], ['#27397A', '海軍藍', 'blue'], ['#C9A7FF', '薰衣草紫', 'purple'], ['#7B4BC9', '葡萄紫', 'purple'], ['#FFF8F2', '牛奶白', 'white'], ['#EBC2A8', '裸膚色', 'nude'], ['#C99B7D', '奶茶色', 'nude'], ['#1B1B22', '墨黑', 'black']];
  var FAMS = { pink: '粉色', red: '紅色', orange: '橘色', yellow: '黃色', green: '綠色', blue: '藍色', purple: '紫色', white: '白色', nude: '裸色', black: '黑色' };
  var FAMPICK = { pink: 1, red: 3, orange: 5, yellow: 6, green: 7, blue: 8, purple: 10, white: 12, nude: 13, black: 15 };   // 每個色系的代表色（色卡編號）
  // 甲型：len 長度（1＝最長）、top 指尖寬、tip 指尖收窄的範圍、p 圓弧的指數（2＝橢圓、1＝直線）
  var SHAPES = [{ k: 'round', n: '圓形', len: 0.64, top: 0, tip: 0.36, p: 2 }, { k: 'square', n: '方形', len: 0.7, top: 0.84, tip: 0.07, p: 2 }, { k: 'oval', n: '橢圓形', len: 0.8, top: 0, tip: 0.5, p: 2 },
    { k: 'almond', n: '杏仁形', len: 0.92, top: 0, tip: 0.74, p: 1.55 }, { k: 'coffin', n: '梯形', len: 0.94, top: 0.46, tip: 0.7, p: 1.05 }, { k: 'stiletto', n: '尖形', len: 1, top: 0.03, tip: 0.84, p: 1.12 }];
  var FXS = [{ k: 'none', n: '不加', p: 0 }, { k: 'grad', n: '漸層', p: 12 }, { k: 'french', n: '法式', p: 10 }, { k: 'cat', n: '貓眼', p: 18 }, { k: 'glass', n: '玻璃感', p: 15 }];
  var DIRS = [['↓', '從指尖暈下來'], ['↑', '從甲根暈上去'], ['↘', '斜斜地暈'], ['◎', '中間暈開']];
  var DECALS = [{ k: 'star', n: '星星', p: 6 }, { k: 'moon', n: '月亮', p: 6 }, { k: 'heart', n: '愛心', p: 6 }, { k: 'flower', n: '小花', p: 6 }, { k: 'butterfly', n: '蝴蝶', p: 8 },
    { k: 'bow', n: '蝴蝶結', p: 16, d3: 1 }, { k: 'pearl', n: '珍珠', p: 10, d3: 1 }, { k: 'gem', n: '水鑽', p: 14, d3: 1 }];
  var TINTS = [['#F6D36B', '金'], ['#DDE3F0', '銀'], ['#FFFFFF', '白'], ['#FF7FB5', '粉'], ['#24222E', '黑']];
  var GLITS = [['#F6D36B', '金'], ['#E9EDF7', '銀'], ['#FF9CCB', '粉'], ['#8FE3FF', '藍'], ['#C9A7FF', '極光']];
  var GLD = [{ n: '不撒', p: 0 }, { n: '薄撒', p: 6 }, { n: '滿版', p: 10 }, { n: '指尖', p: 8 }];
  var TOPS = [{ k: 'none', n: '不上', p: 0 }, { k: 'gloss', n: '亮面', p: 10 }, { k: 'matte', n: '霧面', p: 12 }, { k: 'jelly', n: '水光', p: 15 }];
  // 款式庫（規格書的十一種）
  var STYLES = [{ k: 'solid', n: '純色', e: '💅' }, { k: 'grad', n: '漸層', e: '🌈' }, { k: 'cat', n: '貓眼', e: '🐱' }, { k: 'french', n: '法式', e: '🤍' }, { k: 'bow', n: '蝴蝶結', e: '🎀' }, { k: 'pearl', n: '珍珠', e: '⚪' },
    { k: 'star', n: '星月', e: '🌙' }, { k: 'glass', n: '玻璃感', e: '🧊' }, { k: 'jirai', n: '地雷系', e: '🖤' }, { k: 'sweet', n: '夢幻甜系', e: '🍬' }, { k: 'custom', n: '自訂圖案', e: '🖌️' }];
  var AVOID = { glitter: '不要亮粉', '3d': '不要立體飾品', dark: '不要深色' };
  var LIM = { decals: 6, strokes: 10, pts: 80, mix: 12, data: 1500 };
  var BASE_P = 20, PAINT_P = 15;
  function byK(list, k) { for (var i = 0; i < list.length; i++) if (list[i].k === k) return i; return -1; }
  function styleN(k) { var i = byK(STYLES, k); return i < 0 ? '' : STYLES[i].n; }
  R.A64 = A64; R.FINGERS = FINGERS; R.PALETTE = PAL; R.FAMS = FAMS; R.FAMPICK = FAMPICK; R.SHAPES = SHAPES; R.FXS = FXS; R.DIRS = DIRS; R.DECALS = DECALS; R.TINTS = TINTS; R.GLITS = GLITS; R.GLD = GLD; R.TOPS = TOPS; R.STYLES = STYLES; R.AVOID = AVOID; R.LIM = LIM;
  R.MODES = ['free', 'order'];
  // 難度 1–3：有指定就用指定的；沒有就照技能等級（1–3 級 → 1、4–8 級 → 2、9 級以上 → 3）
  R.level = function (ctx) { var lv = Math.round(Number(ctx && ctx.level) || 0); if (lv >= 1) return clamp(lv, 1, 3); var s = Number(ctx && ctx.skill) || 1; return s >= 9 ? 3 : s >= 4 ? 2 : 1; };

  // —— 顏色 ——
  R.rgb = function (hex) { hex = String(hex || '').replace('#', ''); if (hex.length === 3) hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2); if (!/^[0-9a-fA-F]{6}$/.test(hex)) return [255, 255, 255]; var n = parseInt(hex, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  R.hsl = function (c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d > 0) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s, l];
  };
  // 色系：自己調出來的顏色也分得出來（色卡上的 16 色照這個規則分，剛好都是標示的色系；規則測試有驗）
  R.family = function (hex) {
    var c = R.hsl(R.rgb(hex)), h = c[0], s = c[1], l = c[2];
    if (l < 0.16 || (l < 0.26 && s < 0.25)) return 'black';
    if (l >= 0.93) return 'white';
    if (s < 0.1) return l >= 0.62 ? 'white' : 'black';
    if (h >= 345 || h < 10) return l >= 0.72 ? 'pink' : 'red';
    if (h < 45 && h >= 10 && (s < 0.72 || l < 0.45)) return 'nude';
    if (h < 38) return 'orange';
    if (h < 70) return 'yellow';
    if (h < 165) return 'green';
    if (h < 255) return 'blue';
    if (h < 300) return 'purple';
    return l < 0.45 ? (h >= 320 ? 'red' : 'purple') : 'pink';
  };
  R.lum = function (hex) { return R.hsl(R.rgb(hex))[2]; };
  // 兩個顏色混在一起（t＝第二個顏色的比例）→ 3 碼色碼（每個色版 16 階）
  R.mix = function (a, b, t) { var x = R.rgb(a), y = R.rgb(b), o = ''; t = t == null ? 0.5 : clamp(t, 0, 1); for (var i = 0; i < 3; i++) o += A16.charAt(Math.round((x[i] * (1 - t) + y[i] * t) / 17)); return o; };
  function hex3(h) { var c = R.rgb(h), o = ''; for (var i = 0; i < 3; i++) o += A16.charAt(Math.round(c[i] / 17)); return o; }
  function hex6(h3) { return '#' + h3.charAt(0) + h3.charAt(0) + h3.charAt(1) + h3.charAt(1) + h3.charAt(2) + h3.charAt(2); }

  // —— 設計：{ v, s 甲型, t 封層, m [自己調的顏色（3 碼）], n [五片] }；一片＝{ b 底色（−1＝沒上）, f 技法, c 第二個顏色, d 漸層方向, g 亮粉, gt 亮粉顏色, dc [飾品], st [筆畫] }
  //    顏色用編號：0–15 色卡、16 以上是 m 裡的顏色。飾品 { t 種類, x, y（0–63 的格子，y 0＝指尖）, tn 顏色, z 大小 0–2, r 轉幾格（45°） }；筆畫 { c 顏色, w 粗細 0–2, p [x0, y0, x1, y1, …] }
  function nail0() { return { b: -1, f: 0, c: 12, d: 0, g: 0, gt: 0, dc: [], st: [] }; }
  R.blank = function () { return { v: 1, s: 0, t: 0, m: [], n: [nail0(), nail0(), nail0(), nail0(), nail0()] }; };
  R.hex = function (D, ci) { ci = Math.round(Number(ci)); if (ci >= 0 && ci < PAL.length) return PAL[ci][0]; var m = D && D.m && D.m[ci - PAL.length]; return m ? hex6(m) : '#F4D9CF'; };
  R.fam = function (D, ci) { if (!(ci >= 0)) return ''; if (ci < PAL.length) return PAL[ci][2]; return R.family(R.hex(D, ci)); };
  R.colorName = function (D, ci) { if (!(ci >= 0)) return '沒上色'; if (ci < PAL.length) return PAL[ci][1]; return '自己調的' + FAMS[R.fam(D, ci)]; };
  // 把一個顏色（色碼）記到這份設計裡 → 顏色編號（色卡上有就用色卡的；自己調的最多留 12 個，滿了用最接近的）
  R.colorRef = function (D, hex) {
    var h = hex3(hex), i, best = -1, bd = Infinity, c = R.rgb(h);
    for (i = 0; i < PAL.length; i++) if (hex3(PAL[i][0]) === h) return i;
    i = D.m.indexOf(h); if (i >= 0) return PAL.length + i;
    if (D.m.length < LIM.mix) { D.m.push(h); return PAL.length + D.m.length - 1; }
    D.m.forEach(function (m, j) { var q = R.rgb(m), d = Math.pow(q[0] - c[0], 2) + Math.pow(q[1] - c[1], 2) + Math.pow(q[2] - c[2], 2); if (d < bd) { bd = d; best = j; } });
    return PAL.length + best;
  };
  R.ptsOf = function (n) { var t = 0; n.st.forEach(function (s) { t += s.p.length / 2; }); return t; };
  // 把一筆的點變少（Ramer–Douglas–Peucker）：p＝[x0, y0, x1, y1, …]，eps＝容許誤差（格）
  R.simplify = function (p, eps) {
    var n = Math.floor(p.length / 2), keep = [], i, out = [], stack = [[0, n - 1]];
    if (n <= 2) return p.slice(0, n * 2);
    for (i = 0; i < n; i++) keep.push(i === 0 || i === n - 1);
    while (stack.length) {
      var seg = stack.pop(), a = seg[0], b = seg[1], ax = p[a * 2], ay = p[a * 2 + 1], dx = p[b * 2] - ax, dy = p[b * 2 + 1] - ay, len = Math.sqrt(dx * dx + dy * dy), worst = -1, wd = eps;
      for (i = a + 1; i < b; i++) { var px = p[i * 2] - ax, py = p[i * 2 + 1] - ay, d = len ? Math.abs(px * dy - py * dx) / len : Math.sqrt(px * px + py * py); if (d > wd) { wd = d; worst = i; } }
      if (worst > 0) { keep[worst] = true; stack.push([a, worst]); stack.push([worst, b]); }
    }
    for (i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
    return out;
  };

  // —— 甲型的輪廓：v（0 指尖 → 1 甲根）那個高度的半寬（0–1）——
  function ell(t, p) { t = clamp(t, 0, 1); return Math.pow(1 - Math.pow(1 - t, p), 1 / p); }
  R.hw = function (si, v) {
    var s = SHAPES[si] || SHAPES[0]; v = clamp(v, 0, 1);
    var a = v >= s.tip ? 1 : s.top + (1 - s.top) * ell(v / s.tip, s.p), t = v <= 0.72 ? 0 : (v - 0.72) / 0.28, b = t ? Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 1 / 2.6) : 1;
    return Math.min(a, b);
  };
  // (u, v) 在不在甲面上（u 0 左 → 1 右）
  R.inside = function (si, u, v) { if (!(v >= 0 && v <= 1)) return false; return Math.abs(u - 0.5) * 2 <= R.hw(si, v) + 1e-9; };

  // —— 看得出哪些款式 ——
  function cnt(D, fn) { var c = 0; D.n.forEach(function (n, i) { if (fn(n, i)) c++; }); return c; }
  function decN(D, k) { var t = byK(DECALS, k), c = 0; D.n.forEach(function (n) { n.dc.forEach(function (d) { if (d.t === t) c++; }); }); return c; }
  function hasDec(n, k) { var t = byK(DECALS, k); return n.dc.some(function (d) { return d.t === t; }); }
  function plain(n) { return n.b >= 0 && !n.f && !n.g && !n.dc.length && !n.st.length; }
  function deco(n) { return !!(n.f || n.g || n.dc.length || n.st.length); }
  R.painted = function (D) { return cnt(D, function (n) { return n.b >= 0; }); };
  R.styles = function (D) {
    var out = [], fams = D.n.map(function (n) { return R.fam(D, n.b); }), lum = D.n.map(function (n) { return n.b >= 0 ? R.lum(R.hex(D, n.b)) : -1; });
    var fx = function (k) { return cnt(D, function (n) { return n.b >= 0 && n.f === k; }); }, cute = decN(D, 'heart') + decN(D, 'bow') + decN(D, 'star') + decN(D, 'flower') + decN(D, 'butterfly');
    if (cnt(D, plain) >= 4) out.push('solid');
    if (fx(1) >= 3) out.push('grad');
    if (fx(3) >= 3) out.push('cat');
    if (fx(2) >= 3) out.push('french');
    if (decN(D, 'bow') >= 2) out.push('bow');
    if (decN(D, 'pearl') >= 3) out.push('pearl');
    if (decN(D, 'star') >= 1 && decN(D, 'moon') >= 1) out.push('star');
    if (fx(4) >= 3) out.push('glass');
    if (R.painted(D) === 5 && fams.every(function (f) { return f === 'black' || f === 'pink' || f === 'red' || f === 'white'; }) && lum.some(function (l) { return l >= 0 && l < 0.4; }) && fams.indexOf('pink') >= 0 && decN(D, 'bow') + decN(D, 'heart') >= 1) out.push('jirai');
    if (cnt(D, function (n, i) { return lum[i] >= 0.72; }) >= 4 && (cnt(D, function (n) { return n.g > 0; }) >= 2 || fx(1) >= 2) && cute >= 1) out.push('sweet');
    if (cnt(D, function (n) { return n.st.length > 0; }) >= 2) out.push('custom');
    return out;
  };
  // 報價（NC）：底色每片 20、技法、亮粉、手繪每片 15、飾品一個一個算、封層整組算一次
  R.price = function (D) {
    var p = 0;
    D.n.forEach(function (n) { if (n.b >= 0) p += BASE_P + FXS[n.f].p; p += GLD[n.g].p; if (n.st.length) p += PAINT_P; n.dc.forEach(function (d) { p += DECALS[d.t].p; }); });
    return p ? p + TOPS[D.t].p : 0;
  };
  // 美甲燈：p＝照了多久（0–1.25；0.8–1.0 是剛好）
  R.CURE = { max: 1.25, lo: 0.8, hi: 1, ms: 4200 };
  R.cureQ = function (p) {
    if (p == null || !(Number(p) >= 0)) return { q: 0, k: 'none', n: '沒有照燈' };
    p = Number(p);
    if (p < 0.55) return { q: 0.25, k: 'wet', n: '還沒乾' };
    if (p < R.CURE.lo) return { q: 0.6, k: 'tacky', n: '有點黏' };
    if (p <= R.CURE.hi + 1e-9) return { q: 1, k: 'good', n: '完美固化' };
    return { q: 0.7, k: 'over', n: '照太久，有點霧' };
  };
  // 整齊度 0–1：飾品有沒有放在甲面上、有沒有一片擠超過 4 個
  R.neat = function (D) {
    var bad = 0, tot = 0;
    D.n.forEach(function (n) { n.dc.forEach(function (d) { tot++; if (!R.inside(D.s, d.x / 63, d.y / 63)) bad++; }); if (n.dc.length > 4) bad += n.dc.length - 4; });
    return tot ? clamp(1 - bad / Math.max(3, tot), 0, 1) : 1;
  };
  // 手藝分 0–100。free：上色 30＋設計 25＋封層 10＋固化 25＋整齊 10；order：上色 35＋封層 15＋固化 30＋整齊 10＋整理工作台 10
  R.craft = function (D, o) {
    o = o || {};
    var painted = R.painted(D), decoN = cnt(D, function (n) { return n.b >= 0 && deco(n); }), kinds = 0, cq = R.cureQ(o.cure), top = D.t > 0 ? 1 : 0, neat = painted ? R.neat(D) : 0, score, parts;
    if (cnt(D, function (n) { return n.f > 0; })) kinds++; if (cnt(D, function (n) { return n.g > 0; })) kinds++; if (cnt(D, function (n) { return n.dc.length > 0; })) kinds++; if (cnt(D, function (n) { return n.st.length > 0; })) kinds++;
    if (o.mode === 'order') {
      var tidy = clamp(o.tidy || 0, 0, 1);
      score = 35 * painted / 5 + 15 * top + 30 * cq.q + 10 * neat + 10 * tidy;
      parts = [['上色', painted, 5], ['封層', TOPS[D.t].n], ['美甲燈', cq.n], ['整理工作台', Math.round(tidy * 100) + '%']];
    } else {
      var design = (decoN / 5) * 0.6 + Math.min(kinds, 2) / 2 * 0.4;
      score = 30 * painted / 5 + 25 * design + 10 * top + 25 * cq.q + 10 * neat;
      parts = [['上色', painted, 5], ['有設計的指甲', decoN, 5], ['封層', TOPS[D.t].n], ['美甲燈', cq.n]];
    }
    return { score: Math.round(clamp(score, 0, 100)), parts: parts, cure: cq, painted: painted, deco: decoN, kinds: kinds, neat: neat };
  };

  // —— 作品資料（存進 NeonLib.works 的 data；JSON 不超過 1,500 字元）——
  //    { v: 1, s 甲型, t 封層, m [自調色], n [五個字串] }；一片＝「底色 技法 第二色 方向 亮粉 亮粉色 | 飾品（每個 5 字）| 筆畫（逗號分開：顏色 粗細 點點點…）」
  function ch(i) { return A64.charAt(int(i, 0, 63)); }
  function ix(c) { var i = A64.indexOf(c); return i < 0 ? 0 : i; }
  R.encode = function (D) {
    var used = {}, map = {}, m = [];
    function use(ci) { if (ci >= PAL.length) used[ci] = 1; }
    D.n.forEach(function (n) { use(n.b); if (n.f) use(n.c); n.st.forEach(function (s) { use(s.c); }); });
    Object.keys(used).map(Number).sort(function (a, b) { return a - b; }).forEach(function (ci) { var h = D.m[ci - PAL.length]; if (h) { map[ci] = PAL.length + m.length; m.push(h); } });
    function col(ci, def) { if (!(ci >= 0)) return '.'; if (ci < PAL.length) return ch(ci); return map[ci] != null ? ch(map[ci]) : def; }
    var out = { v: 1, s: int(D.s, 0, SHAPES.length - 1), t: int(D.t, 0, TOPS.length - 1), n: D.n.map(function (n) {
      return col(n.b, '.') + int(n.f, 0, 4) + col(n.c >= 0 ? n.c : 12, 'c') + int(n.d, 0, 3) + int(n.g, 0, 3) + int(n.gt, 0, 4) + '|' +
        n.dc.slice(0, LIM.decals).map(function (d) { return '' + int(d.t, 0, DECALS.length - 1) + ch(d.x) + ch(d.y) + ch(int(d.tn, 0, 4) * 3 + int(d.z, 0, 2)) + int(d.r, 0, 7); }).join('') + '|' +
        n.st.slice(0, LIM.strokes).map(function (s) { return col(s.c, 'c') + int(s.w, 0, 2) + s.p.map(ch).join(''); }).join(',');
    }) };
    if (m.length) out.m = m;
    return out;
  };
  R.decode = function (x) {
    var D = R.blank(); if (!isObj(x) || !Array.isArray(x.n)) return D;
    D.s = int(x.s, 0, SHAPES.length - 1); D.t = int(x.t, 0, TOPS.length - 1);
    if (Array.isArray(x.m)) x.m.slice(0, LIM.mix).forEach(function (h) { D.m.push(typeof h === 'string' && /^[0-9a-f]{3}$/.test(h) ? h : 'fff'); });
    function col(c) { if (c === '.' || c == null || c === '') return -1; var i = A64.indexOf(c); return i >= 0 && i < PAL.length + D.m.length ? i : -1; }
    function dig(c, mx) { var v = parseInt(c, 10); return v >= 0 && v <= mx ? v : 0; }
    for (var i = 0; i < 5; i++) {
      var s = typeof x.n[i] === 'string' ? x.n[i] : '', parts = s.split('|'), hd = parts[0] || '', n = D.n[i], ds = parts[1] || '', j, pts = 0;
      n.b = col(hd.charAt(0)); n.f = n.b >= 0 ? dig(hd.charAt(1), 4) : 0; n.c = col(hd.charAt(2)); if (n.c < 0) n.c = 12; n.d = dig(hd.charAt(3), 3); n.g = dig(hd.charAt(4), 3); n.gt = dig(hd.charAt(5), 4);
      for (j = 0; j + 5 <= ds.length && n.dc.length < LIM.decals; j += 5) { var tz = ix(ds.charAt(j + 3)); n.dc.push({ t: dig(ds.charAt(j), DECALS.length - 1), x: ix(ds.charAt(j + 1)), y: ix(ds.charAt(j + 2)), tn: int(Math.floor(tz / 3), 0, 4), z: tz % 3, r: dig(ds.charAt(j + 4), 7) }); }
      (parts[2] || '').split(',').forEach(function (ss) {
        if (ss.length < 4 || n.st.length >= LIM.strokes || pts >= LIM.pts) return;
        var c = col(ss.charAt(0)), p = [], k2; if (c < 0) c = 12;
        for (k2 = 2; k2 + 1 < ss.length && pts + p.length / 2 < LIM.pts; k2 += 2) p.push(ix(ss.charAt(k2)), ix(ss.charAt(k2 + 1)));
        if (p.length >= 2) { n.st.push({ c: c, w: dig(ss.charAt(1), 2), p: p }); pts += p.length / 2; }
      });
    }
    return D;
  };
  R.size = function (D) { return JSON.stringify(R.encode(D)).length; };
  // 作品的名字（最多 24 字）：主要色系＋最有特色的款式
  R.domFam = function (D) { var c = {}, best = '', bn = 0; D.n.forEach(function (n) { var f = R.fam(D, n.b); if (!f) return; c[f] = (c[f] || 0) + 1; if (c[f] > bn) { bn = c[f]; best = f; } }); return { k: best, n: bn, all: c }; };
  R.title = function (D) {
    var st = R.styles(D), pri = ['jirai', 'sweet', 'custom', 'cat', 'glass', 'french', 'star', 'pearl', 'bow', 'grad', 'solid'], main = '', d = R.domFam(D), i;
    for (i = 0; i < pri.length && !main; i++) if (st.indexOf(pri[i]) >= 0) main = pri[i];
    if (!d.k) return '美甲設計';
    if (main === 'jirai' || main === 'sweet') return styleN(main) + '美甲';
    return (FAMS[d.k] + (main === 'custom' ? '手繪' : main ? styleN(main) : '') + '美甲').slice(0, 24);
  };
  // 旗標 nail.on 的值（目前手上的美甲；最多 40 字）：甲型:五片底色（3 碼，沒上色是 ---）
  R.look = function (D) { return SHAPES[D.s].k + ':' + D.n.map(function (n) { return n.b >= 0 ? hex3(R.hex(D, n.b)) : '---'; }).join(''); };
  // 圖鑑：第一次做出某種款式，拿到那一種的「美甲款式卡」
  var CARD = { solid: '一個顏色塗得飽滿均勻，是所有款式的基本功。', grad: '兩個顏色慢慢暈在一起，像傍晚的天空。', cat: '光一照就有一道會跑的亮線，像貓的眼睛。', french: '指尖一道微笑線，乾淨又耐看。', bow: '立體的小蝴蝶結，一舉手就看得到。', pearl: '圓潤的小珍珠排成一列，安靜地發亮。',
    star: '星星和月亮，把夜空戴在指尖。', glass: '像碎玻璃一樣，一片一片折射著光。', jirai: '黑與粉的組合，甜甜的又帶點酷。', sweet: '粉嫩的顏色加上亮粉，像糖果一樣。', custom: '自己一筆一筆畫上去的，世界上只有這一組。' };
  R.cards = function (styles) { return (styles || []).filter(function (k) { return !!CARD[k]; }).slice(0, 3).map(function (k) { return { id: 'nail.style.' + k, n: '美甲款式卡・' + styleN(k), cat: '飾品', rare: k === 'jirai' || k === 'sweet' || k === 'custom' ? '精緻' : '普通', story: CARD[k] }; }); };

  // —— 款式庫：把一種款式套到指定的幾片（targets＝[0–4]）；o＝{ base 指定底色, noGlit 不要亮粉, no3d 不要立體飾品 } ——
  R.preset = function (D, key, targets, o) {
    o = o || {};
    var all = targets.length >= 5, base = o.base >= 0 ? o.base : -1, bf = base >= 0 ? R.fam(D, base) : '', mainDark = base >= 0 && R.lum(R.hex(D, base)) < 0.4, PAS = [0, 10, 7, 6, 8];
    function reset(n, b) { n.b = b; n.f = 0; n.c = 12; n.d = 0; n.g = 0; n.gt = 0; n.dc = []; }   // 彩繪留著（純色除外）
    function dec(n, k, x, y, tn, z, r) { if (n.dc.length < LIM.decals) n.dc.push({ t: byK(DECALS, k), x: x, y: y, tn: tn, z: z, r: r || 0 }); }
    function keep(n, def) { return base >= 0 ? base : n.b >= 0 ? n.b : def; }
    targets.forEach(function (i, j) {
      var n = D.n[i], b, dark;
      if (!n) return;
      if (key === 'solid') { reset(n, keep(n, 1)); n.st = []; }
      else if (key === 'grad') { b = keep(n, 1); reset(n, b); n.f = 1; n.c = R.fam(D, b) === 'white' ? 1 : 12; }
      else if (key === 'cat') { b = keep(n, 11); reset(n, b); n.f = 3; n.c = R.fam(D, b) === 'white' ? 10 : 12; }
      else if (key === 'french') { b = keep(n, 13); reset(n, b); n.f = 2; n.c = R.fam(D, b) === 'white' ? 1 : 12; }
      else if (key === 'glass') { b = keep(n, 8); reset(n, b); n.f = 4; n.c = 12; }
      else if (key === 'bow') { b = keep(n, 0); reset(n, b); if (!all || i === 1 || i === 3) dec(n, 'bow', 32, 40, R.fam(D, b) === 'pink' ? 2 : 3, 1); }
      else if (key === 'pearl') { b = keep(n, 12); reset(n, b); if (all) dec(n, 'pearl', 32, 50, 2, 1); else [26, 40, 54].forEach(function (y) { dec(n, 'pearl', 32, y, 2, 0); }); }
      else if (key === 'star') { b = keep(n, 9); reset(n, b); if (all) dec(n, i % 2 ? 'moon' : 'star', 32, 38, 0, 1); else { dec(n, 'star', 24, 30, 0, 1); dec(n, 'moon', 40, 46, 0, 1, 1); } if (!o.noGlit) { n.g = 1; n.gt = 0; } }
      else if (key === 'jirai') {
        // 五片一起：三片主色、兩片配色（黑或酒紅 × 粉）；只改一片：黑底粉愛心
        dark = all ? (mainDark ? i % 2 === 0 : i % 2 === 1) : !(base >= 0 && !mainDark);
        reset(n, dark ? (mainDark ? base : 15) : (bf === 'pink' ? base : 1));
        if (dark) dec(n, 'heart', 32, 38, 3, 1); else dec(n, o.no3d ? 'heart' : 'bow', 32, 38, 4, 1);
      } else if (key === 'sweet') {
        b = base >= 0 && R.lum(R.hex(D, base)) >= 0.72 ? base : PAS[(all ? i : j) % 5]; reset(n, b); n.f = 1; n.c = R.fam(D, b) === 'white' ? 0 : 12;
        if (!o.noGlit) { n.g = 1; n.gt = 4; }
        if (!all || i === 1 || i === 3) dec(n, 'heart', 32, 40, R.fam(D, b) === 'pink' ? 2 : 3, 1); else if (i === 2) dec(n, 'star', 32, 40, 0, 1);
      }
    });
    return D;
  };

  // —— 客人的單 ——
  var NAMES = ['小雨', '阿澄', '圓圓', '小葵', '小安', '嘉嘉', '阿寧', '小禾', '芋圓', '阿哲', '小桃', '米亞', '阿樂', '小晴'];
  var FACES = ['👩', '🧑', '👩‍🦰', '👩‍🦱', '👱‍♀️', '🧑‍🦱', '👨', '👵', '🧓', '👩‍🦳'];
  var SKINS = ['#F6D3BE', '#EBBE9F', '#D9A27E', '#B97F5B'];
  var WHYS = ['週末要去看演唱會', '下週要面試', '朋友生日聚會要用', '想換個心情', '要拍畢業照', '同學會快到了', '新工作第一天要上班', '放假要去海邊玩', '想犒賞一下自己', '要參加園遊會'];
  var TIME = [150, 135, 120], SLACK = [1.5, 1.3, 1.18];
  var ALLF = Object.keys(FAMS);
  // 每種款式客人會搭的色系（不會點出做不出來的組合）
  var STYLE_FAMS = { solid: ALLF, grad: ['pink', 'purple', 'blue', 'orange', 'yellow', 'green', 'nude', 'red'], cat: ['purple', 'blue', 'red', 'green', 'black', 'pink'], french: ['nude', 'pink', 'white'], bow: ['pink', 'white', 'nude', 'purple', 'red'],
    pearl: ['white', 'nude', 'pink', 'blue'], star: ['blue', 'purple', 'black', 'white'], glass: ['blue', 'purple', 'pink', 'white', 'green'], jirai: ['pink', 'black'], sweet: ['pink', 'purple', 'blue', 'yellow', 'green'], custom: ALLF };
  R.TIME = TIME; R.SKINS = SKINS;
  // 把呼叫端給的 spec 整理成合法的樣子（不認得的鍵、不對的值都丟掉）
  R.normSpec = function (spec) {
    var o = {}, s = isObj(spec) ? spec : {}, a = s.accent, v;
    if (FAMS[s.color]) o.color = s.color;
    if (FAMS[s.color2] && s.color2 !== o.color) o.color2 = s.color2;
    if (byK(STYLES, s.style) >= 0) o.style = s.style;
    v = typeof s.shape === 'number' ? (SHAPES[s.shape] || {}).k : s.shape; if (byK(SHAPES, v) >= 0) o.shape = v;
    if (byK(TOPS, s.top) > 0) o.top = s.top;
    if (AVOID[s.avoid]) o.avoid = s.avoid;
    if (typeof a === 'string') a = { finger: 3, item: a };
    if (isObj(a) && byK(DECALS, a.item) >= 0) o.accent = { finger: int(a.finger == null ? 3 : a.finger, 0, 4), item: a.item };
    if (Number(s.budget) > 0) o.budget = int(s.budget, 1, 99999);
    if (Number(s.time) > 0) o.time = int(s.time, 30, 600);
    return o;
  };
  // 這張單要看的每一項：[{ k, short（畫面上的短標籤）, want }]
  R.needs = function (spec) {
    var out = []; spec = spec || {};
    if (spec.color) out.push({ k: 'color', short: FAMS[spec.color] + '系', want: FAMS[spec.color] + '系（至少三片）' });
    if (spec.style) out.push({ k: 'style', short: styleN(spec.style), want: styleN(spec.style) });
    if (spec.color2) out.push({ k: 'color2', short: '點綴' + FAMS[spec.color2], want: '點綴一點' + FAMS[spec.color2] });
    if (spec.accent) out.push({ k: 'accent', short: FINGERS[spec.accent.finger] + DECALS[byK(DECALS, spec.accent.item)].n, want: FINGERS[spec.accent.finger] + '要有' + DECALS[byK(DECALS, spec.accent.item)].n });
    if (spec.avoid) out.push({ k: 'avoid', short: AVOID[spec.avoid], want: AVOID[spec.avoid] });
    if (spec.shape) out.push({ k: 'shape', short: SHAPES[byK(SHAPES, spec.shape)].n, want: '甲型要' + SHAPES[byK(SHAPES, spec.shape)].n });
    if (spec.top) out.push({ k: 'top', short: TOPS[byK(TOPS, spec.top)].n + '封層', want: TOPS[byK(TOPS, spec.top)].n + '封層' });
    if (spec.budget) out.push({ k: 'budget', short: spec.budget + ' NC 內', want: '報價 ' + spec.budget + ' NC 以內' });
    if (spec.time) out.push({ k: 'time', short: mmss(spec.time) + ' 內', want: mmss(spec.time) + ' 內做完' });
    return out;
  };
  R.wantText = function (spec) {
    var t = [], s = spec || {};
    if (s.style === 'custom') t.push('想要' + (s.color ? FAMS[s.color] + '系、' : '') + '上面有手繪圖案的款式');
    else if (s.color || s.style) t.push('想要' + (s.color ? FAMS[s.color] + '系' : '') + (s.color && s.style ? '的' : '') + (s.style ? styleN(s.style) + '款' : ''));
    if (s.color2) t.push('點綴一點' + FAMS[s.color2]);
    if (s.accent) t.push(FINGERS[s.accent.finger] + '要有' + DECALS[byK(DECALS, s.accent.item)].n);
    if (s.avoid) t.push(AVOID[s.avoid]);
    if (s.shape) t.push('甲型要' + SHAPES[byK(SHAPES, s.shape)].n);
    if (s.top) t.push('要' + TOPS[byK(TOPS, s.top)].n + '封層');
    return (t.length ? t.join('，') + '。' : '照你的想法做就好。').slice(0, 60);
  };
  // 照單做出一組（最省事的做法）；skip＝{ 鍵: 1 } 這幾項故意不照做（給自動測試、示範「沒對到單」用）
  R.solve = function (spec, skip) {
    spec = spec || {}; skip = skip || {};
    var D = R.blank(), all = [0, 1, 2, 3, 4], base = spec.color ? FAMPICK[spec.color] : -1, style = spec.style || 'solid', n, t;
    if (skip.style && spec.style) style = spec.style === 'solid' ? 'pearl' : 'solid';
    if (style === 'custom') { R.preset(D, 'solid', all, { base: base >= 0 ? base : 1 }); [1, 2].forEach(function (i) { D.n[i].st.push({ c: R.fam(D, D.n[i].b) === 'white' ? 2 : 12, w: 1, p: [18, 22, 32, 34, 46, 22] }); }); }
    else R.preset(D, style, all, { base: base, noGlit: spec.avoid === 'glitter', no3d: spec.avoid === '3d' });
    if (spec.color2 && !skip.color2) D.n[3].b = FAMPICK[spec.color2];
    if (spec.accent && !skip.accent) { n = D.n[spec.accent.finger]; if (!hasDec(n, spec.accent.item)) n.dc.push({ t: byK(DECALS, spec.accent.item), x: 32, y: 24, tn: 0, z: 1, r: 0 }); }
    if (spec.avoid && skip.avoid) { if (spec.avoid === 'glitter') D.n.forEach(function (x) { x.g = 1; }); else if (spec.avoid === '3d') D.n[0].dc.push({ t: byK(DECALS, 'gem'), x: 32, y: 50, tn: 1, z: 1, r: 0 }); else D.n[0].b = 15; }
    if (spec.shape) { t = byK(SHAPES, spec.shape); D.s = skip.shape ? (t + 1) % SHAPES.length : t; }
    t = spec.top ? byK(TOPS, spec.top) : 1; D.t = spec.top && skip.top ? (t === 1 ? 2 : 1) : t;
    if (skip.color && spec.color) { t = FAMPICK[spec.color === 'pink' ? 'blue' : 'pink']; [0, 1, 2].forEach(function (i) { D.n[i].b = t; }); }
    return D;
  };
  function budgetFor(spec, lv) { return Math.ceil(R.price(R.solve(spec)) * SLACK[lv - 1] / 10) * 10; }
  // 產生一位客人：{ who: { n, face, skin }, why, want, spec }；同一個種子每次一樣，而且一定做得出來（R.solve 的結果全部符合、報價在預算內）
  R.genOrder = function (rnd, lv) {
    lv = clamp(Math.round(Number(lv) || 1), 1, 3);
    var style = rnd.pick(lv === 1 ? ['solid', 'grad', 'cat', 'french', 'bow', 'pearl', 'star', 'glass'] : STYLES.map(function (s) { return s.k; })), spec = { color: rnd.pick(STYLE_FAMS[style]), style: style };
    var kinds = rnd.shuffle(['avoid', 'color2', 'accent', 'shape', 'top']).slice(0, lv === 1 ? 0 : lv === 2 ? 2 : 3), list, flat = ['star', 'moon', 'heart', 'flower', 'butterfly'];
    if (kinds.indexOf('avoid') >= 0) {
      list = ['glitter'];
      if (style !== 'bow' && style !== 'pearl') list.push('3d');
      if (spec.color !== 'black' && style !== 'jirai') list.push('dark');
      spec.avoid = rnd.pick(list);
    }
    if (kinds.indexOf('color2') >= 0) {
      list = style === 'jirai' ? ['white', 'red'] : style === 'sweet' ? ['pink', 'purple', 'blue', 'yellow', 'green', 'white'] : ALLF.slice();
      list = list.filter(function (f) { return f !== spec.color && !(spec.avoid === 'dark' && f === 'black'); });
      if (list.length) spec.color2 = rnd.pick(list);
    }
    if (kinds.indexOf('accent') >= 0) spec.accent = { finger: rnd.pick([1, 2, 3, 3, 0, 4]), item: rnd.pick(spec.avoid === '3d' ? flat : DECALS.map(function (d) { return d.k; })) };
    if (kinds.indexOf('shape') >= 0) spec.shape = rnd.pick(SHAPES).k;
    if (kinds.indexOf('top') >= 0) spec.top = rnd.pick(['matte', 'jelly', 'gloss']);
    spec.budget = budgetFor(spec, lv); spec.time = TIME[lv - 1];
    return { who: { n: rnd.pick(NAMES), face: rnd.pick(FACES), skin: rnd.int(0, SKINS.length - 1) }, why: rnd.pick(WHYS), want: R.wantText(spec), spec: spec, lv: lv };
  };
  // 預約本：三位不同名字、不同款式的客人
  R.book = function (rnd, lv) {
    var out = [], tries = 0;
    while (out.length < 3 && tries++ < 60) { var o = R.genOrder(rnd, lv); if (tries < 50 && out.some(function (x) { return x.who.n === o.who.n || x.spec.style === o.spec.style || x.why === o.why || x.who.face === o.who.face; })) continue; out.push(o); }
    return out;
  };
  // 呼叫端給的單 → 跟 genOrder 同一種形狀（沒給預算就照最省的做法估、沒給時間就照難度）
  R.normOrder = function (order, rnd, lv) {
    lv = clamp(Math.round(Number(lv) || 1), 1, 3);
    var o = isObj(order) ? order : {}, who = isObj(o.who) ? o.who : {}, spec = R.normSpec(o.spec), design = Object.keys(spec).some(function (k) { return k !== 'budget' && k !== 'time'; });
    if (!spec.time) spec.time = TIME[lv - 1];
    if (!spec.budget && design) spec.budget = budgetFor(spec, lv);
    return { who: { n: String(who.n || o.name || '客人').slice(0, 8), face: String(who.face || (rnd ? rnd.pick(FACES) : FACES[0])).slice(0, 8), skin: int(who.skin == null ? (rnd ? rnd.int(0, SKINS.length - 1) : 0) : who.skin, 0, SKINS.length - 1) },
      why: String(o.why || '').slice(0, 20), want: String(o.want || R.wantText(spec)).slice(0, 60), spec: spec, lv: lv, given: true };
  };
  // 每一項要求的份量：款式和顏色最重要，時間最輕
  var NEED_W = { color: 1.5, style: 2, color2: 1, accent: 1, avoid: 1, shape: 1, top: 1, budget: 1, time: 0.5 };
  R.NEED_W = NEED_W;
  // 對單：回傳 { match, ratio（照份量算的符合比例）, hit, n, rows: [[名稱, 客人要, 你做的, 對不對, 鍵]], price, styles }；usedSec 是 null 就不看時間。
  // 至少要有三片上了底色才開始算（空白的手不會因為「沒有亮粉」「沒超過預算」而得分）。
  R.match = function (spec, D, usedSec) {
    spec = spec || {};
    var rows = [], st = R.styles(D), d = R.domFam(D), price = R.price(D), started = R.painted(D) >= 3, n, ok, got;
    function row(k, label, want, gotText, good) { rows.push([label, want, gotText, !!(good && started), k]); }
    if (spec.color) row('color', '顏色', FAMS[spec.color] + '系', d.k ? FAMS[d.k] + '系 ' + d.n + ' 片' : '還沒上色', (d.all[spec.color] || 0) >= 3);
    if (spec.style) row('style', '款式', styleN(spec.style), st.length ? st.map(styleN).join('、') : '看不出款式', st.indexOf(spec.style) >= 0);
    if (spec.color2) { ok = D.n.some(function (x) { return R.fam(D, x.b) === spec.color2 || (x.b >= 0 && x.f > 0 && R.fam(D, x.c) === spec.color2); }); row('color2', '點綴色', FAMS[spec.color2], ok ? '有' + FAMS[spec.color2] : '沒有' + FAMS[spec.color2], ok); }
    if (spec.accent) { n = D.n[spec.accent.finger]; ok = !!n && hasDec(n, spec.accent.item); got = DECALS[byK(DECALS, spec.accent.item)].n; row('accent', '重點指', FINGERS[spec.accent.finger] + '有' + got, ok ? '有' + got : '沒有' + got, ok); }
    if (spec.avoid) {
      ok = spec.avoid === 'glitter' ? !D.n.some(function (x) { return x.g > 0; }) : spec.avoid === '3d' ? !D.n.some(function (x) { return x.dc.some(function (q) { return DECALS[q.t].d3; }); }) : !D.n.some(function (x) { return x.b >= 0 && R.lum(R.hex(D, x.b)) < 0.4; });
      row('avoid', '避開', AVOID[spec.avoid], ok ? '沒有用到' : spec.avoid === 'glitter' ? '用了亮粉' : spec.avoid === '3d' ? '用了立體飾品' : '用了深色', ok);
    }
    if (spec.shape) row('shape', '甲型', SHAPES[byK(SHAPES, spec.shape)].n, SHAPES[D.s].n, SHAPES[D.s].k === spec.shape);
    if (spec.top) row('top', '封層', TOPS[byK(TOPS, spec.top)].n, TOPS[D.t].n, TOPS[D.t].k === spec.top);
    if (spec.budget) row('budget', '預算', spec.budget + ' NC 以內', '報價 ' + price + ' NC', price > 0 && price <= spec.budget);
    if (spec.time && usedSec != null) row('time', '時間', mmss(spec.time) + ' 內', mmss(usedSec), usedSec <= spec.time + 0.5);
    if (!rows.length) return null;
    var hit = 0, wt = 0, ws = 0;
    rows.forEach(function (r) { var x = NEED_W[r[4]] || 1; ws += x; if (r[3]) { wt += x; hit++; } });
    return { match: hit === rows.length, ratio: wt / ws, hit: hit, n: rows.length, rows: rows, price: price, styles: st };
  };
  // 自動測試／快速完成用：品質 q（0–1）的一局 → { D, cure（照燈多久；−1＝沒照）, tidy 0–1, used（用掉的時間比例） }
  R.auto = function (q, mode, spec, rnd) {
    q = clamp(q, 0, 1);
    var D, i, n, cols = [0, 10, 8, 6, 7], off = rnd ? rnd.int(0, 4) : 0;
    if (mode === 'order') {
      var keys = ['color', 'style', 'color2', 'accent', 'avoid', 'shape', 'top'].filter(function (k) { return spec && spec[k] != null; }), skip = {};
      for (i = KR.nGood(q, keys.length); i < keys.length; i++) skip[keys[i]] = 1;
      D = R.solve(spec, skip);
      if (q < 0.5) D.n[4] = nail0();
      if (q < 0.35) D.t = 0;
    } else {
      D = R.blank(); var nP = KR.nGood(q, 5);
      for (i = 0; i < nP; i++) {
        n = D.n[i]; n.b = cols[(i + off) % 5];
        if (q >= 0.5) { n.f = 1; n.c = 12; }
        if (q >= 0.7) { n.g = 1; n.gt = 4; }
        if (q >= 0.6 && (i === 1 || i === 3)) n.dc.push({ t: byK(DECALS, 'heart'), x: 32, y: 40, tn: 3, z: 1, r: 0 });
      }
      if (q >= 0.8 && nP > 2) D.n[2].st.push({ c: 2, w: 1, p: [18, 24, 32, 36, 46, 24] });
      D.t = q >= 0.45 ? 1 : 0; D.s = q >= 0.5 ? 3 : 0;
    }
    return { D: D, cure: q >= 0.75 ? 0.9 : q >= 0.5 ? 0.7 : q >= 0.2 ? 0.45 : -1, tidy: KR.nGood(q, 5) / 5, used: 0.45 + 0.5 * (1 - q) };
  };
  // 一局的結果：o＝{ spec, cure, tidy, used }
  R.final = function (mode, D, o) {
    o = o || {};
    var cr = R.craft(D, { mode: mode, cure: o.cure, tidy: o.tidy }), m = null, score = cr.score, parts = [];
    if (mode === 'order') { m = R.match(o.spec, D, o.used); score = KR.orderScore(cr.score, m, 0.55); if (m) m.rows.forEach(function (r) { parts.push([r[0] + '：' + r[1], (r[3] ? '✓ ' : '✗ ') + r[2]]); }); }
    return { score: score, craft: cr, match: m, styles: m ? m.styles : R.styles(D), price: R.price(D), parts: parts.concat(cr.parts) };
  };
  R.comment = function (fin, who) {
    var m = fin.match, r = m ? m.ratio : fin.craft.score / 100, cq = fin.craft.cure, n = (who && who.n) || '客人', t;
    t = r >= 0.999 ? '「就是我想要的樣子！」' + n + '把手舉到燈下看了好久。' : r >= 0.75 ? '「滿好看的，謝謝你。」' + n + '看起來挺滿意。' : r >= 0.5 ? '「嗯…跟我想的有一點不一樣，不過還可以。」' : '「這好像不是我要的款式…」' + n + '有點失望。';
    if (cq.k === 'wet' || cq.k === 'none') t += '指甲還沒乾，你提醒客人小心別碰到。'; else if (cq.k === 'tacky') t += '表面還有一點黏。';
    return t;
  };
  R.freeText = function (score) { return score >= 90 ? '顏色飽滿、光澤均勻，這組可以放進櫥窗了。' : score >= 75 ? '整體很完整，是一組戴得出門的美甲。' : score >= 55 ? '大致完成了，再多一點細節會更好。' : score >= 35 ? '還有幾片沒做完，下次可以慢慢來。' : '這次只起了個頭。'; };
  // 整理工作台：東西要放回哪裡
  R.TIDY = { items: [['gel', '🧴', '色膠瓶', 'rack'], ['top', '🫙', '封層膠', 'rack'], ['brush', '🖌️', '彩繪筆', 'cup'], ['file', '🪥', '甲面刷', 'cup'], ['cotton', '🧻', '用過的棉片', 'bin']], zones: [['rack', '🗄️', '色膠架'], ['cup', '🥤', '工具筒'], ['bin', '🗑️', '垃圾桶']] };
  // plays＝{ 物品: { ok 放好了, miss 放錯幾次 } } → 0–1（一次放對 1、放錯過 0.5、沒收 0）
  R.tidyScore = function (plays) { var t = 0; R.TIDY.items.forEach(function (it) { var p = plays && plays[it[0]]; if (p && p.ok) t += p.miss ? 0.5 : 1; }); return t / R.TIDY.items.length; };

  // ===================== 畫圖（canvas；只在畫面上用） =====================
  function shade(hex, a) { var c = R.rgb(hex), t = a < 0 ? 0 : 255, k = Math.abs(a); return 'rgb(' + Math.round(c[0] + (t - c[0]) * k) + ',' + Math.round(c[1] + (t - c[1]) * k) + ',' + Math.round(c[2] + (t - c[2]) * k) + ')'; }
  function rgba(hex, a) { var c = R.rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
  function tx(g, s, x, y, size, color, align, bold) { g.font = (bold ? '700 ' : '') + size + 'px "Noto Sans TC",sans-serif'; g.textAlign = align || 'left'; g.textBaseline = 'middle'; g.fillStyle = color || '#DDE2FF'; g.fillText(s, x, y); }
  // 甲型的路徑：(x, y) 是這個甲型自己的外框左上角，w 寬、h 長
  function nailPath(g, si, x, y, w, h) {
    var N = 36, i, v, hw, cx = x + w / 2; g.beginPath();
    for (i = 0; i <= N; i++) { v = 0.5 - 0.5 * Math.cos(Math.PI * i / N); hw = R.hw(si, v) * w / 2; if (i) g.lineTo(cx + hw, y + v * h); else g.moveTo(cx + hw, y); }
    for (i = N; i >= 0; i--) { v = 0.5 - 0.5 * Math.cos(Math.PI * i / N); hw = R.hw(si, v) * w / 2; g.lineTo(cx - hw, y + v * h); }
    g.closePath();
  }
  function sparkle(g, x, y, r, color) { g.save(); g.translate(x, y); g.fillStyle = color || '#FFFFFF'; g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(0, 0, r, 0); g.quadraticCurveTo(0, 0, 0, r); g.quadraticCurveTo(0, 0, -r, 0); g.quadraticCurveTo(0, 0, 0, -r); g.fill(); g.restore(); }
  // 一個飾品：t 種類、(cx, cy) 中心、r 半徑、rot 轉幾格、tint 色碼
  function drawDecal(g, t, cx, cy, r, rot, tint) {
    var k = DECALS[t].k, dk = shade(tint, -0.34), i, a, s, gr, pts;
    g.save(); g.translate(cx, cy); g.rotate((rot || 0) * Math.PI / 4); g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = Math.max(0.7, r * 0.11); g.strokeStyle = dk; g.fillStyle = tint;
    if (k === 'star') { g.beginPath(); for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; s = i % 2 ? r * 0.46 : r; g.lineTo(Math.cos(a) * s, Math.sin(a) * s); } g.closePath(); g.fill(); g.stroke(); }
    else if (k === 'moon') { g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip(); g.beginPath(); g.rect(-r - 1, -r - 1, 2 * r + 2, 2 * r + 2); g.arc(r * 0.46, -r * 0.12, r * 0.84, 0, TAU, true); g.fill('evenodd'); g.restore(); g.beginPath(); g.arc(0, 0, r, 1.02, 4.62); g.stroke(); }
    else if (k === 'heart') { g.beginPath(); g.moveTo(0, r * 0.92); g.bezierCurveTo(-r * 1.5, -r * 0.05, -r * 0.72, -r * 1.12, 0, -r * 0.36); g.bezierCurveTo(r * 0.72, -r * 1.12, r * 1.5, -r * 0.05, 0, r * 0.92); g.closePath(); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-r * 0.36, -r * 0.34, r * 0.16, r * 0.1, -0.6, 0, TAU); g.fill(); }
    else if (k === 'flower') {
      for (s = 0; s < 2; s++) for (i = 0; i < 5; i++) { a = -Math.PI / 2 + i * TAU / 5; g.beginPath(); g.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.44, 0, TAU); if (s) g.fill(); else g.stroke(); }
      g.fillStyle = tint.toUpperCase() === '#F6D36B' ? '#FFFFFF' : '#F6D36B'; g.beginPath(); g.arc(0, 0, r * 0.3, 0, TAU); g.fill();
    } else if (k === 'butterfly') {
      for (s = -1; s <= 1; s += 2) { g.beginPath(); g.ellipse(s * r * 0.55, -r * 0.28, r * 0.58, r * 0.44, s * -0.5, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.ellipse(s * r * 0.42, r * 0.44, r * 0.4, r * 0.32, s * 0.5, 0, TAU); g.fill(); g.stroke(); }
      g.fillStyle = dk; g.beginPath(); g.ellipse(0, r * 0.05, r * 0.1, r * 0.62, 0, 0, TAU); g.fill();
    } else if (k === 'bow') {
      gr = g.createLinearGradient(0, -r, 0, r); gr.addColorStop(0, shade(tint, 0.35)); gr.addColorStop(1, shade(tint, -0.12));
      for (s = -1; s <= 1; s += 2) { g.fillStyle = tint; g.beginPath(); g.moveTo(s * r * 0.08, r * 0.12); g.lineTo(s * r * 0.66, r * 1.08); g.lineTo(s * r * 0.16, r * 0.8); g.closePath(); g.fill(); g.stroke(); }
      for (s = -1; s <= 1; s += 2) { g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(s * r * 0.5, -r * 1.02, s * r * 1.38, -r * 0.86, s * r * 1.22, 0); g.bezierCurveTo(s * r * 1.38, r * 0.86, s * r * 0.5, r * 1.02, 0, 0); g.closePath(); g.fill(); g.stroke(); }
      g.fillStyle = shade(tint, 0.18); g.beginPath(); g.ellipse(0, 0, r * 0.27, r * 0.32, 0, 0, TAU); g.fill(); g.stroke();
    } else if (k === 'pearl') {
      gr = g.createRadialGradient(-r * 0.3, -r * 0.34, r * 0.06, 0, 0, r * 0.9); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.45, shade(tint, 0.74)); gr.addColorStop(1, shade(tint, 0.3));
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.86, 0, TAU); g.fill(); g.strokeStyle = 'rgba(70,50,80,.4)'; g.lineWidth = Math.max(0.6, r * 0.07); g.stroke();
    } else {
      pts = []; for (i = 0; i < 8; i++) { a = i * Math.PI / 4 + Math.PI / 8; pts.push([Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94]); }
      gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(0.5, shade(tint, 0.3)); gr.addColorStop(1, shade(tint, -0.25));
      g.fillStyle = gr; g.beginPath(); pts.forEach(function (p, j) { if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); pts.forEach(function (p, j) { if (j) g.lineTo(p[0] * 0.5, p[1] * 0.5); else g.moveTo(p[0] * 0.5, p[1] * 0.5); }); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(0.5, r * 0.05); g.beginPath(); pts.forEach(function (p) { g.moveTo(p[0] * 0.5, p[1] * 0.5); g.lineTo(p[0], p[1]); }); g.stroke();
    }
    g.restore();
  }
  var DEC_R = [0.1, 0.14, 0.19], BRUSH_W = [2.4, 4.4, 7.2], GL_N = [0, 16, 46, 30], AURORA = ['#FF9CEB', '#8FF6FF', '#FFE08A', '#C9A7FF'];
  // 一片指甲：(x, y) 是「最長甲型」外框的左上角，w 寬、HM 最長的長度（短的甲型貼著底下）。o＝{ sel 選到的飾品, lite 縮圖（細節少一點） }
  function drawNail(g, D, i, x, y, w, HM, o) {
    o = o || {};
    var n = D.n[i], h = HM * SHAPES[D.s].len, top = y + HM - h, cx = x + w / 2, k = w / 96, on = n.b >= 0, base = on ? R.hex(D, n.b) : '#F4D9CF', c2 = R.hex(D, n.c), lg, j, sq, cnt2, px, py, rad;
    function dpos(d) { return [x + d.x / 63 * w, top + d.y / 63 * h]; }
    g.save(); g.translate(0, 1.5 * k); nailPath(g, D.s, x, top, w, h); g.fillStyle = 'rgba(30,14,50,.3)'; g.fill(); g.restore();
    g.save(); nailPath(g, D.s, x, top, w, h); g.clip();
    g.fillStyle = base; g.fillRect(x - 1, top - 1, w + 2, h + 2);
    if (!on) {
      g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(cx, top + h, w * 0.36, h * 0.16, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(x, top, w, Math.max(2, Math.min(h * 0.07, 7 * k)));
    } else if (n.f === 1) {
      lg = n.d === 0 ? g.createLinearGradient(0, top, 0, top + h) : n.d === 1 ? g.createLinearGradient(0, top + h, 0, top) : n.d === 2 ? g.createLinearGradient(x, top, x + w, top + h) : g.createRadialGradient(cx, top + h * 0.5, 0, cx, top + h * 0.5, w * 0.62);
      lg.addColorStop(0, rgba(c2, 1)); lg.addColorStop(n.d === 3 ? 0.45 : 0.18, rgba(c2, 0.9)); lg.addColorStop(n.d === 3 ? 1 : 0.72, rgba(c2, 0)); g.fillStyle = lg; g.fillRect(x, top, w, h);
    } else if (n.f === 2) {
      j = clamp(h * 0.24, 6 * k, 34 * k); g.fillStyle = c2; g.fillRect(x, top, w, j + w * 0.3);
      g.fillStyle = base; g.beginPath(); g.ellipse(cx, top + j + w * 0.62, w * 0.78, w * 0.62, 0, 0, TAU); g.fill();
    } else if (n.f === 3) {
      lg = g.createRadialGradient(cx, top + h * 0.5, w * 0.15, cx, top + h * 0.5, h * 0.75); lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = lg; g.fillRect(x, top, w, h);
      lg = g.createLinearGradient(x, top + h * 0.12, x + w, top + h * 0.88); lg.addColorStop(0.28, rgba(c2, 0)); lg.addColorStop(0.45, rgba(c2, 0.8)); lg.addColorStop(0.5, 'rgba(255,255,255,.92)'); lg.addColorStop(0.55, rgba(c2, 0.8)); lg.addColorStop(0.72, rgba(c2, 0)); g.fillStyle = lg; g.fillRect(x, top, w, h);
    } else if (n.f === 4) {
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x, top, w, h);
      sq = K.seq('nkna-glass' + i); cnt2 = o.lite ? 5 : 8;
      for (j = 0; j < cnt2; j++) {
        px = x + sq() * w; py = top + sq() * h; rad = (0.16 + sq() * 0.2) * w; var a0 = sq() * TAU, nv = 3 + (sq() < 0.5 ? 0 : 1), q;
        g.beginPath(); for (q = 0; q < nv; q++) { var aa = a0 + q * TAU / nv + sq() * 0.5, rr2 = rad * (0.6 + sq() * 0.5); if (q) g.lineTo(px + Math.cos(aa) * rr2, py + Math.sin(aa) * rr2); else g.moveTo(px + Math.cos(aa) * rr2, py + Math.sin(aa) * rr2); } g.closePath();
        g.fillStyle = [rgba(c2, 0.42), 'rgba(255,255,255,.36)', 'rgba(180,240,255,.34)', 'rgba(255,205,240,.3)'][j % 4]; g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(0.5, 0.8 * k); g.stroke();
      }
    }
    if (n.g > 0) {
      sq = K.seq('nkna-gl' + i + '.' + n.g); cnt2 = Math.round(GL_N[n.g] * (o.lite ? 0.55 : 1));
      for (j = 0; j < cnt2; j++) {
        px = x + sq() * w; py = top + (n.g === 3 ? Math.pow(sq(), 1.8) * 0.6 : sq()) * h; rad = Math.max(0.55, (0.7 + sq() * 1.7) * k);
        var gc = n.gt === 4 ? AURORA[j % 4] : GLITS[n.gt][0];
        if (j % 6 === 0 && !o.lite) sparkle(g, px, py, rad * 2.6, '#FFFFFF'); else { g.globalAlpha = 0.7 + sq() * 0.3; g.fillStyle = gc; g.beginPath(); g.arc(px, py, rad, 0, TAU); g.fill(); g.globalAlpha = 1; }
      }
    }
    n.st.forEach(function (s) {
      var p = s.p, lw = BRUSH_W[s.w] * k, m; g.strokeStyle = g.fillStyle = R.hex(D, s.c); g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round';
      if (p.length <= 2) { g.beginPath(); g.arc(x + p[0] / 63 * w, top + p[1] / 63 * h, lw * 0.75, 0, TAU); g.fill(); return; }
      g.beginPath(); g.moveTo(x + p[0] / 63 * w, top + p[1] / 63 * h);
      for (m = 2; m < p.length - 2; m += 2) g.quadraticCurveTo(x + p[m] / 63 * w, top + p[m + 1] / 63 * h, x + (p[m] + p[m + 2]) / 126 * w, top + (p[m + 1] + p[m + 3]) / 126 * h);
      g.lineTo(x + p[p.length - 2] / 63 * w, top + p[p.length - 1] / 63 * h); g.stroke();
    });
    n.dc.forEach(function (d) { if (!DECALS[d.t].d3) { var q = dpos(d); drawDecal(g, d.t, q[0], q[1], DEC_R[d.z] * w, d.r, TINTS[d.tn][0]); } });
    // 封層的光澤
    if (D.t === 2) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x, top, w, h); }
    else {
      j = D.t === 0 ? (on ? 0.2 : 0.28) : D.t === 3 ? 0.7 : 0.5;
      g.fillStyle = 'rgba(255,255,255,' + j + ')'; g.beginPath(); g.ellipse(x + w * 0.29, top + h * 0.45, w * 0.065, h * 0.24, 0.06, 0, TAU); g.fill();
      if (D.t) { g.beginPath(); g.ellipse(x + w * 0.33, top + h * 0.16, w * 0.05, w * 0.05, 0, 0, TAU); g.fill(); }
      if (D.t === 3) { g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.ellipse(x + w * 0.7, top + h * 0.72, w * 0.045, h * 0.13, -0.08, 0, TAU); g.fill(); lg = g.createLinearGradient(0, top + h * 0.8, 0, top + h); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(255,255,255,.28)'); g.fillStyle = lg; g.fillRect(x, top + h * 0.8, w, h * 0.2); }
    }
    n.dc.forEach(function (d) { if (DECALS[d.t].d3) { var q = dpos(d); g.save(); g.translate(0.8 * k, 1.4 * k); g.globalAlpha = 0.28; drawDecal(g, d.t, q[0], q[1], DEC_R[d.z] * w, d.r, '#201030'); g.restore(); drawDecal(g, d.t, q[0], q[1], DEC_R[d.z] * w, d.r, TINTS[d.tn][0]); } });
    g.restore();
    nailPath(g, D.s, x, top, w, h); g.lineWidth = Math.max(0.8, 1.3 * k); g.strokeStyle = on ? shade(base, -0.38) : 'rgba(150,100,95,.6)'; g.stroke();
    if (o.sel >= 0 && n.dc[o.sel]) { var sp = dpos(n.dc[o.sel]); g.save(); g.setLineDash([4, 3]); g.lineWidth = 1.5; g.strokeStyle = '#8FF6FF'; g.beginPath(); g.arc(sp[0], sp[1], DEC_R[n.dc[o.sel].z] * w * 1.45 + 3, 0, TAU); g.stroke(); g.restore(); }
  }
  // 一根手指（從下面伸上來）：cx 中心、cutY 甲根的位置、nw 甲寬、bottom 畫到哪裡
  function drawFinger(g, cx, cutY, nw, skin, bottom) {
    var fw = nw * 1.26, top = cutY - nw * 1.02, lg = g.createLinearGradient(cx - fw / 2, 0, cx + fw / 2, 0);
    lg.addColorStop(0, shade(skin, -0.12)); lg.addColorStop(0.35, skin); lg.addColorStop(0.7, skin); lg.addColorStop(1, shade(skin, -0.16));
    g.fillStyle = lg; g.beginPath(); g.moveTo(cx - fw / 2, bottom); g.lineTo(cx - fw / 2, top + fw / 2); g.arc(cx, top + fw / 2, fw / 2, Math.PI, 0); g.lineTo(cx + fw / 2, bottom); g.closePath(); g.fill();
    g.strokeStyle = shade(skin, -0.3); g.lineWidth = Math.max(0.8, nw / 80); g.stroke();
    g.beginPath(); g.moveTo(cx - fw * 0.26, cutY + nw * 0.3); g.quadraticCurveTo(cx, cutY + nw * 0.36, cx + fw * 0.26, cutY + nw * 0.3); g.stroke();
  }
  // 整隻手（五根手指，拇指在左邊）：[中心 x, 指尖 y, 甲寬, 傾斜]
  var HAND = [[70, 118, 30, -0.36], [130, 68, 27, -0.07], [178, 52, 28, 0], [226, 64, 27, 0.07], [273, 94, 24, 0.18]];
  function drawHand(g, D, skin) {
    g.fillStyle = skin; rr(g, 58, 150, 248, 110, 44); g.fill();
    HAND.forEach(function (f, i) {
      var nw = f[2], HM = nw * 1.56, top = f[1] - 196, cut = top + nw * 1.02;
      g.save(); g.translate(f[0], 196); g.rotate(f[3]);
      drawFinger(g, 0, cut, nw, skin, 40);
      drawNail(g, D, i, -nw / 2, cut - HM, nw, HM, { lite: true });
      g.restore();
    });
  }
  // 美甲燈：on 有沒有亮、a 亮度 0–1
  function drawLamp(g, on, a) {
    var lg = g.createLinearGradient(0, -10, 0, 30), i; lg.addColorStop(0, '#4A4380'); lg.addColorStop(1, '#231F48');
    g.fillStyle = lg; rr(g, 12, -16, 336, 44, 18); g.fill(); g.fillStyle = '#231F48'; g.fillRect(12, 18, 14, 180); g.fillRect(334, 18, 14, 180);
    tx(g, 'NEON UV・美甲燈', 180, 11, 10.5, 'rgba(221,226,255,.75)', 'center', true);
    for (i = 0; i < 9; i++) { g.beginPath(); g.arc(52 + i * 32, 27, 3.2, 0, TAU); g.fillStyle = on ? '#E4D4FF' : '#56508A'; g.fill(); }
    if (on) { g.save(); g.globalCompositeOperation = 'lighter'; lg = g.createLinearGradient(0, 28, 0, 196); lg.addColorStop(0, 'rgba(155,107,255,' + (0.5 * a).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(65,160,255,' + (0.1 * a).toFixed(3) + ')'); g.fillStyle = lg; g.fillRect(26, 28, 308, 168); g.restore(); }
  }
  function bottle(g, cx, cy, color, clear) {
    g.fillStyle = '#2C2850'; rr(g, cx - 9, cy - 50, 18, 36, 5); g.fill(); g.strokeStyle = 'rgba(190,200,255,.35)'; g.lineWidth = 1; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(cx - 6, cy - 16, 12, 6);
    g.fillStyle = clear ? 'rgba(220,235,255,.35)' : color; rr(g, cx - 22, cy - 11, 44, 44, 11); g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.4)'; rr(g, cx - 16, cy - 5, 6, 28, 3); g.fill();
  }
  // 給別的系統用：把一件美甲作品的 data 畫在 canvas 上（五片並排）。g＝2D context，(x, y, w, h)＝要畫的範圍
  function drawWork(g, data, x, y, w, h) {
    var D = R.decode(data), nw = Math.min(w / 5 * 0.72, h / 1.6), HM = nw * 1.56, gap = (w - nw * 5) / 5;
    for (var i = 0; i < 5; i++) drawNail(g, D, i, x + gap / 2 + i * (nw + gap), y + (h - HM) / 2, nw, HM, { lite: nw < 40 });
  }

  // ===================== 樣式 =====================
  var CSS = [
    '.nkna .nk-stage{margin-bottom:6px}',
    '.nkna-nails{display:flex;gap:4px;margin:0 0 6px}',
    '.nkna-th{flex:1 1 0;min-width:44px;min-height:56px;padding:2px 0 3px;border:0;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font:inherit;font-size:10.5px;line-height:13px;color:#A9B3D8;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);cursor:pointer}',
    '.nkna-th canvas,.nkna-ic canvas{display:block;pointer-events:none}',
    '.nkna-th[aria-pressed="true"],.nkna-ic[aria-pressed="true"]{color:#fff;background:linear-gradient(120deg,rgba(255,79,216,.3),rgba(65,232,255,.18));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6)}',
    '.nkna-all{flex:0 0 60px}.nkna-all b{font-size:14px;line-height:19px}.nkna-all span{font-size:11px}',
    '.nkna-tabs{display:flex;gap:3px;margin:0 0 6px}',
    '.nkna-tab{flex:1 1 0;min-width:44px;min-height:48px;padding:0;border:0;border-radius:12px 12px 5px 5px;display:flex;flex-direction:column;align-items:center;justify-content:center;font:inherit;color:#A9B3D8;background:rgba(255,255,255,.04);box-shadow:inset 0 0 0 1px rgba(190,200,255,.1);cursor:pointer}',
    '.nkna-tab i{font-style:normal;font-size:17px;line-height:22px}.nkna-tab span{font-size:10.5px;line-height:14px}',
    '.nkna-tab[aria-selected="true"]{color:#fff;background:rgba(143,246,255,.13);box-shadow:inset 0 -2.5px 0 #8FF6FF,inset 0 0 0 1px rgba(143,246,255,.35)}',
    '.nkna-pane{min-height:156px}',
    '.nkna-lb{margin:5px 2px 3px;font-size:11.5px;line-height:16px;color:#8F98BE;font-weight:700}',
    '.nkna-row{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 4px;align-items:center}',
    '.nkna-pal{display:flex;flex-wrap:wrap;margin:0 -3px 2px}',
    '.nkna-sw{flex:none;width:44px;height:44px;padding:0;border:0;background:none;display:flex;align-items:center;justify-content:center;cursor:pointer}',
    '.nkna-sw i{display:block;width:34px;height:34px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.32),0 2px 5px rgba(0,0,0,.35)}',
    '.nkna-sw[aria-pressed="true"] i{box-shadow:inset 0 0 0 2px #fff,0 0 0 2.5px #8FF6FF}',
    '.nkna-g6{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;margin:0 0 4px}.nkna-g8{display:grid;grid-template-columns:repeat(auto-fit,minmax(44px,1fr));gap:0;margin:0 0 4px}',
    '.nkna-ic{min-width:0;min-height:50px;padding:2px 0;border:0;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;font:inherit;font-size:10.5px;line-height:13px;color:#C9CFEE;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);cursor:pointer}',
    '.nkna-ic i{font-style:normal;font-size:18px;line-height:23px}.nkna-ic[disabled]{opacity:.42;cursor:default}',
    '.nkna-c{min-height:44px;min-width:44px;padding:0 11px;border:0;border-radius:14px;font:inherit;font-size:13.5px;color:#C9CFEE;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer}',
    '.nkna-c[aria-pressed="true"]{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.5),rgba(65,232,255,.38));box-shadow:inset 0 0 0 1px rgba(255,255,255,.34)}.nkna-c[disabled]{opacity:.42;cursor:default}',
    '.nkna-foot{display:flex;gap:8px;margin:8px 0 0}.nkna-foot>*{flex:1 1 0}.nkna-foot .nui-b{min-height:46px;padding:0 6px;font-size:14px}.nkna-foot .nui-b.pri{flex:1.5 1 0}',
    '.nkna-cap{margin:2px 2px 8px;font-size:13.5px;line-height:20px;color:#DDE2FF;text-align:center}',
    '.nkna-cure{position:relative;height:20px;border-radius:10px;margin:8px 0 4px;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);overflow:hidden}',
    '.nkna-cure .f{position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#9B6BFF,#41E8FF)}.nkna-cure .z{position:absolute;top:0;bottom:0;background:rgba(155,227,139,.3);box-shadow:inset 0 0 0 1.5px rgba(155,227,139,.95)}',
    '.nkna-scale{position:relative;height:16px;margin:0 2px 10px;font-size:11px;line-height:16px;color:#8F98BE}.nkna-scale span{position:absolute;top:0;transform:translateX(-50%);white-space:nowrap}.nkna-scale span.g{color:#9BE38B;font-weight:700}',
    '.nkna-cust{display:flex;gap:10px;align-items:flex-start;width:100%;min-height:64px;padding:10px 12px;margin:0 0 8px;border:0;border-radius:16px;font:inherit;text-align:left;color:#F2F4FF;background:rgba(0,0,0,.28);box-shadow:inset 0 0 0 1px rgba(190,200,255,.14);cursor:pointer}',
    '.nkna-face{flex:none;width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:28px;line-height:1;background:radial-gradient(circle at 35% 30%,rgba(255,156,235,.5),rgba(65,232,255,.16) 70%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}',
    '.nkna-cust .t{flex:1;min-width:0}.nkna-cust b{display:block;font-size:15px;line-height:21px}.nkna-cust span{display:block;font-size:13px;line-height:19px;color:#C9CFEE}.nkna-cust em{display:block;font-style:normal;font-size:12px;line-height:17px;color:#8FF6FF;margin-top:3px}',
    '.nkna-head{display:flex;gap:10px;align-items:center;margin:0 0 8px}.nkna-head .t{flex:1;min-width:0}.nkna-head b{display:block;font-size:16px;line-height:22px}.nkna-head span{display:block;font-size:12.5px;line-height:18px;color:#A9B3D8}',
    '.nkna-bubble{margin:0 0 8px;padding:10px 12px;border-radius:4px 16px 16px 16px;font-size:14px;line-height:21px;color:#F2F4FF;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(190,200,255,.18)}',
    '.nkna-needs{list-style:none;margin:0 0 8px;padding:0}.nkna-needs li{display:flex;justify-content:space-between;gap:10px;padding:5px 10px;margin:3px 0;border-radius:10px;font-size:13px;line-height:19px;color:#C9CFEE;background:rgba(255,255,255,.04)}.nkna-needs li b{font-weight:700;color:#F2F4FF;text-align:right}.nkna-needs li.ok b{color:#9BE38B}.nkna-needs li.no b{color:#FFB0A0}',
    '.nkna-items{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;min-height:66px;margin:0 0 12px}',
    '.nkna-it{min-width:0;min-height:64px;padding:4px 0;border:0;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;font:inherit;font-size:10.5px;line-height:14px;color:#E6E9FF;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);cursor:grab}.nkna-it i{font-style:normal;font-size:24px;line-height:30px}',
    '.nkna-zones{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 12px}',
    '.nkna-zone{min-height:92px;padding:6px 2px;border:0;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:inherit;font-size:13px;line-height:18px;color:#DDE2FF;background:rgba(0,0,0,.26);box-shadow:inset 0 0 0 1.5px rgba(143,246,255,.3);cursor:pointer}.nkna-zone i{font-style:normal;font-size:28px;line-height:34px}.nkna-zone small{font-size:11px;color:#9BE38B;min-height:15px}',
    '.nkna-note{margin:6px 2px;font-size:12.5px;line-height:19px;color:#A9B3D8}'
  ].join('\n');
  function css() { K.style('nkna-css', CSS); }
  function mini(w, h) {
    var dpr = Math.min(3, Math.max(1, W.devicePixelRatio || 1)), c = document.createElement('canvas');
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; c.setAttribute('aria-hidden', 'true');
    return { el: c, begin: function () { var g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return g; } };
  }
  var TABS = [['shape', '甲型', '💅'], ['base', '底色', '🎨'], ['grad', '漸層', '🌈'], ['paint', '彩繪', '🖌️'], ['decal', '貼飾', '🎀'], ['glit', '亮粉', '✨'], ['top', '封層', '💎']];
  var NX = 132, NY = 12, NW = 96, NH = 150;   // 編輯畫面上那片大指甲：最長甲型的外框

  // ===================== 玩法 =====================
  function make(ctx) {
    var mode = ctx.mode, isOrder = mode === 'order', lv = R.level(ctx), rnd = ctx.rnd;
    var D = R.blank(), S = { view: '', cur: 1, all: true, tab: 'shape', col: 1, mix: false, col2: 12, dir: 0, bc: 12, bw: 1, dec: -1, dtn: 0, sel: -1, gtn: 0, cure: null, curing: false, p: 0, used: null, left: 0, tidy: 0, plays: {}, keep: !isOrder, over: false, order: null, undoN: 0, mine: false };
    var book = null, api = null, root = null, stage = null, cv = null, dragH = null, dnd = null, pane = null, thumbs = [], allBtn = null, tabBtns = {}, hist = [], drag = null, tm = null, stopLoop = null, cureEl = null, btnRow = null, lastTick = 0, limit = 0;
    if (isOrder) { if (ctx.order) S.order = R.normOrder(ctx.order, rnd, lv); else book = R.book(rnd, lv); }
    else if (ctx.arg && ctx.arg.work && W.NeonLib && W.NeonLib.works) { try { var w0 = W.NeonLib.works.get(String(ctx.arg.work)); if (w0 && w0.kind === 'nail') setD(R.decode(w0.data)); } catch (e0) {} }
    function skin() { return SKINS[S.order ? S.order.who.skin : 0]; }
    function setD(x) { D.s = x.s; D.t = x.t; D.m = x.m; D.n = x.n; }
    function targets() { return S.all ? [0, 1, 2, 3, 4] : [S.cur]; }
    function who() { return S.all ? '五片' : FINGERS[S.cur]; }
    function snapshot() { hist.push(JSON.stringify(D)); if (hist.length > 24) hist.shift(); S.undoN = hist.length; }
    function geo() { var h = NH * SHAPES[D.s].len; return { x: NX, y: NY + NH - h, w: NW, h: h }; }
    function clearView() {
      if (dragH) { dragH.off(); dragH = null; } if (dnd) { dnd.off(); dnd = null; } if (stage) { stage.off(); stage = null; } if (stopLoop) { stopLoop(); stopLoop = null; }
      cv = null; pane = null; thumbs = []; allBtn = null; tabBtns = {}; cureEl = null; btnRow = null; drag = null;
      if (root) root.textContent = '';
    }
    function hud() {
      if (!api) return;
      if (S.view === 'book') api.setHud('預約本：今天有 ' + book.length + ' 位客人');
      else if (S.view === 'ticket') api.setHud(S.order.who.n + '的單 · 預算 ' + (S.order.spec.budget ? S.order.spec.budget + ' NC' : '不限') + ' · ' + mmss(S.order.spec.time));
      else if (S.view === 'tidy') api.setHud('整理工作台 ' + R.TIDY.items.filter(function (it) { return S.plays[it[0]] && S.plays[it[0]].ok; }).length + '／' + R.TIDY.items.length);
      else if (isOrder) api.setHud('報價 ' + R.price(D) + (S.order.spec.budget ? '／' + S.order.spec.budget : '') + ' NC' + (S.used == null ? ' · ⏱ ' + mmss(S.left / 1000) : ' · 用了 ' + mmss(S.used)));
      else { var st = R.styles(D); api.setHud('上色 ' + R.painted(D) + '／5 片 · ' + (st.length ? st.map(styleN).join('、') : '還看不出款式')); }
    }

    // —— 預約本、讀需求（order）——
    function custCard(o, i) {
      var nd = R.needs(o.spec).length, b = el('button', { type: 'button', class: 'nkna-cust', 'data-k': 'cust.' + i }, [el('div', { class: 'nkna-face', text: o.who.face, 'aria-hidden': 'true' }), el('div', { class: 't' }, [el('b', { text: o.who.n + (o.why ? '・' + o.why : '') }), el('span', { text: '「' + o.want + '」' }), el('em', { text: '預算 ' + o.spec.budget + ' NC · ' + mmss(o.spec.time) + ' 內 · ' + nd + ' 項要求' })])]);
      b.addEventListener('click', function () { api.beep('tap'); S.order = o; showTicket(); });
      return b;
    }
    function showBook() {
      clearView(); S.view = 'book'; S.order = null;
      book.forEach(function (o, i) { root.appendChild(custCard(o, i)); });
      api.say('點一位客人，看看他想做什麼款式。'); hud();
    }
    function needList(rows) {
      return el('ul', { class: 'nkna-needs', 'data-k': 'needs' }, rows.map(function (r) { return el('li', { class: r.ok == null ? '' : r.ok ? 'ok' : 'no', 'data-need': r.k, 'data-ok': r.ok == null ? null : String(!!r.ok) }, [el('span', { text: r.label }), el('b', { text: r.text })]); }));
    }
    function showTicket() {
      clearView(); S.view = 'ticket';
      var o = S.order, kids = [];
      root.appendChild(el('div', { class: 'nkna-head' }, [el('div', { class: 'nkna-face', text: o.who.face, 'aria-hidden': 'true' }), el('div', { class: 't' }, [el('b', { text: o.who.n }), el('span', { text: o.why || '今天預約的客人' })])]));
      root.appendChild(el('div', { class: 'nkna-bubble', 'data-k': 'want', text: '「' + o.want + '」' }));
      root.appendChild(needList(R.needs(o.spec).map(function (n) { return { k: n.k, label: ({ color: '顏色', style: '款式', color2: '點綴色', accent: '重點指', avoid: '避開', shape: '甲型', top: '封層', budget: '預算', time: '時間' })[n.k], text: n.want }; })));
      root.appendChild(el('p', { class: 'nkna-note', text: '按「開始設計」之後開始計時。報價會照你用的材料即時算，超過預算客人會不開心。' }));
      if (book) kids.push(K.btn('‹ 換一位', function () { showBook(); }, { k: 'cust.back', once: false }));
      kids.push(K.btn('開始設計', go, { k: 'go', primary: true }));
      root.appendChild(el('div', { class: 'nkna-foot' }, kids));
      api.say('看清楚客人要什麼，再開始。'); hud();
    }
    function go() {
      limit = S.order.spec.time * 1000; S.left = limit;
      tm = api.timer(limit, function (left) { S.left = left; api.progress(left / limit, left < 20000); hud(); }, timeUp);
      api.progress(1); api.beep('ok'); showEdit(); api.say('先選甲型，再上底色。右邊是客人要的。');
    }
    function timeUp() {
      if (S.over || S.used != null) return;
      api.say('時間到，客人得走了。', 'bad'); api.beep('bad');
      if (S.curing) { stopCure(true); return; }
      S.used = S.order.spec.time + 1; S.cure = null; showReview();
    }

    // —— 編輯器 ——
    function showEdit() {
      clearView(); S.view = 'edit';
      stage = K.stage(root, 360, 196, { k: 'stage', maxH: clamp(api.h - 372, 140, 196) });
      cv = K.canvas(stage, { label: '美甲桌：正在做的那一片指甲', k: 'canvas' }); stage.onfit = function () { paint(); };
      dragH = K.drag(stage.box, { start: pDown, move: pMove, end: pUp, cancel: pUp }, { stage: stage });
      var row = el('div', { class: 'nkna-nails', role: 'group', 'aria-label': '選一片指甲' });
      FINGERS.forEach(function (nm, i) {
        var c = mini(40, 38), b = el('button', { type: 'button', class: 'nkna-th', 'data-k': 'nail.' + i, 'aria-label': nm, 'aria-pressed': 'false' }, [c.el, el('span', { text: nm })]);
        b.addEventListener('click', function () { pickNail(i); }); thumbs.push({ b: b, c: c }); row.appendChild(b);
      });
      allBtn = el('button', { type: 'button', class: 'nkna-th nkna-all', 'data-k': 'all', 'aria-pressed': String(S.all), 'aria-label': '五片一起改' }, [el('b', { text: '五片' }), el('span', { text: '一起改' })]);
      allBtn.addEventListener('click', function () { S.all = !S.all; S.sel = -1; api.beep('tap'); api.say(S.all ? '接下來的操作會套用到五片。' : '只改' + FINGERS[S.cur] + '這一片。'); refresh(); });
      row.appendChild(allBtn); root.appendChild(row);
      var tabs = el('div', { class: 'nkna-tabs', role: 'tablist', 'aria-label': '工具' });
      TABS.forEach(function (t) {
        var b = el('button', { type: 'button', class: 'nkna-tab', role: 'tab', 'data-k': 'tab.' + t[0], 'aria-selected': 'false', 'aria-label': t[1] }, [el('i', { text: t[2], 'aria-hidden': 'true' }), el('span', { text: t[1] })]);
        b.addEventListener('click', function () { api.beep('tap'); setTab(t[0]); }); tabBtns[t[0]] = b; tabs.appendChild(b);
      });
      root.appendChild(tabs);
      pane = el('div', { class: 'nkna-pane', 'data-k': 'pane' }); root.appendChild(pane);
      root.appendChild(el('div', { class: 'nkna-foot' }, [K.btn('↩ 復原', undo, { k: 'undo', once: false }), K.btn('清掉', clearNail, { k: 'clear', once: false }), K.btn('預覽成品 ›', toLamp, { k: 'next', primary: true, once: false })]));
      refresh();
    }
    function setTab(t) { S.tab = t; S.sel = -1; S.mine = false; api.say(({ shape: '選甲型，或從款式庫挑一款當起點。', base: '點色卡上色；開「混色」可以自己調顏色。', grad: '選技法，再選第二個顏色。', paint: '直接在上面的指甲畫；點一下是圓點。', decal: '先選一種貼飾，再點指甲要放的位置。', glit: '選亮粉怎麼撒、什麼顏色。', top: '上封層，然後按「預覽成品」去照燈。' })[t]); refresh(); }
    function pickNail(i) { api.beep('tap'); S.cur = i; S.sel = -1; if (S.all) { S.all = false; api.say('只改' + FINGERS[i] + '。要一起改再按「五片一起改」。'); } refresh(); }
    function refresh() {
      if (S.view !== 'edit') return;
      thumbs.forEach(function (t, i) { t.b.setAttribute('aria-pressed', String(S.all || S.cur === i)); paintThumb(i); });
      if (allBtn) allBtn.setAttribute('aria-pressed', String(S.all));
      TABS.forEach(function (t) { if (tabBtns[t[0]]) tabBtns[t[0]].setAttribute('aria-selected', String(S.tab === t[0])); });
      renderPane(); paint(); hud();
    }
    function paintThumb(i) { var t = thumbs[i]; if (!t) return; var g = t.c.begin(); drawFinger(g, 20, 33, 20, skin(), 40); drawNail(g, D, i, 10, 33 - 31.2, 20, 31.2, { lite: true }); }
    function undo() { if (!hist.length) { api.say('沒有可以復原的了。', 'bad'); return; } setD(JSON.parse(hist.pop())); S.undoN = hist.length; S.sel = -1; api.beep('tap'); api.say('復原了一步。'); refresh(); }
    function clearNail() { snapshot(); targets().forEach(function (i) { D.n[i] = nail0(); }); S.sel = -1; api.beep('tap'); api.say(who() + '清乾淨了。'); refresh(); }

    // 各個工具做的事（都先記一步，可以復原）
    function applyBase(ci) { snapshot(); S.col = ci; targets().forEach(function (i) { D.n[i].b = ci; }); api.beep('tap'); api.say(who() + '塗上' + R.colorName(D, ci) + '。', 'ok'); refresh(); }
    function pickBase(ci) {
      if (S.mix && S.col >= 0 && ci !== S.col) { var m = R.colorRef(D, R.mix(R.hex(D, S.col), R.hex(D, ci), 0.5)); applyBase(m); api.say('混出' + R.colorName(D, m) + '，塗上去了。', 'ok'); }
      else applyBase(ci);
    }
    function bare() { snapshot(); targets().forEach(function (i) { D.n[i].b = -1; D.n[i].f = 0; }); api.beep('tap'); api.say(who() + '的底色卸掉了。'); refresh(); }
    function setFx(k) { snapshot(); targets().forEach(function (i) { var n = D.n[i]; if (k && n.b < 0) n.b = S.col; n.f = k; if (k) { n.c = S.col2; n.d = S.dir; } }); api.beep('tap'); api.say(k ? who() + '做成' + FXS[k].n + '。' : who() + '不加技法。', k ? 'ok' : ''); refresh(); }
    function setC2(ci) { S.col2 = ci; var hit = targets().filter(function (i) { return D.n[i].f > 0; }); if (hit.length) snapshot(); hit.forEach(function (i) { D.n[i].c = ci; }); hit = hit.length; api.beep('tap'); if (hit) api.say('第二個顏色換成' + R.colorName(D, ci) + '。', 'ok'); else api.say('先選一種技法，才看得出第二個顏色。', 'bad'); refresh(); }
    function setDir(d) { S.dir = d; snapshot(); targets().forEach(function (i) { if (D.n[i].f === 1) D.n[i].d = d; }); api.beep('tap'); refresh(); }
    function setShape(i) { snapshot(); D.s = i; api.beep('tap'); api.say('甲型換成' + SHAPES[i].n + '。', 'ok'); refresh(); }
    function usePreset(k) {
      if (k === 'custom') { setTab('paint'); api.say('自訂圖案：用彩繪筆自己畫，至少畫兩片。'); return; }
      snapshot(); R.preset(D, k, targets(), {}); S.sel = -1; api.beep('ok'); api.say(who() + '套用「' + styleN(k) + '」。', 'ok'); refresh();
    }
    function setGl(d) { snapshot(); targets().forEach(function (i) { D.n[i].g = d; D.n[i].gt = S.gtn; }); api.beep('tap'); api.say(d ? who() + '撒上亮粉（' + GLD[d].n + '）。' : who() + '不撒亮粉。', d ? 'ok' : ''); refresh(); }
    function setGt(t) { S.gtn = t; snapshot(); targets().forEach(function (i) { if (D.n[i].g) D.n[i].gt = t; }); api.beep('tap'); refresh(); }
    function setTop(t) { snapshot(); D.t = t; api.beep('tap'); api.say(t ? '上了' + TOPS[t].n + '封層。' : '先不上封層。', t ? 'ok' : ''); refresh(); }
    function decOp(op) {
      var n = D.n[S.cur], i = S.sel >= 0 && n.dc[S.sel] ? S.sel : n.dc.length - 1, d = n.dc[i];
      if (!d) { api.say('這片還沒有貼飾。', 'bad'); api.beep('bad'); return; }
      snapshot();
      if (op === 'rot') d.r = (d.r + 1) % 8; else if (op === 'size') d.z = (d.z + 1) % 3; else { n.dc.splice(i, 1); i = -1; }
      S.sel = i; api.beep('tap'); api.say(op === 'del' ? '拿掉一個貼飾。' : op === 'rot' ? '轉了一下。' : '換了大小。'); refresh();
    }
    function setTint(t) { S.dtn = t; var d = D.n[S.cur].dc[S.sel]; if (d) { snapshot(); d.tn = t; } api.beep('tap'); refresh(); }
    function strokeOp(op) {
      var hit = 0; snapshot();
      targets().forEach(function (i) { var n = D.n[i]; if (!n.st.length) return; hit++; if (op === 'undo') n.st.pop(); else n.st = []; });
      if (!hit) { hist.pop(); S.undoN = hist.length; api.say('還沒有畫任何東西。', 'bad'); return; }
      api.beep('tap'); api.say(op === 'undo' ? '擦掉最後一筆。' : who() + '的彩繪擦掉了。'); refresh();
    }
    function loadMine(id) {
      var L = W.NeonLib, w1 = null; try { w1 = L && L.works && L.works.get(id); } catch (e) { w1 = null; }
      if (!w1 || w1.kind !== 'nail') { api.say('這件作品找不到了。', 'bad'); return; }
      snapshot(); setD(R.decode(w1.data)); S.mine = false; S.sel = -1; api.beep('ok'); api.say('套用了「' + w1.n + '」。', 'ok'); refresh();
    }

    // 工具面板
    function lb(t) { return el('div', { class: 'nkna-lb', text: t }); }
    function chip(label, k, on, run, dis) { var b = el('button', { type: 'button', class: 'nkna-c', 'data-k': k, 'aria-pressed': String(!!on), text: label }); if (dis) b.disabled = true; b.addEventListener('click', function () { if (!b.disabled) run(); }); return b; }
    function sw(hex, name, k, on, run) { var b = el('button', { type: 'button', class: 'nkna-sw', 'data-k': k, 'aria-label': name, title: name, 'aria-pressed': String(!!on) }, [el('i', { style: { background: hex } })]); b.addEventListener('click', run); return b; }
    function palette(pre, cur, pick) {
      var box = el('div', { class: 'nkna-pal', role: 'group', 'aria-label': '顏色' }), i, from = Math.max(0, D.m.length - 8);
      PAL.forEach(function (c, j) { box.appendChild(sw(c[0], c[1], pre + '.' + j, cur === j, function () { pick(j); })); });
      for (i = from; i < D.m.length; i++) (function (ci) { box.appendChild(sw(R.hex(D, ci), R.colorName(D, ci), pre + '.' + ci, cur === ci, function () { pick(ci); })); })(PAL.length + i);
      return box;
    }
    function tints(list, pre, cur, pick) { return list.map(function (t, i) { return sw(i === 4 && list === GLITS ? 'conic-gradient(#FF9CEB,#8FF6FF,#FFE08A,#C9A7FF,#FF9CEB)' : t[0], t[1], pre + '.' + i, cur === i, function () { pick(i); }); }); }
    function ic(k, label, on, run, draw, emoji, dis) {
      var kids = [], c; if (draw) { c = mini(30, 30); kids.push(c.el); } else kids.push(el('i', { text: emoji, 'aria-hidden': 'true' }));
      kids.push(el('span', { text: label }));
      var b = el('button', { type: 'button', class: 'nkna-ic', 'data-k': k, 'aria-pressed': String(!!on), 'aria-label': label }, kids); if (dis) b.disabled = true;
      if (draw) draw(c.begin()); b.addEventListener('click', function () { if (!b.disabled) run(); }); return b;
    }
    function renderPane() {
      if (!pane) return;
      var act = document.activeElement, fk = act && pane.contains(act) ? act.getAttribute('data-k') : null, n = D.n[S.cur], t = S.tab, row, L = W.NeonLib, list;
      pane.textContent = ''; pane.setAttribute('data-tab', t);
      if (t === 'shape' && S.mine) {
        list = []; try { list = (L.works.list('nail') || []).slice(0, 6); } catch (e) { list = []; }
        pane.appendChild(lb('我的設計（點一件就套用，現在這組會被換掉，可以復原）'));
        row = el('div', { class: 'nkna-row' }); list.forEach(function (w1) { row.appendChild(chip(w1.n, 'mine.' + w1.id, false, function () { loadMine(w1.id); })); });
        row.appendChild(chip('‹ 回款式庫', 'mine.back', false, function () { S.mine = false; refresh(); })); pane.appendChild(row);
      } else if (t === 'shape') {
        pane.appendChild(lb('甲型（五片一起換）'));
        row = el('div', { class: 'nkna-g6' }); SHAPES.forEach(function (s, i) { row.appendChild(ic('shape.' + s.k, s.n, D.s === i, function () { setShape(i); }, function (g) { var h = 26 * s.len; nailPath(g, i, 7, 2 + 26 - h, 16, h); g.fillStyle = D.s === i ? '#FF9CEB' : '#D7C4E8'; g.fill(); })); }); pane.appendChild(row);
        pane.appendChild(lb('款式庫：套用到' + who() + '（原本的設計會被蓋掉）'));
        row = el('div', { class: 'nkna-g6' }); STYLES.forEach(function (s) { row.appendChild(ic('style.' + s.k, s.n.replace('夢幻', ''), false, function () { usePreset(s.k); }, null, s.e)); });
        list = 0; try { list = L && L.works ? L.works.count('nail') : 0; } catch (e2) { list = 0; }
        row.appendChild(ic('mine', L && L.works ? (list ? '我的設計' : '還沒作品') : '開發中', false, function () { S.mine = true; refresh(); }, null, '📂', !list)); pane.appendChild(row);
      } else if (t === 'base') {
        pane.appendChild(lb('指甲色卡：點一下就塗到' + who()));
        pane.appendChild(palette('col', n.b >= 0 ? n.b : -9, pickBase));
        row = el('div', { class: 'nkna-row' });
        row.appendChild(chip(S.mix ? '🎨 混色：開' : '🎨 混色：關', 'mix', S.mix, function () { S.mix = !S.mix; api.beep('tap'); api.say(S.mix ? '凝膠色盤：再點的顏色會跟現在的顏色混在一起。' : '混色關掉了，點哪個就是哪個。'); refresh(); }));
        row.appendChild(chip('卸掉底色', 'bare', false, bare)); pane.appendChild(row);
      } else if (t === 'grad') {
        pane.appendChild(lb('漸層與技法（' + who() + '）'));
        row = el('div', { class: 'nkna-row' }); FXS.forEach(function (f, i) { row.appendChild(chip(f.n, 'fx.' + f.k, n.f === i, function () { setFx(i); })); }); pane.appendChild(row);
        pane.appendChild(lb('第二個顏色：漸層的另一頭、法式的指尖、貓眼的光'));
        pane.appendChild(palette('c2', n.f ? n.c : S.col2, setC2));
        if (n.f === 1) { row = el('div', { class: 'nkna-row' }); DIRS.forEach(function (d, i) { var b = chip(d[0], 'dir.' + i, n.d === i, function () { setDir(i); }); b.setAttribute('aria-label', d[1]); b.title = d[1]; row.appendChild(b); }); pane.appendChild(row); }
      } else if (t === 'paint') {
        pane.appendChild(lb('彩繪筆刷：在上面的指甲畫（這片還能畫 ' + Math.max(0, LIM.pts - R.ptsOf(n)) + ' 點、' + Math.max(0, LIM.strokes - n.st.length) + ' 筆）'));
        pane.appendChild(palette('bc', S.bc, function (ci) { S.bc = ci; api.beep('tap'); refresh(); }));
        row = el('div', { class: 'nkna-row' }); ['細', '中', '粗'].forEach(function (nm, i) { row.appendChild(chip(nm, 'bw.' + i, S.bw === i, function () { S.bw = i; api.beep('tap'); refresh(); })); });
        row.appendChild(chip('少一筆', 'st.undo', false, function () { strokeOp('undo'); })); row.appendChild(chip('擦掉彩繪', 'st.clear', false, function () { strokeOp('clear'); })); pane.appendChild(row);
      } else if (t === 'decal') {
        pane.appendChild(lb('貼紙收納冊・珍珠盒・水鑽盒・蝴蝶結盒（一片最多 ' + LIM.decals + ' 個，這片有 ' + n.dc.length + ' 個）'));
        row = el('div', { class: 'nkna-g8' }); DECALS.forEach(function (d, i) { row.appendChild(ic('dec.' + d.k, d.n, S.dec === i, function () { S.dec = S.dec === i ? -1 : i; S.sel = -1; api.beep('tap'); api.say(S.dec >= 0 ? '選了' + d.n + '（' + d.p + ' NC）：點指甲放上去。' : '沒有選貼飾。'); refresh(); }, function (g) { drawDecal(g, i, 15, 15, d.k === 'bow' ? 8.5 : 11, 0, TINTS[S.dtn][0]); })); }); pane.appendChild(row);
        row = el('div', { class: 'nkna-row', style: { gap: '0' } }); tints(TINTS, 'tn', S.dtn, setTint).forEach(function (b) { row.appendChild(b); });
        row.appendChild(chip('⟳', 'dc.rot', false, function () { decOp('rot'); })).setAttribute('aria-label', '轉一下');
        row.appendChild(chip('⤢', 'dc.size', false, function () { decOp('size'); })).setAttribute('aria-label', '換大小');
        row.appendChild(chip('🗑', 'dc.del', false, function () { decOp('del'); })).setAttribute('aria-label', '拿掉'); pane.appendChild(row);
      } else if (t === 'glit') {
        pane.appendChild(lb('亮粉（' + who() + '）'));
        row = el('div', { class: 'nkna-row' }); GLD.forEach(function (g2, i) { row.appendChild(chip(g2.n, 'gl.' + i, n.g === i, function () { setGl(i); })); }); pane.appendChild(row);
        pane.appendChild(lb('亮粉的顏色'));
        row = el('div', { class: 'nkna-row', style: { gap: '0' } }); tints(GLITS, 'gt', n.g ? n.gt : S.gtn, setGt).forEach(function (b) { row.appendChild(b); }); pane.appendChild(row);
      } else {
        pane.appendChild(lb('封層（五片一起）'));
        row = el('div', { class: 'nkna-row' }); TOPS.forEach(function (tp, i) { row.appendChild(chip(tp.n, 'top.' + tp.k, D.t === i, function () { setTop(i); })); }); pane.appendChild(row);
        pane.appendChild(el('p', { class: 'nkna-note', text: '亮面最百搭、霧面比較低調、水光最亮。上好之後按「預覽成品」，放進美甲燈固化。' }));
      }
      if (fk) { var fe = pane.querySelector('[data-k="' + fk + '"]'); if (fe) { try { fe.focus({ preventScroll: true }); } catch (e3) {} } }
    }

    // 美甲桌的畫面
    function paint() {
      if (!cv || S.view !== 'edit') return;
      var g = cv.begin(), n = D.n[S.cur], j, m, nd, st;
      K.backdrop(g, 360, 196);
      g.fillStyle = 'rgba(255,156,235,.09)'; rr(g, 100, 152, 160, 60, 20); g.fill();
      drawFinger(g, 180, NY + NH, NW, skin(), 200);
      drawNail(g, D, S.cur, NX, NY, NW, NH, { sel: S.tab === 'decal' ? S.sel : -1 });
      g.lineWidth = 3; g.strokeStyle = 'rgba(19,17,41,.7)'; g.font = '700 12px "Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeText(S.all ? '五片一起改' : FINGERS[S.cur], 180, 184); tx(g, S.all ? '五片一起改' : FINGERS[S.cur], 180, 184, 12, '#FFFFFF', 'center', true);
      // 左邊：客人（或「自由設計」）＋現在拿著的東西
      if (isOrder) { g.font = '28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(S.order.who.face, 26, 30); tx(g, S.order.who.n, 48, 22, 13, '#F2F4FF', 'left', true); tx(g, '報價 ' + R.price(D) + ' NC', 48, 40, 11, '#A9B3D8'); }
      else { tx(g, '自由設計', 10, 22, 13, '#F2F4FF', 'left', true); tx(g, '估價 ' + R.price(D) + ' NC', 10, 40, 11, '#A9B3D8'); }
      if (S.tab === 'decal') { if (S.dec >= 0) { drawDecal(g, S.dec, 56, 112, 17, 0, TINTS[S.dtn][0]); tx(g, DECALS[S.dec].n + ' ' + DECALS[S.dec].p + ' NC', 56, 150, 11, '#C9CFEE', 'center'); } else tx(g, '選一種貼飾', 56, 120, 11, '#8F98BE', 'center'); }
      else if (S.tab === 'glit') { bottle(g, 56, 118, '', true); sq4(g, 56, 132); tx(g, '亮粉・' + GLITS[S.gtn][1], 56, 168, 11, '#C9CFEE', 'center'); }
      else if (S.tab === 'top') { bottle(g, 56, 118, '', true); tx(g, '封層・' + TOPS[D.t].n, 56, 168, 11, '#C9CFEE', 'center'); }
      else { j = S.tab === 'paint' ? S.bc : S.tab === 'grad' ? S.col2 : S.col; bottle(g, 56, 118, R.hex(D, j)); tx(g, R.colorName(D, j), 56, 168, 11, '#C9CFEE', 'center'); }
      // 右邊：客人要的（即時打勾）或這組設計的狀況
      if (isOrder) {
        tx(g, '客人要的', 252, 16, 11, '#8F98BE', 'left', true);
        m = R.match(S.order.spec, D, null); nd = R.needs(S.order.spec).filter(function (x) { return x.k !== 'time'; });
        nd.forEach(function (x, q) { var ok = m && m.rows[q] && m.rows[q][3], y = 36 + q * 21; tx(g, ok ? '✓' : '○', 258, y, 12, ok ? '#9BE38B' : '#6F789E', 'center', true); tx(g, x.short, 268, y, 12, ok ? '#B8F0C0' : '#DDE2FF'); });
      } else {
        st = R.styles(D); tx(g, '這組設計', 252, 16, 11, '#8F98BE', 'left', true);
        [['上色 ' + R.painted(D) + '／5 片', R.painted(D) === 5], [SHAPES[D.s].n, true], ['封層：' + TOPS[D.t].n, D.t > 0]].concat(st.slice(0, 4).map(function (k2) { return [styleN(k2) + '款', true]; })).forEach(function (r, q) { var y = 36 + q * 21; tx(g, r[1] ? '✓' : '○', 258, y, 12, r[1] ? '#9BE38B' : '#6F789E', 'center', true); tx(g, r[0], 268, y, 12, '#DDE2FF'); });
      }
    }
    function sq4(g, x, y) { sparkle(g, x - 8, y - 4, 5, GLITS[S.gtn][0]); sparkle(g, x + 7, y + 2, 4, S.gtn === 4 ? '#8FF6FF' : GLITS[S.gtn][0]); sparkle(g, x - 1, y + 10, 3.4, S.gtn === 4 ? '#FFE08A' : GLITS[S.gtn][0]); }

    // 在大指甲上操作（畫筆、放貼飾、拖貼飾）
    function gridOf(p) { var ge = geo(), u = (p.x - ge.x) / ge.w, v = (p.y - ge.y) / ge.h; return { u: u, v: v, x: int(u * 63, 0, 63), y: int(v * 63, 0, 63), near: u > -0.14 && u < 1.14 && v > -0.1 && v < 1.1 }; }
    function hitDecal(p) { var ge = geo(), n = D.n[S.cur], best = -1, bd = Infinity; n.dc.forEach(function (d, i) { var dx = ge.x + d.x / 63 * ge.w - p.x, dy = ge.y + d.y / 63 * ge.h - p.y, dist = Math.sqrt(dx * dx + dy * dy); if (dist <= Math.max(15, DEC_R[d.z] * ge.w * 1.3) && dist < bd) { bd = dist; best = i; } }); return best; }
    function pDown(p) {
      if (S.view !== 'edit' || S.over) return false;
      var q = gridOf(p), n = D.n[S.cur], hit, list;
      drag = null;
      if (!q.near) return false;
      if (S.tab === 'paint') {
        list = targets().filter(function (i) { return D.n[i].st.length < LIM.strokes && R.ptsOf(D.n[i]) < LIM.pts; });
        if (!list.length || list.indexOf(S.cur) < 0) { api.say('這片畫滿了，先擦掉幾筆。', 'bad'); api.beep('bad'); return false; }
        snapshot();
        drag = { k: 'st', list: list.map(function (i) { var s = { c: S.bc, w: S.bw, p: [q.x, q.y] }; D.n[i].st.push(s); return { n: D.n[i], s: s }; }), lx: q.x, ly: q.y };
        paint(); return true;
      }
      if (S.tab === 'decal') {
        hit = hitDecal(p);
        if (hit >= 0 && S.dec < 0) { S.sel = hit; drag = { k: 'mv', i: hit, moved: false }; refresh(); return true; }
        if (S.dec < 0) { api.say('先在下面選一種貼飾。', 'bad'); return false; }
        if (!R.inside(D.s, q.u, q.v)) { api.say('要放在甲面上。', 'bad'); api.beep('bad'); return false; }
        list = targets().filter(function (i) { return D.n[i].dc.length < LIM.decals; });
        if (list.indexOf(S.cur) < 0) { api.say('這片已經有 ' + LIM.decals + ' 個貼飾了。', 'bad'); api.beep('bad'); return false; }
        snapshot(); list.forEach(function (i) { D.n[i].dc.push({ t: S.dec, x: q.x, y: q.y, tn: S.dtn, z: 1, r: 0 }); });
        S.sel = n.dc.length - 1; drag = { k: 'mv', i: S.sel, moved: true }; api.beep('ok'); api.say(who() + '放上' + DECALS[S.dec].n + '。可以拖著調位置。', 'ok'); refresh(); return true;
      }
      if (S.tab === 'base') { if (S.col >= 0) applyBase(S.col); return false; }
      return false;
    }
    function pMove(p) {
      if (!drag) return; var q = gridOf(p);
      if (drag.k === 'st') {
        if (Math.abs(q.x - drag.lx) + Math.abs(q.y - drag.ly) < 2) return;
        drag.lx = q.x; drag.ly = q.y;
        drag.list.forEach(function (it) { if (R.ptsOf(it.n) < LIM.pts) it.s.p.push(q.x, q.y); });
        paint();
      } else { var d = D.n[S.cur].dc[drag.i]; if (!d || (d.x === q.x && d.y === q.y)) return; if (!drag.moved) { snapshot(); drag.moved = true; } d.x = q.x; d.y = q.y; paint(); }
    }
    function pUp() {
      if (!drag) return; var dr = drag, d; drag = null;
      if (dr.k === 'st') {
        dr.list.forEach(function (it) { var over = R.ptsOf(it.n) - it.s.p.length / 2, sp = R.simplify(it.s.p, 0.9); it.s.p = sp.slice(0, Math.max(1, LIM.pts - over) * 2); });
        api.beep('tap'); api.say(R.ptsOf(D.n[S.cur]) >= LIM.pts ? '這片畫滿了。' : '畫了一筆。', 'ok'); refresh();
      } else { d = D.n[S.cur].dc[dr.i]; if (d && !R.inside(D.s, d.x / 63, d.y / 63)) api.say('貼飾超出甲面了，容易勾到。', 'bad'); refresh(); }
    }

    // —— 預覽成品、美甲燈 ——
    function paintLamp(on, a, done) {
      if (!cv) return; var g = cv.begin();
      g.fillStyle = '#17142F'; g.fillRect(0, 0, 360, 196);
      var lg = g.createRadialGradient(180, 210, 20, 180, 150, 220); lg.addColorStop(0, 'rgba(255,156,235,.16)'); lg.addColorStop(1, 'rgba(255,156,235,0)'); g.fillStyle = lg; g.fillRect(0, 0, 360, 196);
      drawHand(g, D, skin());
      if (S.view === 'lamp') drawLamp(g, on, a);
      if (done) HAND.forEach(function (f, i) { if (D.n[i].b >= 0) sparkle(g, f[0] + (i % 2 ? 13 : -12) + Math.sin(f[3]) * 60, f[1] + 6, 5, '#FFFFFF'); });
    }
    function lampBtns(kids) { if (!btnRow) return; btnRow.textContent = ''; kids.forEach(function (b) { btnRow.appendChild(b); }); }
    function toLamp() {
      if (!R.painted(D)) { api.say('至少先幫一片上底色。', 'bad'); api.beep('bad'); return; }
      clearView(); S.view = 'lamp'; S.p = 0; S.curing = false;
      stage = K.stage(root, 360, 196, { k: 'stage', maxH: clamp(api.h - 200, 140, 220) }); cv = K.canvas(stage, { label: '成品預覽：整隻手放在美甲燈下', k: 'canvas' }); stage.onfit = function () { paintLamp(S.curing, 1, S.cure != null); };
      var st = R.styles(D), C = R.CURE;
      root.appendChild(el('div', { class: 'nkna-cap', 'data-k': 'summary', text: '預覽：上色 ' + R.painted(D) + '／5 片' + (st.length ? ' · ' + st.map(styleN).join('、') : '') + ' · 封層' + TOPS[D.t].n + ' · 報價 ' + R.price(D) + ' NC' }));
      cureEl = el('div', { class: 'nkna-cure', 'data-k': 'cure', 'data-v': '0', role: 'meter', 'aria-label': '固化進度', 'aria-valuemin': '0', 'aria-valuemax': String(C.max) }, [el('i', { class: 'f' }), el('i', { class: 'z', style: { left: C.lo / C.max * 100 + '%', width: (C.hi - C.lo) / C.max * 100 + '%' } })]);
      root.appendChild(cureEl);
      root.appendChild(el('div', { class: 'nkna-scale', 'aria-hidden': 'true' }, [el('span', { text: '還沒乾', style: { left: '20%' } }), el('span', { class: 'g', text: '剛好', style: { left: (C.lo + C.hi) / 2 / C.max * 100 + '%' } }), el('span', { text: '太久', style: { left: '93%' } })]));
      btnRow = el('div', { class: 'nkna-foot' }); root.appendChild(btnRow);
      lampBtns([K.btn('‹ 回去修改', function () { showEdit(); api.say('再修一下。'); }, { k: 'back', once: false }), K.btn('放進美甲燈', startCure, { k: 'cure.go', primary: true })]);
      paintLamp(false, 0, false); hud();
      api.say(D.t ? '都好了就放進美甲燈；進度到綠色那一段再取出。' : '還沒上封層：可以回去補，或直接照燈。', D.t ? '' : 'bad');
    }
    function setCure(p) { if (!cureEl) return; cureEl.firstChild.style.width = clamp(p / R.CURE.max, 0, 1) * 100 + '%'; cureEl.setAttribute('data-v', p.toFixed(3)); cureEl.setAttribute('aria-valuenow', p.toFixed(2)); }
    function startCure() {
      if (S.curing || S.cure != null || S.over) return;
      S.curing = true; S.p = 0; lastTick = 0; api.beep('ok'); api.say('照燈中…到綠色那一段就按「取出」。');
      lampBtns([K.btn('取出', function () { stopCure(false); }, { k: 'cure.stop', primary: true })]);
      stopLoop = api.loop(function (dt, ts) {
        if (!S.curing) return;
        S.p = Math.min(R.CURE.max, S.p + dt * 1000 / R.CURE.ms * R.CURE.max); setCure(S.p);
        if (S.p - lastTick >= 0.2) { lastTick = S.p; api.beep('tick'); }
        paintLamp(true, api.reduced ? 1 : 0.8 + 0.2 * Math.sin(ts / 90), false);
        if (S.p >= R.CURE.max) stopCure(false);
      });
    }
    function stopCure(forced) {
      if (!S.curing) return; S.curing = false; if (stopLoop) { stopLoop(); stopLoop = null; }
      S.cure = S.p; var cq = R.cureQ(S.cure);
      if (isOrder) { if (tm) tm.stop(); S.used = forced ? S.order.spec.time + 1 : Math.round((limit - S.left) / 100) / 10; }
      setCure(S.p); paintLamp(false, 0, cq.q >= 0.6); api.beep(cq.k === 'good' ? 'ok' : 'bad'); if (!forced) api.say(cq.n + (cq.k === 'good' ? '！表面亮晶晶的。' : cq.k === 'over' ? '。下次早一點取出。' : '。下次多照一下。'), cq.k === 'good' ? 'ok' : 'bad');
      hud();
      if (forced) { showReview(); return; }
      lampBtns([isOrder ? K.btn('請客人看看 ›', showReview, { k: 'review', primary: true }) : K.btn('完成，收進作品集', finish, { k: 'finish', primary: true })]);
    }

    // —— 顧客評價、整理工作台（order）——
    function fin() { return R.final(mode, D, { spec: S.order ? S.order.spec : null, cure: S.cure, tidy: S.tidy, used: S.used }); }
    function showReview() {
      if (S.over) return;
      clearView(); S.view = 'review'; if (tm) tm.stop();
      var f = fin(), L = W.NeonLib, full = false, o = S.order;
      try { full = !L || !L.works || L.works.full('nail'); } catch (e) { full = true; }
      if (full) S.keep = false;
      root.appendChild(el('div', { class: 'nkna-head' }, [el('div', { class: 'nkna-face', text: o.who.face, 'aria-hidden': 'true' }), el('div', { class: 't' }, [el('b', { text: o.who.n + '的評價' }), el('span', { text: f.match ? '符合 ' + f.match.hit + '／' + f.match.n + ' 項' : '沒有特別的要求' })])]));
      root.appendChild(el('div', { class: 'nkna-bubble', 'data-k': 'comment', text: R.comment(f, o.who) }));
      stage = K.stage(root, 360, 196, { k: 'stage', maxH: clamp(api.h - 420, 96, 150) }); cv = K.canvas(stage, { label: '做好的美甲', k: 'canvas' }); stage.onfit = function () { paintLamp(false, 0, f.craft.cure.q >= 0.6); }; paintLamp(false, 0, f.craft.cure.q >= 0.6);
      if (f.match) root.appendChild(needList(f.match.rows.map(function (r) { return { k: r[4], label: r[0] + '：' + r[1], text: (r[3] ? '✓ ' : '✗ ') + r[2], ok: r[3] }; })));
      root.appendChild(el('div', { class: 'nkna-row' }, [chip(S.keep ? '📌 這組設計會收進作品集' : full ? (L && L.works ? '作品集的美甲放滿了' : '作品集開發中') : '📌 把這組設計收進作品集', 'keep', S.keep, function () { S.keep = !S.keep; api.beep('tap'); showReview(); }, full)]));
      root.appendChild(el('div', { class: 'nkna-foot' }, [K.btn('整理工作台 ›', showTidy, { k: 'tidy.go', primary: true })]));
      api.say(f.match && f.match.match ? '客人要的全部做到了！' : '看看哪幾項有對到。', f.match && f.match.match ? 'ok' : ''); hud();
    }
    function showTidy() {
      if (S.over) return;
      clearView(); S.view = 'tidy';
      var T = R.TIDY, items = el('div', { class: 'nkna-items', 'data-k': 'items' }), zones = el('div', { class: 'nkna-zones', 'data-k': 'zones' }), order = rnd.shuffle(T.items);
      function draw() {
        items.textContent = ''; zones.textContent = '';
        order.forEach(function (it) { if (S.plays[it[0]] && S.plays[it[0]].ok) return; items.appendChild(el('button', { type: 'button', class: 'nkna-it', 'data-drag': it[0], 'data-k': 'it.' + it[0], 'aria-pressed': 'false', 'aria-label': it[2] }, [el('i', { text: it[1], 'aria-hidden': 'true' }), el('span', { text: it[2] })])); });
        T.zones.forEach(function (z) { var c = T.items.filter(function (it) { return it[3] === z[0] && S.plays[it[0]] && S.plays[it[0]].ok; }).length; zones.appendChild(el('button', { type: 'button', class: 'nkna-zone', 'data-zone': z[0], 'data-k': 'z.' + z[0], 'aria-label': z[2] }, [el('i', { text: z[1], 'aria-hidden': 'true' }), el('span', { text: z[2] }), el('small', { text: c ? '收了 ' + c + ' 樣' : '' })])); });
        hud();
      }
      function drop(id, zone) {
        var it = null; T.items.forEach(function (x) { if (x[0] === id) it = x; }); if (!it || S.over) return;
        var p = S.plays[id] = S.plays[id] || { ok: false, miss: 0 };
        if (it[3] === zone) { p.ok = true; api.beep('ok'); api.say(it[2] + '收好了。', 'ok'); } else { p.miss++; api.beep('bad'); api.say(it[2] + '不是放那裡，再想想。', 'bad'); }
        S.tidy = R.tidyScore(S.plays); draw();
        if (T.items.every(function (x) { return S.plays[x[0]] && S.plays[x[0]].ok; })) { api.say('工作台乾乾淨淨，可以結帳了。', 'ok'); api.after(500, finish); }
      }
      root.appendChild(el('div', { class: 'nkna-cap', text: '客人滿意地看著手。把桌上的東西放回原位：拖過去，或先點東西、再點位置。' }));
      root.appendChild(items); root.appendChild(zones);
      root.appendChild(el('div', { class: 'nkna-foot' }, [K.btn('收工，結帳', finish, { k: 'tidy.done', primary: true })]));
      dnd = K.dnd({ root: root, drop: drop }); draw(); api.say('色膠放色膠架、工具放工具筒、垃圾丟垃圾桶。');
    }

    // —— 收尾：把結果交給外殼（只會算一次）——
    function result(f) {
      var cards = f.craft.cure.q >= 0.6 && f.craft.painted === 5 && f.score >= 50 ? R.cards(f.styles) : [], o = S.order, res;
      res = { score: f.score, parts: f.parts, text: isOrder ? R.comment(f, o && o.who) : R.freeText(f.score), out: { styles: f.styles, price: f.price, cure: f.craft.cure.k } };
      if (cards.length) res.coll = cards;
      if (S.keep) res.work = { kind: 'nail', n: R.title(D), data: R.encode(D) };
      if (isOrder) { res.out.who = o ? o.who.n : ''; res.out.budget = o ? o.spec.budget || 0 : 0; res.out.used = S.used; res.out.tidy = S.tidy; res.out.match = !!(f.match && f.match.match); res.out.ratio = f.match ? Math.round(f.match.ratio * 1000) / 1000 : null; res.out.hit = f.match ? f.match.hit : 0; res.out.n = f.match ? f.match.n : 0; }
      else if (f.craft.painted) res.fx = { flags: { 'nail.on': R.look(D) } };
      return res;
    }
    function finish() { if (S.over || !api) return; S.over = true; if (tm) tm.stop(); api.done(result(fin())); }

    return {
      S: S, D: D, R: R, book: book,
      mount: function (r, a) { root = r; api = a; css(); root.classList.add('nkna'); if (!isOrder) { showEdit(); api.say('先選甲型，再上底色。慢慢做，不計時。'); } else if (S.order) showTicket(); else showBook(); },
      keys: function (k) {
        if (S.view === 'lamp' && (k === ' ' || k === 'Enter')) { if (S.curing) stopCure(false); else if (S.cure == null) startCure(); else return false; return; }
        if (S.view !== 'edit') return false;
        var i = parseInt(k, 10); if (i >= 1 && i <= 5) { pickNail(i - 1); return; }
        if (k === 'a') { allBtn.click(); return; } if (k === 'z') { undo(); return; }
        return false;
      },
      quick: function (c, base) {
        var o = S.order || (book && book[0]), a = R.auto(clamp(base / 100, 0.3, 0.74), mode, o ? o.spec : null, rnd);
        if (isOrder) return { score: base, text: '你照平常的手感幫' + (o ? o.who.n : '客人') + '做完，沒有特別對單。', out: { who: o ? o.who.n : '', quick: true } };
        return { score: base, text: '照平常的手感做了一組簡單的款式。', work: { kind: 'nail', n: R.title(a.D), data: R.encode(a.D) }, fx: { flags: { 'nail.on': R.look(a.D) } }, out: { styles: R.styles(a.D), price: R.price(a.D), quick: true } };
      },
      // 測試用：照品質 0–1 做完一局（order 沒選客人就接預約本的第一位）
      auto: function (q) {
        if (S.over || !api) return;
        if (isOrder && !S.order) S.order = book[0];
        var a = R.auto(q, mode, S.order ? S.order.spec : null, null);
        setD(a.D); S.cure = a.cure < 0 ? null : a.cure; S.curing = false; S.tidy = a.tidy;
        if (isOrder) S.used = Math.round(S.order.spec.time * a.used);
        finish();
      },
      destroy: function () { S.over = true; if (dragH) dragH.off(); if (dnd) dnd.off(); if (stage) stage.off(); if (stopLoop) stopLoop(); }
    };
  }

  K.define('nail', {
    title: '美甲', kick: 'NEON MINI · 美甲工作室', sub: '自己設計一組，或接客人的單', icon: '💅',
    modes: {
      free: { n: '自由設計', sub: '幫自己做一組美甲，收進作品集', icon: '💅', min: 30, skill: 'design', work: 'nail', gain: ['一件美甲作品', '美甲款式卡（圖鑑）'], tiers: [[85, { mood: 6 }], [60, { mood: 4 }], [30, { mood: 2 }]],
        how: ['五片指甲：先選甲型，再上底色；「五片一起改」關掉就能一片一片做。', '漸層、法式、貓眼、玻璃感、彩繪筆刷、貼紙與立體飾品、亮粉都可以加，也能從款式庫挑一款當起點。', '最後上封層、放進美甲燈：進度到綠色那一段再取出。', '不計時。五片都上色、有設計、有封層、固化得剛好，分數最高；作品會收進作品集。'], make: make },
      order: { n: '接客人的單', sub: '照客人要的顏色、款式和預算做', icon: '📒', min: 45, skill: 'design', levels: 3, levelNames: ['新客人', '熟客', '挑剔的客人'], lv: R.level, gain: ['工資照表現由店家發', '美甲款式卡（圖鑑）'], tiers: [[80, { mood: 3 }], [50, { mood: 1 }]],
        how: ['從預約本選一位客人，讀清楚他要的顏色、款式、預算和時間。', '開始設計後會計時；畫面右邊是客人的要求，做到的會打勾。報價照用的材料算，別超過預算。', '做好後放進美甲燈固化，請客人看成品，再把工作台整理好。', '分數＝手藝（上色、封層、固化、整理）＋符合客人要求的比例。'], make: make }
    },
    R: R
  });
  if (NM.nail) { NM.nail.draw = drawWork; NM.nail.drawNail = drawNail; }
})();
