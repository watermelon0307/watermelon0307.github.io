// 專案管理的面板：開新的、改名稱和期間、欄位、標籤、里程碑、誰負責什麼、附上筆記、這週的進度。
import { h, icon, btn, iconBtn, avatar, field, input, area, finder, select, switchRow, list, row, empty, copy, time, name } from '../../social/kit.mjs';
import { rpc } from '../../social/net.mjs';
import { sendText } from '../../social/share.mjs';
import { pool, gently } from '../table/pace.mjs';
import { KINDS, COLS, PLANS, bag, short, md, plus, noon } from './model.mjs';

const TONES = [0, 1, 2, 3, 4, 5, 6, 7], NAMES = ['藍', '金', '綠', '玫瑰', '紫', '磚', '青', '灰'];
const dates = (f, redraw) => h('div.prj-two', { key: 'days' }, field('開始', input({ type: 'date', value: f.start, label: '開始', onchange: (v) => { f.start = v; if (f.end && v > f.end) f.end = v; redraw(); } })), field('結束', input({ type: 'date', value: f.end, min: f.start, label: '結束', onchange: (v) => { f.end = v; redraw(); } })));

/** 新的專案。kit：範本或 null */
export function newProject(app, kit, done) {
  const s = app.store, today = time.dayKey(s.now()), last = kit ? Math.max(...kit.goals.map(([, d]) => d), ...kit.cards.map((c) => c[4])) : 0, f = { title: kit?.name || '', body: kit?.body || '', start: today, end: kit ? plus(today, last) : '', ring: true }; let bad = '', at = 0;
  const l = app.stage.sheet({ title: kit ? '新的專案：' + kit.name : '新的專案', focus: !kit, body: () => [field('名稱', input({ value: f.title, max: 40, raw: true, label: '名稱', placeholder: '搬家、畢業展、一起做的小書', oninput: (t) => { f.title = t; } }), { error: bad }), field('為什麼要做', area({ value: f.body, rows: 2, max: 1000, label: '為什麼要做', placeholder: '做到什麼樣子就算完成', oninput: (t) => { f.body = t; } })), dates(f, () => l.redraw()), list(switchRow({ key: 'ring', icon: 'bell', title: '期限放進共同日程', sub: '到期那天早上通知負責的人', on: f.ring, onchange: (v) => { f.ring = v; } }))],
    foot: () => btn(at ? '正在放卡片，' + at + ' 張' : '開始', app.run(async () => {
      const t = f.title.replace(/\s+/g, ' ').trim(); if (!t) { bad = '先取個名字。'; l.redraw.now(); return; } const ids = kit ? kit.tags.map(() => short()) : [], data = { ring: f.ring ? 1 : null, start: f.start || null, end: f.end || null }; COLS.forEach(([id, n, k], o) => { data['c:' + id] = { n, k, o }; }); kit?.tags.forEach((n, i) => { data['l:' + ids[i]] = { n, t: [0, 2, 5][i] ?? i, o: i }; }); kit?.goals.forEach(([n, d], i) => { data['m:' + short()] = { n, at: plus(f.start || today, d), o: i }; });
      const op = s.add('project', { title: t, body: f.body.trim(), data, pos: s.after(s.list('project')) }); await op;
      if (kit) await pool(kit.cards.map((c, i) => [c, i]), 3, async ([[title, col, body, est, d, tag], i]) => { await gently(() => s.add('card', { parent: op.id, title, body, state: COLS[col][0], pos: (i + 1) * 1024, due: noon(plus(f.start || today, d)), data: { est, ...(tag != null && { ['l:' + ids[tag]]: 1 }) } })); at++; l.redraw(); });
      l.close(); done(op.id);
    }), { kind: 'main', block: true }) });
}
/** 名稱、目的、期間 */
export function editProject(ctx) {
  const { app, plan } = ctx, p = plan.p, f = { title: p.title, body: p.body, start: p.data.start || '', end: p.data.end || '', ring: !!p.data.ring }; let bad = '';
  const l = app.stage.sheet({ title: '名稱和期間', body: () => [field('名稱', input({ value: f.title, max: 40, raw: true, label: '名稱', oninput: (t) => { f.title = t; } }), { error: bad }), field('為什麼要做', area({ value: f.body, rows: 3, max: 1000, label: '為什麼要做', placeholder: '做到什麼樣子就算完成', oninput: (t) => { f.body = t; } })), dates(f, () => l.redraw()), list(switchRow({ key: 'ring', icon: 'bell', title: '期限放進共同日程', sub: '到期那天早上通知負責的人', on: f.ring, onchange: (v) => { f.ring = v; } }))],
    foot: btn('儲存', app.run(async () => { const t = f.title.replace(/\s+/g, ' ').trim(), body = f.body.trim(); if (!t) { bad = '名稱不能空著。'; l.redraw.now(); return; } l.close(); const text = { ...(t !== p.title && { title: t }), ...(body !== p.body && { body }) }; if (Object.keys(text).length) await ctx.write(p, text); await app.store.save(p.id, { data: { start: f.start || null, end: f.end || null, ring: f.ring ? 1 : null } }, { force: true }); if (f.ring !== !!p.data.ring) await ctx.ring.all(); }), { kind: 'main', block: true }) });
}
/** 欄位：名字、性質、順序。刪掉一欄，卡片搬到第一欄 */
export function colsSheet(ctx) {
  const { app, plan } = ctx, s = app.store, f = plan.cols.map((c) => ({ ...c })); let bad = '';
  const l = app.stage.sheet({ title: '欄', full: true, body: () => [h('p.prj-tip', { key: 'tip' }, '「做完了」的那一欄會算進進度；「等別人」會出現在每週進度的「卡住」裡。'), h('ul.prj-cols', { key: 'cols' }, f.map((c, i) => h('li', { key: c.id }, h('div', input({ value: c.n, max: 12, raw: true, label: '第 ' + (i + 1) + ' 欄的名字', oninput: (t) => { c.n = t; } }), select(KINDS, c.k, (k) => { c.k = k; l.redraw(); }, { label: '「' + c.n + '」的性質' })), iconBtn('more', '「' + c.n + '」', (e) => app.stage.menu(e.currentTarget, [i > 0 && { icon: 'arrow-up', label: '往前', run: () => { f.splice(i - 1, 0, f.splice(i, 1)[0]); l.redraw(); } }, i < f.length - 1 && { icon: 'arrow-down', label: '往後', run: () => { f.splice(i + 1, 0, f.splice(i, 1)[0]); l.redraw(); } }, f.length > 2 && { icon: 'trash', label: '刪掉這一欄', sub: plan.in(c).length ? plan.in(c).length + ' 張會搬到第一欄' : null, bad: true, run: () => { f.splice(i, 1); l.redraw(); } }].filter(Boolean)))))), f.length < 8 && btn('加一欄', () => { f.push({ id: short(), n: '', k: 'doing' }); l.redraw(); }, { icon: 'plus', kind: 'ghost', block: true, key: 'add' }), bad && h('p.err', { key: 'bad', role: 'alert' }, bad)],
    foot: btn('儲存', app.run(async () => { if (f.some((c) => !c.n.trim())) { bad = '每一欄都要有名字。'; l.redraw.now(); return; } if (!f.some((c) => c.k === 'done')) { bad = '至少要有一欄是「做完了」。'; l.redraw.now(); return; } const keep = new Set(f.map((c) => c.id)), gone = plan.cols.filter((c) => !keep.has(c.id)), move = gone.flatMap((c) => plan.in(c)), data = {}; f.forEach((c, o) => { data['c:' + c.id] = { n: c.n.trim(), k: c.k, o }; }); for (const c of gone) data['c:' + c.id] = null; await s.save(plan.id, { data }, { force: true }); await pool(move, 3, (x) => gently(() => s.save(x.id, { state: f[0].id }, { force: true }))); l.close(); }), { kind: 'main', block: true }) });
}
/** 標籤：名字和肩膀的顏色 */
export function labelSheet(ctx) {
  const { app, plan } = ctx, s = app.store, f = plan.labels.map((c) => ({ ...c })), was = f.map((c) => c.id); if (!f.length) f.push({ id: short(), n: '', t: 0 });
  const l = app.stage.sheet({ title: '標籤', full: true, body: () => [h('p.prj-tip', { key: 'tip' }, '卡片肩膀的顏色跟著第一個標籤。'), h('ul.prj-labels', { key: 'list' }, f.map((c, i) => h('li', { key: c.id }, h('div', input({ value: c.n, max: 10, raw: true, label: '標籤 ' + (i + 1), placeholder: '名字', oninput: (t) => { c.n = t; } }), iconBtn('trash', '刪掉「' + c.n + '」', () => { f.splice(i, 1); l.redraw(); })), h('div.c', { role: 'radiogroup', 'aria-label': '顏色' }, TONES.map((t) => h('button', { key: t, class: 't' + t, role: 'radio', 'aria-checked': c.t === t, 'aria-label': NAMES[t], onclick: () => { c.t = t; l.redraw(); } }, h('i'))))))), f.length < 12 && btn('加一個標籤', () => { f.push({ id: short(), n: '', t: f.length % 8 }); l.redraw(); }, { icon: 'plus', kind: 'ghost', block: true, key: 'add' })],
    foot: btn('儲存', app.run(async () => { const data = {}; for (const id of was) if (!f.some((c) => c.id === id && c.n.trim())) data['l:' + id] = null; f.filter((c) => c.n.trim()).forEach((c, o) => { data['l:' + c.id] = { n: c.n.trim(), t: c.t, o }; }); await s.save(plan.id, { data }, { force: true }); l.close(); }), { kind: 'main', block: true }) });
}
/** 里程碑 */
export function goalSheet(ctx, m) {
  const { app, plan } = ctx, s = app.store, f = { n: m?.n || '', at: m?.at || plan.p.data.end || plan.today }; let bad = ''; const put = (v) => s.save(plan.id, { data: { ['m:' + (m?.id || short())]: v } }, { force: true });
  const l = app.stage.sheet({ title: m ? '里程碑' : '新的里程碑', focus: !m, body: () => [field('到那天要有什麼', input({ value: f.n, max: 30, raw: true, label: '到那天要有什麼', placeholder: '初稿、交屋、開幕', oninput: (t) => { f.n = t; } }), { error: bad }), field('哪一天', input({ type: 'date', value: f.at, label: '哪一天', onchange: (v) => { f.at = v; } }))],
    foot: () => [m && btn(null, app.run(async () => { l.close(); const { id: _, ...old } = m; await put(null); app.toast('刪掉了', { action: { label: '復原', run: () => put(old).catch((e) => app.stage.fail(e)) } }); }), { icon: 'trash', kind: 'bad', label: '刪掉', class: 'fit' }), m && btn(m.ok ? '還沒到' : '達成了', app.run(async () => { await put({ n: m.n, at: m.at, o: m.o || 0, ok: m.ok ? null : 1 }); l.close(); }), { class: 'fit' }), btn('儲存', app.run(async () => { const n = f.n.trim(); if (!n || !f.at) { bad = '寫一下到那天要有什麼。'; l.redraw.now(); return; } await put({ n, at: f.at, o: m?.o || 0, ...(m?.ok && { ok: 1 }) }); l.close(); }), { kind: 'main' })].filter(Boolean) });
}
/** 誰負責什麼 */
export async function roleSheet(ctx, person) { const { app, plan } = ctx, k = 'p:' + person.id, t = await app.stage.ask({ title: (person.me ? '我' : app.room.nameOf(person.id)) + '負責什麼', value: plan.p.data[k] || '', placeholder: '聯絡場地、記帳、拍照', max: 30, allowEmpty: true, raw: true }); if (t == null) return; app.store.save(plan.id, { data: { [k]: t.trim() || null } }, { force: true }).catch((e) => app.stage.fail(e)); }
/** 附上共享筆記的頁 */
export async function pagesSheet(ctx) {
  const { app, plan } = ctx; let q = '', pages = null, err = null; const l = app.stage.sheet({ title: '附上筆記', full: true, body: () => { if (err) return empty({ small: true, title: '筆記讀不到', text: err.message }); if (!pages) return h('p.prj-tip', { role: 'status' }, '正在找筆記…'); const t = q.trim().toLowerCase(), hit = pages.filter((x) => !t || x.title.toLowerCase().includes(t)); return [pages.length > 8 && finder({ value: q, placeholder: '找筆記', oninput: (v) => { q = v; l.redraw(); } }), hit.length ? list(hit.slice(0, 200).map((x) => { const on = !!plan.p.data['n:' + x.id]; return row({ key: x.id, icon: 'notebook-text', title: h('span', { 'data-no-hans': '' }, x.title || '沒有標題'), checked: on, onclick: app.run(async () => { await app.store.save(plan.id, { data: { ['n:' + x.id]: on ? null : (x.title || '沒有標題').slice(0, 40) } }, { force: true }); l.redraw(); }) }); })) : empty({ small: true, title: pages.length ? '沒有找到' : '這個聊天室還沒有筆記', text: pages.length ? null : '在「共享筆記」寫一頁，就能附在這裡。', action: pages.length ? null : { label: '打開共享筆記', kind: 'ghost', onclick: () => { l.close(); app.open('notes'); } } })]; } });
  try { const r = await rpc('mini', { p_room: app.room.id, p_app: 'notes', p_since: 0 }); pages = r.items.filter((x) => x.kind === 'page' && !x.gone).sort((a, b) => (a.changed < b.changed ? 1 : -1)); } catch (e) { err = e; } l.redraw();
}
/** 挑一張卡片（它要等哪一張） */
export function pickCard(ctx, x, done) {
  const { app, plan } = ctx; let q = ''; const l = app.stage.sheet({ title: '要等哪一張先做完', full: true, body: () => { const t = q.trim().toLowerCase(), all = plan.cards.filter((y) => y.id !== x.id && !x.data['b:' + y.id] && !plan.done(y)), hit = all.filter((y) => !t || y.title.toLowerCase().includes(t)); return [all.length > 8 && finder({ value: q, placeholder: '找卡片', oninput: (v) => { q = v; l.redraw(); } }), hit.length ? list(hit.slice(0, 100).map((y) => { const loop = plan.loops(x.id, y.id); return row({ key: y.id, title: h('span', { 'data-no-hans': '' }, y.title), sub: loop ? '它也在等這一張' : plan.col(y.state).n + (y.due ? '，' + md(plan.end(y)) + ' 到期' : ''), chevron: false, disabled: loop, onclick: () => { if (loop) { app.toast('它也在等這一張，這樣誰都不能先開始。'); return; } l.close(); done(y); } }); })) : empty({ small: true, title: all.length ? '沒有找到' : '沒有別的卡片可以等' })]; } });
}
/** 這週的進度：先寫好一段，改一改就能送 */
export function weekSheet(ctx) {
  const { app, plan } = ctx, s = app.store; let text = plan.week(), kept = false;
  const l = app.stage.sheet({ title: '這週的進度', full: true, body: () => h('div.prj-week', area({ value: text, rows: 12, tall: 420, max: 3000, label: '這週的進度', oninput: (t) => { text = t; } })), foot: () => [btn('複製', () => copy(text).then(() => app.toast('複製好了')), { class: 'fit' }), btn(kept ? '留好了' : '留在專案裡', app.run(async () => { await s.add('log', { parent: plan.id, body: text.trim(), data: { w: plan.today }, pos: s.now() }); kept = true; l.redraw(); app.toast('放進概要的「每週進度」了'); }), { class: 'fit', disabled: kept }), btn('發到聊天', app.run(async () => { const t = text.trim(); if (!t) throw new Error('寫幾個字再送。'); await sendText(app.host.at || app.room.id, t); l.close(); app.toast('發到聊天了'); }), { kind: 'main' })] });
}
export { PLANS };
