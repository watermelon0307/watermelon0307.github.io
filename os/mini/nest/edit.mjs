// 佈置：上面是房間，下面是家具目錄。每一步馬上存，兩個人可以同時搬不同的東西，看得到對方剛剛動了什麼。
import { h, icon, btn, iconBtn, field, area, segmented, chips, empty, waiting } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { blobURL, pickPhotos, putBlob } from '../../social/media.mjs';
import { MiniStore } from '../store.mjs';
import { Frame, cut, swatch, colours } from './frame.mjs';
import { GOODS, CATS, INK, inkName } from './goods.mjs';
import { trouble, frameOf } from './scene.mjs';
import { inside } from './plate.mjs';
import { FLOORS, WALLS, VIEWS, SIZES } from './shell.mjs';
import { Acts, footOf, put, carry, drop } from './acts.mjs';
import { onFloor } from './plate.mjs';
import { delta, said } from './tell.mjs';
import { prints, here, tags } from './visit.mjs';
import { listSheet } from './pages.mjs';

/** 牆的顏色從哪個色盤挑、預設第幾色 */
const WALLC = { log: ['wood', 2], brick: ['wall', 4], glass: ['wall', 4] };
const same = (a, b) => ['x', 'y', 'z', 'r', 's', 'on'].every((k) => (a[k] || 0) === (b[k] || 0));

export function editPage(app, id, first) {
  return app.push((v) => {
    const s = app.store; let sel = first || null, tab = prefs.peek('nest:tab', 'seat'), part = 'floor', say = '', sayT = 0, prev = s.get(id)?.data || {}, drag = null; if (tab !== 'room' && !CATS.some(([c]) => c === tab)) tab = 'seat';
    v.el.classList.add('nest-v', 'nest-edit'); const show = () => { frame.draw(); v.redraw(); }, acts = new Acts(app, id, () => show());
    const choose = (o) => { sel = o; show(); };

    /** 手指按在家具上：拖著走。地毯和窗戶要先點一下選起來才拖得動，不然一直會拖錯 */
    const grab = (e) => {
      const p0 = frame.plate.at(e.clientX, e.clientY), cur = sel && acts.get(sel), hit = frame.plate.pick(e.clientX, e.clientY), o = cur && (GOODS.get(cur.k).flat || cur.s) && inside(frameOf(cur), p0) ? cur : hit && acts.get(hit); if (!o) return null;
      const it = GOODS.get(o.k); if (o.id !== sel && (it.flat || it.cut)) return null; const f0 = footOf(o), kids = acts.kids(o.id), lamps = frame.plate.scene.L.lamps; let good = o, now = o;
      return {
        move(cx, cy) {
          if (sel !== o.id) sel = o.id; const p = frame.plate.at(cx, cy), room = acts.room, list = acts.list.filter((q) => q.id !== o.id && q.on !== o.id), n = put(room, o, [f0[0] + p[0] - p0[0], f0[1] + p[1] - p0[1]], list); if (drag && same(n, now)) return;
          now = n; const why = trouble(room, n, list), before = drag?.why, on = carry(o, n, kids); if (!why) good = n; drag = { why, lamps }; acts.hold([n].concat(on)); frame.now(); if (before !== why) v.redraw();
        },
        end() { const why = drag?.why; drag = null; acts.hold(null); if (same(good, o)) show(); else acts.move(o, good, kids); if (why && same(good, o)) app.toast(why); },
        cancel() { drag = null; acts.hold(null); show(); }
      };
    };
    const frame = new Frame(app, v, { room: () => s.get(id) && acts.room, label: '正在佈置的房間，也可以用家具表選東西', wheel: true, twice: false, more: () => ({ steps: prints(app, id), tags: tags(app, id), lamps: drag?.lamps }), tap: (o) => choose(o === sel ? null : o), grab,
      after: () => { const o = sel && acts.get(sel); frame.plate.mark(o, drag?.why ? 'var(--bad)' : 'var(--acc)', { fill: .16 }); }, onzoom: (k) => { zoomed.hidden = k <= 1; } });
    const zoomed = iconBtn('minimize', '看整間', () => frame.plate.set(1)); zoomed.hidden = true; zoomed.classList.add('nest-out');

    const add = (k) => { const c = frame.el.getBoundingClientRect(), near = onFloor(frame.plate.at(c.left + c.width / 2, c.top + c.height * .6)), o = drop(acts.room, k, near, acts.list, null); if (!o) { app.toast('沒有空位了，先挪出一塊地方'); return; } const n = acts.add(o); if (n) { choose(n); const b = frame.plate, q = acts.get(n); if (b.zoom.k > 1 && q) b.focus(q, b.zoom.k); } };
    const nudge = (dx, dy) => { const o = acts.get(sel); if (!o) return; const n = { ...o }; if (o.s) { n.x += o.s === 1 ? -dx : dx; n.z = (o.z || 0) - dy; if (GOODS.get(o.k).floor0) n.z = o.z || 0; } else { const st = o.on ? .4 : 1; n.x += dx * st; n.y += dy * st; } const why = trouble(acts.room, n, acts.list.filter((q) => q.on !== o.id)); if (why) { tell(why); return; } acts.move(o, n, acts.kids(o.id)); };
    const tell = (t) => { say = t; clearTimeout(sayT); sayT = setTimeout(() => { say = ''; if (v.alive) v.redraw(); }, 5000); v.redraw(); };

    // ---------- 選到一件：轉、顏色、高低⋯⋯ ----------
    const cell = (g, go, on) => { const c = cut(g.key); return h('button.nest-cell', { key: g.key, 'aria-label': (on == null ? '放' : '換成') + g.name, 'aria-pressed': on ?? undefined, onclick: () => on || go() }, h('span', h('img', { src: c.url, alt: '', style: { width: Math.round(c.k * 100) + '%', height: Math.round(c.k * 100) + '%' } })), h('b', g.name)); };
    const inspector = (o) => {
      const it = GOODS.get(o.k), kin = [...GOODS.values()].filter((g) => g.cat === it.cat && !g.wall === !it.wall && !g.hang === !it.hang && !g.flat === !it.flat && !g.small === !it.small && !g.cut === !it.cut), run = (fn) => () => { fn(); }, T = (glyph, label, fn, o2 = {}) => h('button', { key: label, class: o2.bad && 'bad', onclick: run(fn) }, icon(glyph), h('span', label));
      const tools = [!it.wall && T('rotate', '轉', () => acts.turn(o.id)), it.lamp && T(o.l ? 'moon' : 'sun', o.l ? '關燈' : '開燈', () => acts.patch(o.id, { l: o.l ? 0 : 1 }, '開關燈')), it.photos && T('image-plus', '放照片', () => photoSheet(app, it.photos, o.p || [], (p) => acts.patch(o.id, { p: p.length ? p : null }, '放照片'))),
        (it.wall || it.hang) && !it.floor0 && T('arrow-up', '高一點', () => acts.height(o.id, 1)), (it.wall || it.hang) && !it.floor0 && T('arrow-down', '低一點', () => acts.height(o.id, -1)),
        (it.flat || (it.wall && !it.cut)) && T('chevron-up', '到前面', () => acts.layer(o.id, true)), (it.flat || (it.wall && !it.cut)) && T('chevron-down', '到後面', () => acts.layer(o.id, false)), T('copy', '再一件', () => { const n = acts.copy(o.id); if (n) choose(n); }), T('pencil', '寫說明', () => wordSheet(app, it.name, o.w || '', (w) => acts.patch(o.id, { w: w || null }, '寫說明'))), T('trash', '收走', () => { sel = null; acts.remove(o.id); }, { bad: 1 })];
      return h('div.nest-ins', { key: 'ins' }, h('header', { key: 'h' }, h('div', h('h2', it.name), h('small', { class: drag?.why && 'bad' }, drag?.why || o.w || colours(o))), iconBtn('x', '回到目錄', () => choose(null))), h('div.nest-tb', { key: 't', role: 'group', 'aria-label': '動作' }, tools),
        it.slots.map(([label, p, def], n) => inkRow(label, p, INK[p][o.c?.[n] ?? def], (c, i) => acts.tint(o.id, n, i), 'c' + n)), kin.length > 1 && h('section.nest-kin', { key: 'kin' }, h('h3', '換成別款'), h('div', kin.map((g) => cell(g, () => acts.swap(o.id, g.key), g.key === o.k)))));
    };
    const inkRow = (label, p, on, pick, key) => h('div.nest-ink', { key }, h('b', label), h('div', { role: 'radiogroup', 'aria-label': label }, INK[p].map((c, i) => h('button', { key: i, role: 'radio', 'aria-checked': c === on, 'aria-label': inkName(p, i), style: { '--c': c }, onclick: () => pick(c, i) }))));

    // ---------- 目錄 ----------
    const grid = () => h('div.nest-grid', { key: 'g' + tab }, [...GOODS.values()].filter((g) => g.cat === tab).map((g) => cell(g, () => add(g.key))));
    const roomTab = () => {
      const r = acts.room, tiles = (set, l, on, pick) => h('div.nest-tiles', { role: 'radiogroup' }, l.map(([k, label, hex]) => h('button', { key: k, role: 'radio', 'aria-checked': k === on, onclick: () => pick(k) }, h('img', { src: swatch(set, k, hex), alt: '' }), h('b', label))));
      const palette = (k) => WALLC[k] || ['wall', 0], floors = Object.entries(FLOORS).map(([k, [label, p, i]]) => [k, label, k === r.floor[0] ? r.floor[1] : INK[p][i]]), walls = Object.entries(WALLS).map(([k, [label]]) => [k, label, k === r.wall[0] ? r.wall[1] : INK[palette(k)[0]][palette(k)[1] || (k === 'paint' || k === 'panel' ? 1 : 7)]]);
      return h('div.nest-roomtab', { key: 'room' }, segmented([['floor', '地板'], ['wall', '牆'], ['view', '窗外'], ['size', '大小']], part, (x) => { part = x; v.redraw(); }, { name: 'nest-part', label: '房間' }),
        part === 'floor' && [tiles('floor', floors, r.floor[0], (k) => acts.commit({ floor: [k, INK[FLOORS[k][1]].includes(r.floor[1]) ? r.floor[1] : INK[FLOORS[k][1]][FLOORS[k][2]]] }, '換地板')), inkRow('顏色', FLOORS[r.floor[0]][1], r.floor[1], (c) => acts.commit({ floor: [r.floor[0], c] }, '換地板'), 'fc')],
        part === 'wall' && [tiles('wall', walls, r.wall[0], (k) => acts.wall(k, INK[palette(k)[0]].includes(r.wall[1]) ? r.wall[1] : walls.find((x) => x[0] === k)[2])), inkRow(r.wall[0] === 'glass' ? '矮牆' : '顏色', palette(r.wall[0])[0], r.wall[1], (c) => acts.commit({ wall: [r.wall[0], c] }, '換牆色'), 'wc'), inkRow(r.wall[0] === 'glass' ? '窗框' : '踢腳板', 'wood', r.trim, (c) => acts.commit({ trim: c }, '換踢腳板'), 'tc')],
        part === 'view' && tiles('view', Object.entries(VIEWS).map(([k, label]) => [k, label, '']), r.view, (k) => acts.commit({ view: k }, '換窗外')),
        part === 'size' && h('div.nest-size', { key: 'size' }, h('p.nest-gap', '現在是 ' + (r.w / 10).toFixed(1) + ' × ' + (r.d / 10).toFixed(1) + ' 公尺。改小的時候，靠外面的家具會自己往裡面挪。'), segmented(Object.entries(SIZES).map(([k, [label]]) => [k, label]), Object.keys(SIZES).find((k) => SIZES[k][1] === r.w && SIZES[k][2] === r.d), (k) => acts.resize(SIZES[k][1], SIZES[k][2]), { name: 'nest-size', label: '大小' }), segmented([['', '平的天花板'], ['attic', '斜屋頂']], r.shape || '', (x) => acts.shape(x), { name: 'nest-shape', label: '屋頂' })));
    };

    v.draw(() => {
      const x = s.get(id); if (!x) return empty({ icon: 'sofa', title: '這間房間收掉了', action: { label: '回去', onclick: () => v.close() } }); const o = sel && acts.get(sel), near = here(app, id);
      v.title('佈置', { sub: say || (near.length ? near.map((p) => app.room.nameOf(p)).join('、') + '也在佈置' : x.title) }); v.right(iconBtn('undo', '復原', () => acts.back(), { disabled: !acts.past.length }), iconBtn('redo', '重做', () => acts.back(true), { disabled: !acts.next.length }));
      return h('div.nest-desk', h('div.nest-fig', { key: 'fig' }, frame.el, zoomed), h('div.nest-tray', { key: 'tray' }, o ? inspector(o) : [h('div.nest-cats', { key: 'cats' }, chips([['room', '房間', 'house'], ...CATS], tab, (x2) => { tab = x2; prefs.set('nest:tab', tab); v.redraw(); }, { line: true, label: '分類' }), iconBtn('list', '家具表', () => listSheet(app, acts.room, choose))), h('div.nest-shelf', { key: 'shelf' + tab }, tab === 'room' ? roomTab() : grid())]));
    });
    v.on(s.on(() => {   // 對方動了什麼：說一句、閃一下
      const x = s.get(id); if (x && !x.busy && x.editor && x.editor !== app.me) { const d = delta(prev, x.data), t = said(d); if (t) { tell(app.room.nameOf(x.editor) + t); frame.now(); for (const k of d.ids) frame.plate.flash(k); } } prev = x?.data || {}; if (sel && !drag && !acts.get(sel)) sel = null; show();
    }));
    v.el.addEventListener('keydown', (e) => {
      if (e.target.closest('input,textarea,select') || app.stage.layers.length) return; const k = e.key, arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
      if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); acts.back(e.shiftKey); return; } if (!sel || e.target.closest('[role="radiogroup"],[role="tablist"]')) return;
      if (arrow) { e.preventDefault(); nudge(...arrow); } else if (k === 'r' || k === 'R') acts.turn(sel); else if (k === 'Delete' || k === 'Backspace') { const o = sel; sel = null; acts.remove(o); } else if (k === 'Escape') choose(null);
    });
    v.on(() => clearTimeout(sayT)); v.onShow(show); frame.now();
  });
}

function wordSheet(app, title, text, set) {
  const l = app.stage.sheet({ title: title + '的說明', focus: true, body: () => field('寫一句', area({ id: 'nest-word', value: text, max: 60, rows: 2, placeholder: '例如 從舊家搬來的', oninput: (t) => { text = t; } }), { hint: '點這件家具的時候看得到。' }) });
  l.foot(btn('存好', () => { set(text.trim()); l.close(); }, { kind: 'main' }));
}
/** 選照片：共同相冊裡的，或手機裡的 */
async function photoSheet(app, most, now, set) {
  let on = now.filter(Boolean).slice(0, most), l = null, album = null; const s = new MiniStore(app.room.id, 'album'), urls = new Map(), get = (id) => { if (!urls.has(id)) { urls.set(id, null); blobURL(id).then((u) => { urls.set(id, u); l?.redraw(); }, () => {}); } return urls.get(id); };
  const flip = (id) => { on = on.includes(id) ? on.filter((x) => x !== id) : most === 1 ? [id] : [...on, id].slice(-most); l.redraw(); l.foot(foot()); };
  const foot = () => [btn('從手機挑', app.run(async () => { const got = await pickPhotos({ multi: most > 1, max: most, side: 960, bytes: 300000 }); if (!got?.length) return; const ids = []; for (const p of got) ids.push(await putBlob(app.room.id, p.data, p.name || '')); on = [...on, ...ids].slice(-most); album = [...ids.map((id) => ({ id, own: true })), ...(album || [])]; l.redraw(); l.foot(foot()); }), { icon: 'image-plus' }), btn('放上去', () => { set(on); l.close(); }, { kind: 'main' })];
  l = app.stage.sheet({ title: most > 1 ? '放照片，最多 ' + most + ' 張' : '放照片', full: true, onClose: () => s.close(), body: () => (!album ? waiting() : album.length ? h('div.nest-pics', album.map((p) => h('button', { key: p.id, 'aria-pressed': on.includes(p.id), 'aria-label': '照片', onclick: () => flip(p.id) }, get(p.t || p.id) && h('img', { src: get(p.t || p.id), alt: '' }), on.includes(p.id) && h('i', most > 1 ? String(on.indexOf(p.id) + 1) : icon('check'))))) : h('p.nest-gap', '共同相冊還是空的，可以從手機挑。')) });
  l.foot(foot()); try { await s.open(); } catch { /* 沒網路就只能從手機挑 */ } const mine = on.map((id) => ({ id })); album = [...(album || []), ...mine, ...s.list('photo').filter((x) => x.data.blob && !on.includes(x.data.blob)).sort((a, b) => b.made - a.made).slice(0, 90).map((x) => ({ id: x.data.blob, t: x.data.thumb }))]; l.redraw();
}
