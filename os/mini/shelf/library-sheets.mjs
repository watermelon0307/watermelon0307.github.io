// 共同坑單的面板：加一部、改一部、改進度、一起補的時間、抽一部、和我的坑單同步。
import { h, btn, iconBtn, textBtn, icon, input, area, field, chips, select, stepper, switchRow, list, row, time } from '../../social/kit.mjs';
import { KINDS, UNITS, kindName, stateName, unitOf as unitFor, verb } from '../../den/lib/base.mjs';
import { boot, find } from '../../den/lib/store.mjs';
import { pickPeople } from '../parts.mjs';
import { marks } from '../store.mjs';
import { addOnce, commit, dayField, draft, forget, pair, photo, seg } from './base.mjs';
import { frame } from './pit.mjs';
import { land } from './library-cut.mjs';
import { offCalendar, toCalendar } from './plan.mjs';
import { bringIn, setSync, syncing } from './sync.mjs';
import { WEEK, counts, cover, rec, rhythm, sessions, setMine, twin, unitOf, workId } from './work.mjs';

const tidy = (t) => String(t || '').replace(/\s+/g, ' ').trim(), whole = (t, most) => Math.min(most, Math.max(0, parseInt(String(t).replace(/\D/g, ''), 10) || 0));
const today = (app) => time.dayKey(app.store.now());

/** 加一部或改一部。加好了回傳那一部的 id，取消回 null */
export async function editWork(app, x, start) {
  const s = app.store, saved = !x && !start ? draft('library.' + app.room.id) : null, f = { title: '', body: '', kind: 'anime', total: '', unit: '', uname: '', by: '', y: '', alt: '', art: 0, cover: null, st: 'want', p: '', ...(x ? { title: x.title, body: x.body, ...x.data, ...start } : start || saved?.get() || {}) };
  let more = !!(x || f.by || f.y || f.alt || f.body), late = 0, dirty = false, done = false, hint = null; const kept = f.cover;
  const set = (k, v) => { f[k] = v; dirty = true; saved?.set({ ...f }); }, soon = () => { clearTimeout(late); late = setTimeout(() => { hint = x ? null : find({ title: f.title, alt: '' }).find((w) => !w.private) || null; l.redraw(); }, 240); };
  if (!x) boot().then(() => l.redraw(), () => {});
  const shown = () => ({ title: tidy(f.title) || '作品', data: { ...f } }), num = () => counts({ ...shown(), marks: [] }), u = () => unitOf(shown());
  const l = app.stage.sheet({ title: x ? '改作品' : '加作品', full: true, focus: x ? false : '#library-title', onClose: () => { clearTimeout(late); if (!done && x && dirty) app.toast('改的還沒存', { action: { label: '接著改', run: () => editWork(app, x, f) } }); }, body: () => [
    h('div.library-form', { key: 'pit' }, land(620, 116, 142), h('span.sign', cover(shown(), 70)), h('span.fr', frame(64)), h('span.b', f.cover ? btn('拿掉照片', () => { set('cover', null); l.redraw(); }, { small: true }) : btn('換一張', () => { set('art', (+f.art || 0) + 1); l.redraw(); }, { small: true, icon: 'refresh' }), btn(f.cover ? '換照片' : '用照片', app.run(async () => { const p = await photo(app, { ratio: f.kind === 'music' || f.kind === 'drama' ? 1 : .72, title: '裁成封面', side: 640 }); if (p) { set('cover', p.id); l.redraw(); } }), { small: true, icon: 'image' }))),
    !x && !f.title && list(row({ key: 'mine', icon: 'library', tone: 't4', title: '從我的坑單挑', onclick: app.run(async () => { const r = await bringIn(app); if (!r) return; done = true; app.toast(r.n > 1 ? '帶進來 ' + r.n + ' 部' : '帶進來了'); l.close(r.n > 1 ? null : r.list[0].id); }) })),
    field('名稱', area({ id: 'library-title', value: f.title, max: 120, rows: 1, label: '名稱', placeholder: '葬送的芙莉蓮', oninput: (t) => { set('title', t); soon(); } })),
    hint && hint.title && !x ? h('button.library-hint', { key: 'hint', onclick: () => { Object.assign(f, { title: hint.title, kind: hint.kind, total: hint.total || '', unit: hint.unit || '', uname: hint.unit_name || '', by: hint.creator || '', y: hint.year ? String(hint.year) : '', alt: hint.alt || '', art: hint.art || 0, st: ['want', 'doing', 'done'].includes(hint.state) ? hint.state : 'doing', p: hint.progress || '' }); hint = null; dirty = true; l.redraw(); } }, icon('library'), h('span', '你的坑單有《' + hint.title + '》'), h('b', '照著填')) : null,
    field('哪一類', chips(KINDS.map(([k, t]) => [k, t]), f.kind, (k) => { set('kind', k); if (!f.uname) set('unit', ''); l.redraw(); }, { label: '哪一類' })),
    num() || f.total ? pair(field('一共幾' + (f.unit === 'custom' ? '格' : u()), input({ value: f.total || '', max: 5, mode: 'numeric', label: '一共多少', placeholder: '不知道就空著', oninput: (t) => set('total', t) })), field('怎麼算', select(UNITS.map(([k, t]) => [k, t]), f.unit || unitFor(f.kind), (k) => { set('unit', k); l.redraw(); }, { label: '進度的單位' }))) : null,
    f.unit === 'custom' && field('自己的單位', input({ value: f.uname, max: 6, label: '自己的單位', placeholder: '季、關、%', oninput: (t) => set('uname', t) })),
    !x && field('我的進度', seg([['want', stateName('want', f.kind)], ['doing', stateName('doing', f.kind)], ['done', stateName('done', f.kind)]], f.st, (k) => { set('st', k); l.redraw(); }, { name: 'library-st', label: '我的進度' })),
    !x && f.st === 'doing' && num() && field('看到第幾' + u(), input({ value: f.p, max: 5, mode: 'decimal', label: '看到第幾' + u(), oninput: (t) => set('p', t) })),
    !more && textBtn('多寫一點', () => { more = true; l.redraw(); }, { key: 'more' }),
    more && [field('作者或製作', input({ value: f.by, max: 60, label: '作者或製作', oninput: (t) => { set('by', t); soon(); } })), pair(field('年份', input({ value: f.y, max: 9, mode: 'numeric', label: '年份', oninput: (t) => set('y', t) })), field('別的名字', input({ value: f.alt, max: 120, raw: true, label: '別的名字', oninput: (t) => set('alt', t) }))), field('備註', area({ value: f.body, max: 1000, label: '備註', placeholder: '從哪一季開始、要跳過哪幾集', oninput: (t) => set('body', t) }))]
  ], foot: () => [btn(x ? '儲存' : '加進坑單', app.run(async () => {
    const title = tidy(f.title); if (!title) { l.body.querySelector('#library-title')?.focus(); throw new Error('先寫名稱。'); }
    if (f.unit === 'custom' && !tidy(f.uname)) throw new Error('自己的單位還沒寫。');
    const item = { title, body: String(f.body || '').trim(), data: { kind: f.kind, total: whole(f.total, 99999) || null, unit: f.unit && f.unit !== unitFor(f.kind) ? f.unit : null, uname: f.unit === 'custom' ? tidy(f.uname) : null, by: tidy(f.by) || null, y: tidy(f.y) || null, alt: tidy(f.alt) || null, art: +f.art || null, cover: f.cover || null } };
    if (x) { await commit(app, x, item); if (kept && kept !== f.cover) forget(kept); done = true; l.close(x.id); return; }
    const old = twin(s, { title, alt: item.data.alt, kind: f.kind }); let id = workId(app.room.id, title, f.kind);
    if (old) { const go = await app.stage.choose({ title: '坑單裡有《' + old.title + '》了', items: [{ id: 'open', icon: 'library', title: '看那一部' }, { id: 'new', icon: 'plus', title: '這是另一部，還是要加' }] }); if (!go) return; if (go === 'open') { done = true; saved?.clear(); l.close(old.id); return; } id = undefined; }
    const got = await addOnce(s, 'work', item, id); done = true; saved?.clear(); await setMine(app, got, f.st === 'doing' ? { s: 'doing', p: Math.max(0, parseFloat(f.p) || 0) } : { s: f.st }).catch(() => {}); l.close(got.id);
  }), { kind: 'main' })] });
  return (await l.done) || null;
}

/** 看到哪了：一個大大的數字，加減或直接打 */
export async function askAt(app, x, put) {
  const r = rec(x, app.me), total = +x.data.total || 0, u = unitOf(x); let n = r.p;
  const set = (m, typed) => { n = Math.max(0, Math.min(total || 99999, Math.round(m * 10) / 10)); if (!typed) l.redraw(); };
  const l = app.stage.sheet({ title: verb(x.data.kind) + '到哪了', body: () => h('div.library-at', iconBtn('minus', '少一' + u, () => set(n - 1), { disabled: n <= 0 }), h('span', h('input', { type: 'text', inputmode: 'decimal', value: String(n), maxlength: 6, 'aria-label': '第幾' + u, onfocus: (e) => e.currentTarget.select(), oninput: (e) => { const t = parseFloat(e.currentTarget.value); if (Number.isFinite(t)) set(t, true); } }), h('small', u + (total ? '，共 ' + total : ''))), iconBtn('plus', '多一' + u, () => set(n + 1), { disabled: !!total && n >= total })),
    foot: () => [total ? btn('全部' + verb(x.data.kind) + '完了', app.run(async () => { l.close(); await put(total); })) : null, btn('記下來', app.run(async () => { l.close(); if (n !== r.p) await put(n); }), { kind: 'main' })].filter(Boolean) });
  return l.done;
}

// ---------- 一起補 ----------
const names = (x) => Array.from({ length: 8 }, (_, i) => 'work:' + x.id + ':' + i);
/** 時間表排進共同日程：一個星期幾一筆，每天的就一筆。別人排的改不動，回 false */
async function toDays(app, x, p, had) {
  const l = sessions({ ...x, data: { ...x.data, plan: p } }), every = p.d.length === 7, want = every ? [7] : p.d, all = names(x), last = l[l.length - 1]?.day; let ok = true;
  for (const k of had || []) if (!want.includes(k)) ok = (await offCalendar(app, all[k]).catch(() => false)) && ok;
  for (const k of want) {
    const mine = every ? l : l.filter((q) => new Date(Date.parse(q.day)).getUTCDay() === k); if (!mine.length) { if (had?.includes(k)) await offCalendar(app, all[k]).catch(() => {}); continue; }
    const r = await toCalendar(app, all[k], { title: '一起補《' + x.title + '》', body: rhythm({ ...x, data: { ...x.data, plan: p } }), day: mine[0].day, time: p.at, minutes: Math.min(600, p.n * 26), who: app.room.people.length < 13 ? app.room.people.map((q) => q.id) : null, repeat: mine.length > 1 ? (every ? 'day' : 'week') : null, stop: +x.data.total ? mine[mine.length - 1].day || last : null, skip: p.skip, back: x.data.plan?.skip }); ok = r !== false && ok;
  }
  return ok;
}
export async function planWork(app, x) {
  const s = app.store, old = x.data.plan, now = today(app), ps = app.room.people.map((p) => rec(x, p.id)).filter((r) => r.s && r.s !== 'done').map((r) => r.p), total = +x.data.total || 0, u = unitOf(x);
  const f = old ? { ...old, d: [...old.d] } : { d: [5], n: byTen(x) ? 2 : 1, from: now, at: '21:00', base: ps.length ? Math.min(...ps) : 0 }; let cal = old ? !!old.cal : true;
  const look = () => ({ ...x, data: { ...x.data, plan: { ...f, skip: old?.skip } } }), l = app.stage.sheet({ title: '一起補', full: false, body: () => { const p = look(), t = f.d.length && f.from ? sessions(p) : [], end = t[t.length - 1]; return [
    field('星期幾', h('div.library-week', { role: 'group', 'aria-label': '星期幾' }, [1, 2, 3, 4, 5, 6, 0].map((k) => h('button', { key: k, 'aria-pressed': f.d.includes(k), 'aria-label': '星期' + WEEK[k], onclick: () => { f.d = f.d.includes(k) ? f.d.filter((q) => q !== k) : [...f.d, k]; l.redraw(); } }, WEEK[k])))),
    h('div.shelf-pair', field('一次幾' + u, stepper(f.n, (n) => { f.n = n; l.redraw(); }, { min: 1, max: 50, label: '一次幾' + u })), field('從第幾' + u + '開始', stepper(f.base + 1, (n) => { f.base = n - 1; l.redraw(); }, { min: 1, max: total || 9999, label: '從第幾' + u + '開始' }))),
    pair(dayField('哪天開始', f.from, (v) => { f.from = v; l.redraw(); }), field('幾點', input({ type: 'time', value: f.at || '', label: '幾點', onchange: (v) => { f.at = v; } }))),
    h('p.library-sum', { key: 'sum', 'aria-live': 'polite' }, !f.d.length ? '選一下星期幾。' : !t.length ? '這樣排不到半' + u + '，看一下開始的地方。' : [h('b', rhythm(p)), total ? '，' + time.date(time.fromKey(end.day)) + '補完，一共 ' + t.length + ' 次。' : '，第一次是' + time.day(time.fromKey(t[0].day)) + '。']),
    list(switchRow({ icon: 'calendar', tone: 't3', title: '放進共同日程', on: cal, onchange: (v) => { cal = v; } }))
  ]; }, foot: () => [old && btn('先不排了', app.run(async () => { const had = old.cal || []; await s.save(x.id, { data: { plan: null } }, { force: true }); l.close(); let ok = true; for (const k of had) ok = (await offCalendar(app, names(x)[k]).catch(() => false)) && ok; app.toast(ok ? '拿掉了' : '拿掉了。日程裡別人排的那幾筆，要請他刪'); }), { class: 'fit' }), btn(old ? '改好了' : '排進去', app.run(async () => {
    const p = look(), t = f.d.length && !Number.isNaN(time.fromKey(f.from)) ? sessions(p) : []; if (!f.d.length) throw new Error('先選星期幾。'); if (!t.length) throw new Error('這樣排不到，看一下從哪裡開始。');
    const plan = { d: f.d, n: f.n, from: f.from, at: f.at || null, base: f.base, ...(old?.skip ? { skip: old.skip } : {}), ...(cal ? { cal: f.d.length === 7 ? [7] : f.d } : {}) };
    await s.save(x.id, { data: { plan } }, { force: true }); l.close(true); let ok = true; if (cal) ok = await toDays(app, x, plan, old?.cal); else for (const k of old?.cal || []) ok = (await offCalendar(app, names(x)[k]).catch(() => false)) && ok;
    app.toast(ok ? rhythm({ ...x, data: { ...x.data, plan } }) + '，排好了' : '坑單排好了。共同日程那一筆是別人排的，要請他改', ok ? { action: { label: '發到聊天', run: () => app.share(x, '一起補《' + x.title + '》，' + rhythm({ ...x, data: { ...x.data, plan } })).catch((e) => app.stage.fail(e)) } } : {});
  }), { kind: 'main' })].filter(Boolean) });
  return l.done;
}
const byTen = (x) => ['anime', 'series', 'manga'].includes(x.data.kind || '');
/** 這次先停：那一天跳過，後面的集數往後延；日程也跟著改 */
export async function skipDay(app, x, day) {
  const s = app.store, was = x.data.plan.skip || [], put = async (skip) => { const y = s.get(x.id), p = { ...y.data.plan }; if (skip.length) p.skip = skip.slice(-40); else delete p.skip; await s.save(x.id, { data: { plan: p } }, { force: true }); if (p.cal) await toDays(app, y, p, p.cal); };
  await put([...was, day]); app.toast('這次先停，後面往後延', { action: { label: '復原', run: () => put(was).catch((e) => app.stage.fail(e)) } });
}

/** 抽一部：從大家都還沒看的裡面 */
export async function drawWork(app) {
  const s = app.store, f = { who: app.room.direct ? app.room.people.map((p) => p.id) : [app.me], kind: '' }; let got = null, last = [];
  const free = () => s.list('work', { where: (x) => f.who.every((p) => ['', 'want'].includes(rec(x, p).s)) }), pool = () => free().filter((x) => !f.kind || (x.data.kind || 'other') === f.kind);
  const spin = () => { const all = pool(), rest = all.filter((x) => !last.includes(x.id)), from = rest.length ? rest : all; if (!rest.length) last = []; if (!from.length) { got = null; return; } const w = from.map((x) => 1 + marks(x, 'want').filter((m) => f.who.includes(m.p)).length * 2); let n = Math.random() * w.reduce((a, b) => a + b, 0); got = from[from.findIndex((_, i) => (n -= w[i]) < 0)] || from[0]; last.push(got.id); };
  const again = () => { got = null; last = []; l.redraw(); l.foot(foot()); }, l = app.stage.sheet({ title: '抽一部', body: () => { const all = free(), kinds = KINDS.filter(([k]) => all.some((x) => (x.data.kind || 'other') === k)); return [
    h('div.library-draw', { key: got ? got.id + last.length : 'none', class: !got && 'wait' }, land(620, 150, 196), h('span.sign', got ? cover(got, 92) : h('span.q', { 'aria-hidden': 'true' })), h('span.fr', frame(82)), got ? h('span.tx', h('b', { 'data-no-hans': '' }, got.title), h('small', [kindName(got.data.kind || 'other'), +got.data.total ? '共 ' + got.data.total + ' ' + unitOf(got) : '', got.data.y].filter(Boolean).join('　'))) : null),
    !app.room.direct && field('誰要一起', pickPeople(app.room, f.who, (v) => { f.who = v; again(); })), kinds.length > 1 && field('哪一類', chips([['', '都可以'], ...kinds], f.kind, (k) => { f.kind = k || ''; again(); }, { label: '哪一類' })), !pool().length ? h('p.so-lead', all.length ? '這一類都開始看了。' : '坑單裡的都開始看了，先加幾部。') : null
  ]; } }), foot = () => { const n = pool().length; return got ? [btn('再抽一次', () => { spin(); l.redraw(); }, { disabled: n < 2 }), btn('就挖這部', () => l.close(got.id), { kind: 'main', icon: 'pickaxe' })] : [btn('抽', () => { spin(); l.redraw(); l.foot(foot()); }, { kind: 'main', icon: 'shuffle', disabled: !n })]; };
  l.foot(foot()); return (await l.done) || null;
}

/** 和我的坑單同步：這個聊天室的開關 */
export async function syncSheet(app, onchange) {
  const id = app.room.id, l = app.stage.sheet({ title: '和我的坑單同步', body: () => [list(switchRow({ icon: 'repeat', tone: 't2', title: '兩邊對進度', on: syncing(id), onchange: async (v) => { await setSync(id, v); onchange(v); l.redraw(); } })), h('ul.library-why', h('li', '在這裡改了進度，我的坑單跟著改。反過來也是。'), h('li', '標成只有自己看得到的作品，不會送到這裡。'), h('li', '只動我自己的紀錄，隨時可以關掉。'))], foot: () => [btn('從我的坑單帶幾部進來', app.run(async () => { const r = await bringIn(app); if (r) { l.close(); app.toast('帶進來 ' + r.n + ' 部'); } }), { icon: 'library' })] });
  return l.done;
}
