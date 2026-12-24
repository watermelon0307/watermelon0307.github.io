// 家具目錄的底：顏色、登記、共用的小細節（木紋、把手、腳）。每一類家具各自一個檔案，畫法都是 (g, 顏色[], 狀態) => 畫。
import { Geo, lighter, darker, seedOf } from './iso.mjs';

/** 可以換的顏色。順序就是選色盤的順序 */
export const INK = {
  cloth: ['#ECE5D8', '#D6C8B1', '#B9A88F', '#C8805F', '#A9563F', '#D2A24C', '#8C9468', '#5E6F55', '#AEBBA6', '#9DB2C4', '#5C7694', '#34465F', '#D0A29B', '#8C4A52', '#A295AD', '#54565E', '#BEC0C2'],
  wood: ['#E3CDA8', '#CDA572', '#B07F4F', '#845A3D', '#50382F', '#EFEAE0', '#435A4D', '#A6543F', '#8199A8', '#2F3338'],
  metal: ['#33363B', '#C99F58', '#BFC5CB', '#F0ECE4', '#B7503E', '#4B6455', '#8A6A4A'],
  clay: ['#F1ECE2', '#D9CDBB', '#C07B59', '#A8BFB2', '#5C7B86', '#3E557A', '#D5A64F', '#DDB0A5', '#7D8A63', '#3D3B3E'],
  hide: ['#B5703F', '#8A4F31', '#5A3A2C', '#D9B88C', '#2F2E31', '#6B7A5C'],
  leaf: ['#5F7F4F', '#476A4C', '#7E9A5B', '#8FA88A', '#A66A5A'],
  paper: ['#F7F2E6', '#EFD9B4', '#E3C9C0', '#CBD8D6', '#D9CBE0'],
  bloom: ['#E8A79B', '#F0E6D2', '#E2B352', '#C46A6A', '#A99BC6', '#F3C9B5'],
  wall: ['#F1EBDF', '#E6DCCB', '#D9C3A9', '#C9A08A', '#B87D63', '#D8BD84', '#B8BD9F', '#8D9B80', '#4F6457', '#BFCBD2', '#8CA3B3', '#4B6076', '#D9BDB6', '#A8878C', '#C9C2D2', '#A9ABAE', '#55565B']
};
/** 每個顏色叫什麼（選色盤的說明、點家具時的圖說） */
const NAMES = {
  cloth: '米白 亞麻 駝色 陶土 磚紅 芥黃 橄欖 松綠 灰綠 霧藍 石藍 靛藍 藕粉 酒紅 藤紫 炭灰 淺灰', wood: '白樺 橡木 柚木 胡桃 黑檀 刷白 墨綠 朱紅 灰藍 全黑', metal: '黑鐵 黃銅 不鏽鋼 白漆 紅漆 綠漆 古銅',
  clay: '白瓷 粗陶 紅陶 青瓷 灰藍 靛青 芥黃 粉釉 苔綠 黑陶', hide: '駝皮 棕皮 深棕皮 原色皮 黑皮 橄欖皮', leaf: '綠 深綠 嫩綠 灰綠 紅葉', paper: '白紙 杏黃 粉紅 水藍 淡紫', bloom: '粉 白 黃 紅 紫 杏', wall: '米白 奶茶 杏仁 陶粉 赤陶 麥黃 灰綠 鼠尾草 森林綠 淺藍 灰藍 深藍 玫瑰灰 藕紫 淡紫 灰 炭黑'
};
export const inkName = (p, i) => NAMES[p]?.split(' ')[i] || '';

export const GOODS = new Map();
export const CATS = [['seat', '坐的'], ['table', '桌子'], ['store', '收納'], ['bed', '睡的'], ['cook', '廚房'], ['lamp', '燈'], ['plant', '植物'], ['rug', '地毯'], ['small', '小東西'], ['wall', '牆上'], ['open', '門窗'], ['live', '會動的']];
/** 登記一件。slots＝[[名稱, 色盤, 預設第幾個]…]；more：{ flat 地毯, wall 掛牆上, hang 從上面垂下來, small 可以放在別的東西上, tops 可以放東西的檯面, lamp 會亮, live 連到別的小程式, solid 不是一整塊的分成幾段, cut 會在牆上開洞, photos 放得下幾張照片, see 目錄裡轉幾次好看 } */
export const good = (key, name, cat, size, slots, draw, more) => { GOODS.set(key, { key, name, cat, w: size[0], d: size[1], h: size[2], slots, draw, ...more }); };
export const inks = (it, c) => it.slots.map(([, p, i], n) => (c && c[n] != null && INK[p][c[n]]) || INK[p][i]);

/** 畫一件（還沒有放到房間裡的位置）：回傳 { parts, sh } */
export function build(it, { r = 0, c, L, pos, state = {}, seed } = {}) {
  const g = new Geo({ r, w: it.w, d: it.d, L, pos, seed: seed || seedOf(it.key) }); it.draw(g, inks(it, c), state, it); return g;
}

// ---------- 共用的細節（給 box 的 on 用：(寬, 高, 上色, 骰子) => 樹） ----------
const n2 = (n) => Math.round(n * 100) / 100;
export const line = (x0, y0, x1, y1, c, w = .12, o) => ['path', { d: 'M' + n2(x0) + ' ' + n2(y0) + 'L' + n2(x1) + ' ' + n2(y1), stroke: c, 'stroke-width': w, 'stroke-linecap': 'round', opacity: o }];
export const pane = (x, y, w, h, c, o = {}) => ['rect', { x: n2(x), y: n2(y), width: n2(w), height: n2(h), fill: c, rx: o.r, opacity: o.o, stroke: o.s, 'stroke-width': o.sw }];
export const dot = (x, y, r, c, o) => ['circle', { cx: n2(x), cy: n2(y), r, fill: c, opacity: o }];
/** 木紋：幾條長短不一的細線。dir＝1 直的 */
export const grain = (base, n = 4, dir = 0) => (w, h, k, rnd) => { const out = [], a = dir ? h : w, b = dir ? w : h; for (let i = 0; i < n; i++) { const y = b * (.12 + .76 * (i + rnd() * .8) / n), s = a * rnd() * .35, e = a * (.62 + rnd() * .36), q = (rnd() - .5) * .3; out.push(['path', { d: dir ? 'M' + n2(y) + ' ' + n2(s) + 'Q' + n2(y + q) + ' ' + n2((s + e) / 2) + ' ' + n2(y) + ' ' + n2(e) : 'M' + n2(s) + ' ' + n2(y) + 'Q' + n2((s + e) / 2) + ' ' + n2(y + q) + ' ' + n2(e) + ' ' + n2(y), fill: 'none', stroke: k(darker(base, .26)), 'stroke-width': .09, opacity: .42 }]); } return out; };
/** 幾個細節疊在一起 */
export const both = (...fs) => (w, h, k, rnd) => fs.map((x) => x(w, h, k, rnd));
/** 抽屜或門：cols × rows，把手 knob：'bar' 橫桿、'dot' 圓鈕、'cut' 挖洞、'' 沒有 */
export const doors = (base, cols, rows, knob, metal, o = {}) => (w, h, k) => { const out = [], m = o.m ?? .28, gap = .16, cw = (w - m * 2 - gap * (cols - 1)) / cols, ch = (h - m * 2 - gap * (rows - 1)) / rows; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const x = m + i * (cw + gap), y = m + j * (ch + gap); out.push(pane(x, y, cw, ch, k(o.fill || lighter(base, .07)), { s: k(darker(base, .42)), sw: .1 }), line(x + .1, y + .1, x + cw - .1, y + .1, k(lighter(base, .4)), .08, .7)); const mx = x + cw / 2, my = y + (rows > 1 ? ch / 2 : ch * .32); if (knob === 'bar') out.push(line(mx - Math.min(.7, cw * .2), my, mx + Math.min(.7, cw * .2), my, k(metal), .2)); if (knob === 'dot') out.push(dot(cols > 1 && rows === 1 ? (i % 2 ? x + .55 : x + cw - .55) : mx, rows === 1 ? h / 2 : my, .2, k(metal))); if (knob === 'cut') out.push(pane(mx - .6, y + .12, 1.2, .3, k(darker(base, .66)), { r: .14 })); if (knob === 'side') out.push(line(i % 2 ? x + .5 : x + cw - .5, h / 2 - .9, i % 2 ? x + .5 : x + cw - .5, h / 2 + .9, k(metal), .2)); } return out; };
/** 四隻腳：i＝離邊多少，splay＝往外斜多少 */
export function legs(g, w, d, h, r, m, { i = 1, splay = 0, x0 = 0, y0 = 0, r0 } = {}) { for (const [x, y, a, b] of [[i, i, -1, -1], [w - i, i, 1, -1], [i, d - i, -1, 1], [w - i, d - i, 1, 1]]) g.leg(x0 + x, y0 + y, 0, h, r, m, { to: [x0 + x + a * splay, y0 + y + b * splay], r0 }); }
