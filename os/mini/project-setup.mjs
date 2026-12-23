// 專案的範本、新增、設定（名稱、期限、欄、標籤、字數目標）、里程碑、文件。畫面在 project.mjs。
import { h, svg, icon, iconBtn, btn, row, list, section, field, input, area, time, clone } from '../social/kit.mjs';
import { rpc, uuid } from '../social/net.mjs';
import { MiniStore } from './store.mjs';
import * as M from './project-model.mjs';

const TONES = ['t7', 't0', 't4', 't3', 't5', 't1', 't2', 't6'], one = (t) => t.replace(/\s+/g, ' ').trim();
export const dueInput = (t) => (t == null ? '' : time.toInput(t, 'date'));
/** 期限只選到日：存成那一天的最後一分鐘，別的時區看也還是同一天前後 */
export const dueOf = (v) => { const t = time.fromKey(v); return Number.isNaN(t) ? null : t + 864e5 - 60000; };

// ---------- 範本的小圖：四種各有自己的樣子 ----------
const sketch = (n) => svg('svg', { viewBox: '0 0 60 76', 'data-so': '', 'aria-hidden': 'true', class: 's' + n },
  n === 2 && svg('path', { class: 'fill', d: 'M30 14c-9 0-14 6-14 14 0 9 6 15 14 15s14-6 14-15c0-8-5-14-14-14zM12 70c1-14 8-22 18-22s17 8 18 22z' }),
  svg('path', { d: n === 0 ? 'M30 13c-10 0-15 7-14 15M16 27c0 10 6 17 14 16M44 28c1-9-5-15-13-15M44 27c0 9-6 16-13 16M14 30h32M30 12v33M11 71c1-15 9-24 19-23M49 71c-1-15-8-23-18-23' : 'M30 14c-9 0-14 6-14 14 0 9 6 15 14 15s14-6 14-15c0-8-5-14-14-14zM16 27c5 0 10-3 12-8 3 5 9 8 16 8M12 71c1-14 8-23 18-23s17 9 18 23M25 47c1 3 9 3 10 0' }));
const art = {
  novel: () => h('span.pj-art.novel', [['第一章', '3,240'], ['第二章', '2,980'], ['第三章', '1,150']].map(([a, b]) => h('span', h('b', a), h('i'), h('small', b)))),
  pic: () => h('span.pj-art.pic', [0, 1, 2].map(sketch)),
  game: () => h('span.pj-art.game', [['劇本', 't4'], ['美術', 't3'], ['程式', 't0'], ['音樂', 't6'], ['企劃', 't1']].map(([n, t]) => h('span', { class: t }, n))),
  plain: () => h('span.pj-art.plain', [3, 2, 1].map((n) => h('span', Array.from({ length: n }, () => h('i')))))
};
export const gallery = (go) => h('div.pj-kinds', Object.entries(M.KINDS).map(([k, t]) => h('button.pj-kind', { key: k, onclick: () => go(k), 'aria-label': t.name + '，' + t.line }, art[k](), h('b', t.name), h('small', t.line))));

// ---------- 新增 ----------
export async function create(app, type) {
  const T = M.KINDS[type], f = { title: '', due: null, goal: T.data.goal ? String(T.data.goal) : '', n: 5 }; let err = '';
  const l = app.stage.sheet({ title: '新增' + T.name, focus: true, body: () => [
    field('名稱', input({ value: f.title, max: 60, placeholder: T.hint, oninput: (t) => { f.title = t; if (err) { err = ''; l.redraw(); } } }), { error: err }),
    field('預定完成（選填）', input({ type: 'date', value: dueInput(f.due), onchange: (t) => { f.due = dueOf(t); } })),
    type === 'novel' && field('目標字數', input({ value: f.goal, mode: 'numeric', max: 8, oninput: (t) => { f.goal = t; } })),
    type === 'novel' && field('先列幾章', input({ type: 'number', value: f.n, min: 0, mode: 'numeric', oninput: (t) => { f.n = t; } }))
  ], foot: [btn('建立', app.run(async () => {
    const title = one(f.title); if (!title) { err = '還沒取名字。'; l.redraw.now(); return; }
    const s = app.store, id = uuid(), goal = parseInt(String(f.goal).replace(/\D/g, ''), 10) || null, n = Math.max(0, Math.min(60, parseInt(f.n, 10) || 0));
    await s.add('project', { title, due: f.due, pos: s.before(s.list('project')), data: { ...clone(T.data), ...(T.data.goal ? { goal } : {}), from: time.dayKey(s.now()) } }, id);
    const first = [...(type === 'novel' ? Array.from({ length: n }, (_, i) => ({ kind: 'card', patch: { title: M.chapter(i), parent: id, state: 'a', pos: (i + 1) * 1024, data: goal && n ? { want: Math.round(goal / n / 100) * 100 } : {} } })) : []), ...(f.due ? [{ kind: 'stone', patch: { title: T.last, parent: id, due: f.due } }] : [])];
    if (first.length) await s.many(first); l.close(id);
  }), { kind: 'main' })] });
  return (await l.done) || null;
}

// ---------- 欄與標籤：一列一個，直接改名字 ----------
function editor(items, o, redraw) {
  return h('div.so-list', items.map((x, i) => h('div.pj-edit', { key: x.id },
    h('button.so-ib', { 'aria-label': '換顏色', class: x.t, onclick: () => { x.t = TONES[(TONES.indexOf(x.t) + 1) % TONES.length]; redraw(); } }, h('i')),
    h('input', { value: x.n, maxlength: 14, 'aria-label': o.name + '名稱', placeholder: '輸入名稱', oninput: (e) => { x.n = e.currentTarget.value; } }),
    o.end && h('button.end', { 'aria-pressed': !!x.end, onclick: () => { for (const y of items) y.end = y === x ? !x.end : false; redraw(); } }, icon('flag', 14), '終點'),
    iconBtn('arrow-up', '往前移', () => { items.splice(i - 1, 0, items.splice(i, 1)[0]); redraw(); }, { disabled: !i }), iconBtn('x', '拿掉', () => { items.splice(i, 1); redraw(); }, { disabled: items.length <= (o.min || 0) }))),
  items.length < o.max && h('button.so-row.bare', { onclick: () => { items.push({ id: M.sid(), n: '', t: TONES[items.length % TONES.length] }); redraw(); requestAnimationFrame(() => document.activeElement?.blur?.()); } }, icon('plus', 18), h('span.so-row-x', h('b', '新增' + o.name))));
}
const packed = (head, items, old) => { const out = Object.fromEntries(old.map((x) => [head + x.id, null])); items.forEach((x, i) => { out[head + x.id] = { n: one(x.n) || '未命名', t: x.t, o: i, ...(x.end ? { end: true } : {}) }; }); return out; };

/** 專案設定。only：'lanes' 只改欄 */
export function settings(app, id, { only, fail } = {}) {
  const s = app.store, p = s.get(id); if (!p) return; const oldL = M.lanes(p), oldG = M.tags(p), L = clone(oldL), G = clone(oldG), f = { title: p.title, body: p.body, due: p.due, goal: p.data.goal ? String(p.data.goal) : '', unit: p.data.unit || '' };
  const l = app.stage.sheet({ title: only === 'lanes' ? '編輯欄位' : '專案設定', full: only !== 'lanes', body: () => [
    only !== 'lanes' && [field('名稱', input({ value: f.title, max: 60, oninput: (t) => { f.title = t; } })), field('簡介', area({ value: f.body, max: 500, rows: 1, placeholder: '一句話說明', oninput: (t) => { f.body = t; } })), field('預定完成', input({ type: 'date', value: dueInput(f.due), onchange: (t) => { f.due = dueOf(t); } })),
      field('計量單位', input({ value: f.unit, max: 4, placeholder: '例如：字、頁、張', oninput: (t) => { f.unit = t; l.redraw(); } })), one(f.unit) && field('目標' + one(f.unit) + '數', input({ value: f.goal, mode: 'numeric', max: 9, placeholder: '選填', oninput: (t) => { f.goal = t; } }))],
    section(only === 'lanes' ? null : '看板的欄', { class: 'pj-sec' }, editor(L, { name: '欄', max: 10, min: 1, end: true }, () => l.redraw())),
    only !== 'lanes' && section('標籤', { class: 'pj-sec' }, editor(G, { name: '標籤', max: 16 }, () => l.redraw()))
  ], foot: [btn('儲存', app.run(async () => {
    const data = packed('l_', L, oldL); if (only !== 'lanes') Object.assign(data, packed('g_', G, oldG), { unit: one(f.unit) || null, goal: one(f.unit) ? parseInt(f.goal.replace(/\D/g, ''), 10) || null : null });
    if (only !== 'lanes' && !one(f.title)) throw new Error('名稱不能空白。');
    const home = L[0].id, lost = new Set(oldL.filter((x) => !L.some((y) => y.id === x.id)).map((x) => x.id)), moved = s.list('card', { parent: id }).filter((c) => lost.has(c.state));
    await s.save(id, { ...(only === 'lanes' ? {} : { title: one(f.title), body: f.body.trim(), due: f.due }), data }, { force: true }); if (moved.length) await s.many(moved.map((c) => ({ id: c.id, patch: { state: home } }))); l.close();
  }), { kind: 'main' })] });
  void fail; return l;
}

// ---------- 里程碑 ----------
export function stones(app, projectId, fail) {
  const s = app.store, lock = () => app.locked?.();
  const l = app.stage.sheet({ title: '里程碑', body: () => { const all = s.list('stone', { parent: projectId }).sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity)); return all.length ? h('div.so-list', all.map((x) => h('div.pj-stone', { key: x.id, class: x.state === 'done' && 'done' },
    h('button.tick', { role: 'checkbox', 'aria-checked': x.state === 'done', 'aria-label': '達成：' + x.title, disabled: lock(), onclick: () => reach(app, projectId, x).then(() => l.redraw(), fail) }, h('span.so-check', icon('check'))),
    h('button.open', { disabled: lock(), onclick: () => stone(app, projectId, x, fail).then(() => l.redraw()) }, h('b', x.title), h('small', x.due ? time.date(x.due) + (x.state === 'done' || M.until(x.due, s.now()).days >= 14 ? '' : '・' + M.until(x.due, s.now()).text) : '未排日期'))))) : h('p.pj-none', '重要的日子，例如初稿完成'); }, foot: () => (lock() ? [] : [btn('新增里程碑', () => stone(app, projectId, null, fail).then(() => l.redraw()), { kind: 'main' })]) });
  const off = s.on(() => l.redraw()); l.done.then(off); return l;
}
export async function reach(app, projectId, x) {
  const s = app.store, on = x.state !== 'done'; await s.save(x.id, { state: on ? 'done' : '' });
  if (on) { await s.add('log', { parent: projectId, title: x.title, data: { t: 'stone', stone: x.id } }); app.toast('達成：' + x.title, { action: { label: '發到聊天', run: () => app.share(s.get(projectId), x.title + '，達成').catch((e) => app.stage.fail(e)) } }); }
}
async function stone(app, projectId, x, fail) {
  const s = app.store, f = { title: x?.title || '', due: x?.due ?? null };
  const l = app.stage.sheet({ title: x ? '編輯里程碑' : '新增里程碑', focus: !x, body: () => [field('名稱', input({ value: f.title, max: 40, placeholder: '例如：初稿完成', oninput: (t) => { f.title = t; } })), field('日期', input({ type: 'date', value: dueInput(f.due), onchange: (t) => { f.due = dueOf(t); } }))],
    foot: [x && btn('刪除', app.run(async () => { await s.drop(x.id); l.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(fail) } }); }), { kind: 'bad', class: 'fit' }), btn('儲存', app.run(async () => { const title = one(f.title); if (!title) throw new Error('還沒取名字。'); if (x) await s.save(x.id, { title, due: f.due }); else await s.add('stone', { title, due: f.due, parent: projectId }); l.close(); }), { kind: 'main' })] });
  await l.done;
}

// ---------- 文件：連到同一個聊天室的筆記、參考板、表格，或一個網址 ----------
export const DOCS = { notes: ['筆記', 'notebook', 't1', 'page'], board: ['參考板', 'pin', 't5', 'board'], table: ['表格', 'table', 't6', 'sheet'], cowrite: ['共同創作', 'feather', 't5', 'work'], draw: ['共同畫板', 'brush', 't4', 'canvas'], url: ['網址', 'link', 't7'] };
export const link = (u) => { try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return x.protocol === 'https:' && x.hostname.includes('.') ? x.href : null; } catch { return null; } };
/** 打開別人貼的網址：只認 https，其他（javascript:、data: 之類）不開 */
export const visit = (app, u) => { const to = link(String(u)); if (to) window.open(to, '_blank', 'noopener,noreferrer'); else app.toast('這個網址不能打開。'); };
export async function addDoc(app, p, fail) {
  const s = app.store, put = (title, data) => s.add('doc', { title, parent: p.id, pos: s.after(s.list('doc', { parent: p.id })), data });
  const k = await app.stage.choose({ title: '新增文件', items: [{ id: 'new', icon: 'notebook', tone: 't1', title: '新筆記' }, { id: 'wall', icon: 'pin', tone: 't5', title: '新參考板' }, { id: 'old', icon: 'folder', tone: 't6', title: '選現有的' }, { id: 'url', icon: 'link', tone: 't7', title: '貼網址' }] });
  try {
    if (k === 'new' || k === 'wall') {
      const title = await app.stage.ask({ title: k === 'new' ? '筆記名稱' : '參考板名稱', placeholder: p.title, max: 60, allowEmpty: false, ok: '建立' }); if (!title) return; const id = uuid(), to = k === 'new' ? 'notes' : 'board';
      await rpc('mini_put', { p_room: app.room.id, p_app: to, p_kind: DOCS[to][3], p_id: id, p_item: { title }, p_ver: null }); await put(title, { app: to, item: id }); app.open(to, id);
    } else if (k === 'old') { const x = await existing(app, p.id); if (x) await put(x.title, { app: x.app, item: x.id }); }
    else if (k === 'url') { let good = ''; const u = await app.stage.ask({ title: '貼網址', placeholder: 'https://', max: 500, raw: true, mode: 'url', allowEmpty: false, ok: '下一步', check: (t) => { good = link(t); return good ? '' : '這不是能打開的網址（要 https）。'; } }); if (!u) return; const host = new URL(good).hostname.replace(/^www\./, ''), title = await app.stage.ask({ title: '顯示名稱', value: host, max: 60, allowEmpty: false }); if (title) await put(title, { u: good }); }
  } catch (e) { fail(e); }
}
async function existing(app, projectId) {
  let all = null, error = null; const used = new Set(app.store.list('doc', { parent: projectId }).map((d) => d.data.item)), keys = ['notes', 'board', 'table', 'cowrite', 'draw'];
  const l = app.stage.sheet({ title: '選現有的', body: () => { if (!all) return error ? h('p.so-lead', '現在讀不到，等一下再試。') : h('p.so-wait', '讀取中…'); const groups = keys.map((k) => [k, all.filter((x) => x.app === k)]).filter(([, a]) => a.length);
    return groups.length ? groups.map(([k, a]) => section(DOCS[k][0], { class: 'pj-sec' }, list(a.slice(0, 80).map((x) => row({ key: x.id, icon: DOCS[k][1], tone: DOCS[k][2], title: x.title || '未命名', sub: used.has(x.id) ? '已經加過' : '', disabled: used.has(x.id), chevron: false, onclick: () => l.close(x) }))))) : h('p.so-lead', '這個聊天室還沒有可以連的內容。'); } });
  Promise.allSettled(keys.map(async (k) => { const s = new MiniStore(app.room.id, k); try { await s.open(); return s.list(DOCS[k][3]).sort((a, b) => b.changed - a.changed).map((x) => ({ id: x.id, app: k, title: x.title })); } finally { s.close(); } })).then((r) => { all = r.flatMap((x) => x.value || []); error = !all.length && r.every((x) => x.status === 'rejected'); if (error) all = null; l.redraw(); });
  const r = await l.done; return r?.id ? r : null;
}
