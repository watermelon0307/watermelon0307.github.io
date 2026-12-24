// 畫布上的字：自己斷行、自己畫，橫排直排都行。螢幕、縮圖、輸出的大圖都用這一支，換行的位置永遠一樣。
const SONG = '"Songti TC","Noto Serif TC","Hiragino Mincho ProN",PMingLiU,serif';
/** 六種字體（都是裝置本來就有的，或 bridge.css 內嵌的兩套西文） */
export const FACES = [
  { id: 'song', name: '明體', css: SONG, thin: 400, bold: 700 },
  { id: 'hei', name: '黑體', css: '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif', thin: 300, bold: 600 },
  { id: 'kai', name: '楷體', css: '"LXGW WenKai TC","Kaiti TC",BiauKai,"DFKai-SB",STKaiti,' + SONG, thin: 400, bold: 700 },
  { id: 'yuan', name: '圓體', css: 'Huninn,"Yuanti TC","Hiragino Maru Gothic ProN","Zen Maru Gothic","PingFang TC","Noto Sans TC",sans-serif', thin: 400, bold: 700 },
  { id: 'lite', name: '細襯線', css: 'WarmthLatin,"Cormorant Garamond",' + SONG, thin: 300, bold: 400 },
  { id: 'dido', name: '粗襯線', css: 'WarmthDidone,"Playfair Display",' + SONG, thin: 900, bold: 900 }
];
export const face = (id) => FACES.find((f) => f.id === id) || FACES[0];
export const fontOf = (id, size, bold) => { const f = face(id); return (bold ? f.bold : f.thin) + ' ' + size + 'px ' + f.css; };
/** 內嵌的西文字型要先下載好，第一次畫才不會是替代字 */
export const fontsReady = async (ids) => { const want = ids.filter((x) => x === 'lite' || x === 'dido'); if (want.length && document.fonts) await Promise.all(want.map((x) => document.fonts.load(fontOf(x, 40), 'Ag0').catch(() => {}))); };

const NO_HEAD = '，。、；：？！）」』】》〉…—～,.;:?!)]}%', NO_TAIL = '（「『【《〈([{', TURN = /[（）「」『』【】《》〈〉—…～()[\]{}<>\-–_=|/~]/, CENTER = '，。、：；！？', WORD = /[A-Za-z0-9\u00C0-\u024F'’.,:&@#%+\-/]/;
let pen = null; const M = () => (pen ||= document.createElement('canvas').getContext('2d'));
/** 切成不能再拆的小段：中日韓一個字一段，西文一個單字一段 */
function pieces(line) { const out = []; let w = ''; for (const c of line) { if (WORD.test(c)) { w += c; continue; } if (w) { out.push(w); w = ''; } out.push(c); } if (w) out.push(w); return out; }

/**
 * 排版。o：{ s 字, f 字體, size 字級, b 粗, w 最寬（直排時是最高；0＝不限）, lh 行距, ls 字距（em）, a 對齊 l|c|r, v 直排 }
 * 回傳 { w, h, ops:[{ s, x, y, turn }], lines:[{ x, y, w, h }], font, size }，左上角是 0,0
 */
export function layout(o) {
  const size = o.size || 40, ls = (o.ls || 0) * size, lh = (o.lh || 1.5) * size, g = M(), font = fontOf(o.f, size, o.b); g.font = font;
  const max = o.w > 0 ? Math.max(size, o.w) : Infinity, wide = (s) => g.measureText(s).width, rows = [];
  const len = (p) => (o.v ? (p.length === 1 || (p.length <= 2 && WORD.test(p)) ? size : wide(p) + size * .1) + ls : wide(p) + ls * p.length);
  for (const para of String(o.s || '').split('\n')) {
    let row = [], n = 0;
    const push = () => { while (row.length && row.at(-1).s === ' ') n -= row.pop().n; rows.push({ row, n: Math.max(0, n - ls) }); row = []; n = 0; };
    let bits = pieces(para); 
    for (let i = 0; i < bits.length; i++) {
      let p = bits[i], l = len(p);
      while (!o.v && l > max && p.length > 1) { let k = p.length - 1; while (k > 1 && len(p.slice(0, k)) > max - n) k--; if (k <= 1 && row.length) { push(); continue; } row.push({ s: p.slice(0, k), n: len(p.slice(0, k)) }); n += row.at(-1).n; push(); p = p.slice(k); l = len(p); }   // 比整行還長的單字才拆開
      if (n + l - ls > max && row.length) {
        // 標點不放在一行的開頭：前一個字一起帶下去；左括號不留在行尾
        const carry = []; if (NO_HEAD.includes(p[0]) && row.length > 1) carry.unshift(row.pop()); while (row.length > 1 && NO_TAIL.includes(row.at(-1).s)) carry.unshift(row.pop());
        for (const c of carry) n -= c.n; push(); for (const c of carry) { row.push(c); n += c.n; }
      }
      if (p === ' ' && !row.length) continue; row.push({ s: p, n: l }); n += l;
    }
    push();
  }
  const most = Math.max(size * .5, ...rows.map((r) => r.n)), ops = [], lines = [], gap = (r) => (o.a === 'c' ? (most - r.n) / 2 : o.a === 'r' ? most - r.n : 0);
  if (!o.v) rows.forEach((r, i) => {
    let x = gap(r); const y = i * lh; lines.push({ x, y: y + (lh - size) / 2, w: r.n, h: size });
    for (const p of r.row) { if (ls && p.s.length > 1) [...p.s].forEach((c, k, all) => ops.push({ s: c, x: x + wide(all.slice(0, k).join('')) + ls * k, y: y + lh / 2 + size * .38 })); else if (p.s !== ' ' && p.s !== '\u3000') ops.push({ s: p.s, x, y: y + lh / 2 + size * .38 }); x += p.n; }
  });
  else rows.forEach((r, i) => {
    const cx = (rows.length - i - .5) * lh; let y = gap(r); lines.push({ x: cx - size / 2, y, w: size, h: r.n });
    for (const p of r.row) {
      const c = p.s;
      if (c !== ' ' && c !== '\u3000') {
        if (c.length > 2 || (c.length === 1 && TURN.test(c))) { const m = wide(c); ops.push({ s: c, x: cx, y: y + (p.n - ls) / 2, turn: true, dx: -m / 2, dy: size * .38 }); }
        else if (CENTER.includes(c)) { const m = g.measureText(c); ops.push({ s: c, x: cx - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, y: y + size / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 }); }   // 標點放在格子正中間（台灣的習慣），不管這個字型把它畫在哪
        else ops.push({ s: c, x: cx - wide(c) / 2, y: y + size * .88 });
      }
      y += p.n;
    }
  });
  return { w: o.v ? rows.length * lh : most, h: o.v ? most : rows.length * lh, ops, lines, font, size, v: !!o.v };
}
export function draw(g, l, color) {
  g.font = l.font; g.fillStyle = color; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  for (const p of l.ops) { if (!p.turn) { g.fillText(p.s, p.x, p.y); continue; } g.save(); g.translate(p.x, p.y); g.rotate(Math.PI / 2); g.fillText(p.s, p.dx, p.dy); g.restore(); }
}
/** 沿著圓弧寫字（郵戳用）。a：正中間那個字的角度；in＝字頭朝圓心（下半圈） */
export function arc(g, text, r, a, { font, color, track = 0, flip = false }) {
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'center'; const cs = [...text], ws = cs.map((c) => g.measureText(c).width + track), all = ws.reduce((x, y) => x + y, 0); let t = a - (flip ? -1 : 1) * all / 2 / r;
  cs.forEach((c, i) => { const d = ws[i] / r; t += (flip ? -1 : 1) * d / 2; g.save(); g.rotate(t); g.translate(0, flip ? r : -r); g.fillText(c, 0, 0); g.restore(); t += (flip ? -1 : 1) * d / 2; });
  g.textAlign = 'left';
}
