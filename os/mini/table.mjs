// 共享資料庫：自己定欄位的表格。樣子像年鑑裡的「三線表」：上下粗線、標題下細線，沒有直線也沒有格子框。
//   sheet 一張表（欄位、選項、給大家用的檢視都在 data）　row 一列。規則見 table/model.mjs
import { h, icon, btn, iconBtn, empty, finder, chips, paint, css, field, input, area, name, explain } from '../social/kit.mjs';
import { cache } from '../social/net.mjs';
import { myMark } from './store.mjs';
import { Sheet, look, fresh, sumsFor } from './table/model.mjs';
import { face } from './table/face.mjs';
import { grid } from './table/grid.mjs';
import { cards, lanes, month, needCol } from './table/views.mjs';
import { openRow } from './table/form.mjs';
import { editColumn, allColumns } from './table/columns.mjs';
import { openFilter, viewState, saveView } from './table/filter.mjs';
import { fill, exportSheet, importSheet } from './table/io.mjs';
import { TEMPLATES, sheetData, demoSheet } from './table/templates.mjs';
import { entered, writer } from './table/typing.mjs';
import { keep } from './merge.mjs';

const CN = '〇一二三四五六七八九', cn = (n) => (n < 10 ? CN[n] : n < 20 ? '十' + (n % 10 ? CN[n % 10] : '') : n < 100 ? CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '') : String(n));
const wide = () => document.documentElement.classList.contains('wos-wide');
const UP = (c) => (c.t === 'date' ? ['早的在上', '晚的在上'] : ['num', 'calc', 'tally', 'star'].includes(c.t) ? ['小的在上', '大的在上'] : ['順著排', '倒著排']);
const AS = [['grid', '表格'], ['cards', '卡片'], ['lanes', '看板'], ['month', '日曆']];

/** 縮小的一頁：目錄和範本都用它，看到的就是真的內容 */
function plate(sh, n = 3) {
  const all = sh.cols, rows = sh.rows.slice(0, n), some = all.slice(1).filter((c) => !rows.length || rows.some((r) => sh.raw(r, c) != null)), cols = [all[0], ...(some.length ? some : all.slice(1)).slice(0, wide() ? 3 : 2)];
  return h('div.tbl-plate', { class: sh.rows.length > n && 'cut', style: { '--n': cols.length - 1 }, 'aria-hidden': 'true' }, h('div.hd', cols.map((c) => h('span', { key: c.id }, h('span.so-clip', { 'data-no-hans': '' }, c.n)))), rows.length ? rows.map((r) => h('div', { key: r.id }, cols.map((c) => h('span', { key: c.id, class: sh.col(c.id)?.t }, face(sh, r, c))))) : [h('div', { key: 'a' }), h('div', { key: 'b' })]);
}
const newSheet = (app, title, data) => app.store.add('sheet', { title, data, pos: app.store.after(app.store.list('sheet')) });

/** 從哪裡開始：空白、範本、匯入 */
function start(app) {
  app.push((v) => {
    v.title('新增表格'); const demos = TEMPLATES.map((t) => [t, demoSheet(t, app.room)]);
    const make = async (t) => { const x = await newSheet(app, t ? t.n : '新的表格', t ? sheetData(t) : { 'c:t': { n: '名稱' } }); v.close(); sheetPage(app, x.id, { name: !t }); };
    v.draw(() => [h('div.tbl-starts', h('button.tbl-start.plain', { key: 'blank', onclick: app.run(() => make(null)) }, icon('plus'), h('b', '空白'), h('small', '自己加欄位')), h('button.tbl-start.plain', { key: 'csv', onclick: async () => { const id = await importSheet(app); if (id && v.alive) { v.close(); sheetPage(app, id); } } }, icon('upload'), h('b', '匯入'), h('small', 'CSV 或從試算表貼上')),
      demos.map(([t, sh]) => h('button.tbl-start', { key: t.k, 'aria-label': '用「' + t.n + '」開始', onclick: app.run(() => make(t)) }, h('b', t.n), plate(sh))))]);
  });
}

function home(app) {
  const s = app.store, sheets = new Map(), of = (x) => { if (!sheets.has(x.id)) sheets.set(x.id, new Sheet(app, x.id)); return sheets.get(x.id); };
  return app.page((v) => {
    v.title('共享資料庫', { sub: app.room.title }); v.right(app.more([])); v.el.classList.add('tbl-home'); v.on(() => sheets.forEach((x) => x.off()));
    v.draw(() => {
      const all = s.list('sheet'), no = new Map(all.map((x, i) => [x.id, i + 1])), list = [...all].sort((a, b) => !!myMark(b, 'star') - !!myMark(a, 'star') || a.pos - b.pos); v.foot(all.length ? btn('新增表格', () => start(app), { kind: 'main', icon: 'plus', block: true }) : null);
      if (!all.length) return empty({ icon: 'table', title: '還沒有表格', text: '書單、記帳、名單、庫存，欄位自己定，大家一起填。', action: { label: '新增表格', icon: 'plus', onclick: () => start(app) } });
      return h('div.tbl-index', list.map((x) => { const sh = of(x); return h('button.tbl-entry', { key: x.id, onclick: () => sheetPage(app, x.id), 'aria-label': x.title + '，' + sh.rows.length + ' 列' }, h('span.no', '表' + cn(no.get(x.id))), h('b.nm', { 'data-no-hans': '' }, x.title || '沒有名稱', myMark(x, 'star') && icon('star', { class: 'fill', style: { '--i': '13px' } })), h('span.ct', sh.rows.length + ' 列'), x.body && h('span.ab.so-clip2', { 'data-no-hans': '' }, x.body), plate(sh)); }));
    });
  });
}

/** 畫面、列、欄位共用的一包：現在怎麼看、怎麼存、怎麼復原 */
function context(app, id) {
  const sh = new Sheet(app, id), mem = cache('table.' + id), back = [], stage = app.stage;
  const ctx = {
    app, sh, q: '', more: (items) => iconBtn('more', '更多', (e) => { const l = items(); if (l.length) stage.menu(e.currentTarget, l); }), st: Object.assign(fresh(), mem.get()), draw() {}, look: () => look(sh, ctx.st, ctx.q),
    set(p) { Object.assign(ctx.st, p); mem.set(ctx.st); ctx.draw(); },
    remember(list) { back.push(list); if (back.length > 30) back.shift(); }, keep(row, c, old) { ctx.remember([[row, { [c.id]: old ?? null }]]); },
    /** 存一格。v 是打的字；exact＝已經是要存的值。沒存到（例如沒有網路）回 false，提示上可以再存一次 */
    async put(row, c, v, exact) {
      const val = exact || c.id === 't' ? v : sh.parse(c, v); if (!exact && c.id !== 't' && val == null && String(v).trim()) { app.toast('「' + c.n + '」要填' + { num: '數字', date: '日期' }[c.t] + '，例如 ' + (c.t === 'num' ? '1280' : '2027/1/3')); return; }
      const at = (r) => JSON.stringify((c.id === 't' ? r.title : r.v[c.id]) || null), cur = sh.row(row.id) || row, old = c.id === 't' ? cur.title : cur.v[c.id], mine = JSON.stringify(val || null); if (at(cur) === mine) return;
      if (at(row) !== at(cur)) { clash(row, c, val, cur.x); return; }   // 我打字的時候別人先改好了：row 是我開始改那時候的樣子
      ctx.keep(cur, c, old); try { await sh.set(cur, { [c.id]: val }); } catch (e) { if (e.code === 'CONFLICT' && e.item) { clash(row, c, val, e.item); return; } stage.toast(explain(e), { action: { label: '再存一次', run: () => ctx.put(row, c, v, exact) } }); return false; }
    },
    clear(cells) { const by = new Map(); for (const [r, c] of cells) if (c.t !== 'calc' && sh.raw(r, c) != null && sh.raw(r, c) !== '') (by.get(r) || by.set(r, {}).get(r))[c.id] = c.id === 't' ? '' : null; if (!by.size) return; ctx.remember([...by].map(([r, p]) => [r, Object.fromEntries(Object.keys(p).map((k) => [k, k === 't' ? r.title : r.v[k]]))])); sh.many([...by]).catch((e) => stage.fail(e)); },
    many: (jobs) => sh.many(jobs), undo() { const last = back.pop(); if (!last) { app.toast('沒有可以復原的了'); return; } sh.many(last.filter(([r]) => sh.row(r.id))).then(() => app.toast('復原了'), (e) => stage.fail(e)); },
    col: (cid, patch) => sh.setCol(cid, patch).catch((e) => stage.fail(e)), column: (c) => editColumn(ctx, c), fill: (t, rs, cs) => fill(ctx, t, rs, cs).catch((e) => stage.fail(e)),
    open: (row, col) => openRow(ctx, row.id, { focus: col?.id }),
    async drop(rows, after) { try { const undo = await sh.drop(rows); after?.(); app.toast(rows.length > 1 ? '刪掉 ' + rows.length + ' 列' : '刪掉了', { action: { label: '復原', run: () => undo().catch((e) => stage.fail(e)) } }); } catch (e) { stage.fail(e); } },
    rowMenu(row, after, open) {
      const list = sh.rows, i = list.findIndex((r) => r.id === row.id), pos = list[i + 1] ? (row.pos + list[i + 1].pos) / 2 : row.pos + 1024;
      return [!open && { icon: 'file-text', label: '打開', run: () => ctx.open(row) }, { icon: 'plus', label: '在下面加一列', run: async () => { try { const x = await sh.add({}, pos); after?.(); ctx.open({ id: x.id }, { id: 't' }); } catch (e) { stage.fail(e); } } },
        { icon: 'copy', label: '複製這一列', run: async () => { try { await sh.add({ ...row.v, t: row.title }, pos); app.toast('多了一列'); } catch (e) { stage.fail(e); } } }, { icon: 'reply', label: '發這一列到聊天', run: async () => { try { const own = await sh.unpack(row); await app.share({ id: own.id, title: row.title }, row.title || sh.item.title); } catch (e) { stage.fail(e); } } }, { icon: 'trash', label: '刪掉這一列', bad: true, run: () => ctx.drop([row], after) }];
    }
  };
  function clash(row, c, mine, item) {   // 同一格剛被別人改過：兩個都給他看，不偷偷蓋掉
    const show = (v) => sh.say({ ...row, title: v ?? '', v: { ...row.v, [c.id]: v }, memo: null }, c) || '空白', now = sh.row(row.id); if (!now) { stage.toast('這一列剛剛被刪掉了。'); return; }
    const l = stage.sheet({ title: '這一格剛被改過', body: h('div.tbl-clash', h('div', h('small', name(writer(app, item, row.x.ver)), ' 寫的'), h('p', { 'data-no-hans': '' }, sh.say(now, c) || '空白')), h('div', h('small', '你寫的'), h('p', { 'data-no-hans': '' }, show(mine)))), foot: [btn('留對方的', () => l.close()), btn('用我的', app.run(async () => { await sh.set(now, { [c.id]: mine }, { force: true }); l.close(); }), { kind: 'main' })] });
  }
  return ctx;
}

function sheetPage(app, id, o = {}) {
  const ctx = context(app, id), { sh } = ctx, stage = app.stage, shut = new Set(), more = { n: 60 }, today = new Date(), at = { y: today.getFullYear(), m: today.getMonth() + 1, day: null }; let g = null, board = null, showing = '', finding = false;
  return app.page((v) => {
    v.el.classList.add('tbl-page'); ctx.draw = () => v.redraw(); v.on(() => { sh.off(); g?.stop(); board?.stop(); });
    const cols = () => sh.cols.filter((c) => !ctx.st.hide.includes(c.id)), space = h('div.tbl-area');
    const quick = h('input', { 'aria-label': '加一列', maxlength: 120, enterkeyhint: 'done', autocomplete: 'off', 'data-no-hans': '', onkeydown: (e) => { if (entered(e)) { e.preventDefault(); add(); } } });
    /** 新的一列先帶上現在的篩選，不然加完就看不到 */
    const preset = () => { const p = {}; if (!ctx.st.any) for (const w of ctx.st.where) { const c = sh.col(w.c); if (!c) continue; if (w.op === 'is' && c.t === 'one') p[c.id] = w.v; else if (w.op === 'is' && (c.t === 'many' || c.t === 'who') && w.v) p[c.id] = [w.v]; else if (w.op === 'yes') p[c.id] = true; else if (w.op === 'on') p[c.id] = w.v; } return p; };
    const add = async (more2 = {}) => { const t = quick.value.replace(/\s+/g, ' ').trim(); if (!t) { if (Object.keys(more2).length || document.activeElement !== quick) { try { const x = await sh.add({ ...preset(), ...more2 }); ctx.open({ id: x.id }, { id: 't' }); } catch (e) { stage.fail(e); } } return; } quick.value = ''; try { const p = sh.add({ ...preset(), ...more2, t }); requestAnimationFrame(() => g?.show(p.id)); await p; v.redraw.now(); if (ctx.st.as === 'grid' && !ctx.look().rows.some((r) => r.id === p.id)) app.toast('加好了，但不符合現在的篩選。'); else g?.show(p.id); } catch (e) { quick.value ||= t; stage.fail(e); } };
    v.foot(h('div.tbl-quick', iconBtn('plus', '加一列', () => add()), quick));
    v.right(ctx.more(() => { const x = sh.item; if (!x) return []; const few = ctx.look().rows, cut = ctx.st.where.length || ctx.q; return [{ icon: 'columns', label: '欄位', run: () => allColumns(ctx) }, { icon: 'pencil', label: '名稱與說明', run: () => rename() }, { icon: 'star', label: myMark(x, 'star') ? '不用放最前面' : '放最前面', run: () => app.store.mark(id, 'star', myMark(x, 'star') ? null : true).catch((e) => stage.fail(e)) }, '-',
      { icon: 'upload', label: '匯入、貼上', run: () => importSheet(app, sh, ctx) }, { icon: 'download', label: '匯出', run: () => exportSheet(ctx).catch((e) => stage.fail(e)) }, { icon: 'copy', label: '複製一張空的', sub: '一樣的欄位，沒有內容', run: async () => { try { const n = await newSheet(app, (x.title + '（空的）').slice(0, 40), x.data); v.close(); sheetPage(app, n.id); } catch (e) { stage.fail(e); } } }, cut && few.length ? { icon: 'eraser', label: '刪掉看得到的 ' + few.length + ' 列', bad: true, run: () => ctx.drop(few) } : null,
      (app.lead || x.author === app.me) && { icon: 'trash', label: '刪掉這張表', bad: true, run: async () => { if (!await stage.confirm({ title: '刪掉「' + x.title + '」？', text: sh.rows.length + ' 列會一起刪掉，30 天內可以復原。', ok: '刪掉', danger: true })) return; try { await app.store.drop(id); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => app.store.restore(id).catch((e) => stage.fail(e)) } }); } catch (e) { stage.fail(e); } } }, '-', { icon: 'reply', label: '發這張表到聊天', run: () => app.share(x).catch((e) => stage.fail(e)) }].filter(Boolean); }));
    const rename = async () => { const x = sh.item, f = { title: x.title, body: x.body }; let bad = ''; const l = stage.sheet({ title: '名稱與說明', focus: true, body: () => [field('名稱', input({ value: f.title, max: 40, raw: true, label: '名稱', oninput: (t) => { f.title = t; } }), { error: bad }), field('說明', area({ value: f.body, max: 300, rows: 2, label: '說明', placeholder: '這張表記什麼，選填', oninput: (t) => { f.body = t; } }))], foot: btn('儲存', app.run(async () => { const t = f.title.trim(); if (!t) { bad = '還沒寫名稱。'; l.redraw.now(); return; } if (await keep(app, x, { title: t, body: f.body.trim() })) l.close(); }), { kind: 'main', block: true }) }); };
    /** 按欄名跳出來的選單 */
    const menu = (c, el) => stage.menu(el, [{ icon: 'pencil', label: c.id === 't' ? '改名' : '欄位設定', run: () => editColumn(ctx, c) }, { icon: 'arrow-up', label: UP(c)[0], on: ctx.st.sort[0]?.c === c.id && ctx.st.sort[0].d > 0, run: () => ctx.set({ sort: ctx.st.sort[0]?.c === c.id && ctx.st.sort[0].d > 0 ? [] : [{ c: c.id, d: 1 }] }) }, { icon: 'arrow-down', label: UP(c)[1], on: ctx.st.sort[0]?.c === c.id && ctx.st.sort[0].d < 0, run: () => ctx.set({ sort: ctx.st.sort[0]?.c === c.id && ctx.st.sort[0].d < 0 ? [] : [{ c: c.id, d: -1 }] }) }, { icon: 'filter', label: '用這一欄篩選', run: () => openFilter(ctx, { col: c }) }, ['one', 'many', 'who', 'date', 'check', 'star', 'text'].includes(c.t) && { icon: 'layers', label: '照這一欄分組', on: ctx.st.group === c.id, run: () => ctx.set({ group: ctx.st.group === c.id ? null : c.id }) }, c.id !== 't' && { icon: 'eye-off', label: '先藏起來', run: () => { ctx.set({ hide: [...ctx.st.hide, c.id] }); app.toast('藏起來了，只有你看不到', { action: { label: '復原', run: () => ctx.set({ hide: ctx.st.hide.filter((x) => x !== c.id) }) } }); } }]);
    const pickCol = (t) => { const k = t === 'date' ? 'on' : 'by', list = sh.cols.filter((c) => c.t === t); return list.find((c) => c.id === ctx.st[k]) || list[0] || null; };
    const addCol = async (preset2) => { const x = await editColumn(ctx, null, preset2); if (x && ctx.st.as === 'grid') requestAnimationFrame(() => { if (g) g.el.scrollLeft = 1e6; }); };
    const part = { look: ctx.look, cols, open: (r) => ctx.open(r), redraw: () => v.redraw(), more, add: (p) => { quick.value = ''; add(p); }, paint };
    function fillArea() {
      const as = ctx.st.as, bare = !sh.rows.length && !ctx.q, by = as === 'lanes' && pickCol('one'); if (showing !== as + (by?.id || '')) { board?.stop(); board = null; g?.stop(); g = null; space.replaceChildren(); showing = as + (by?.id || ''); }
      space.className = 'tbl-area ' + as + (bare ? ' bare' : '');
      if (as === 'grid') { if (!g) { g = grid({ ctx, look: ctx.look, cols, shut, open: (r, c) => ctx.open(r, c), column: menu, addCol: () => addCol(), menu: (r, e) => stage.menu({ getBoundingClientRect: () => ({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }) }, ctx.rowMenu(r)), sumName: (c) => sumsFor(c.t).find(([k]) => k === c.a)?.[1] }); space.append(g.el, h('div.tbl-none')); } g.build(); paint(space.lastChild, none(bare)); return; }
      if (as === 'lanes') { if (!by) { paint(space, needCol('看板要照一個單選欄來分', '加「狀態」', () => addCol({ n: '狀態', t: 'one', opts: [['a', '還沒'], ['b', '進行中'], ['c', '好了']].map(([i, n], k) => ({ id: i, n, c: [7, 1, 2][k] })) }))); return; } if (!board) { board = lanes(ctx, { ...part, by }); space.append(board.el); } board.build(); return; }
      const on = as === 'month' && pickCol('date'); paint(space, h('div.tbl-scroll', { key: as }, as === 'month' ? (on ? month(ctx, { ...part, on, at }) : needCol('日曆要有一個日期欄', '加日期欄', () => addCol({ n: '日期', t: 'date' }))) : [cards(ctx, part), none(bare)]));
    }
    const none = (bare) => (bare ? empty({ key: 'none', small: true, title: '還沒有任何一列', text: '在下面打一個名字就會多一列。', action: { label: '從試算表貼上', kind: 'ghost', icon: 'clipboard', onclick: () => importSheet(app, sh, ctx) } }) : !ctx.look().rows.length ? empty({ key: 'nohit', small: true, title: '沒有符合的列', action: { label: '全部顯示', kind: 'ghost', onclick: () => { ctx.q = ''; finding = false; ctx.set({ where: [], from: null }); } } }) : null);
    v.draw(() => {
      const x = sh.item; if (!x) { v.foot(); return empty({ icon: 'table', title: '這張表已經不在了', text: '可能剛剛被刪掉。', action: { label: '回到目錄', onclick: () => v.close(), kind: 'ghost' } }); }
      const no = app.store.list('sheet').findIndex((y) => y.id === id) + 1, n = sh.rows.length, st = ctx.st, hit = ctx.look().rows.length, cond = st.where.length; v.title(x.title || '沒有名稱', { sub: '表' + cn(no) + '　' + n + ' 列' }); quick.placeholder = '加一列，先寫' + sh.cols[0].n; fillArea();
      return [h('div.tbl-bar', { key: 'bar' }, finding ? h('div.find', { key: 'find' }, finder({ value: ctx.q, placeholder: '找這張表', oninput: (t) => { ctx.q = t; v.redraw(); } }), h('button.so-tb', { onclick: () => { finding = false; ctx.q = ''; v.redraw(); } }, '取消')) : [h('div.tbl-tabs', { key: 'as', role: 'tablist', 'aria-label': '看法' }, AS.map(([as, n]) => h('button', { key: as, role: 'tab', 'aria-selected': st.as === as, onclick: () => ctx.set({ as }) }, n))), iconBtn('search', '搜尋', () => { finding = true; v.redraw.now(); v.inner.querySelector('.tbl-bar input')?.focus(); }), iconBtn('sliders', '篩選與排序', () => openFilter(ctx), { on: cond || st.sort.length || st.group, badge: cond })]),
        sh.views.length ? h('div.tbl-views', { key: 'views' }, chips([[null, '全部'], ...sh.views.map((w) => [w.id, w.n])], st.from || null, (k) => { const w = sh.views.find((y) => y.id === k); ctx.st = w ? viewState(w) : Object.assign(fresh(), { as: st.as }); ctx.set({ from: k }); }, { line: true, label: '檢視', tail: st.from && h('button.so-ib', { key: 'vm', 'aria-label': '這個檢視的選單', onclick: (e) => viewMenu(e.currentTarget) }, icon('more', 18)) })) : null,
        (cond || ctx.q) && hit !== n ? h('p.tbl-cut', { key: 'cut' }, h('span', '只看 ' + hit + ' 列，另外 ' + (n - hit) + ' 列先藏著'), h('button', { onclick: () => { ctx.q = ''; finding = false; ctx.set({ where: [], from: null }); } }, '全部顯示')) : null, space];
    });
    const viewMenu = (el) => { const w = sh.views.find((x) => x.id === ctx.st.from); if (!w) return; stage.menu(el, [{ icon: 'bookmark', label: '更新成現在的樣子', run: () => { const { as, where, any, sort, group, hide, by, on } = ctx.st; sh.put({ ['v:' + w.id]: { n: w.n, o: w.o, as, where, any, sort, group, hide, by, on } }, { force: true }).then(() => app.toast('更新了'), (e) => stage.fail(e)); } }, { icon: 'pencil', label: '改名', run: () => saveView(ctx, w) }, { icon: 'trash', label: '刪掉這個檢視', bad: true, run: async () => { try { await sh.put({ ['v:' + w.id]: null }, { force: true }); ctx.set({ from: null }); const { id: k, ...keep } = w; app.toast('刪掉了', { action: { label: '復原', run: () => sh.put({ ['v:' + k]: keep }).catch((e) => stage.fail(e)) } }); } catch (e) { stage.fail(e); } } }]); };
    if (o.row) queueMicrotask(() => { if (sh.row(o.row)) ctx.open({ id: o.row }); else app.toast('這一列已經被刪掉了。'); }); if (o.name) setTimeout(rename, 340);
  });
}

export default {
  async open(app, item) {
    await css(import.meta.url, './table.css'); const s = app.store, x = item && s.get(item); home(app);
    if (x?.kind === 'sheet') sheetPage(app, x.id); else if (x?.kind === 'row' && s.get(x.parent)) sheetPage(app, x.parent, x.state === 'pack' ? {} : { row: x.id }); else if (item) app.toast('這個已經被刪掉了。');
  },
  brief(app) { const l = app.store.list('sheet').sort((a, b) => b.changed - a.changed); return !l.length ? '' : l.length > 1 ? l[0].title + ' 等 ' + l.length + ' 張表' : l[0].title; }
};
