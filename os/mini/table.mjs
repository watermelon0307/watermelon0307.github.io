// 共享資料庫：自己定欄位的表格。一張表格（sheet）底下一列一列（row）；欄位與檢視存在表格的 data，寫法見 table-model.mjs。
//   table-model 計算 · table-grid 試算表 · table-cell 一格怎麼顯示與修改 · table-setup 範本、欄位、檢視、匯入匯出 · lanes 分欄
// 每個人自己的排序篩選先只留在這台裝置（cache mini.table.<表格>），按「存成檢視」大家才有。
import { h, icon, iconBtn, btn, chips, empty, finder, avatar, progress, css, time, pic } from '../social/kit.mjs';
import { cache } from '../social/net.mjs';
import { blobURL } from '../social/media.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { here } from './here.mjs';
import * as M from './table-model.mjs';
import { Grid } from './table-grid.mjs';
import { Dock, show, thumb } from './table-cell.mjs';
import { TEMPLATES, sampleOf, columnPanel, viewPanel, leadPanel, importPage, exportSheet, editCol } from './table-setup.mjs';
import { Lanes } from './lanes.mjs';

const BASE = { k: 'grid', sort: [], where: [], by: null, g: null, hide: {}, pic: null }, KEYS = Object.keys(BASE);
const contextOf = (app, sheet) => M.context(sheet, { me: app.me, now: app.store.now(), people: (id) => (id === app.me ? '我' : app.room.nameOf(id)), person: (id) => app.room.person(id) });

// ---------- 縮圖：從裡面真的有的東西長出來 ----------
function lead(head, { big } = {}) {
  if (!head) return null;
  if (head.bars) return h('div.tb-bars', { class: big && 'big' }, h('div.bar', { 'aria-hidden': 'true' }, head.bars.filter((b) => b.k).map((b) => h('i', { key: b.n, class: b.t, style: { flexGrow: b.k } }))), h('p', head.bars.slice(0, big ? 8 : 3).map((b) => h('span', { key: b.n, class: b.t }, h('i'), h('span.so-clip', b.n), h('b', String(b.k))))));
  if (head.title != null) return h('div.tb-next', h('b.so-clip2', { 'data-no-hans': '' }, head.title), h('small', head.note));
  return h('div.tb-fig', { class: head.done && 'done' }, h('p', h('b', head.big), head.unit && h('span', head.unit)), head.part != null && progress(Math.min(1, head.part), 1, { tone: head.over ? 'over' : '', label: '進度' }), head.note && h('small', h('span', head.note), head.rest && h('span', { class: head.over && 'over' }, head.rest)));
}
function paper(app, sheet, rows, { sample = false, hero = false } = {}) {
  const ctx = contextOf(app, sheet), head = M.headline(sheet, rows, ctx), full = (c) => rows.slice(0, 6).filter((r) => !M.isEmpty(c.t === 'calc' ? M.calc(r, c, ctx) : M.raw(r, c))).length, pics = ctx.cols.filter((c) => c.t === 'pic').flatMap((c) => rows.flatMap((r) => M.raw(r, c) || [])).slice(0, hero ? 5 : 3), side = ctx.cols.filter((c, i) => i && c.id !== sheet.data.lead?.c && ['num', 'calc', 'date', 'pick', 'stars'].includes(c.t)).sort((a, b) => full(b) - full(a) || ['num', 'calc'].includes(b.t) - ['num', 'calc'].includes(a.t))[0], n = hero ? 4 : pics.length ? 2 : 3;
  const first = head?.big != null && ctx.cols.some((c) => c.t === 'check') ? [...rows].sort((a, b) => ctx.cols.filter((c) => c.t === 'check').slice(0, 1).reduce((x, c) => x || !!M.raw(a, c) - !!M.raw(b, c), 0)) : rows;
  return [
    pics.length ? h('div.tb-collage', { class: 'n' + pics.length }, pics.map((id) => thumb(id))) : lead(head),
    h('div.tb-lines', { class: sample && 'sample' }, first.slice(0, n).map((r, i) => h('p', { key: r.id || i }, h('span.so-clip', { 'data-no-hans': '' }, r.title || (sample ? '' : '還沒取名字')), side && !M.isEmpty(side.t === 'calc' ? M.calc(r, side, ctx) : M.raw(r, side)) ? h('span.v', show(r, side, ctx, { bare: true, mini: true })) : null)), !rows.length && [1, 2, 3].map((i) => h('p', { key: 'n' + i }))) ];
}

// ---------- 首頁 ----------
function home(app) {
  const s = app.store;
  app.page((v) => {
    v.title('共享資料庫', { sub: app.room.title });
    v.right(app.more(() => [!locked(app) && { icon: 'upload', label: '匯入表格', run: () => importPage(app, { done: (id) => sheetPage(app, id) }) }]));
    const make = app.run(() => start());
    const start = () => { const l = app.stage.sheet({ title: '新增表格', full: true, body: () => [gallery((t) => { l.close(); create(app, t); }), h('div.so-list', { style: { marginTop: '20px' } }, h('button.so-row', { onclick: () => { l.close(); importPage(app, { done: (id) => sheetPage(app, id) }); } }, h('span.so-tile.t6', icon('upload')), h('span.so-row-x', h('b', '匯入表格'), h('small', 'CSV 或直接貼上')), icon('chevron-right', 'chev')))] }); };
    const gallery = (go) => h('div.tb-papers', TEMPLATES.map((t) => h('button.tb-paper.tpl', { key: t.key, onclick: () => go(t), 'aria-label': t.name + '，' + t.line }, h('div.in', { 'aria-hidden': 'true' }, paper(app, { data: t.data }, sampleOf(t), { sample: true })), h('span.cap', h('b', t.name), h('small', t.line)))));
    v.draw(() => {
      const all = s.list('sheet').map((x) => { const rows = s.list('row', { parent: x.id }); return { x, rows, at: Math.max(x.changed, ...rows.map((r) => r.changed)) }; }).sort((a, b) => !!b.x.data.pin - !!a.x.data.pin || b.at - a.at), lock = locked(app);
      v.foot(all.length && !lock ? btn('新增表格', make, { kind: 'main' }) : null);
      if (!all.length) return [lockBar(app), h('div.tb-hello', { key: 'hello' }, h('h2', '要一起記什麼？')), !lock && h('div', { style: { padding: '0 var(--pad)' } }, gallery((t) => create(app, t)), h('button.tb-import', { onclick: () => importPage(app, { done: (id) => sheetPage(app, id) }) }, icon('upload', 18), '匯入表格'))];
      const foot = (o) => { const who = o.rows.reduce((a, r) => (r.changed > a.changed ? r : a), o.x); return h('span.cap', h('b', { 'data-no-hans': '' }, h('span.so-clip2', o.x.title)), h('small', (who.editor === app.me ? '我' : app.room.nameOf(who.editor || who.author)) + ' ' + time.ago(o.at))); };
      const [a, ...rest] = all;
      return [lockBar(app), h('div', { key: 'all', style: { padding: '0 var(--pad)' } }, h('button.tb-paper.hero', { key: a.x.id, onclick: () => sheetPage(app, a.x.id) }, foot(a), h('div.in', paper(app, a.x, a.rows, { hero: true }))), rest.length ? h('div.tb-papers', rest.map((o) => h('button.tb-paper', { key: o.x.id, onclick: () => sheetPage(app, o.x.id) }, h('div.in', paper(app, o.x, o.rows)), foot(o)))) : null)];
    });
  });
}
async function create(app, t) {
  const s = app.store, title = t.key === 'plain' ? '' : t.name, name = await app.stage.ask({ title: '表格名稱', value: title, placeholder: '輸入名稱', max: 60, allowEmpty: false, ok: '建立' }); if (!name) return;
  const p = s.add('sheet', { title: name, pos: s.before(s.list('sheet')), data: { ...structuredClone(t.data), hint: t.hint, ...(t.key === 'cast' ? { open: 'cards' } : t.key === 'books' ? { open: 'lane' } : t.key === 'shift' ? { open: 'day' } : {}) } });
  sheetPage(app, p.id);
  try { const x = await p; app.toast('表格建好了', { action: { label: '發到聊天', run: () => app.share(x).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); }
}

// ---------- 一張表格 ----------
function sheetPage(app, sheetId, { row: openRow } = {}) {
  const s = app.store, mem = cache('mini.table.' + sheetId); let my = mem.get() || {};
  app.page((v) => {
    v.el.classList.add('tb-view'); const fail = oops(app, () => v.redraw());
    let q = '', finding = false, picking = false, picked = new Set(), flash = '', shut = new Set(), frozen = null, limit = 60, stay = new Map(), adding = null, lastRows = [];
    const sheet = () => s.get(sheetId), live = here(app, sheetId); v.on(live.stop); v.onShow(() => v.redraw());
    const keep = () => mem.set(my), saved = () => M.views(sheet() || { data: {} }).find((x) => x.id === my.v) || null;
    if (my.v === undefined && sheet()?.data.open) my.v = sheet().data.open;
    const look = () => { const b = saved(), o = { ...BASE }; for (const k of KEYS) if (b && b[k] != null) o[k] = b[k]; return { ...o, ...my.mod }; };
    const changed = () => { const b = { ...BASE }, x = saved(); for (const k of KEYS) if (x && x[k] != null) b[k] = x[k]; return !!my.mod && KEYS.some((k) => k in my.mod && JSON.stringify(my.mod[k] || null) !== JSON.stringify(b[k] || null)); };
    const set = (p) => { my.mod = { ...my.mod, ...p }; keep(); frozen = null; v.redraw(); }, reset = () => { delete my.mod; keep(); frozen = null; v.redraw(); };
    const go = (id) => { dock.close(); my = { v: id }; keep(); frozen = null; limit = 60; v.body.scrollTo(0, 0); v.redraw(); };

    // ---- 寫 ----
    const save = (r, patch, force = false) => {
      stay.set(r.id, Date.now() + 1500); setTimeout(() => { if (v.alive) v.redraw(); }, 1600);   // 剛改的那一列先別馬上從篩選裡消失
      s.save(r.id, patch, { force }).catch((e) => { if (e.code === 'CONFLICT') app.toast(app.room.nameOf(e.item?.editor) + '剛剛也改了這一格，先留下他的。', { action: { label: '用我的', run: () => save(r, patch, true) } }); else fail(e); });
    };
    const option = (c, id, o) => editCol(app, sheetId, c.id, (x) => { x.opts = { ...x.opts, [id]: o }; }).catch(fail);
    const fill = () => { const data = {}, C = contextOf(app, sheet()); for (const [id, op, val] of look().where) { const c = C.map.get(id); if (!c) continue; if (op === 'in' && val?.length === 1) data[id] = c.t === 'pick' ? val[0] : val; else if (op === 'any' && c.t === 'check') data[id] = true; else if (op === 'me') data[id] = [app.me]; else if (op === 'today') data[id] = M.dayStr(new Date(s.now())); } return data; };
    const addRow = async (title, data = {}) => { const all = s.list('row', { parent: sheetId }); if (all.length >= 5000) { app.toast('這裡最多放 5000 列，先整理一下。'); return null; } const p = s.add('row', { title, parent: sheetId, pos: s.after(all), data: { ...fill(), ...data } }); flash = p.id; frozen?.set(p.id, frozen.size); stay.set(p.id, Date.now() + 2500); v.redraw.now(); requestAnimationFrame(() => grid.reveal(p.id, M.TITLE)); setTimeout(() => { if (flash === p.id) { flash = ''; if (v.alive) v.redraw(); } }, 2600); p.catch(fail); return p.id; };
    const drop = async (ids) => { const one = ids.length === 1; dock.close(); try { if (one) await s.drop(ids[0]); else await s.many(ids.map((id) => ({ id, drop: true }))); app.toast(one ? '刪掉了' : '刪掉 ' + ids.length + ' 列', { action: { label: '復原', run: async () => { try { for (const id of ids) await s.restore(id); } catch (e) { fail(e); } } } }); } catch (e) { fail(e); } };

    // ---- 三種樣子 ----
    const pickCell = (rid, cid) => {
      const r = s.get(rid), c = contextOf(app, sheet()).map.get(cid); if (!r || !c) return;
      if (picking) { if (picked.has(rid)) picked.delete(rid); else picked.add(rid); picked = new Set(picked); v.redraw(); return; }
      if (locked(app)) { rowPage(app, sheetId, rid); return; }
      if (c.t === 'check') { dock.close(); save(r, M.patchOf(c, !M.raw(r, c)), true); return; }
      frozen ||= new Map(lastRows.map((x, i) => [x.id, i])); dock.open(rid, cid); v.redraw.now(); requestAnimationFrame(() => grid.reveal(rid, cid));
    };
    const head = (cid) => { if (!locked(app)) { dock.close(); columnPanel(app, sheetId, cid, { look, onlook: set, fail }); } else set({ sort: look().sort[0]?.[0] === cid && look().sort[0][1] > 0 ? [[cid, -1]] : [[cid, 1]] }); };
    const rowMenu = (rid) => [{ icon: 'maximize', label: '打開', run: () => rowPage(app, sheetId, rid) }, !locked(app) && { icon: 'copy', label: '複製這列', run: () => { const r = s.get(rid); s.add('row', { title: r.title, body: r.body, data: r.data, parent: sheetId, pos: r.pos + 1 }).catch(fail); } }, !locked(app) && { icon: 'trash', label: '刪除這列', bad: true, run: () => drop([rid]) }];
    const grid = new Grid(v.body, { onpick: pickCell, onhead: head, onadd: () => { dock.close(); columnPanel(app, sheetId, null, { look, onlook: set, fail }); }, ongroup: (k) => { if (shut.has(k)) shut.delete(k); else shut.add(k); v.redraw(); }, onmenu: (rid, e) => app.stage.menu(e.target.closest('.tb-c') || e.target, rowMenu(rid)),
      held: () => { const m = new Map(); for (const p of live.people()) { const [r, c] = String(p.v.c || '').split(':'); if (c) m.set(r, { ...m.get(r), [c]: app.room.nameOf(p.id) }); } return m; } }); v.on(() => grid.stop());
    const lanes = new Lanes(v, { locked: () => locked(app), card: (r) => laneCard(r), onopen: (id) => rowPage(app, sheetId, id), onadd: (k) => { const g = laneList().find((x) => x.id === k); adding = { col: look().by, v: g?.v, name: g?.name }; feet(); v.f?.querySelector('input')?.focus(); },
      onmenu: (id) => [...laneList().map((g) => ({ icon: 'arrow-right', label: '移到「' + g.name + '」', on: g.items.some((x) => x.id === id), run: () => moveTo(id, g) })), '-', ...rowMenu(id)], onmove: (id, k, a, b) => moveTo(id, laneList().find((g) => g.id === k), a, b) }); v.on(() => lanes.stop());
    const moveTo = (id, g, a, b) => { const r = s.get(id), c = contextOf(app, sheet()).map.get(look().by); if (!r || !g || !c) return; s.save(id, { ...M.patchOf(c, g.v), ...(look().sort.length || a === undefined ? {} : { pos: s.between(a, b) }) }, { force: true }).catch(fail); };
    let groups = []; const laneList = () => groups;
    const laneCard = (r) => { const C = contextOf(app, sheet()), x = look(), rest = C.cols.filter((c, i) => i && c.id !== x.by && !x.hide?.[c.id] && c.t !== 'pic'), p = C.cols.filter((c) => c.t === 'pic').map((c) => M.raw(r, c)?.[0]).find(Boolean); return h('div.tb-lcard', p && thumb(p), h('b', { 'data-no-hans': '' }, h('span.so-clip2', r.title || '還沒取名字')), h('p', rest.slice(0, 5).map((c) => { const k = c.t === 'check' ? (M.raw(r, c) ? h('span', icon('check', 13), c.n) : null) : show(r, c, C); return k && h('span.f', { key: c.id }, ['num', 'calc'].includes(c.t) && h('small', c.n), k); }))); };
    const cardOf = (r, C, x) => { const p = x.pic && M.raw(r, C.map.get(x.pic) || {})?.[0], rest = C.cols.filter((c, i) => i && !x.hide?.[c.id] && c.t !== 'pic' && !M.isEmpty(c.t === 'calc' ? M.calc(r, c, C) : M.raw(r, c))).slice(0, 3), t = r.title || '還沒取名字';
      return h('button.tb-card', { key: r.id, onclick: () => rowPage(app, sheetId, r.id), class: [x.pic && 'withpic', r.id === flash && 'flash'] }, x.pic && h('span.cover', { class: 't' + ([...r.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 7), 'aria-hidden': 'true' }, p ? pic(() => blobURL(p), { key: p }) : h('i', { 'data-no-hans': '' }, [...t].slice(0, 16).join(''))), (p || !x.pic) && h('b', { 'data-no-hans': '' }, h('span.so-clip2', t)), rest.map((c) => h('span.f', { key: c.id }, c.t === 'check' ? h('span', icon('check', 13), c.n) : ['num', 'calc'].includes(c.t) ? [h('small', c.n), show(r, c, C)] : show(r, c, C)))); };

    // ---- 底下 ----
    const dock = new Dock(app, v, { sheet, live, row: (id) => s.get(id), ctx: () => contextOf(app, sheet()), order: () => lastRows.map((r) => r.id), hidden: (id) => !!look().hide?.[id], save, option, onrow: (id) => rowPage(app, sheetId, id), oncol: (id) => { dock.close(); columnPanel(app, sheetId, id, { look, onlook: set, fail }); }, onmove: (r, c) => { v.redraw.now(); requestAnimationFrame(() => grid.reveal(r, c)); }, onclose: () => { v.el.classList.remove('editing'); frozen = null; feet(); v.redraw(); } });
    const quick = h('input', { 'aria-label': '加一筆', maxlength: 400, enterkeyhint: 'done', autocomplete: 'off', 'data-no-hans': '', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); push(); } else if (e.key === 'Escape' && adding) { adding = null; feet(); } },
      onpaste: (e) => { const t = e.clipboardData?.getData('text') || ''; if (/\n|\t/.test(t.trim())) { e.preventDefault(); importPage(app, { sheetId, text: t }); } } });
    const push = () => { const t = quick.value.replace(/\s+/g, ' ').trim().slice(0, 120); if (!t) { quick.focus(); return; } quick.value = ''; const c = adding && contextOf(app, sheet()).map.get(adding.col); addRow(t, c && adding.v != null ? M.patchOf(c, adding.v).data : {}); quick.focus(); };
    const feet = () => {
      if (dock.at) return; const x = sheet(); if (!x || locked(app)) { v.foot(); return; }
      if (picking) { v.foot(btn('取消', () => { picking = false; picked = new Set(); feet(); v.redraw(); }, { class: 'fit' }), btn(picked.size ? '刪除 ' + picked.size + ' 列' : '選取要刪的列', async () => { const ids = [...picked]; picking = false; picked = new Set(); await drop(ids); feet(); v.redraw(); }, { kind: 'bad', disabled: !picked.size })); return; }
      if (look().k === 'lanes' && adding === null && !x) return;
      quick.placeholder = adding ? '加進「' + adding.name + '」' : s.list('row', { parent: sheetId }).length ? '加一筆' : x.data.hint || '加一筆'; v.foot(h('div.mi-quick', { key: 'quick' }, quick, iconBtn('plus', '加進表格', push)));
    };
    v.right(iconBtn('sliders', '怎麼看', () => { dock.close(); viewPanel(app, { ctx: () => contextOf(app, sheet()), look, set, reset, changed, view: saved, locked: locked(app), saveAs, saveBack }); }), app.more(() => [{ icon: 'search', label: '搜尋', run: () => { finding = true; v.redraw.now(); v.inner.querySelector('.so-find input')?.focus(); } }, { icon: 'download', label: '匯出', run: () => { const C = contextOf(app, sheet()), x = look(); exportSheet(app, sheet(), { cols: C.cols.filter((c) => !x.hide?.[c.id]), rows: lastRows, all: s.list('row', { parent: sheetId }), allCols: C.cols, ctx: C }).catch(fail); } },
      ...(locked(app) ? [] : [{ icon: 'upload', label: '匯入到這張', run: () => importPage(app, { sheetId }) }, { icon: 'list-checks', label: '選取多列', run: () => { dock.close(); picking = true; feet(); v.redraw(); } }, { icon: 'pencil', label: '表格設定', run: () => leadPanel(app, sheet(), fail) }, { icon: 'trash', label: '刪除表格', bad: true, run: remove }])], { share: sheet }));
    const remove = async () => { const x = sheet(), n = s.list('row', { parent: sheetId }).length; if (!await app.stage.confirm({ title: '刪掉「' + x.title + '」？', text: n ? '裡面的 ' + n + ' 列會一起收掉，30 天內可以找回來。' : '這張表格還是空的。', ok: '刪掉', danger: true })) return; try { await s.drop(sheetId); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(sheetId).catch(fail) } }); } catch (e) { fail(e); } };
    const strip = (o) => { const x = {}; for (const k of KEYS) if (o[k] != null && o[k] !== '' && !(Array.isArray(o[k]) && !o[k].length) && !(typeof o[k] === 'object' && !Array.isArray(o[k]) && !Object.keys(o[k]).length)) x[k] = o[k]; return x; };
    const saveAs = async () => { const n = await app.stage.ask({ title: '檢視名稱', placeholder: '輸入名稱', max: 16, allowEmpty: false }); if (!n) return; const id = M.sid(), all = M.views(sheet()); if (all.length >= 20) { app.toast('最多 20 個檢視，先刪掉幾個。'); return; } try { await s.save(sheetId, { data: { ['v_' + id]: { ...strip(look()), n, o: Math.max(0, ...all.map((x) => x.o ?? 0)) + 1 } } }); go(id); app.toast('存好了'); } catch (e) { fail(e); } };
    const saveBack = async () => { const b = saved(); if (!b) return; try { await s.save(sheetId, { data: { ['v_' + b.id]: { ...strip(look()), n: b.n, o: b.o } } }); reset(); app.toast('存好了'); } catch (e) { fail(e); } };
    const viewMenu = (x, el) => app.stage.menu(el, [{ icon: 'pencil', label: '改名字', run: async () => { const n = await app.stage.ask({ title: '檢視名稱', value: x.n, max: 16, allowEmpty: false }); if (n) { const { id, ...o } = x; void id; s.save(sheetId, { data: { ['v_' + x.id]: { ...o, n } } }).catch(fail); } } }, { icon: 'pin', label: '設為預設', on: sheet().data.open === x.id, run: () => s.save(sheetId, { data: { open: sheet().data.open === x.id ? null : x.id } }).then(() => app.toast('好了'), fail) }, { icon: 'trash', label: '刪除檢視', bad: true, run: () => { const { id, ...o } = x; void id; go(null); s.save(sheetId, { data: { ['v_' + x.id]: null } }).then(() => app.toast('刪掉了，資料都還在', { action: { label: '復原', run: () => s.save(sheetId, { data: { ['v_' + x.id]: o } }).catch(fail) } }), fail); } }]);

    const size = new ResizeObserver(() => { v.el.style.setProperty('--vw', v.body.clientWidth + 'px'); if (v.alive) v.redraw(); }); size.observe(v.body); v.on(() => size.disconnect());
    v.guard(() => { if (dock.at) { dock.close(); return false; } if (picking) { picking = false; picked = new Set(); feet(); v.redraw(); return false; } return true; });
    v.draw(() => {
      const x = sheet(); if (!x) { v.title('共享資料庫'); v.foot(); return empty({ icon: 'table', title: '這張表格已經刪掉了', action: { label: '其他表格', onclick: () => v.close(), kind: 'ghost' } }); }
      const C = contextOf(app, x), L = look(), all = s.list('row', { parent: sheetId }), now = Date.now(), who = live.people(); for (const [k, t] of stay) if (t < now) stay.delete(k);
      v.title(x.title, { sub: who.length ? who.slice(0, 2).map((p) => app.room.nameOf(p.id)).join('、') + (who.length > 2 ? '等 ' + who.length + ' 人' : '') + '也在看' : app.room.title });
      let rows = all.filter((r) => (M.passes(r, L.where, C) || stay.has(r.id) || dock.at?.row === r.id) && M.search(r, q, C)); const hidden = all.length - rows.length;
      if (frozen) rows = rows.filter((r) => frozen.has(r.id) || (frozen.set(r.id, frozen.size), true)).sort((a, b) => frozen.get(a.id) - frozen.get(b.id)); else rows = M.sortRows(rows, L.sort, C);
      lastRows = rows; if (dock.at) dock.draw(); else feet();
      const cols = C.cols.filter((c, i) => !i || (!L.hide?.[c.id] && !(L.k === 'grid' && c.id === L.g && c.t !== 'date'))), vs = M.views(x), big = M.headline(x, all, C);
      const top = [lockBar(app), big && !(L.k === 'lanes' && big.bars && x.data.lead.c === L.by) && h('div.tb-lead', { key: 'lead' }, h(big.row ? 'button.go' : 'div', { onclick: big.row ? () => rowPage(app, sheetId, big.row.id) : undefined }, lead(big, { big: true }))),
        (vs.length || my.mod) && h('div.tb-views', { key: 'views' }, h('div.so-chips.line', { role: 'tablist', 'aria-label': '檢視' }, [{ id: null, n: '全部' }, ...vs].map((o) => { const on = (my.v ?? null) === o.id || (!saved() && !o.id); return h('button.so-chip', { key: o.id || 'all', role: 'tab', 'aria-selected': on, class: on && 'on', onclick: (e) => (on && o.id && !locked(app) ? viewMenu(o, e.currentTarget) : go(o.id)) }, o.k && o.k !== 'grid' && icon(o.k === 'cards' ? 'grid' : 'columns'), h('span.so-clip', o.n), on && o.id && !locked(app) && icon('chevron-down', 13)); }), changed() && h('button.so-chip.undo', { key: 'undo', onclick: reset }, icon('undo'), '還原'), changed() && !locked(app) && h('button.so-chip.undo', { key: 'keep', onclick: () => saveAs() }, '存成檢視'))),
        (finding || q) && finder({ value: q, placeholder: '搜尋表格', oninput: (t) => { q = t; limit = 60; if (!t) finding = document.activeElement?.closest?.('.so-find') != null; v.redraw(); } })];
      const none = !rows.length && (all.length ? empty({ key: 'none', small: true, title: q ? '找不到「' + q.slice(0, 20) + '」' : '這個檢視裡沒有東西', text: q ? '' : all.length + ' 列都被條件篩掉了', action: { label: q ? '清掉' : '看全部', kind: 'ghost', onclick: () => { if (q) { q = ''; finding = false; v.redraw(); } else go(null); } } }) : h('p.tb-none', { key: 'none' }, '還沒有東西'));
      if (L.k === 'cards') { grid.s = null; return [top, h('div.tb-cards', { key: 'cards', class: L.pic && 'pics' }, rows.slice(0, limit).map((r) => cardOf(r, C, L))), rows.length > limit && h('div.tb-moreline', { key: 'more' }, btn('再看 ' + Math.min(120, rows.length - limit) + ' 張', () => { limit += 120; v.redraw(); }, { small: true })), none]; }
      const by = L.k === 'lanes' && C.map.get(L.by);
      if (by) { grid.s = null; groups = M.groupRows(rows, by, C, { keep: true }).map((g) => ({ id: g.key || '-', name: g.name, tone: g.tone, items: g.rows, v: g.v, empty: '還沒有' })); lanes.set({ lanes: groups, ordered: !L.sort.length }); return [top, lanes.el, !rows.length && all.length > 0 && none]; }
      const lines = [], g = L.g && C.map.get(L.g), sumCol = big && x.data.lead?.t === 'sum' ? C.map.get(x.data.lead.c) : null;
      if (g) for (const o of M.groupRows(rows, g, C)) { const off = shut.has(o.key); lines.push({ g: { ...o, shut: off, sum: sumCol ? M.num(M.summarize(o.rows, sumCol, 'sum', C), sumCol) : '' } }); if (!off) for (const r of o.rows) lines.push({ r, k: o.key + '/' + r.id }); } else for (const r of rows) lines.push({ r });
      grid.set({ cols, lines, rows, ctx: C, sel: dock.at, sort: L.sort, picking, picked, locked: locked(app), flash, pad: document.documentElement.classList.contains('wos-wide') ? 28 : 0, day: M.dayStr(new Date(C.now)), look: my.v });
      return [top, grid.el, none, hidden > 0 && rows.length > 0 && !q && h('p.tb-hid', { key: 'hid' }, '另有 ' + hidden + ' 列沒顯示')];
    });
    v.body.addEventListener('keydown', (e) => {   // 電腦上用方向鍵在格子之間走
      const c = e.target.closest?.('.tb-c'); if (!c || dock.at || !/^Arrow/.test(e.key)) return; const cols = [...c.parentNode.children], i = cols.indexOf(c), rid = c.parentNode.dataset.r, k = lastRows.findIndex((r) => r.id === rid);
      const r = e.key === 'ArrowDown' ? lastRows[k + 1] : e.key === 'ArrowUp' ? lastRows[k - 1] : lastRows[k], n = e.key === 'ArrowRight' ? cols[i + 1] : e.key === 'ArrowLeft' ? cols[i - 1] : c; if (!r || !n) return; e.preventDefault(); grid.reveal(r.id, n.dataset.c, { smooth: false }); grid.draw(true); grid.focus(r.id, n.dataset.c);
    });
    if (openRow) queueMicrotask(() => s.get(openRow) && rowPage(app, sheetId, openRow));
  });
}

// ---------- 一整列 ----------
function rowPage(app, sheetId, rowId) {
  const s = app.store;
  app.page((v) => {
    v.el.classList.add('tb-view', 'row'); const fail = oops(app, () => v.redraw()), sheet = () => s.get(sheetId), row = () => s.get(rowId), live = here(app, sheetId); v.on(live.stop); let note = null, noteT = 0;
    const save = (r, patch) => s.save(r.id, patch).catch((e) => { if (e.code === 'CONFLICT') app.toast(app.room.nameOf(e.item?.editor) + '剛剛也改了這裡，先留下他的。', { action: { label: '用我的', run: () => s.save(r.id, patch, { force: true }).catch(fail) } }); else fail(e); });
    const dock = new Dock(app, v, { sheet, live, full: true, row: (id) => s.get(id), ctx: () => contextOf(app, sheet()), save, option: (c, id, o) => editCol(app, sheetId, c.id, (x) => { x.opts = { ...x.opts, [id]: o }; }).catch(fail), onrow: () => {}, oncol: (id) => { dock.close(); columnPanel(app, sheetId, id, { look: () => ({}), onlook: () => {}, fail }); }, onmove: (r, c) => { v.redraw.now(); v.inner.querySelector(`[data-c="${c}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, onclose: () => { v.el.classList.remove('editing'); v.foot(); v.redraw(); } });
    v.guard(() => { if (dock.at) { dock.close(); return false; } keepNote(); return true; }); v.on(() => keepNote());
    const keepNote = () => { clearTimeout(noteT); const r = row(); if (note == null || !r || note.trim() === r.body) return; const t = note.trim(); note = null; save(r, { body: t }); };
    const nudge = async (d) => { const all = s.list('row', { parent: sheetId }); try { await s.save(rowId, { pos: d < 0 ? s.before(all) : s.after(all) }, { force: true }); app.toast(d < 0 ? '移到最上面了' : '移到最下面了'); } catch (e) { fail(e); } };
    v.right(app.more(() => (locked(app) ? [] : [{ icon: 'arrow-up', label: '移到最上面', run: () => nudge(-1) }, { icon: 'arrow-down', label: '移到最下面', run: () => nudge(1) }, { icon: 'trash', label: '刪除這列', bad: true, run: async () => { try { await s.drop(rowId); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(rowId).catch(fail) } }); } catch (e) { fail(e); } } }]), { share: row }));
    v.draw(() => {
      const x = sheet(), r = row(); if (!x || !r) { v.title('一列'); v.foot(); return empty({ icon: 'table', title: '這一列已經刪掉了', action: { label: '回表格', onclick: () => v.close(), kind: 'ghost' } }); }
      if (dock.at) dock.draw(); const C = contextOf(app, x), pics = C.cols.filter((c) => c.t === 'pic'), lock = locked(app), all = pics.flatMap((c) => M.raw(r, c) || []), held = new Map(live.people().filter((p) => String(p.v.c || '').startsWith(rowId + ':')).map((p) => [p.v.c.split(':')[1], app.room.nameOf(p.id)])); v.title(x.title);
      return [lockBar(app), all.length > 0 && h('div.tb-shots', { key: 'shots', class: all.length === 1 && 'one' }, all.map((id, i) => pic(() => blobURL(id), { key: id, alt: '第 ' + (i + 1) + ' 張圖', onclick: () => app.stage.viewer(all.map((q) => ({ src: () => blobURL(q) })), i) }))),
        h(lock ? 'h2.tb-name' : 'button.tb-name', { key: 'name', data: { c: M.TITLE }, class: dock.at?.col === M.TITLE && 'sel', onclick: lock ? undefined : () => { dock.open(rowId, M.TITLE); v.redraw(); }, 'data-no-hans': '' }, r.title || h('span.ghost', '還沒取名字')),
        h('div.tb-fields', { key: 'fields' }, C.cols.slice(1).map((c) => { const kids = show(r, c, C, { big: true }), can = !lock && !(c.t === 'pic' && lock); return h(can ? 'button.tb-field' : 'div.tb-field', { key: c.id, data: { c: c.id }, class: [dock.at?.col === c.id && 'sel', held.has(c.id) && 'held'], 'data-no-press': '', onclick: can ? () => { if (c.t === 'check') { dock.close(); save(r, M.patchOf(c, !M.raw(r, c))); } else { dock.open(rowId, c.id); v.redraw(); } } : undefined }, h('span.l', c.n), h('span.x', c.t === 'pic' ? (M.raw(r, c)?.length ? M.raw(r, c).length + ' 張' : null) || h('span.ghost', lock ? '空的' : '加圖片') : kids || h('span.ghost', c.t === 'calc' ? '算不出來' : '空的')), held.has(c.id) && h('span.tb-flag', { 'data-no-hans': '' }, held.get(c.id))); })),
        h('div.so-fld.tb-note', { key: 'note' }, h('div.lb', '備註'), lock ? h('p.so-lead', r.body || '沒有寫') : h('textarea.so-area', { rows: 3, value: note ?? r.body, maxlength: 2000, placeholder: '補充說明', 'aria-label': '備註', oninput: (e) => { note = e.currentTarget.value; clearTimeout(noteT); noteT = setTimeout(keepNote, 1500); }, onblur: keepNote })),
        h('p.tb-by', { key: 'by' }, avatar(app.room.person(r.editor || r.author), 22), h('span', { 'data-no-hans': '' }, (r.editor || r.author) === app.me ? '我' : app.room.nameOf(r.editor || r.author)), ' ' + time.ago(r.changed) + (r.ver > 1 ? '改過' : '新增'))];
    });
  });
}

export default {
  async open(app, item) {
    await css(import.meta.url, './table.css'); home(app);
    const x = item && app.store.get(item); if (x?.kind === 'sheet') sheetPage(app, x.id); else if (x?.kind === 'row' && x.parent) sheetPage(app, x.parent, { row: x.id }); else if (item) app.toast('這個已經刪掉了。');
  },
  brief(app) { const s = app.store, x = s.list('sheet').sort((a, b) => b.changed - a.changed)[0]; if (!x) return ''; const g = M.headline(x, s.list('row', { parent: x.id }), contextOf(app, x)); return x.title + (g?.big ? '：' + g.big + (g.unit || '') : ''); }
};
