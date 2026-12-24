// 把一個房間的資料排成一張圖：誰在前面、影子落在哪裡、燈照到誰、東西能不能放在這裡。
//
// 一件東西存在房間 data 的 'o:編號' 裡（一件一個鍵，兩個人可以同時搬不同的東西）：
//   k 種類、x y 位置（牆上的 x＝沿著牆從牆角量起）、z 高度、r 轉幾次、s 0 地上／1 左牆／2 右牆、on 放在誰身上、
//   c 顏色（每個部位第幾色）、n 層次（牆上和地毯）、l 1 亮著、p 照片、b 誰放的、t 什麼時候放的、w 一句說明
import { iso, poly, hull, order, toText, newId, rgb, shade } from './iso.mjs';
import { GOODS, build } from './goods.mjs';
import { light, bounce, drawShell, H, T, BASE, KNEE, RUN, ceil } from './shell.mjs';
import './seat.mjs'; import './wood.mjs'; import './plant.mjs'; import './lamp.mjs'; import './rug.mjs'; import './small.mjs'; import './wall.mjs'; import './live.mjs';

/** 房間裡的東西，照層次排（看不懂的種類先略過，資料留著） */
export const things = (room) => { const o = []; for (const k in room) if (k.startsWith('o:') && room[k] && GOODS.has(room[k].k)) o.push({ id: k.slice(2), ...room[k] }); return o.sort((a, b) => (a.n || 0) - (b.n || 0) || (a.t || 0) - (b.t || 0) || (a.id < b.id ? -1 : 1)); };
export const sizeOf = (o, it = GOODS.get(o.k)) => (o.s ? [it.w, it.d, it.h] : o.r & 1 ? [it.d, it.w, it.h] : [it.w, it.d, it.h]);
/** 在房間裡佔的方盒 [x0,y0,z0,x1,y1,z1] */
export function boxOf(o, it = GOODS.get(o.k)) { const z = o.z || 0; if (o.s === 1) return [0, o.x, z, it.d, o.x + it.w, z + it.h]; if (o.s === 2) return [o.x, 0, z, o.x + it.w, it.d, z + it.h]; const [w, d] = sizeOf(o, it); return [o.x, o.y, z, o.x + w, o.y + d, z + it.h]; }
const turn = (r, w, d, [x0, y0, x1, y1]) => (r === 1 ? [d - y1, x0, d - y0, x1] : r === 2 ? [w - x1, d - y1, w - x0, d - y0] : r === 3 ? [y0, w - x1, y1, w - x0] : [x0, y0, x1, y1]);
/** 真的佔住地方的幾塊（轉角沙發兩塊、高架床的床板和四隻腳）：[x0, y0, x1, y1, 從多高, 到多高] */
export function solids(o, it = GOODS.get(o.k)) { const b = boxOf(o, it); if (o.s || !it.solid) return [b]; return it.solid.map((q) => { const [x0, y0, x1, y1] = turn(o.r & 3, it.w, it.d, q); return [o.x + x0, o.y + y0, b[2] + (q[4] ?? 0), o.x + x1, o.y + y1, b[2] + (q[5] ?? it.h)]; }); }
/** 可以放東西的檯面，房間座標 [x0,y0,x1,y1,z] */
export function topsOf(o, it = GOODS.get(o.k)) { if (!it.tops) return []; const z = o.z || 0; return it.tops.map(([x0, y0, x1, y1, h]) => { if (o.s === 1) return [y0, o.x + it.w - x1, y1, o.x + it.w - x0, z + h]; if (o.s === 2) return [o.x + x0, y0, o.x + x1, y1, z + h]; const [a, b, c, d] = turn(o.r & 3, it.w, it.d, [x0, y0, x1, y1]); return [o.x + a, o.y + b, o.x + c, o.y + d, z + h]; }); }
const hits = (a, b, e = .12) => a[0] < b[3] - e && b[0] < a[3] - e && a[1] < b[4] - e && b[1] < a[4] - e && a[2] < b[5] - e && b[2] < a[5] - e;

/** 這件東西能不能放在現在的位置：'' 可以，或一句為什麼不行 */
export function trouble(room, o, list = things(room)) {
  const it = GOODS.get(o.k), E = .05; if (!it) return '這個版本還沒有這件家具'; const b = boxOf(o, it), attic = room.shape === 'attic';
  if (o.s) {
    const len = o.s === 1 ? room.d : room.w, top = attic ? (o.s === 1 ? KNEE : ceil(o.x)) : H; if (o.x < -E || o.x + it.w > len + E) return '超出牆面了';
    if ((o.z || 0) < -E || (o.z || 0) + it.h > top + E) return attic ? '斜屋頂這裡太低了' : '超出牆面了'; if (it.cut && room.wall[0] === 'glass') return '玻璃牆不用再開窗';
    if (it.cut) for (const q of list) if (q.id !== o.id && q.s === o.s && GOODS.get(q.k).cut && hits(boxOf(q), b)) return '跟旁邊的' + GOODS.get(q.k).name + '疊在一起了'; return '';
  }
  if (b[0] < -E || b[1] < -E || b[3] > room.w + E || b[4] > room.d + E) return '超出房間了';
  if (it.flat) return ''; if (b[5] > (attic ? ceil(b[0]) : H) + E) return attic ? '斜屋頂這裡太低了' : '這樣太高了';
  const mine = solids(o, it); for (const q of list) { if (q.id === o.id || q.s || q.on === o.id || o.on === q.id) continue; const t = GOODS.get(q.k); if (!t.flat && solids(q, t).some((s) => mine.some((m) => hits(s, m)))) return '會撞到' + t.name; }
  return '';
}
/** 畫面上這一點底下有沒有檯面可以放小東西：最上面的那一個 → { x, y, z, on, rect } */
export function landing(it, r, [sx, sy], list, skip) {
  let best = null; const [w, d] = r & 1 ? [it.d, it.w] : [it.w, it.d];
  for (const o of list) { if (o.id === skip || o.on === skip || GOODS.get(o.k).flat) continue; for (const t of topsOf(o)) { const a = sx / .7071, b = (sy + t[4] * .8165) / .4082, x = (a + b) / 2, y = (b - a) / 2; if (x < t[0] - 1 || x > t[2] + 1 || y < t[1] - 1 || y > t[3] + 1 || w > t[2] - t[0] + 1 || d > t[3] - t[1] + 1) continue; const deep = x + y + t[4] * 1.02; if (!best || deep > best.deep) best = { deep, x, y, z: t[4], on: o.id, rect: t }; } }
  return best;
}

/** 房間裡的光：幾點、從哪一面牆進來、亮著的燈 */
export function lightOf(room, hour, list = things(room), held = null) {
  const L = light(hour), area = [0, 0]; for (const o of list) if (o.s) for (const p of GOODS.get(o.k).panes || []) area[o.s - 1] += p[2] * p[3];
  const flip = area[1] > area[0] && room.shape !== 'attic' && room.wall[0] !== 'glass'; if (flip) L.to = [L.to[1], L.to[0], L.to[2]]; L.flip = flip; L.lamps = [];
  for (const o of list) {
    const it = GOODS.get(o.k); if (!it.lamp || !o.l) continue; const [lx, ly, lz] = it.lamp.at, r = o.s === 1 ? 3 : o.s ? 0 : o.r & 3, [x, y] = r === 1 ? [it.d - ly, lx] : r === 2 ? [it.w - lx, it.d - ly] : r === 3 ? [ly, it.w - lx] : [lx, ly], b = boxOf(o, it);
    L.lamps.push({ x: b[0] + x, y: b[1] + y, z: (o.z || 0) + lz, r: it.lamp.r, p: it.lamp.p * L.glow, c: [1, .66, .34] });
  }
  if (held) L.lamps = held; L.lamps = L.lamps.slice(0, 14); const warm = Math.min(6, L.lamps.length) * .012 * L.glow; L.amb = [L.amb[0] + warm * 1.5, L.amb[1] + warm * .9, L.amb[2] + warm * .4]; return L;
}

const shift = (p) => 'translate(' + p[0].toFixed(2) + ' ' + p[1].toFixed(2) + ')';
const cache = new Map(), remember = (k, make) => { let v = cache.get(k); if (!v) { v = make(); cache.set(k, v); if (cache.size > 700) cache.delete(cache.keys().next().value); } return v; };
/** 影子的輪廓：落在地上、落在光照過去的那面牆。跟著位置平移就好，不用重算 */
function shadows(g, L, z) {
  const [dx, dy, dz] = L.to, k = L.night ? .45 : 1, floor = [], wall = [];
  for (const ps of g.sh) {
    const shape = ps.exact ? (q) => q : hull; floor.push(poly(shape(ps.map(([x, y, h]) => iso(x - dx * k * (h + z) / dz, y - dy * k * (h + z) / dz, 0)))));
    wall.push(poly(shape(L.flip ? ps.map(([x, y, h]) => { const t = -x / dx; return iso(0, y + dy * t, h + z + dz * t); }) : ps.map(([x, y, h]) => { const t = -y / dy; return iso(x + dx * t, 0, h + z + dz * t); }))));
  }
  return { floor: floor.join(''), wall: wall.join('') };
}
/** 掛在牆上的東西，影子落在同一面牆 */
const onSame = (g, s, z) => g.sh.map((ps) => poly((ps.exact ? (v) => v : hull)(ps.map(([x, y, h]) => (s === 1 ? iso(0, y - x * .55, h + z - x * 1.1) : iso(x + y * .8, 0, h + z - y * 1.2)))))).join('');
const anchor = (o) => (o.s === 1 ? iso(0, o.x, o.z || 0) : o.s === 2 ? iso(o.x, 0, o.z || 0) : iso(o.x, o.y, o.z || 0));

/**
 * 排好整個房間。opt：{ hour 幾點, urls 照片編號→網址, live 會動的東西的內容, clock 現在幾分, steps 腳印, tags 夾著字條的家具, lamps 拖東西的時候先用原本的燈光 }
 * → { L, list, box, layers:[{ key, sig 內容有沒有變, move 位置, id, tree() }] }，照順序疊起來就是畫面
 */
export function compose(room, opt = {}) {
  const list = things(room), L = lightOf(room, opt.hour ?? 12, list, opt.lamps), ids = new Map(list.map((o) => [o.id, o])), layers = [], attic = room.shape === 'attic', glass = room.wall[0] === 'glass', hL = attic ? KNEE : H;
  const lampSig = L.lamps.map((l) => [l.x, l.y, l.z, l.p].map((n) => n.toFixed(1))).join('|'), sun = L.h.toFixed(2) + (L.flip ? 'f' : '') + L.lamps.length, put = (key, sig, tree, more) => layers.push({ key, sig, tree, ...more }), quiet = { 'pointer-events': 'none' };
  const P = (ps) => poly(ps.map((p) => iso(...p))), floor = P([[0, 0, 0], [room.w, 0, 0], [room.w, room.d, 0], [0, room.d, 0]]), wallR = P(attic ? [[0, 0, 0], [room.w, 0, 0], [room.w, 0, H], [RUN, 0, H], [0, 0, KNEE]] : [[0, 0, 0], [room.w, 0, 0], [room.w, 0, H], [0, 0, H]]), wallL = P([[0, 0, 0], [0, room.d, 0], [0, room.d, hL], [0, 0, hL]]);
  const clip = (d) => { const id = newId(); return [['clipPath', { id }, [['path', { d }]]], `url(#${id})`]; };

  const draw = (o) => {
    const it = GOODS.get(o.k), b = boxOf(o, it), pos = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], r = o.s === 1 ? 3 : o.s ? 0 : o.r & 3, near = L.lamps.some((l) => Math.hypot(l.x - pos[0], l.y - pos[1]) < l.r * 3);
    const st = { on: !!o.l, photos: it.photos ? (o.p || []).map((id) => opt.urls?.get(id)) : it.live === 'album' ? (opt.live?.album?.p || []).map((id) => opt.urls?.get(id)) : null, view: room.view, at: o.x, live: it.live ? opt.live?.[it.live] : null, clock: it.clock ? opt.clock : null };
    const sig = [o.k, r, o.c, st.on, st.photos, it.cut ? room.view + o.x : '', st.live ? JSON.stringify(st.live) : '', st.clock, sun, near ? lampSig + pos.map((n) => n.toFixed(1)) : '', !!o.s].join('~');
    return { o, it, b, r, sig, make: () => remember(sig, () => build(it, { r, c: o.c, L: { ...(o.s ? bounce(L) : L), lamps: near ? L.lamps : null }, pos, state: st })) };
  };
  const kids = new Map(); for (const o of list) if (o.on && ids.has(o.on)) (kids.get(o.on) || kids.set(o.on, []).get(o.on)).push(o);
  /** 一件東西，連同放在它上面的 */
  const one = (o) => {
    const me = draw(o), sub = (kids.get(o.id) || []).map(one), at = anchor(o), rel = (b) => b.map((v, i) => v - me.b[i % 3] + (i === 2 ? .03 : 0));
    const sig = [me.sig, ...sub.map((s) => s.sig + '@' + s.me.b.map((v, i) => (v - me.b[i % 3]).toFixed(2)))].join('#'), done = new Map();
    const tree = (home) => { if (!done.has(home)) done.set(home, me.make().tree(home ? [] : sub.map((s) => ({ b: rel(s.me.b), t: [childShade(s, me), s.full(at)] })), home)); return done.get(home); };
    return { o, me, at, sig, tree, full: (base = [0, 0], home) => ['g', { 'data-o': o.id, transform: shift([at[0] - base[0], at[1] - base[1]]) }, tree(home)] };
  };
  /** 小東西在檯面上的影子：剪在檯面裡 */
  const childShade = (s, parent) => {
    const top = topsOf(parent.o).find((t) => Math.abs(t[4] - (s.o.z || 0)) < .1); if (!top || s.o.s) return null; const base = anchor(parent.o), z = s.o.z || 0, rel = (p) => [p[0] - base[0], p[1] - base[1]], at = rel(iso(s.o.x, s.o.y, z)), [c, url] = clip(poly([[top[0] - .2, top[1] - .2], [top[2] + .2, top[1] - .2], [top[2] + .2, top[3] + .2], [top[0] - .2, top[3] + .2]].map(([x, y]) => rel(iso(x, y, z)))));
    return ['g', quiet, [c, ['g', { 'clip-path': url }, [['path', { d: shadows(s.me.make(), L, 0).floor, transform: shift(at), fill: '#231C30', opacity: L.night ? .2 : .17 }]]]]];
  };
  const mount = (r, home) => put('o:' + r.o.id + (home ? '/' + home : ''), r.sig + (home ? '/' + home : ''), () => r.full([0, 0], home), { move: shift(r.at), id: r.o.id });
  const free = (o) => !(o.on && ids.has(o.on)), onWall = list.filter((o) => o.s && free(o)).map(one), flat = list.filter((o) => !o.s && GOODS.get(o.k).flat).map(one), stand = list.filter((o) => !o.s && !GOODS.get(o.k).flat && free(o)).map(one);

  // ---------- 房間本身、燈的光暈 ----------
  put('shell', ['shell', room.w, room.d, room.shape, room.floor, room.wall, room.trim, room.view, sun].join('~'), () => { const s = drawShell(room, L); return ['g', {}, [...s.back, ...s.ends]]; });
  const pool = (plane, at, l, far) => { const k = l.p / (1 + (far / l.r) ** 2) * .5; if (k < .02) return null; const id = newId(), R = l.r * 1.9 + far * .5; return [['radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: R }, [0, .16, .34, .56, .78, 1].map((t) => ['stop', { offset: t, 'stop-color': '#FFC98A', 'stop-opacity': Math.max(0, k * (1 / (1 + (t * R / (l.r * .62 + far * .3)) ** 2) - .1 * t) * (1 - t ** 3)).toFixed(3) }])], ['g', { transform: 'matrix(' + plane.concat(at).map((n) => n.toFixed(4)).join(' ') + ')' }, [['circle', { r: R, fill: `url(#${id})` }]]]]; };
  if (L.lamps.length) put('glow', 'glow' + lampSig + sun + room.wall[0] + room.w + room.d + room.shape, () => {
    const [a, ua] = clip(floor), [b, ub] = clip(wallL), [c, uc] = clip(wallR), on = (url, plane, at, far) => ['g', { 'clip-path': url }, L.lamps.map((l) => pool(plane, at(l), l, far(l))).filter(Boolean).flat()];
    return ['g', quiet, [a, b, c, on(ua, [.7071, .4082, -.7071, .4082], (l) => iso(l.x, l.y, 0), (l) => l.z), !glass && on(ub, [-.7071, .4082, 0, -.8165], (l) => iso(0, l.y, l.z), (l) => l.x), !glass && on(uc, [.7071, .4082, 0, -.8165], (l) => iso(l.x, 0, l.z), (l) => l.y)]];
  });

  // ---------- 牆上（先影子）、地毯、腳印 ----------
  const hung = onWall.filter((r) => !r.me.it.cut);
  if (hung.length) put('hung', 'hung' + hung.map((r) => r.me.sig + r.o.x + ',' + (r.o.z || 0) + r.o.s).join('|'), () => ['g', { ...quiet, fill: '#231C30', opacity: L.night ? .1 : .17 }, hung.map((r) => ['path', { d: onSame(r.me.make(), r.o.s, r.o.z || 0), transform: shift(r.o.s === 1 ? iso(0, r.o.x, 0) : iso(r.o.x, 0, 0)) }])]);
  for (const s of [1, 2]) for (const r of onWall) if (r.o.s === s) mount(r); for (const r of flat) mount(r);
  if (opt.steps?.length) put('steps', 'steps' + JSON.stringify(opt.steps) + room.w + room.d + room.floor[1], () => ['g', quiet, opt.steps.flatMap((s) => footprints(s, room))]);

  // ---------- 窗光：從窗戶、玻璃屋、天窗，落在地上和對面的牆 ----------
  if (L.beam > .02) {
    const beams = [], [dx, dy, dz] = L.to, cast = (ps) => beams.push([P(ps.map(([x, y, z]) => [x - dx * z / dz, y - dy * z / dz, 0])), P(ps.map(([x, y, z]) => { const t = L.flip ? -x / dx : -y / dy; return L.flip ? [0, y + dy * t, z + dz * t] : [x + dx * t, 0, z + dz * t]; }))]);
    for (const { o, me: { it } } of onWall) if (it.panes && o.s === (L.flip ? 2 : 1)) for (const [x, z, w, h] of it.panes) cast([[x, z], [x + w, z], [x + w, z + h], [x, z + h]].map(([a, b]) => (o.s === 1 ? [0, o.x + it.w - a, (o.z || 0) + b] : [o.x + a, 0, (o.z || 0) + b])));
    if (glass) { const st = room.d / Math.round(room.d / 5.4); for (let y = 0; y < room.d - .1; y += st) for (const [z0, z1] of [[5.3, 11.8], [12.5, 18.8], [19.6, 25.4]]) cast([[0, y + .3, z0], [0, y + st - .3, z0], [0, y + st - .3, z1], [0, y + .3, z1]]); }
    if (attic) for (const c of [.25, .75]) { const len = Math.hypot(RUN, H - KNEE), at = (t, v) => { const k = 1 - (4 + t) / len; return [RUN * k, room.d * c + v, KNEE + (H - KNEE) * k]; }; for (const [t0, t1] of [[0, 4.8], [5.2, 10]]) for (const [v0, v1] of [[-3.5, -.2], [.2, 3.5]]) cast([at(t0, v0), at(t0, v1), at(t1, v1), at(t1, v0)]); }
    if (beams.length) put('sun', 'sun' + sun + beams.map((x) => x[0]).join(''), () => { const [a, ua] = clip(floor), [b, ub] = clip(L.flip ? wallL : wallR); return ['g', { ...quiet, fill: L.patch, opacity: L.beam.toFixed(2) }, [a, b, ['path', { 'clip-path': ua, d: beams.map((x) => x[0]).join('') }], ['path', { 'clip-path': ub, d: beams.map((x) => x[1]).join(''), opacity: .7 }]]]; });
  }

  // ---------- 家具的影子：全部疊在同一組裡，重疊的地方不會變兩倍黑 ----------
  const cast = stand.map((r) => ({ r, key: r.me.it.key + r.me.r + sun + (r.o.z || 0).toFixed(1) }));
  if (cast.length) put('shade', 'shade' + cast.map((s) => s.key + s.r.o.x.toFixed(1) + ',' + s.r.o.y.toFixed(1)).join('|') + room.w + room.d + room.shape, () => {
    const [a, ua] = clip(floor), [b, ub] = clip(L.flip ? wallL : wallR), [dx, dy, dz] = L.to;
    const fall = (which) => cast.map(({ r: { o, me }, key }) => { const sh = remember('sh' + key, () => shadows(me.make(), L, o.z || 0)), p = which === 'floor' ? iso(o.x, o.y, 0) : L.flip ? iso(0, o.y - dy * o.x / dx, -dz * o.x / dx) : iso(o.x - dx * o.y / dy, 0, -dz * o.y / dy); return ['path', { d: sh[which], transform: shift(p), opacity: me.it.hang ? .5 : null }]; });
    const touch = cast.filter((s) => !s.r.me.it.hang).flatMap(({ r }) => solids(r.o, r.me.it).filter((q) => q[2] < 4).map((q) => ['path', { d: P([[q[0] - .3, q[1] - .3, 0], [q[3] + .5, q[1] - .3, 0], [q[3] + .5, q[4] + .4, 0], [q[0] - .3, q[4] + .4, 0]]) }]));
    return ['g', { ...quiet, fill: '#231C30' }, [a, b, ['g', { 'clip-path': ua, opacity: L.night ? .12 : .1 }, touch], ['g', { 'clip-path': ua, opacity: L.night ? .14 : .2 }, fall('floor')], ['g', { 'clip-path': ub, opacity: L.night ? .05 : .13 }, fall('wall')]]];
  });

  // 地上的：一起排前後。一件家具有好幾段的（轉角沙發、高架床），每一段各自排
  for (const n of order(stand.flatMap((r) => (r.me.it.solid ? solids(r.o, r.me.it).map((b, i) => ({ b, r, i })) : [{ b: r.me.b, r }])))) mount(n.r, n.i);
  const noted = (opt.tags || []).map((id) => ids.get(id)).filter(Boolean); if (noted.length) put('tags', 'tags' + sun + noted.map((o) => o.id + boxOf(o).map((n) => n.toFixed(1))).join('|'), () => ['g', {}, noted.map((o) => slip(o, L))]);
  const x0 = -(room.d + T * 2) * .7071 - 2.6, x1 = (room.w + T * 2) * .7071 + 2.6, y0 = -(H + 2.2) * .8165 - 2, y1 = (room.w + room.d) * .4082 + (BASE + 1.1) * .8165 + 4.4;
  return { L, list, layers, box: [x0, y0, x1 - x0, y1 - y0] };
}

/** 留在家具上的字條：對折立著的一小張。牆上的就貼在下緣 */
function slip(o, L) {
  const b = boxOf(o), z = o.s ? b[2] - .4 : GOODS.get(o.k).flat ? 0 : b[5], cx = o.s === 1 ? b[3] + .3 : (b[0] + b[3]) / 2, cy = o.s === 1 ? (b[1] + b[4]) / 2 : o.s === 2 ? b[4] + .3 : (b[1] + b[4]) / 2, P = (...ps) => poly(ps.map(([x, y, h]) => iso(cx + x, cy + y, z + h))), ink = shade('#8A8490', L, [0, .9, .4]);
  return ['g', { 'data-o': o.id }, [['path', { d: P([-1.3, .7, 0], [1.3, .7, 0], [1.9, -.3, 0], [1.3, -.7, 0]), fill: '#231C30', opacity: .2 }], ['path', { d: P([1.2, .6, 0], [1.2, -.6, 0], [1.2, 0, 1.7]), fill: shade('#E6DECE', L, [1, 0, 0]) }], ['path', { d: P([-1.2, .6, 0], [1.2, .6, 0], [1.2, 0, 1.7], [-1.2, 0, 1.7]), fill: shade('#FFFBF0', L, [0, .9, .5]) }], ...[[1.15, .8], [.75, .3]].map(([h, to]) => ['path', { d: poly([iso(cx - .8, cy + .6 - h * .35, z + h), iso(cx + to, cy + .6 - h * .35, z + h)], 1), stroke: ink, 'stroke-width': .16, fill: 'none' }])]];
}
const SHOE = 'M0 0c.34-.02.5.3.48.72c-.02.4-.14.62-.1 1c.03.3-.1.52-.36.52s-.42-.2-.42-.5c0-.4-.2-.66-.2-1.06C-.6.3-.36.02 0 0z';
/** 來過的人留下的腳印：從前面走進來，越久越淡。s＝{ at 0–1 從哪裡進來, bend 往哪邊彎, fade 濃度 } */
function footprints(s, room) {
  const out = [], [r, g, b] = rgb(room.floor[1]), fill = r + g + b > .75 ? '#4A3A33' : '#F4E9DA';
  for (let i = 0; i < 8; i++) { const t = i * 2.5, side = i % 2 ? .62 : -.62, x = s.at * room.w + Math.sin(s.bend + i * .16) * t * .5 + side, y = room.d - 1.6 - t; if (y < 1) break; const p = iso(x, y, .02), u = iso(x + 1, y, .02), v = iso(x, y + 1, .02); out.push(['g', { transform: 'matrix(' + [u[0] - p[0], u[1] - p[1], v[0] - p[0], v[1] - p[1], ...p].map((n) => n.toFixed(3)).join(' ') + ')', fill, opacity: (s.fade * (1 - i * .07)).toFixed(2) }, [['path', { d: SHOE, transform: `scale(${i % 2 ? 1 : -1} 1) rotate(6)` }], ['ellipse', { cx: i % 2 ? .02 : -.02, cy: 2.62, rx: .3, ry: .3 }]]]); }
  return out;
}

/** 選到的東西腳下畫一圈：可以放是主色，放不下是紅的。回傳樹 */
export function outline(room, o, color, more) {
  const it = GOODS.get(o.k), b = boxOf(o, it), e = .35, P = (ps) => poly(ps.map((p) => iso(...p))), line = (d, w, op) => ['g', { fill: 'none', 'stroke-linejoin': 'round', opacity: op }, [['path', { d, stroke: '#FFFFFF', 'stroke-width': w * 2.4, opacity: .6 }], ['path', { d, stroke: color, 'stroke-width': w }]]], z = b[2];
  if (o.s === 1) return ['g', { 'pointer-events': 'none' }, [line(P([[.02, b[1] - e, z - e], [.02, b[4] + e, z - e], [.02, b[4] + e, b[5] + e], [.02, b[1] - e, b[5] + e]]), .28)]]; if (o.s === 2) return ['g', { 'pointer-events': 'none' }, [line(P([[b[0] - e, .02, z - e], [b[3] + e, .02, z - e], [b[3] + e, .02, b[5] + e], [b[0] - e, .02, b[5] + e]]), .28)]];
  const foot = [[b[0] - e, b[1] - e, z], [b[3] + e, b[1] - e, z], [b[3] + e, b[4] + e, z], [b[0] - e, b[4] + e, z]]; return ['g', { 'pointer-events': 'none' }, [['path', { d: P(foot), fill: color, opacity: more?.fill ?? .14 }], line(P(foot), .28), z > 4 && it.hang && line('M' + iso(o.x + it.w / 2, o.y + it.d / 2, z).map((n) => n.toFixed(2)).join(' ') + 'L' + iso(o.x + it.w / 2, o.y + it.d / 2, 0).map((n) => n.toFixed(2)).join(' '), .14, .7)]];
}
/** 一件東西在畫面上的外框（點得到哪一件用） */
export const frameOf = (o) => { const b = boxOf(o); return hull([[0, 1, 2], [3, 1, 2], [0, 4, 2], [3, 4, 2], [0, 1, 5], [3, 1, 5], [0, 4, 5], [3, 4, 5]].map(([i, j, k]) => iso(b[i], b[j], b[k]))); };

/** 整張圖的字串（縮圖、存成圖片）。width＝輸出幾像素寬 */
export function picture(room, opt = {}) { const { layers, box } = compose(room, opt), b = opt.box || box; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.map((n) => n.toFixed(2)).join(' ')}"${opt.width ? ` width="${opt.width}" height="${Math.round(opt.width * b[3] / b[2])}"` : ''}>` + layers.map((l) => toText(l.tree())).join('') + '</svg>'; }
/** 目錄裡的一小張：{ svg 字串, w, h }（單位和房間一樣） */
export function portrait(it, { c, r, hour = 11, on, live } = {}) {
  const L = light(hour), turned = it.wall ? 0 : r ?? it.see ?? 0, g = build(it, { r: turned, c, L: it.wall ? bounce(L) : L, state: { on: !!on, view: 'garden', at: 0, live, clock: 610 } }), [w, d] = turned & 1 ? [it.d, it.w] : [it.w, it.d], x0 = -d * .7071 - .8, x1 = w * .7071 + .8, y0 = -it.h * .8165 - .9, y1 = (w + d) * .4082 + .9;
  const ground = it.wall || it.hang ? '' : `<g fill="#3a3550" opacity=".13">${g.sh.map((ps) => `<path d="${poly((ps.exact ? (q) => q : hull)(ps.map(([x, y, z]) => iso(x + .3 * z, y - .16 * z, 0))))}"/>`).join('')}</g>`;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[x0, y0, x1 - x0, y1 - y0].map((n) => n.toFixed(2)).join(' ')}">${ground}${toText(g.tree())}</svg>`, w: x1 - x0, h: y1 - y0 };
}
