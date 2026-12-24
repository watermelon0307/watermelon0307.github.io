// 牆上能做的事：貼、改、連、複製、換層、鎖住、整理、拿掉。每一件都記得怎麼復原。
import { h, icon, btn, input, area, field, explain, name as who } from '../../social/kit.mjs';
import { pickPhotos, shrink, putBlob, blobURL } from '../../social/media.mjs';
import { uuid, cache } from '../../social/net.mjs';
import { pool, gently } from '../table/pace.mjs';
import { toLink } from '../table/csv.mjs';
import { writer } from '../table/typing.mjs';
import { PAPERS, START, tilt, size, natural } from './pins.mjs';
import { pixels } from './shots.mjs';
import { palette, clean } from './colors.mjs';
import { tidy } from './tidy.mjs';

/** c：{ app, id, wall, back:[復原], drew() 工具列重畫 } */
export function acts(c) {
  const { app, id } = c, s = app.store, stage = app.stage, fail = (e) => stage.fail(e), get = (k) => s.get(k);
  const remember = (text, run) => { c.back.push({ text, run }); if (c.back.length > 40) c.back.shift(); c.drew(); }, top = () => (s.list('pin', { parent: id }).at(-1)?.pos || 0) + 1024;
  /** 貼一張上去。回傳的 promise 有 .id */
  function add(t, x = {}, near = null, quiet = false) {
    const key = uuid(), r = Math.round(tilt(key, t) * 10) / 10, d = { t, w: START[t], ...(t === 'note' && { h: START.note }), ...(r && { r }), ...x.data }, probe = { id: '', title: x.title || '', body: x.body || '', data: d }, z = size(probe), p = x.data?.x != null ? { x: x.data.x, y: x.data.y } : t === 'line' ? {} : c.wall.spot(z.w, z.h, near), op = s.add('pin', { parent: id, title: x.title || '', body: x.body || '', pos: x.pos ?? top(), data: { ...d, ...p } }, key);
    if (!quiet) { remember('貼上去的那一張', () => s.drop(op.id)); c.wall.show([op.id]); } return op;
  }
  const put = async (t, x, near) => { const p = add(t, x, near); await p; return p.id; };
  // 寫好的字送不出去（沒有網路）也不能不見：留在這台裝置，提示上可以再試一次，下次打開同一張還在
  const box = cache('board.typed.' + id), stash = (k, x) => { const m = { ...box.get() }; if (x) m[k] = x; else delete m[k]; if (Object.keys(m).length) box.set(m); else box.drop(); };
  /** 上次沒送到的字，和那時候牆上寫的（這段時間別人改過的話，送的時候兩個都會拿出來看） */
  const held = (k, p) => { const x = box.get()?.[k]; return { mine: x?.f, was: p && x?.o ? { ...p, ...x.o, ver: -1 } : p }; };
  const send = async (k, was, f, again, run) => { stash(k, { f: { ...f }, o: was && { title: was.title, body: was.body } }); try { await run(); stash(k); } catch (e) { stage.toast(explain(e), { action: { label: '再試一次', run: () => again(was && (get(was.id) || was)) } }); } };

  // ---------- 照片 ----------
  async function photos(files, near) {
    const list = files ? await (async () => { const out = []; for (const f of files.slice(0, 20)) out.push({ ...(await shrink(f, { side: 1600 })), name: f.name }); return out; })() : await pickPhotos({ multi: true, max: 20, side: 1600 }); if (!list.length) return;
    const W = list.length > 6 ? 180 : START.photo, ghosts = list.map((p, i) => { const k = uuid(), wide = p.w / p.h > 1.25, w = wide ? Math.round(W * 1.25) : W, d = { t: 'photo', w, iw: p.w, ih: p.h, r: Math.round(tilt(k, 'photo') * 10) / 10 }; return { id: k, kind: 'pin', ghost: true, url: p.data, title: '', body: '', marks: [], pos: 9e15 + i, data: d, src: p }; });
    const shown = []; for (const g of ghosts) { const z = size(g); Object.assign(g.data, c.wall.spot(z.w + 10, z.h + 10, near || c.wall.middle())); shown.push(g); c.wall.ghost([...shown]); }   // 先放在牆上，一張一張傳
    const ids = []; let left = [...shown]; c.wall.fit(shown.map((g) => g.id), { most: c.wall.cam.z }); c.drew(left.length);
    try {
      await pool(shown, 2, async (g) => { const b = await gently(() => putBlob(app.room.id, g.src.data, g.src.name)), a = await tint(g.src.data), { t, ...d } = g.data; const op = s.add('pin', { parent: id, pos: top(), data: { t, ...d, b, ...(a && { a }) } }, g.id); left = left.filter((x) => x !== g); c.wall.ghost(left); c.drew(left.length); await op; ids.push(g.id); });
    } finally { c.wall.ghost([]); c.drew(0); if (ids.length) remember(ids.length + ' 張照片', () => pool(ids, 4, (k) => s.drop(k))); }
    c.wall.pick(ids.length === 1 ? ids : []);
  }
  async function tint(src) { try { const m = new Image(); m.src = src; await m.decode(); const k = document.createElement('canvas'); k.width = k.height = 24; const g = k.getContext('2d'); g.drawImage(m, 0, 0, 24, 24); return palette(g.getImageData(0, 0, 24, 24).data, 3)[0]; } catch { return null; } }
  function look(p) { const list = c.wall.items.filter((x) => x.data.t === 'photo' && !x.ghost), i = Math.max(0, list.findIndex((x) => x.id === p.id)); stage.viewer(list.map((x) => ({ src: () => blobURL(x.data.b), text: x.title, id: x.id })), i, { actions: [{ icon: 'type', label: '寫圖說', run: (m, n, l) => { l.close(); caption(get(m.id)); } }, { icon: 'swatch', label: '挑顏色', run: (m, n, l) => { l.close(); pickColors(get(m.id)); } }] }); }
  async function caption(p) { const k = 'cap' + p.id, { mine: old, was } = held(k, p), t = await stage.ask({ title: '圖說', value: old?.t ?? p.title, placeholder: '寫在照片下面的白邊', max: 60, raw: true }); if (t != null && t !== p.title) send(k, was, { t }, caption, () => change(was, { title: t })); }

  // ---------- 改字：別人同時改了同一張，兩個都給他看 ----------
  const edit = (p, patch, force) => change(p, patch, force).catch(fail);
  async function change(p, patch, force = false) {
    const old = { ...('title' in patch && { title: p.title }), ...('body' in patch && { body: p.body }), ...(patch.data && { data: Object.fromEntries(Object.keys(patch.data).map((k) => [k, p.data[k] ?? null])) }) }, now = get(p.id); if (!now) { app.toast('這一張剛剛被拿掉了。'); return; }
    const moved = !force && ['title', 'body'].some((k) => k in patch && now[k] !== p[k] && now[k] !== patch[k]);
    try { if (moved) throw Object.assign(new Error(), { code: 'CONFLICT', item: now }); await s.save(p.id, patch, { force }); remember('改的內容', () => s.save(p.id, old, { force: true })); } catch (e) {
      if (e.code !== 'CONFLICT' || !e.item) throw e; const k = 'body' in patch && e.item.body !== p.body ? 'body' : 'title';
      const l = stage.sheet({ title: '這一張剛被改過', body: h('div.brd-clash', h('div', h('small', who(writer(app, e.item, p.ver)), ' 寫的'), h('p', { 'data-no-hans': '' }, e.item[k] || '空白')), h('div', h('small', '你寫的'), h('p', { 'data-no-hans': '' }, patch[k] || '空白'))), foot: [btn('留對方的', () => l.close()), btn('用我的', () => { l.close(); edit(e.item, patch, true); }, { kind: 'main' })] });
    }
  }
  /** 便利貼：在那張紙上寫 */
  function note(p, near) {
    const k = 'note' + (p?.id || ''), { mine: old, was } = held(k, p), f = { body: p?.body || '', c: p?.data.c ?? c.last ?? 1, ...old }; let pad = null;
    const l = stage.sheet({ title: p ? '便利貼' : '貼一張便利貼', focus: 'textarea', body: () => [h('div.brd-write', { style: { '--pc': PAPERS[f.c][1] } }, h('textarea', { value: f.body, rows: 5, maxlength: 2000, placeholder: '寫一件事就好', 'aria-label': '便利貼的內容', 'data-no-hans': '', ref: (el) => { pad = el; }, oninput: (e) => { f.body = e.currentTarget.value; } })), h('div.brd-papers', { role: 'radiogroup', 'aria-label': '紙的顏色' }, PAPERS.map(([n, v], i) => h('button', { key: i, role: 'radio', 'aria-checked': f.c === i, 'aria-label': n, onclick: () => { f.c = i; l.redraw(); } }, h('i', { style: { '--pc': v } }))))],
      foot: btn(p ? '儲存' : '貼上去', app.run(async () => { const t = f.body.trim(); if (!t) { pad.focus(); app.toast('先寫幾個字。'); return; } l.close(); c.last = f.c; await send(k, was, f, (x) => note(x, near), () => (p ? change(was, { ...(t !== was.body && { body: t }), ...(f.c !== p.data.c && { data: { c: f.c } }) }) : put('note', { body: t, data: { c: f.c } }, near))); }), { kind: 'main', block: true }) });
  }
  function text(p, near) {
    const at = 'text' + (p?.id || ''), { mine: old, was } = held(at, p), f = { body: p?.body || '', s: p?.data.s || 40, ...old }; const SIZE = [[24, '小'], [40, '中'], [72, '大'], [120, '很大']], kind = SIZE.reduce((a, [v]) => (Math.abs(v - f.s) < Math.abs(a - f.s) ? v : a), 24); let k = kind;
    const l = stage.sheet({ title: p ? '文字' : '寫在牆上', focus: 'textarea', body: () => [area({ value: f.body, rows: 2, tall: 260, max: 300, placeholder: '標題、分區的名字', label: '文字', oninput: (t) => { f.body = t; } }), h('div.brd-sizes', { role: 'radiogroup', 'aria-label': '字的大小' }, SIZE.map(([v, n], i) => h('button', { key: v, role: 'radio', 'aria-checked': k === v, onclick: () => { k = v; f.s = v; l.redraw(); } }, h('b', { style: { fontSize: [17, 24, 34, 46][i] + 'px' }, 'aria-hidden': 'true' }, '字'), h('small', n))))],
      foot: btn(p ? '儲存' : '貼上去', app.run(async () => { const t = f.body.trim(); if (!t) { app.toast('先寫幾個字。'); return; } l.close(); const w = natural(t, f.s, Math.max(420, f.s * 9)); await send(at, was, f, (x) => text(x, near), () => (p ? change(was, { ...(t !== was.body && { body: t }), data: { w: f.s === p.data.s && t === p.body ? p.data.w : w, s: f.s } }) : put('text', { body: t, data: { w, s: f.s } }, near))); }), { kind: 'main', block: true }) });
  }
  function link(p, near, seed = {}) {
    const k = 'link' + (p?.id || ''), { mine: old, was } = held(k, p), f = { title: p?.title || '', body: p?.body || '', u: p?.data.u || '', ...(!seed.u && old), ...seed }; let bad = '';
    const l = stage.sheet({ title: '連結', focus: !p, body: () => [field('網址', input({ type: 'url', mode: 'url', raw: true, value: f.u, max: 1000, placeholder: 'https://', label: '網址', oninput: (t) => { f.u = t; } }), { error: bad }), field('標題', input({ raw: true, value: f.title, max: 100, placeholder: '這一頁在講什麼', label: '標題', oninput: (t) => { f.title = t; } }), { hint: '不會自己去抓網頁，寫一句讓大家知道是什麼。' }), field('想說的', area({ value: f.body, rows: 2, max: 300, label: '想說的', placeholder: '選填', oninput: (t) => { f.body = t; } }))],
      foot: btn(p ? '儲存' : '貼上去', app.run(async () => { const u = toLink(f.u); if (!u) { bad = '網址要像 https://example.com 這樣。'; l.redraw.now(); return; } l.close(); const x = { title: f.title.trim(), body: f.body.trim() }; await send(k, was, f, (y) => link(y, near), () => (p ? change(was, { ...(x.title !== was.title && { title: x.title }), ...(x.body !== was.body && { body: x.body }), ...(u !== p.data.u && { data: { u } }) }) : put('link', { ...x, data: { u } }, near))); }), { kind: 'main', block: true }) });
  }
  function color(p, near) {
    const f = { c: p?.data.c || '#7D93AB', title: p?.title || '' }; let bad = '', raw = f.c; const shots = c.wall.items.filter((x) => x.data.t === 'photo' && !x.ghost);   // lint-ok 內容美術：新色票的起點
    const l = stage.sheet({ title: '色票', body: () => [h('div.brd-chip', h('label', h('span.sw', { style: { background: f.c } }), h('b', { 'data-no-hans': '' }, f.title || '換顏色'), h('small', f.c), h('input', { type: 'color', value: f.c.toLowerCase(), 'aria-label': '選顏色', oninput: (e) => { raw = f.c = e.currentTarget.value.toUpperCase(); bad = ''; l.redraw(); } })), h('div', field('色碼', input({ value: raw, max: 7, raw: true, caps: 'characters', label: '色碼', oninput: (t) => { raw = t; const v = clean(t); if (v) { f.c = v; bad = ''; l.redraw(); } } }), { error: bad }), field('名字', input({ value: f.title, max: 24, raw: true, placeholder: '選填', label: '名字', oninput: (t) => { f.title = t; l.redraw(); } })))), !p && shots.length ? btn('從牆上的照片挑', () => { l.close(); pickColors(shots.find((x) => c.wall.sel.has(x.id)) || shots.at(-1)); }, { icon: 'image', kind: 'ghost', block: true }) : null],
      foot: btn(p ? '儲存' : '貼上去', app.run(async () => { if (!clean(raw)) { bad = '色碼要像 #7D93AB 這樣。'; l.redraw.now(); return; } l.close(); if (p) await edit(p, { ...(f.title.trim() !== p.title && { title: f.title.trim() }), ...(f.c !== p.data.c && { data: { c: f.c } }) }); else await put('color', { title: f.title.trim(), data: { c: f.c } }, near); }), { kind: 'main', block: true }) });
  }
  /** 從一張照片挑顏色：先給幾個，也可以自己在照片上點 */
  async function pickColors(p) {
    let px; try { px = await pixels(p.data.b); } catch (e) { fail(e); return; } const all = palette(px.g.getImageData(0, 0, px.w, px.h).data, 7), on = new Set(all.slice(0, 5)); let mine = [], spot = null;
    const l = stage.sheet({ title: '從照片挑顏色', body: () => [h('div.brd-eye', { style: { aspectRatio: px.w + '/' + px.h }, onpointerdown: aim, onpointermove: (e) => { if (e.buttons || e.pressure) aim(e); }, onpointerup: take }, px.c, h('i.drop', { hidden: !spot, style: spot ? { left: spot.x * 100 + '%', top: spot.y * 100 + '%', background: spot.c } : null })), h('p.brd-hint', '在照片上點一下，就多一個那裡的顏色。'), h('div.brd-row', { role: 'group', 'aria-label': '挑到的顏色' }, [...all, ...mine].map((v) => h('button', { key: v, 'aria-pressed': on.has(v), 'aria-label': v, style: { background: v }, onclick: () => { if (!on.delete(v)) on.add(v); l.redraw(); feet(); } }, on.has(v) && icon('check', 18))))] });
    const read = (e) => { const r = px.c.getBoundingClientRect(), x = Math.max(0, Math.min(.999, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(.999, (e.clientY - r.top) / r.height)), d = px.g.getImageData(Math.floor(x * px.w), Math.floor(y * px.h), 1, 1).data; return { x, y, c: '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase() }; };
    function aim(e) { e.preventDefault(); spot = read(e); l.redraw(); } function take() { if (!spot) return; if (!all.includes(spot.c) && !mine.includes(spot.c)) mine = [...mine, spot.c].slice(-7); on.add(spot.c); spot = null; l.redraw(); feet(); }
    const feet = () => l.foot(btn(on.size ? '貼 ' + on.size + ' 張色票' : '挑一個顏色', app.run(async () => { l.close(); const g = c.wall.geo(p), list = [...all, ...mine].filter((v) => on.has(v)), w = 72, ids = []; const y = g.y + g.h / 2 + w * .65 + 26, x0 = g.x - (list.length - 1) * (w + 10) / 2; for (const [i, v] of list.entries()) { const op = add('color', { data: { c: v, w, x: Math.round(x0 + i * (w + 10)), y: Math.round(y) } }, null, true); ids.push(op.id); op.catch(fail); } remember(ids.length + ' 張色票', () => pool(ids, 4, (k) => s.drop(k))); c.wall.show(ids); }), { kind: 'main', block: true, disabled: !on.size })); feet();
  }

  // ---------- 線 ----------
  function connect(from) { c.wall.aim(from.id); c.aiming = from.id; c.drew(); }
  function aimed(from, p) { c.aiming = null; if (!p) { c.drew(); return; } const twin = c.wall.items.find((x) => x.data.t === 'line' && ((x.data.a === from && x.data.b === p.id) || (x.data.a === p.id && x.data.b === from))); if (twin) { c.wall.pick([twin.id]); app.toast('這兩張已經連在一起了'); return; } add('line', { data: { a: from, b: p.id, s: c.lineKind || 'thread', c: c.lineTone || 0, w: null } }).catch(fail); }
  const restyle = (p, d) => { if (d.s) c.lineKind = d.s; if (d.c != null) c.lineTone = d.c; edit(p, { data: d }); };

  // ---------- 一張或好幾張 ----------
  const chosen = () => [...c.wall.sel].map(get).filter(Boolean);
  async function drop(list = chosen()) {
    const ids = new Set(list.map((p) => p.id)), ties = c.wall.items.filter((p) => p.data.t === 'line' && !ids.has(p.id) && (ids.has(p.data.a) || ids.has(p.data.b))), all = [...list, ...ties]; if (!all.length) return; c.wall.pick([]);   // 線的一頭不在了，線也一起拿掉；復原時一起回來
    const back = () => pool(all, 4, (p) => gently(() => s.restore(p.id))); try { await pool(all, 5, (p) => gently(() => s.drop(p.id))); remember('拿掉的', back); app.toast(list.length > 1 ? '拿掉 ' + list.length + ' 張' : '拿掉了', { action: { label: '復原', run: () => undo() } }); } catch (e) { fail(e); }
  }
  async function copy(list = chosen()) { const map = new Map(), src = list.filter((p) => p.data.t !== 'line'); let pos = top(); const ops = src.map((p) => { const op = s.add('pin', { parent: id, title: p.title, body: p.body, pos: pos += 1024, data: { ...p.data, k: undefined, x: p.data.x + 28, y: p.data.y + 28 } }); map.set(p.id, op.id); return op; }); for (const l of c.wall.items) if (l.data.t === 'line' && map.has(l.data.a) && map.has(l.data.b)) { const op = s.add('pin', { parent: id, title: l.title, pos: pos += 1024, data: { ...l.data, a: map.get(l.data.a), b: map.get(l.data.b) } }); map.set(l.id, op.id); ops.push(op); } remember('複製的', () => pool([...map.values()], 4, (k) => s.drop(k))); c.wall.show(src.map((p) => map.get(p.id))); try { await Promise.all(ops); } catch (e) { fail(e); } }
  function layer(dir, list = chosen()) { const all = s.list('pin', { parent: id }), ids = new Set(list.map((p) => p.id)), rest = all.filter((p) => !ids.has(p.id)), was = list.map((p) => [p.id, p.pos]); if (!rest.length) return; const base = dir > 0 ? rest.at(-1).pos : rest[0].pos - (list.length + 1) * 1024; list.forEach((p, i) => s.save(p.id, { pos: base + (i + 1) * 1024 }, { force: true }).catch(fail)); remember('疊的順序', () => Promise.all(was.map(([k, v]) => s.save(k, { pos: v }, { force: true })))); }
  function lock(on, list = chosen()) { list.forEach((p) => s.save(p.id, { data: { k: on ? 1 : null } }, { force: true }).catch(fail)); app.toast(on ? '鎖住了，不會不小心拖走' : '可以動了'); }
  const mine = (p) => (p.marks || []).some((m) => m.k === 'like' && m.p === app.me), like = (list = chosen()) => { const on = !list.every(mine); list.forEach((p) => { if (mine(p) !== on) s.mark(p.id, 'like', on ? true : null).catch(fail); }); };
  /** 位置變了：存起來，記得原來在哪。rise：放在別張上面，就疊到最上面（跟真的貼上去一樣） */
  async function moved(list, nudge = false, rise = false) {
    const old = rise && new Map(list.map(([k]) => [k, get(k)?.pos])); let pos = rise && top(); if (rise) for (const x of [...list].sort((a, b) => old.get(a[0]) - old.get(b[0]))) { x[3] = pos; pos += 1024; }
    const last = c.back.at(-1), keys = list.map(([k]) => k).join(); if (nudge && last?.keys === keys && Date.now() - last.t < 1200) last.t = Date.now(); else { remember('移動', () => { c.wall.slideTo(new Map(list.map(([k, g]) => [k, g]))); return pool(list, 5, ([k, g]) => gently(() => s.save(k, { data: g, ...(old && { pos: old.get(k) }) }, { force: true }))); }); Object.assign(c.back.at(-1), { keys, t: Date.now() }); }
    if (nudge) { clearTimeout(c.nudge); c.nudged = list; c.nudge = setTimeout(() => write(c.nudged), 300); return; } await write(list);
  }
  async function write(list) { try { await pool(list, 5, ([k, , g, pos]) => gently(() => s.save(k, { data: g, ...(pos != null && { pos }) }, { force: true }))); } catch (e) { list.forEach(([k]) => c.wall.own.delete(k)); c.wall.draw(); fail(e); } }
  async function arrange(how) {
    const some = chosen().filter((p) => p.data.t !== 'line'), list = (some.length > 1 ? some : c.wall.items.filter((p) => !p.ghost)).filter((p) => p.data.t !== 'line' && !p.data.k).map((p) => c.wall.geo(p)); if (list.length < 2) { app.toast('要兩張以上才需要排。'); return; }
    const to = tidy(list, how), jobs = list.map((g) => [g.id, { x: g.x, y: g.y, r: g.r || 0, w: g.w, ...(g.t === 'note' && { h: g.h }), ...(g.t === 'text' && { s: g.s || 32 }) }, to.get(g.id)]); c.wall.slideTo(to); c.wall.fit(list.map((g) => g.id)); await moved(jobs); if (list.length > 200) app.toast('排好了，' + list.length + ' 張都存好了');
  }
  async function undo() { const x = c.back.pop(); c.drew(); if (!x) return; try { await x.run(); } catch (e) { fail(e); } }
  /** 貼上來、拖進來的：圖就是照片，網址就是連結，其他當便利貼 */
  function dropped(x, near) { if (Array.isArray(x)) photos(x, near).catch(fail); else if (toLink(x) && !/\s/.test(x)) link(null, near, { u: x }); else { const f = { body: x.slice(0, 2000), c: c.last ?? 1 }; send('note', null, f, () => note(null, near), () => put('note', { body: f.body, data: { c: f.c } }, near)); } }
  const open = (p) => (p.data.t === 'photo' ? look(p) : c.locked() ? null : { note, link, text, color }[p.data.t]?.(p));
  return { add, put, photos, look, caption, edit, note, text, link, color, pickColors, connect, aimed, restyle, chosen, drop, copy, layer, lock, like, mine, moved, arrange, undo, dropped, open, remember };
}
