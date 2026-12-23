// 把一個房間的資料排成一張圖：誰在前面、影子落在哪裡、燈照到誰、東西能不能放在這裡。
// 一件東西的資料（放在房間 data 的 'o:編號'，所以兩個人可以同時改不同的東西）：
//   k 種類、x y 位置、z 高度、r 轉幾次、c 顏色、s 0 地上／1 左牆／2 右牆、on 放在誰身上、n 層次、l 1 亮著、p 照片、b 誰放的、t 什麼時候、w 說明
import { iso, poly, hull, order, toText, newId } from './iso.mjs';
import { GOODS, build } from './goods.mjs';
import { light, bounce, drawShell, H, T, BASE, KNEE, RUN, ceil } from './shell.mjs';
import './seat.mjs'; import './wood.mjs'; import './plant.mjs'; import './lamp.mjs'; import './rug.mjs'; import './small.mjs'; import './wall.mjs'; import './live.mjs';

export const STEP = 1;   // 一格 10 公分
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

/** 這件東西能不能放在現在的位置：'' 可以，或一句為什麼 */
export function trouble(room, o, list = things(room)) {
  const it = GOODS.get(o.k), b = boxOf(o, it), E = .05; if (!it) return '這個版本還沒有這件家具';
  if (o.s) { const len = o.s === 1 ? room.d : room.w, top = room.shape === 'attic' ? (o.s === 1 ? KNEE : ceil(o.x)) : H; if (o.x < -E || o.x + it.w > len + E) return '超出牆面了'; if ((o.z || 0) < -E || (o.z || 0) + it.h > top + E) return room.shape === 'attic' ? '斜屋頂這裡太低了' : '超出牆面了'; if (it.cut && room.wall[0] === 'glass') return '玻璃牆不用再開窗'; for (const q of list) if (q.id !== o.id && q.s === o.s && GOODS.get(q.k).cut && it.cut && hits(boxOf(q), b)) return '跟旁邊的窗疊在一起了'; return ''; }
  if (b[0] < -E || b[1] < -E || b[3] > room.w + E || b[4] > room.d + E) return '超出房間了';
  if (it.flat) return ''; if (room.shape === 'attic' && !it.hang && b[5] > ceil(b[0]) + E) return '斜屋頂這裡太低了';
  const mine = solids(o, it); for (const q of list) { if (q.id === o.id || q.s || q.on === o.id || o.on === q.id) continue; const t = GOODS.get(q.k); if (t.flat) continue; if (solids(q, t).some((s) => mine.some((m) => hits(s, m)))) return '跟「' + t.name + '」撞到了'; }
  return '';
}
/** 指著的地方有哪個檯面可以放：由上往下找，回傳 { x, y, z, on } */
export function landing(room, it, sx, sy, list, skip) {
  let best = null; const [w, d] = [it.w, it.d];
  for (const o of list) { if (o.id === skip || o.on === skip || GOODS.get(o.k).flat) continue; for (const [x0, y0, x1, y1, z] of topsOf(o)) { const a = sx / .7071, b = (sy + z * .8165) / .4082, px = (a + b) / 2, py = (b - a) / 2; if (px < x0 - .8 || px > x1 + .8 || py < y0 - .8 || py > y1 + .8 || Math.min(w, d) > Math.min(x1 - x0, y1 - y0) + 1.4) continue; const deep = px + py + z * 1.02; if (!best || deep > best.deep) best = { deep, x: px, y: py, z, on: o.id, rect: [x0, y0, x1, y1] }; } }
  return best;
}

/** 房間裡的光：時間、從哪一面牆進來、亮著的燈 */
export function lightOf(room, hour, list = things(room)) {
  const L = light(hour), area = [0, 0]; for (const o of list) if (o.s) for (const p of GOODS.get(o.k).panes || []) area[o.s - 1] += p[2] * p[3];
  const flip = area[1] > area[0] && room.shape !== 'attic' && room.wall[0] !== 'glass'; if (flip) L.to = [L.to[1], L.to[0], L.to[2]]; L.flip = flip; L.lamps = [];
  for (const o of list) { const it = GOODS.get(o.k); if (!it.lamp || !o.l) continue; const [lx, ly, lz] = it.lamp.at, r = o.s === 1 ? 3 : o.s ? 0 : o.r & 3, [x, y] = r === 1 ? [it.d - ly, lx] : r === 2 ? [it.w - lx, it.d - ly] : r === 3 ? [ly, it.w - lx] : [lx, ly], b = boxOf(o, it); L.lamps.push({ x: b[0] + x, y: b[1] + y, z: (o.z || 0) + lz, r: it.lamp.r, p: it.lamp.p * L.glow, c: [1, .66, .34], id: o.id }); }
  L.lamps = L.lamps.slice(0, 14); return L;
}

/** 掛在牆上的東西，影子落在同一面牆：光從房間裡斜斜照過去 */
const onSame = (g, s, z) => g.sh.map((ps) => poly((ps.exact ? (v) => v : hull)(ps.map(([x, y, h]) => (s === 1 ? iso(0, y - x * .55, h + z - x * 1.1) : iso(x + y * .8, 0, h + z - y * 1.2)))))).join('');
const g2 = (key, tree, more = {}) => ({ key, tree, ...more }), shift = (p) => 'translate(' + p[0].toFixed(2) + ' ' + p[1].toFixed(2) + ')';
const cache = new Map(); const remember = (k, make) => { let v = cache.get(k); if (!v) { v = make(); cache.set(k, v); if (cache.size > 600) cache.delete(cache.keys().next().value); } return v; };
/** 影子的輪廓：落在地上、落在牆上（跟著位置平移就好，不用重算） */
function shadows(g, L, z = 0) {
  const [dx, dy, dz] = L.to, floor = [], wall = [], k = L.night ? .45 : 1;
  for (const ps of g.sh) { floor.push(poly((ps.exact ? (q) => q : hull)(ps.map(([x, y, h]) => iso(x - dx * k * (h + z) / dz, y - dy * k * (h + z) / dz, 0))))); const q = L.flip ? ps.map(([x, y, h]) => { const t = -x / dx; return iso(0, y + dy * t, h + z + dz * t); }) : ps.map(([x, y, h]) => { const t = -y / dy; return iso(x + dx * t, 0, h + z + dz * t); }); wall.push(poly((ps.exact ? (v) => v : hull)(q))); }
  return { floor: floor.join(''), wall: wall.join('') };
}

/** 排好整個房間。opt：{ hour, urls 照片網址, live 會動的東西的內容, steps 腳印, pick 選到的, bad 放不下的 } → { L, box, layers:[{ key, sig, tree }] } */
export function compose(room, opt = {}) {
  const list = things(room), L = lightOf(room, opt.hour ?? 12, list), lampSig = L.lamps.map((l) => [l.x, l.y, l.z, l.p].map((n) => n.toFixed(1))).join('|'), sun = L.h.toFixed(2) + (L.flip ? 'f' : ''), ids = new Map(list.map((o) => [o.id, o])), layers = [];
  const state = (o, it) => ({ on: !!o.l, photos: it.photos ? (o.p || []).map((id) => opt.urls?.get(id)) : it.live === 'album' ? (opt.live?.album?.p || []).map((id) => opt.urls?.get(id)) : null, view: room.view, at: o.x, live: it.live ? opt.live?.[it.live] : null, hour: L.h });
  const nearLamp = (b) => L.lamps.some((l) => Math.hypot(l.x - (b[0] + b[3]) / 2, l.y - (b[1] + b[4]) / 2) < l.r * 3);
  const draw = (o) => { const it = GOODS.get(o.k), b = boxOf(o, it), st = state(o, it), pos = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], r = o.s === 1 ? 3 : o.s ? 0 : o.r || 0, lamps = nearLamp(b) ? lampSig + pos.map((n) => n.toFixed(1)) : '', sig = [o.k, r, o.c, st.on, st.photos, it.cut ? room.view + o.x : '', st.live ? JSON.stringify(st.live) : '', it.clock ? opt.clock : '', sun, lamps].join('~'); return { o, it, b, r, sig, make: () => remember(sig, () => { const g = build(it, { r, c: o.c, L: { ...(o.s ? bounce(L) : L), lamps: lamps ? L.lamps : null }, pos, state: { ...st, clock: opt.clock } }); return g; }) }; };

  // 房間本身
  const shellSig = ['shell', room.w, room.d, room.shape, room.floor, room.wall, room.trim, room.view, L.night, sun].join('~');
  layers.push(g2('shell', () => { const s = drawShell(room, L); return ['g', {}, [...s.back, ...s.ends]]; }, { sig: shellSig }));
  const floor = [[0, 0, 0], [room.w, 0, 0], [room.w, room.d, 0], [0, room.d, 0]], wallR = room.shape === 'attic' ? [[0, 0, 0], [room.w, 0, 0], [room.w, 0, H], [RUN, 0, H], [0, 0, KNEE]] : [[0, 0, 0], [room.w, 0, 0], [room.w, 0, H], [0, 0, H]], wallL = [[0, 0, 0], [0, room.d, 0], [0, room.d, room.shape === 'attic' ? KNEE : H], [0, 0, room.shape === 'attic' ? KNEE : H]], P = (ps) => poly(ps.map((p) => iso(...p))), side = L.flip ? wallL : wallR;

  // 牆上：先畫光暈，再照層次畫東西
  const pool = (plane, at, l, far) => { const k = l.p / (1 + (far / l.r) ** 2) * .5; if (k < .02) return null; const id = newId(), R = l.r * 1.9 + far * .5, warm = '#FFC98A'; return [['radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: R }, [0, .16, .34, .56, .78, 1].map((t) => ['stop', { offset: t, 'stop-color': warm, 'stop-opacity': (k * (1 / (1 + (t * R / (l.r * .62 + far * .3)) ** 2) - .1 * t) * (1 - t ** 3)).toFixed(3) }])], ['g', { transform: 'matrix(' + plane.concat(at).map((n) => n.toFixed(4)).join(' ') + ')' }, [['circle', { r: R, fill: `url(#${id})` }]]]]; };
  if (L.lamps.length) layers.push(g2('glow', () => { const a = newId(), b = newId(), c = newId(); return ['g', { 'pointer-events': 'none' }, [['clipPath', { id: a }, [['path', { d: P(floor) }]]], ['clipPath', { id: b }, [['path', { d: P(wallL) }]]], ['clipPath', { id: c }, [['path', { d: P(wallR) }]]], ['g', { 'clip-path': `url(#${a})` }, L.lamps.map((l) => pool([.7071, .4082, -.7071, .4082], iso(l.x, l.y, 0), l, l.z)).filter(Boolean).flat()], room.wall[0] !== 'glass' && ['g', { 'clip-path': `url(#${b})` }, L.lamps.map((l) => pool([-.7071, .4082, 0, -.8165], iso(0, l.y, l.z), l, l.x)).filter(Boolean).flat()], room.wall[0] !== 'glass' && ['g', { 'clip-path': `url(#${c})` }, L.lamps.map((l) => pool([.7071, .4082, 0, -.8165], iso(l.x, 0, l.z), l, l.y)).filter(Boolean).flat()]]]; }, { sig: 'glow' + lampSig + sun + room.wall + room.w + room.d }));
  const kids = new Map(); for (const o of list) if (o.on && ids.has(o.on)) (kids.get(o.on) || kids.set(o.on, []).get(o.on)).push(o);
  const shapes = [];   // 每件東西的影子
  const one = (o) => {   // 一件東西，連同放在它上面的
    const me = draw(o), own = kids.get(o.id) || [], sub = own.map((k) => { const s = draw(k), ks = one(k); return { ...ks, s }; }), at = o.s === 1 ? iso(0, o.x, o.z || 0) : o.s === 2 ? iso(o.x, 0, o.z || 0) : iso(o.x, o.y, o.z || 0), rel = (b) => [b[0] - me.b[0], b[1] - me.b[1], b[2] - me.b[2], b[3] - me.b[0], b[4] - me.b[1], b[5] - me.b[2]];
    const sig = [me.sig, at.map((n) => n.toFixed(2)), opt.pick === o.id, opt.bad === o.id, own.map((k, i) => sub[i].sig)].join('#');
    if (!me.it.flat && !o.s) shapes.push({ id: o.id, me, o, at: me.b });
    return { o, me, sig, tree: (home) => { const g = me.make(); if (home || !own.length) return ((g.done ||= new Map()).get(home) || g.done.set(home, g.tree([], home)).get(home)); return g.tree(sub.map((s, i) => ({ b: rel(s.me.b).map((v, n) => (n === 2 ? v + .03 : v)), t: [childShadow(own[i], s.me, me), s.treeAt(at)] })), home); }, treeAt(base, home) { return ['g', { 'data-o': o.id, transform: shift([at[0] - base[0], at[1] - base[1]]) }, this.tree(home)]; } };
  };
  // 小東西在檯面上的影子：剪在檯面裡
  const childShadow = (o, s, parent) => { if (o.s) return null; const top = topsOf(parent.o).find((t) => Math.abs(t[4] - (o.z || 0)) < .1); if (!top) return null; const id = newId(), base = iso(parent.b[0], parent.b[1], parent.o.z || 0), rel = (p) => [p[0] - base[0], p[1] - base[1]], z = o.z || 0, sh = shadows(s.make(), L, 0), at = rel(iso(o.x, o.y, z)); return ['g', { 'pointer-events': 'none' }, [['clipPath', { id }, [['path', { d: poly([[top[0] - .2, top[1] - .2], [top[2] + .2, top[1] - .2], [top[2] + .2, top[3] + .2], [top[0] - .2, top[3] + .2]].map(([x, y]) => rel(iso(x, y, z)))) }]]], ['g', { 'clip-path': `url(#${id})` }, [['path', { d: sh.floor, transform: shift(at), fill: '#231C30', opacity: L.night ? .2 : .17 }]]]]]; };
  const mount = (r, home) => g2('o:' + r.o.id + (home ? '/' + home : ''), () => r.treeAt([0, 0], home), { sig: r.sig, id: r.o.id });

  const onWall = list.filter((o) => o.s && !ids.has(o.on)).map(one), flat = list.filter((o) => !o.s && GOODS.get(o.k).flat).map(one), stand = list.filter((o) => !o.s && !GOODS.get(o.k).flat && !(o.on && ids.has(o.on))).map(one);
  const hung = onWall.filter((r) => !r.me.it.cut);
  if (hung.length) layers.push(g2('hung', () => ['g', { 'pointer-events': 'none', fill: '#231C30', opacity: L.night ? .1 : .17 }, hung.map((r) => { const { o, me } = r, at = o.s === 1 ? iso(0, o.x, 0) : iso(o.x, 0, 0); return ['path', { d: onSame(me.make(), o.s, o.z || 0), transform: shift(at) }]; })], { sig: 'hung' + hung.map((r) => r.me.sig + r.o.x + ',' + (r.o.z || 0)).join('|') }));
  for (const s of [1, 2]) for (const r of onWall.filter((x) => x.o.s === s)) layers.push(mount(r)); for (const r of flat) layers.push(mount(r));
  if (opt.steps?.length) layers.push(g2('steps', () => ['g', { 'pointer-events': 'none' }, opt.steps.flatMap((s) => footprints(s, room))], { sig: 'steps' + JSON.stringify(opt.steps) + room.w + room.d }));

  // 窗光落在地上和對面的牆上
  const beams = []; if (L.beam > .02) { const cast = (ps) => { const [dx, dy, dz] = L.to; beams.push({ floor: P(ps.map(([x, y, z]) => [x - dx * z / dz, y - dy * z / dz, 0])), wall: P(ps.map(([x, y, z]) => { const t = L.flip ? -x / dx : -y / dy; return L.flip ? [0, y + dy * t, z + dz * t] : [x + dx * t, 0, z + dz * t]; })) }); };
    for (const r of onWall) { const { o, me: { it } } = r; if (!it.panes || o.s !== (L.flip ? 2 : 1)) continue; for (const [x, z, w, h] of it.panes) { const q = [[x, z], [x + w, z], [x + w, z + h], [x, z + h]].map(([a, b]) => (o.s === 1 ? [0, o.x + it.w - a, (o.z || 0) + b] : [o.x + a, 0, (o.z || 0) + b])); cast(q); } }
    if (room.wall[0] === 'glass') { const st = room.d / Math.round(room.d / 5.4); for (let y = 0; y < room.d - .1; y += st) for (const [z0, z1] of [[5.3, 11.8], [12.5, 18.8], [19.6, 25.4]]) cast([[0, y + .3, z0], [0, y + st - .3, z0], [0, y + st - .3, z1], [0, y + .3, z1]]); }
    if (room.shape === 'attic') for (const c of [.25, .75]) { const y = room.d * c, len = Math.hypot(RUN, H - KNEE), at = (t, v) => { const k = 1 - (4 + t) / len; return [RUN * k, y + v, KNEE + (H - KNEE) * k]; }; for (const [t0, t1] of [[0, 4.8], [5.2, 10]]) for (const [v0, v1] of [[-3.5, -.2], [.2, 3.5]]) cast([at(t0, v0), at(t0, v1), at(t1, v1), at(t1, v0)]); } }
  if (beams.length) layers.push(g2('sun', () => { const a = newId(), b = newId(); return ['g', { 'pointer-events': 'none', fill: L.patch, opacity: L.beam.toFixed(2) }, [['clipPath', { id: a }, [['path', { d: P(floor) }]]], ['clipPath', { id: b }, [['path', { d: P(side) }]]], ['path', { 'clip-path': `url(#${a})`, d: beams.map((x) => x.floor).join('') }], ['path', { 'clip-path': `url(#${b})`, d: beams.map((x) => x.wall).join(''), opacity: .7 }]]]; }, { sig: 'sun' + sun + JSON.stringify(beams.map((x) => x.floor)) }));

  // 影子：全部疊在同一組裡，重疊的地方不會變兩倍黑
  const shade = shapes.filter(({ o }) => !o.s && !(o.on && ids.has(o.on))), sShade = shade.map((s) => ({ ...s, key: s.me.it.key + s.me.r + sun + ((s.o.z || 0) | 0) }));
  layers.push(g2('shade', () => { const a = newId(), b = newId(), draw2 = (which) => sShade.map((s) => { const it = s.me.it, sh = remember('sh' + s.key, () => shadows(s.me.make(), L, s.o.z || 0)), at = [s.at[0], s.at[1]]; const [dx, dy, dz] = L.to; const p = which === 'floor' ? iso(at[0], at[1], 0) : L.flip ? (() => { const t = -at[0] / dx; return iso(0, at[1] + dy * t, dz * t); })() : (() => { const t = -at[1] / dy; return iso(at[0] + dx * t, 0, dz * t); })(); return ['path', { d: sh[which], transform: shift(p), opacity: it.hang ? .5 : null }]; });
    const contact = shade.filter((s) => !s.me.it.hang).flatMap((s) => solids(s.o, s.me.it).map((q) => (q[2] > 4 ? null : ['path', { d: P([[q[0] - .3, q[1] - .3, 0], [q[3] + .5, q[1] - .3, 0], [q[3] + .5, q[4] + .4, 0], [q[0] - .3, q[4] + .4, 0]]), 'stroke-linejoin': 'round' }])));
    return ['g', { 'pointer-events': 'none', fill: '#231C30' }, [['clipPath', { id: a }, [['path', { d: P(floor) }]]], ['clipPath', { id: b }, [['path', { d: P(side) }]]], ['g', { 'clip-path': `url(#${a})`, opacity: L.night ? .12 : .1 }, contact], ['g', { 'clip-path': `url(#${a})`, opacity: L.night ? .14 : .2 }, draw2('floor')], ['g', { 'clip-path': `url(#${b})`, opacity: L.night ? .05 : .13 }, draw2('wall')]]]; }, { sig: 'shade' + sShade.map((s) => s.key + s.at.slice(0, 2).map((n) => n.toFixed(1))).join('|') + room.w + room.d + room.shape }));

  // 地上的：一起排前後。一件家具有好幾段的（轉角沙發、高架床），每一段各自排
  for (const n of order(stand.flatMap((r) => { const { it } = r.me; return it.solid ? solids(r.o, it).map((b, i) => ({ b, m: mount(r, i) })) : [{ b: r.me.b, m: mount(r) }]; }))) layers.push(n.m);
  const x0 = -(room.d + T * 2) * .7071 - 2.6, x1 = (room.w + T * 2) * .7071 + 2.6, y0 = -(H + 2.2) * .8165 - 2, y1 = (room.w + room.d) * .4082 + (BASE + 1.1) * .8165 + 4.4;
  return { L, list, layers, box: [x0, y0, x1 - x0, y1 - y0] };
}
const SHOE = 'M0 0c.34-.02.5.3.48.72c-.02.4-.14.62-.1 1c.03.3-.1.52-.36.52s-.42-.2-.42-.5c0-.4-.2-.66-.2-1.06C-.6.3-.36.02 0 0z';
/** 來過的人留下的腳印：從前面走進來，越久越淡 */
function footprints(s, room) { const out = [], n = 7, sx = s.at * room.w, a = s.turn, c = s.color; for (let i = 0; i < n; i++) { const t = i * 2.5, x = sx + Math.sin(a + i * .16) * t * .5, y = room.d - 1.6 - t, side = i % 2 ? .62 : -.62; if (y < 1) break; const p = iso(x + side, y, .02), q = iso(x + side + 1, y, .02), r = iso(x + side, y + 1, .02), m = [q[0] - p[0], q[1] - p[1], r[0] - p[0], r[1] - p[1], ...p].map((v) => v.toFixed(3)).join(' '); out.push(['g', { transform: `matrix(${m})`, fill: c, opacity: (s.fade * (1 - i / n * .5)).toFixed(2) }, [['path', { d: SHOE, transform: `scale(${i % 2 ? 1 : -1} 1) rotate(${i % 2 ? 6 : 6})` }], ['ellipse', { cx: i % 2 ? .02 : -.02, cy: 2.62, rx: .3, ry: .3 }]]]); } return out; }

/** 整張圖的字串（縮圖、存成圖片） */
export function picture(room, opt = {}) { const { layers, box } = compose(room, opt), b = opt.box || box; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.map((n) => n.toFixed(2)).join(' ')}"${opt.width ? ` width="${opt.width}" height="${Math.round(opt.width * b[3] / b[2])}"` : ''}>` + layers.map((l) => toText(l.tree())).join('') + '</svg>'; }
