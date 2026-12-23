// 書櫃：書背照坑單的作品長出來，有字、有厚薄。放進去會把旁邊的推開，旁邊空著最後一本會斜靠；書躺平了，上面還能再放東西。
import { h, btn, icon, segmented, range, switchRow, field, input, area, chips } from '../../social/kit.mjs';
import { uuid } from '../../social/net.mjs';
import { drawCase, drawRoom, WALLS, heightOf, floorOf, WOODS, SPINES, STYLES, bookLook, drawSpine, drawFace, OBJECTS, ENDS, W, SIDE, TOP, ROW, INNER, ROOM } from './shelf-art.mjs';
import { drawThing, sizeOf, typeName, TYPES } from './things.mjs';
import { art, dots, looks, tray, fromPhotos, ratios, num, str, col, ref, one, thin } from './parts.mjs';
import { rgb, rng, haze, box, oval, fade, INK } from './ink.mjs';

const G = 1.24, LAY = -Math.PI / 2, KIND = { anime: '動畫', manga: '漫畫', novel: '小說', series: '影集', film: '電影', game: '遊戲', drama: '廣播劇', music: '音樂', other: '其他' }, st = { who: '', q: '' }, last = { x: 0, y: 0 };
const nid = () => uuid().slice(0, 7), fake = (a) => (a ? { naturalWidth: a, naturalHeight: 1 } : null), goods = (it) => { const s = sizeOf(it.t, fake(it.a)); return { w: s.w * G, h: s.h * G }; };
/** 站在板子上佔多寬、多高 */
const span = (it) => { if (it.k === 'book') { const l = bookLook(it); return it.pose === 'flat' ? [l.hh, l.th] : it.pose === 'face' ? [Math.round(l.hh * .7) + 6, l.hh] : [l.th, l.hh]; } if (it.k === 'thing') { const s = goods(it); return [s.w, s.h]; } const o = it.k === 'end' ? ENDS[it.o] : OBJECTS[it.o]; return [o.w, o.h]; };
const upright = (it) => it.k === 'book' && (it.pose || 'up') === 'up';

/** 一層的每一疊：[{ all:[最下面, 往上…], w, h, x }]，由左到右 */
function piles(items, row) {
  const by = new Map(items.map((x) => [x.id, x])), root = (x) => !x.on || !by.has(x.on) || by.get(x.on).row !== x.row, out = []; for (const x of items) { if (x.row !== row || !root(x)) continue; const all = [x]; for (let i = 0; i < all.length && all.length < 14; i++) for (const y of items) if (y.on === all[i].id && y.row === row && !all.includes(y)) all.push(y); const dim = all.map(span); out.push({ all, dim, w: Math.max(...dim.map((d) => d[0])), h: dim.reduce((n, d) => n + d[1], 0), x: x.x }); }
  return out.sort((a, b) => a.x - b.x);
}
const used = (list) => list.reduce((n, c) => n + c.w, 0);
/** 排好一層：hold 那一疊優先站在它要的位置，別人讓開；不會疊在一起、不會跑出櫃子 */
function settle(items, row, hold) {
  const cs = piles(items, row); if (!cs.length) return cs; for (const c of cs) c.l = c.x - c.w / 2; const p = cs.findIndex((c) => c.all[0].id === hold);
  if (p >= 0) { cs[p].l = Math.min(W - SIDE - cs[p].w, Math.max(SIDE, cs[p].l)); for (let i = p - 1; i >= 0; i--) cs[i].l = Math.min(cs[i].l, cs[i + 1].l - cs[i].w); for (let i = p + 1; i < cs.length; i++) cs[i].l = Math.max(cs[i].l, cs[i - 1].l + cs[i - 1].w); }
  let edge = SIDE; for (const c of cs) { c.l = Math.max(c.l, edge); if (c.l - edge < 9) c.l = edge; edge = c.l + c.w; } let wall = W - SIDE; for (let i = cs.length - 1; i >= 0; i--) { cs[i].l = Math.min(cs[i].l, wall - cs[i].w); wall = cs[i].l; } return cs;
}
/** 每一件的中心和角度 */
function pose(body, held) {
  let items = body.items; if (held) { const it = items.find((x) => x.id === held.id), to = aim(body, it, held.x, held.y); items = items.filter((x) => x.id !== held.id); if (to) items = [...items, { ...it, ...to }]; }
  const out = new Map(); for (let r = 0; r < body.rows; r++) {
    const cs = settle(items, r, held?.id), floor = floorOf(r); cs.forEach((c, i) => {
      let y = floor; const mid = c.l + c.w / 2; c.all.forEach((it, j) => { const [, hh] = c.dim[j], off = j ? rng(it.id)() * 13 - 6 : 0; out.set(it.id, { x: mid + off, y: y - hh / 2, r: it.k === 'book' && it.pose === 'flat' ? LAY : 0, s: 1 }); y -= hh; });
      // 一排的最後一本，右邊空著就往左斜靠
      const b = c.all[0], a = cs[i - 1]; if (body.lean === false || c.all.length > 1 || !upright(b) || !a || a.all.length > 1 || !upright(a.all[0]) || a.l + a.w < c.l - 1) return; const gap = (cs[i + 1]?.l ?? W - SIDE) - c.l - c.w, [w, hh] = c.dim[0], nb = a.dim[0][1], want = (7 + rng(b.id)() * 4) * Math.PI / 180; if (gap < 46) return;
      const d = Math.min(hh * Math.sin(want), nb * Math.tan(want)); out.set(b.id, { x: c.l + d + w / 2 * Math.cos(want) - hh / 2 * Math.sin(want), y: floor - w / 2 * Math.sin(want) - hh / 2 * Math.cos(want), r: -want, s: 1 });
    });
  }
  if (held) out.set(held.id, { x: held.x, y: held.y, r: out.get(held.id)?.r === LAY ? LAY : 0, s: 1 }); return out;
}
/** 手指在這裡放開的話，會落在哪：{ row, x, on }；放不下是 null */
function aim(body, it, x, y) {
  const row = Math.min(body.rows - 1, Math.max(0, Math.floor((y - TOP) / ROW))), rest = body.items.filter((o) => o.id !== it.id), cs = settle(rest, row), [w, hh] = span(it), floor = floorOf(row);
  if (!upright(it)) for (const c of cs) { const top = c.all.at(-1); if (top.k !== 'book' || top.pose !== 'flat' || w > c.w * 1.12 || c.h + hh > ROOM || Math.abs(x - c.l - c.w / 2) > c.w / 2 || y > floor - c.h + 6) continue; return { row, x: c.l + c.w / 2, on: top.id }; }
  return used(cs) + w <= INNER && hh <= ROOM + 8 ? { row, x: Math.min(W - SIDE - w / 2, Math.max(SIDE + w / 2, x)), on: undefined } : null;
}
/** 推開以後的位置寫回去，下次打開還在那裡 */
const freeze = (body, hold) => { for (let r = 0; r < body.rows; r++) for (const c of settle(body.items, r, hold)) for (const x of c.all) x.x = +(c.l + c.w / 2).toFixed(1); };
const fits = (body) => { for (let r = 0; r < body.rows; r++) { const cs = piles(body.items, r); if (used(cs) > INNER || cs.some((c) => c.h > ROOM + 8)) return false; } return true; };
/** 找一層放得下的：接在最後面；都滿了就加一層（最多四層） */
function place(body, it) { const [w] = span(it); for (let r = 0; r < 4; r++) { if (r >= body.rows) body.rows = r + 1; const cs = settle(body.items, r); if (used(cs) + w > INNER) continue; const end = cs.length ? cs.at(-1).l + cs.at(-1).w : SIDE; it.row = r; it.x = Math.min(W - SIDE - w / 2, end + w / 2); body.items.push(it); freeze(body); return true; } return false; }
const put = (ed, list) => { let n = 0; ed.set((d) => { const had = d.rows; for (const it of list) { if (d.items.length >= K.max || !place(d, { id: nid(), ...it })) break; n++; } while (d.rows > had && !d.items.some((x) => x.row === d.rows - 1)) d.rows--; }, { bg: true }); if (n < list.length) ed.stage.toast(n ? `放了 ${n} 本，其他的放不下了` : '書櫃滿了，再做一個'); return n; };
/** 改完要還放得下，不然不改 */
const change = (ed, id, x) => { const d = JSON.parse(JSON.stringify(ed.body)), it = d.items.find((y) => y.id === id); Object.assign(it, x); if (x.pose) for (const o of d.items) if (o.on === id && x.pose !== 'flat') delete o.on; if (!fits(d)) { ed.stage.toast('這一層放不下'); return; } ed.set((b) => { const me = b.items.find((y) => y.id === id); Object.assign(me, x); if (x.pose && x.pose !== 'flat') for (const o of b.items) if (o.on === id) delete o.on; freeze(b); }); };

// ---------- 從坑單來的書 ----------
/** 一部作品 → 一本書：越長越厚 */
export function fromWork(w) { const t = +w.total || +w.progress || 0, k = { vol: 2.3, ch: .11, ep: .55, sec: .13, page: .06, hour: .3 }[w.unit] ?? .4, base = { film: 22, music: 14, game: 30 }[w.kind] ?? 21; return thin({ k: 'book', t: str(w.title, 40), b: str(w.creator, 24), kind: w.kind, w: w.id, m: ref(w.cover), th: t ? Math.round(Math.min(66, base + t * k)) : undefined }); }
async function works(ed) {
  let pick; try { ({ pickWorks: pick } = await import('../lib/works.mjs')); } catch { pick = null; } if (!pick) { ed.stage.toast('坑單還沒準備好，先自己寫書名'); return; }   // lint-ok 坑單組的檔案，沒載到就用手寫
  const list = await pick(ed.stage, { max: 40, title: '放哪幾部' }); if (list?.length) put(ed, list.map(fromWork));
}
/** 自己寫：一行一本，「書名／作者」 */
function write(ed) {
  let text = '', kind = 'novel', s; const list = () => text.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 40).map((x) => { const [t, b] = x.split(/\s*[／/|]\s*/); return thin({ k: 'book', t: str(t, 40), b: str(b, 24), kind }); });
  s = ed.stage.sheet({ title: '寫書名', focus: 'textarea', body: () => [field('一行一本', area({ value: text, max: 1600, rows: 6, placeholder: '夏夜航線／林知遠\n星象觀測手帖 3', oninput: (v) => { text = v; s.foot(); } }), { hint: '斜線後面寫作者' }), chips([['novel', '小說'], ['manga', '漫畫'], ['other', '其他']], kind, (v) => { kind = v; s.redraw(); }, { label: '哪一類' })], foot: () => btn(list().length ? `放上 ${list().length} 本` : '放上去', () => { const l = list(); s.close(); put(ed, l); }, { kind: 'main', block: true, disabled: !list().length }) });
}
/** 一套排成一卷一卷 */
async function volumes(ed, it) {
  const n = await ed.stage.ask({ title: '一共幾卷', value: '', type: 'number', mode: 'numeric', placeholder: '12', ok: '排開', check: (v) => (+v >= 2 && +v <= 40 ? '' : '2 到 40 卷') }); if (!n) return; const l = bookLook({ ...it, st: it.st || 'comic' }), name = it.t.replace(/\s*第?\s*\d{1,3}\s*[集卷冊話]?\s*$/, ''), one2 = { ...it, c: l.c, st: l.st, hh: l.hh, th: Math.min(32, Math.max(20, l.th > 34 ? 26 : l.th)), pose: undefined, on: undefined }; delete one2.id;
  ed.set((d) => { d.items = d.items.filter((x) => x.id !== it.id); freeze(d); }, { quiet: false }); ed.select(null); put(ed, Array.from({ length: +n }, (_, i) => thin({ ...one2, t: name + ' ' + (i + 1) })));
}
/** 重新排：只動立著的書，其他東西留在那一層的右邊 */
function sort(body, how) {
  const hue = (it) => { const [r, g, b] = rgb(bookLook(it).c).map((v) => v / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo; if (d < .09) return -1 - lo; const a = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4; return a + lo * .1; };
  const name = new Intl.Collator('zh-Hant', { numeric: true }).compare, by = { hue: (a, b) => hue(b) - hue(a), tall: (a, b) => bookLook(b).hh - bookLook(a).hh, name: (a, b) => name(a.t, b.t), kind: (a, b) => name(a.kind || '', b.kind || '') || name(a.t, b.t) }[how], books = body.items.filter(upright).filter((x) => !x.on).sort(by), set = new Set(books), rest = body.items.filter((x) => !set.has(x)); let i = 0;
  for (let r = 0; r < body.rows; r++) { const cs = piles(rest, r), ends = cs.filter((c) => c.all[0].k === 'end'), other = cs.filter((c) => c.all[0].k !== 'end'); let free = INNER - used(cs), x = SIDE; while (i < books.length && bookLook(books[i]).th <= free) { const w = bookLook(books[i]).th; books[i].row = r; books[i].x = x + w / 2; x += w; free -= w; i++; } for (const c of ends) { c.all.forEach((o) => { o.x = x + c.w / 2; }); x += c.w; } let wall = W - SIDE - Math.min(24, free / 3); for (const c of other.reverse()) { c.all.forEach((o) => { o.x = wall - c.w / 2; }); wall -= c.w + Math.min(18, free / (other.length + 2)); } }
  freeze(body);
}

const bookArt = (it, w, hh) => art(w, hh, 'spine' + JSON.stringify(it), (g) => { const l = bookLook(it), k = Math.min(w / l.th, (hh - 4) / l.hh); g.scale(k, k); g.translate((w / k - l.th) / 2, hh / k - l.hh - 2); drawSpine(g, it, l); });
export const K = {
  key: 'shelf', name: '書櫃', W, max: 140, edge: 20, lift: 24, tall: true, size: (d) => heightOf(d.rows), pose,
  blank: () => ({ v: 1, wood: 'oak', wall: 'mist', rows: 2, lean: true, items: [] }), room: drawRoom, frame: (d) => ({ x: -80, y: -110, w: 1160, h: heightOf(d.rows) + 190 }),
  clean: (d) => Object.assign(d, { wood: one(d.wood, WOODS.map((x) => x[0]), 'oak'), wall: one(d.wall, WALLS.map((x) => x[0]), 'mist'), rows: Math.round(num(d.rows, 1, 4, 2)), lean: d.lean !== false }),
  fix: (it, d) => { const b = { id: str(it.id, 12), k: it.k, row: Math.round(num(it.row, 0, d.rows - 1, 0)), x: num(it.x, 0, W, 500), on: str(it.on, 12) }; if (it.k === 'book') return thin({ ...b, t: str(it.t, 40), b: str(it.b, 24), kind: one(it.kind, KIND, 'other'), c: col(it.c), st: one(it.st, STYLES.map((x) => x[0])), th: it.th ? num(it.th, 12, 90) : undefined, hh: it.hh ? num(it.hh, 180, 336) : undefined, w: ref(it.w), m: ref(it.m), pose: one(it.pose, ['flat', 'face']) }); if (it.k === 'thing') return TYPES[it.t] ? thin({ ...b, t: it.t, m: ref(it.m), n: str(it.n, 24), hue: col(it.hue), g: ref(it.g), a: it.a ? num(it.a, .2, 5) : undefined }) : null; if (it.k === 'obj') return OBJECTS[it.o] ? thin({ ...b, o: it.o, m: ref(it.m) }) : null; return it.k === 'end' && ENDS[it.o] ? thin({ ...b, o: it.o }) : null; },
  back: (g, d) => drawCase(g, d.wood, d.rows),
  sprite(it) {
    if (it.k === 'book') { const l = bookLook(it), fw = Math.round(l.hh * .7); return it.pose === 'face' ? { w: fw + 6, h: l.hh, photo: !!it.m, draw: (g, im) => { g.translate(-fw / 2 - 1, -l.hh / 2); drawFace(g, it, im, l); } } : { w: l.th, h: l.hh, draw: (g) => { haze(g, box(-l.th / 2 + 3, -l.hh / 2 + 12, l.th, l.hh - 12, 2), 9, fade(INK, .3), { dx: 5, dy: 3 }); g.translate(-l.th / 2, -l.hh / 2); drawSpine(g, it, l); } }; }
    if (it.k === 'thing') { const s = goods(it); return { ...s, photo: !!it.m, draw: (g, im) => { haze(g, oval(2, s.h / 2 - 1, s.w * .46, 4.4), 8, fade(INK, .55), { dy: 1 }); g.scale(G, G); g.translate(0, (s.h / G - sizeOf(it.t, im).h) / 2); drawThing(g, it.t, im, { label: it.n, hue: it.hue, seed: it.id }); } }; }
    const o = it.k === 'end' ? ENDS[it.o] : OBJECTS[it.o]; return { w: o.w, h: o.h, photo: !!o.photo && !!it.m, draw: (g, im) => { g.translate(0, o.h / 2); o.draw(g, im); } };
  },
  label: (it) => (it.k === 'book' ? it.t || '一本書' : it.k === 'thing' ? it.n || typeName(it.t) : it.k === 'end' ? ENDS[it.o].name : OBJECTS[it.o].name),
  drag: (ed, it, x, y) => { last.x = x; last.y = y; },
  drop(ed, it) { const to = aim(ed.body, it, last.x, last.y); if (!to) { ed.stage.toast('這一層滿了'); if (it.row == null) ed.body.items = ed.body.items.filter((x) => x.id !== it.id); return; } const kids = ed.body.items.filter((x) => x.on === it.id); Object.assign(it, to); if (!to.on) delete it.on; let more = [...kids]; while (more.length) { const x = more.shift(); x.row = it.row; more.push(...ed.body.items.filter((y) => y.on === x.id)); } freeze(ed.body, it.id); },
  /** 方向鍵：左右一格一格挪，貼著別人就換位子；上下換一層 */
  nudge(ed, it, dx, dy) {
    ed.set((d) => { const me = d.items.find((x) => x.id === it.id), [w] = span(me); if (dy) { const r = me.row + Math.sign(dy); if (r < 0 || r >= d.rows) return; if (used(piles(d.items.filter((x) => x.id !== me.id), r)) + w > INNER) { ed.stage.toast('那一層滿了'); return; } delete me.on; me.row = r; freeze(d, me.id); return; }
      const cs = settle(d.items, me.row), i = cs.findIndex((c) => c.all.includes(me)), c = cs[i], o = cs[i + Math.sign(dx)], gap = dx < 0 ? c.l - (o ? o.l + o.w : SIDE) : (o ? o.l : W - SIDE) - c.l - c.w; if (me.on || gap > 9) { delete me.on; me.x = c.l + c.w / 2 + Math.sign(dx) * Math.min(Math.max(10, Math.abs(dx)), Math.max(gap, 10)); } else if (o) { const l = Math.min(c.l, o.l), a = dx < 0 ? c : o, z = dx < 0 ? o : c; a.all.forEach((x) => { x.x = l + a.w / 2; }); z.all.forEach((x) => { x.x = l + a.w + z.w / 2; }); } freeze(d, me.id); }); return true;
  },
  gone: (d, it) => { for (const x of d.items) if (x.on === it.id) { if (it.on) x.on = it.on; else delete x.on; } freeze(d); },
  twin: (d, it) => ({ ...JSON.parse(JSON.stringify(it)), id: undefined, on: undefined }),
  tabs: [
    { id: 'book', label: '書', icon: 'book', draw: (ed) => h('div.dg-rowbtns.tall', { key: 'b' }, btn('從坑單挑', () => works(ed), { key: 'w', kind: 'main', icon: 'library' }), btn('寫書名', () => write(ed), { key: 'n', icon: 'pencil' })) },
    { id: 'obj', label: '擺設', icon: 'lamp', draw: (ed) => [
      looks([...Object.entries(ENDS), ...Object.entries(OBJECTS)].map(([k, o]) => [k, o.name]), null, (k) => { const end = !!ENDS[k]; put(ed, [{ k: end ? 'end' : 'obj', o: k }]); }, (k) => { const o = ENDS[k] || OBJECTS[k]; return art(76, 84, 'obj' + k, (g, w, hh) => { const s = Math.min((w - 14) / o.w, (hh - 12) / o.h, .5); g.translate(w / 2, hh - 6); g.scale(s, s); o.draw(g, null); }); }, { label: '擺設' })] },
    { id: 'goods', label: '周邊', icon: 'package', draw: (ed) => {
      const mk = (x) => thin({ k: 'thing', t: x.type || x.t, m: x.photos?.[0] || x.m, n: str(x.name, 24), hue: x.hue, g: x.type ? x.id : undefined, a: x.a || ratios.get(x.photos?.[0]) });
      return tray({ ...ed, body: ed.body, book: ed.book, add: (it) => put(ed, [it]) }, st, { make: mk, first: h('button.dg-one.add', { key: 'add', onclick: ed.stage.run(async () => put(ed, (await fromPhotos(ed.stage, { kinds: ['stand', 'figure', 'badge', 'board', 'plush', 'postcard'], max: 8 })).map((x) => mk(x)))) }, icon('image-plus', 20), h('span', '照片')) });
    } },
    { id: 'case', label: '書櫃', icon: 'columns', draw: (ed) => [
      looks(WOODS.map((x) => [x[0], x[1]]), ed.body.wood, (k) => ed.set((d) => { d.wood = k; }, { bg: true }), (k) => art(76, 58, 'wood' + k, (g, w) => { g.scale(w / W * 1.5, w / W * 1.5); g.translate(0, -10); drawCase(g, k, 1); }), { label: '木頭' }),
      h('div.dg-seg', { key: 'rows' }, segmented([1, 2, 3, 4].map((n) => [n, n + ' 層']), ed.body.rows, (n) => { if (ed.body.items.some((x) => x.row >= n)) { ed.stage.toast('下面那層還有東西，先挪走'); return; } ed.set((d) => { d.rows = n; }, { bg: true }); }, { name: 'rows', label: '幾層' })), dots(WALLS.map(([, n, c]) => [n, c]), WALLS.find(([k]) => k === ed.body.wall)?.[2], (c) => ed.set((d) => { d.wall = WALLS.find((x) => x[2] === c)[0]; }, { bg: true }), { label: '牆', any: false })] },
    { id: 'tidy', label: '整理', icon: 'sort', draw: (ed) => [
      h('div.dg-rowbtns', { key: 'auto' }, [['hue', '照顏色'], ['tall', '照高矮'], ['name', '照書名'], ['kind', '照類別']].map(([k, n]) => btn(n, () => ed.set((d) => sort(d, k)), { key: k, small: true, disabled: ed.body.items.filter(upright).length < 2 }))),
      switchRow({ key: 'lean', title: '旁邊空著就斜靠', on: ed.body.lean !== false, onchange: (v) => ed.set((d) => { d.lean = v; }) })] }
  ],
  acts: (ed, it) => (it.k === 'book' ? [ed.tool('pencil', '改書名', () => rename(ed, it)), ed.tool('columns', '拆成幾卷', () => volumes(ed, it))] : it.k === 'obj' && OBJECTS[it.o].photo ? ed.tool('image', it.m ? '換照片' : '放照片', ed.stage.run(async () => { const [p] = await fromPhotos(ed.stage, { kinds: ['stand'], max: 1 }); if (p) ed.patch(it.id, { m: p.m }); })) : null),
  tools(ed, it) {
    if (it.k !== 'book') return null; const l = bookLook(it), was = l.th; return [
      h('div.dg-seg', { key: 'pose' }, segmented([['up', '立著'], ['flat', '躺平'], ['face', '封面朝外']], it.pose || 'up', (v) => change(ed, it.id, { pose: v === 'up' ? undefined : v, on: undefined }), { name: 'pose', label: '怎麼放' })),
      dots(SPINES, l.c, (c) => ed.patch(it.id, { c }), { label: '書的顏色' }),
      looks(STYLES.map((x) => [x[0], x[1]]), l.st, (k) => ed.patch(it.id, { st: k }), (k) => bookArt({ ...it, st: k, c: l.c, th: Math.max(30, Math.min(44, l.th)), hh: l.hh }, 40, 82), { label: '書背' }),
      h('div.dg-slide', { key: 'th' }, h('span', '厚度'), range(l.th, (v, end) => { if (end && v !== was) change(ed, it.id, { th: v }); }, { min: 12, max: 90, label: '厚度', key: 'rth' }))];
  },
  /** 清單：照書架上的順序 */
  index: (d) => { const out = []; for (let r = 0; r < d.rows; r++) for (const c of piles(d.items, r)) for (const x of c.all) if (x.k === 'book') out.push({ key: x.id, t: x.t || '一本書', sub: x.b }); else if (x.k === 'thing' && x.n) out.push({ key: x.id, t: x.n, g: x.g }); return out; }, says: '這一櫃',
  sort, place, freeze, fits, settle
};
function rename(ed, it) { let t = it.t || '', b = it.b || ''; const s = ed.stage.sheet({ title: '書名', focus: 'input', body: () => [field('書名', input({ value: t, max: 40, oninput: (v) => { t = v; s.foot(); } })), field('作者', input({ value: b, max: 24, oninput: (v) => { b = v; } }))], foot: () => btn('完成', () => { s.close(); const l = bookLook(it); ed.patch(it.id, { t: str(t.trim(), 40), b: str(b.trim(), 24) || undefined, c: l.c, st: l.st, th: l.th, hh: l.hh }); }, { kind: 'main', block: true, disabled: !t.trim() }) }); }
