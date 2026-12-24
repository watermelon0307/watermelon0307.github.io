// 把改動說成一句話：「一禾昨天放了落地燈和格紋地毯」。房間頁、佈置時對方的動作、以前的樣子都用這裡。
import { time } from '../../social/kit.mjs';
import { GOODS } from './goods.mjs';
import { FLOORS, WALLS, VIEWS } from './shell.mjs';

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const title = (o) => GOODS.get(o?.k)?.name || '東西';
/** 幾樣東西寫成一串；一樣的合起來算 */
export function listing(names, most = 3) { const n = new Map(); for (const x of names) n.set(x, (n.get(x) || 0) + 1); const all = [...n].map(([x, c]) => (c > 1 ? c + ' 個' + x : x)), some = all.slice(0, most); return all.length > most ? some.join('、') + '，一共 ' + names.length + ' 件' : some.length > 1 ? some.slice(0, -1).join('、') + '和' + some.at(-1) : some[0] || ''; }
/** 兩個樣子差在哪裡 */
export function delta(a = {}, b = {}) {
  const d = { add: [], gone: [], move: [], look: [], room: [], ids: [] };
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (same(a[k], b[k])) continue; const x = a[k], y = b[k];
    if (k.startsWith('o:')) { d.ids.push(k.slice(2)); if (!x) d.add.push(y); else if (!y) d.gone.push(x); else if (x.x !== y.x || x.y !== y.y || x.z !== y.z || x.r !== y.r || x.s !== y.s || x.on !== y.on) d.move.push(y); else d.look.push([x, y]); } else if (k === 'floor') d.room.push('地板換成' + (FLOORS[y?.[0]]?.[0] || '別的')); else if (k === 'wall') d.room.push('牆換成' + (WALLS[y?.[0]]?.[0] || '別的')); else if (k === 'view') d.room.push('窗外換成' + (VIEWS[y] || '別的')); else if (k === 'w' || k === 'd') { if (!d.room.includes('改了房間大小')) d.room.push('改了房間大小'); } else if (k === 'shape') d.room.push(y ? '改成斜屋頂' : '改回平頂');
  }
  // 上面的東西跟著桌子一起搬：只說桌子
  const ids = new Set(d.move.map((o) => Object.keys(b).find((k) => b[k] === o)?.slice(2))); d.move = d.move.filter((o) => !(o.on && ids.has(o.on))); return d;
}
/** 說成一句，沒有就是空字串 */
export function said(d) {
  const out = []; if (d.add.length) out.push('放了' + listing(d.add.map(title))); if (d.gone.length) out.push('收走' + listing(d.gone.map(title))); if (d.move.length) out.push('搬了' + listing(d.move.map(title), 2));
  for (const [x, y] of d.look.slice(0, 2)) out.push(x.l !== y.l ? (y.l ? '開了' : '關了') + title(y) : !same(x.c, y.c) ? '把' + title(y) + '換了顏色' : !same(x.p, y.p) ? '換了' + title(y) + '裡的照片' : '動了' + title(y)); return [...out, ...d.room.slice(0, 2)].slice(0, 3).join('，');
}
/** 最近七天裡最後一天的新東西，是誰放的 */
export function news(app, room) {
  const now = app.store.now(), l = []; for (const k in room) { const o = room[k]; if (k.startsWith('o:') && o?.b && o.t && now - o.t * 1000 < 7 * 864e5 && GOODS.has(o.k)) l.push(o); } if (!l.length) return '';
  l.sort((a, b) => b.t - a.t); const last = l[0], day = time.dayKey(last.t * 1000), set = l.filter((o) => o.b === last.b && time.dayKey(o.t * 1000) === day); return (last.b === app.me ? '我' : app.room.nameOf(last.b)) + ' ' + time.day(last.t * 1000) + '放了' + listing(set.map(title)) + '。';
}
