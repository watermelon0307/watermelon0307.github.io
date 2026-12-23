// 貼紙總表。每張：{ id:'food.coffee', name, w, h }，畫法在 stickers/。芝芝的貼紙直接用桌寵的圖。
import { svg, f } from './draw.mjs';
import { drawOps } from './stickers/ops.mjs';
import plant from './stickers/plant.mjs';
import sky from './stickers/sky.mjs';
import desk from './stickers/desk.mjs';
import food from './stickers/food.mjs';
import fest from './stickers/fest.mjs';
import life from './stickers/life.mjs';
import { MARK, MOOD } from './stickers/mark.mjs';
import { chizuSVG } from '../../mascot/svg.mjs';

const POSES = [['idle', '站好', 'plain', 'none'], ['wave', '打招呼', 'plain', 'none'], ['read', '看書', 'plain', 'none'], ['work', '用功', 'plain', 'none'], ['music', '聽歌', 'plain', 'none'], ['create', '畫畫', 'plain', 'none'], ['cheese', '吃起司', 'plain', 'none'], ['happy', '開心', 'plain', 'none'], ['rest', '睡著了', 'plain', 'none'], ['think', '想事情', 'plain', 'none'], ['wave', '聖誕芝芝', 'santa', 'none'], ['happy', '過年芝芝', 'newyear', 'none']];
const SETS = { plant, sky, food, life, desk, fest, mark: MARK, mood: MOOD, chizu: { name: '芝芝', cut: false, items: Object.fromEntries(POSES.map(([s, n, hat, outfit], i) => ['c' + i, [n, 96, 96, { state: s, hat, outfit }]])) } };
export const SHEETS = Object.entries(SETS).map(([id, s]) => ({ id, name: s.name, tint: !!s.tint, items: Object.entries(s.items).map(([k, [name, w, h]]) => ({ id: `${id}.${k}`, name, w, h })) }));
export const STICKERS = SHEETS.flatMap((s) => s.items);
const find = (id) => { const i = String(id).indexOf('.'), s = SETS[id.slice(0, i)]; return s?.items[id.slice(i + 1)] ? [s, s.items[id.slice(i + 1)]] : null; };
export const stickerOf = (id) => { const x = find(id); return x ? { id, name: x[1][0], w: x[1][1], h: x[1][2], tint: !!x[0].tint, cut: !!x[0].cut } : null; };
const made = new Map();
/** 貼紙 → SVG。size 是寬；color 只對手繪記號、心情有用 */
export function stickerSVG(id, size, color) {
  const x = find(id); if (!x) return svg(size, size, '');
  const [set, [, w, h, ops]] = x, key = id + (set.tint ? color || '' : ''), m = set.cut ? 3.4 : 1.5;
  if (!made.has(key)) made.set(key, Array.isArray(ops) ? [`${f(-m)} ${f(-m)} ${f(w + m * 2)} ${f(h + m * 2)}`, drawOps(ops, { border: set.cut, color: set.tint ? color : undefined })] : null);
  if (!made.get(key)) return chizuSVG({ ...ops, size, title: '' });
  const [vb, body] = made.get(key); return svg(size, (size * (h + m * 2)) / (w + m * 2), body, { vb });
}
/** 寬 → 高（含白邊） */
export const stickerRatio = (id) => { const x = find(id); if (!x) return 1; const m = x[0].cut ? 3.4 : 1.5; return Array.isArray(x[1][3]) ? (x[1][2] + m * 2) / (x[1][1] + m * 2) : 1; };
export const hasEdge = (id) => !!find(id)?.[0].cut;
