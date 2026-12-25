// 帽子、衣服、項圈與小道具。都用文字畫，字母對應材質與明暗。
import { flip, pad, rows, path } from './grid.mjs';

export const HATS = {
  bow: { name: '蝴蝶結', color: '#F29CA8', dx: 3, dy: -2, map: ['cc...cc', 'chc.chc', 'cccdccc', 'cdcdcdc', 'dd...dd'] },
  flower: { name: '小花', color: '#FFFFFF', dx: 4, dy: -2, map: ['.cc.cc.', '.ccycc.', 'ccyyycc', '.dcycd.', '..c.c..'] },
  straw: { name: '草帽', color: '#EBCB86', dx: -11, dy: -5, band: '#E58F8B', map: ['.......cccccccc.......', '......chccccccccd.....', '......chccccccccd.....', '......bbbbbbbbbbb.....', '..ccccccccccccccccccc.', 'cchhcccccccccccccccddc', '..dddddddddddddddddd..'] },
  beret: { name: '貝雷帽', color: '#C97F73', dx: -8, dy: -4, map: ['.......c........', '....ccccccc.....', '..chhccccccccc..', '.chcccccccccccd.', '.cccccccccccccd.', '..ddddddddddd...'] },
  party: { name: '派對帽', color: '#8FC4EA', dx: -5, dy: -9, band: '#FFD46A', map: ['....yy....', '....yy....', '....cc....', '...chcd...', '...bbbb...', '..chcccd..', '..chcccd..', '.bbbbbbbb.', '.chcccccd.', 'chccccccdd'] },
  santa: { name: '聖誕帽', color: '#DE6B66', dx: -9, dy: -6, band: '#FFFFFF', map: ['......cccccc......', '....chhcccccc.....', '...chcccccccccd...', '..chcccccccccccd..', '..ccccccccccdddwww', '.wwwwwwwwwwwwwwwww', 'wwwwwwwwwwwwwwwwww', '.vvvvvvvvvvvvvvvv.'] },
  crown: { name: '小皇冠', color: '#FFD46A', dx: -5, dy: -5, map: ['c...cc...c', 'cc.chcc.cc', 'chccrrcccd', 'chcccccccd', 'dddddddddd'] },
  leaf: { name: '葉子', color: '#9CCB8A', dx: -1, dy: -5, map: ['...ccc', '..chcc', '.chccd', '.ccdd.', 'dd....', 'd.....'] },
  rain: { name: '雨帽', color: '#FFD46A', dx: -10, dy: -4, map: ['.....cccccccccc.....', '...chhcccccccccc....', '..chhcccccccccccd...', '..chccccccccccccd...', '.cccccccccccccccccc.', 'cccccccccccccccccddd', '.dddddddddddddddddd.'] },
  glasses: { name: '圓框眼鏡', color: '#7A5F55', dx: -9, dy: 6, map: ['.dddd........dddd.', 'd....d......d....d', 'd....dddddddd....d', 'd....d......d....d', 'd....d......d....d', '.dddd........dddd.'] }
};
export const WEARS = { shirt: { name: '條紋衣', color: '#8FB9DE' }, sweater: { name: '毛衣', color: '#E7A8A0' }, overall: { name: '吊帶褲', color: '#7E9CC7' }, coat: { name: '雨衣', color: '#FFD46A' }, cape: { name: '星星披風', color: '#8D86C9' } };
export const COLLARS = { bell: { name: '鈴鐺項圈', color: '#DE6B66' }, tag: { name: '名牌項圈', color: '#7E9CC7' }, scarf: { name: '圍巾', color: '#8FBF8A' }, ribbon: { name: '領結', color: '#C98FC4' } };

export function hat(g, id, cx, top, color) {
  const h = HATS[id]; if (!h) return; const c = g.mat(color || h.color), b = g.mat(h.band || '#FFFFFF'), y = g.mat('#FFD46A'), r = g.mat('#DE6B66');
  // 先墊一圈深色，帽子才不會跟毛黏在一起
  const x0 = cx + h.dx, y0 = top + h.dy; h.map.forEach((row, j) => [...row].forEach((k, i) => { if (k !== '.' && id !== 'glasses') for (const [a, d] of [[1, 0], [-1, 0], [0, 1]]) if (g.has(x0 + i + a, y0 + j + d) && (h.map[j + d]?.[i + a] ?? '.') === '.') g.px(x0 + i + a, y0 + j + d, c, 0); }));
  g.stamp(x0, y0, h.map, { c: [c, 2], h: [c, 3], d: [c, 1], b: [b, 2], w: [b, 2], v: [b, 1], y: [y, 2], r: [r, 2] });
}
export function wearOn(g, L, m, view, at) {
  const w = WEARS[L.wear]; if (!w) return; const c = g.mat(L.wearColor || w.color), s = g.mat('#FFF8EC'), only = [at.id], y0 = at.y0, y1 = at.y1;
  const inn = (x, y) => y >= y0 && y <= y1 && (view !== 'side' || (x >= at.x0 && x <= at.x1));
  if (L.wear === 'shirt') { g.dye(c, inn, only); g.dye(s, (x, y) => inn(x, y) && (y - y0) % 4 === 2, only); }
  else if (L.wear === 'sweater') { g.dye(c, inn, only); for (let y = y0; y <= y1; y++) for (let x = 0; x < g.w; x++) if (inn(x, y) && g.m[y * g.w + x] === c && g.t[y * g.w + x] === 2 && (x + (y % 2)) % 4 === 0) g.px(x, y, c, 1); }
  else if (L.wear === 'overall') { const mid = (y0 + y1) >> 1; g.dye(c, (x, y) => inn(x, y) && (y > mid || (view === 'side' ? (x - at.x0) % 9 < 2 : Math.abs(Math.abs(x - at.cx + 0.5) - 4.5) < 1.2)), only); }
  else if (L.wear === 'coat') { g.dye(c, inn, only); if (view !== 'side') for (let y = y0 + 2; y < y1; y += 4) g.px(at.cx, y, s, 2); }
  else if (L.wear === 'cape') { g.dye(c, (x, y) => inn(x, y) && (view === 'side' || Math.abs(x - at.cx + 0.5) > 4), only); const k = g.mat('#FFE9A8'); for (const [dx, dy] of [[-7, 3], [6, 6], [-8, 9], [7, 1]]) { const x = (view === 'side' ? 27 : at.cx) + dx, y = y0 + dy; if (g.has(x, y) && inn(x, y)) g.px(x, y, k, 2); } }
}
export function collarOn(g, L, m, cx, y, w, wide) {
  const k = COLLARS[L.collar]; if (!k) return; const c = g.mat(L.collarColor || k.color), y2 = g.mat('#FFD46A');
  if (L.collar === 'scarf') { g.part(rows(cx, y, [w, w + 1, w]), c, { rim: true, dark: 1 }); g.part(pad(cx + 2, y + 2, 4, 6, 1), c, { rim: true }); return; }
  if (L.collar === 'ribbon') { g.stamp(cx - 4, y, ['cc....cc', 'chcddchc', 'cccddccc', 'dd....dd'], { c: [c, 2], h: [c, 3], d: [c, 1] }); return; }
  g.part(rows(cx, y, [w, w]), c, { flat: true, keep: wide, rim: true }); if (L.collar === 'bell') g.stamp(cx - 2, y + 1, ['.yy.', 'yhyy', 'yddy', '.dd.'], { y: [y2, 2], h: [y2, 3], d: [y2, 1] }); else g.stamp(cx - 1, y + 1, ['yy', 'yd', 'dd'], { y: [y2, 3], d: [y2, 1] });
}
export function props(g, pose, x, F, i) {
  const c = g.mat(pose === 'drink' ? '#8FC4EA' : '#E7A8A0'), f = g.mat(pose === 'drink' ? '#BFE3F7' : '#B98458');
  g.part([[F - 4, x - 5, x + 5], [F - 3, x - 5, x + 5]], f, { flat: true }); g.part([[F - 2, x - 6, x + 6], [F - 1, x - 6, x + 6], [F, x - 5, x + 5]], c, { rim: true, light: 1, dark: 1 }); if (i % 2) g.px(x - 3 + i, F - 5, f, 3);
}
void flip; void path;
