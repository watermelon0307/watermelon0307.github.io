// 造物：寫著「今年、這個月、這週、今天」的數字只算那一段；看完那天會自己補，補不到的說得出有幾筆
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import '../../chizu/core/kinds.mjs';
import { store, ready } from '../../chizu/core/store.mjs';
import { moreReady, runTool } from '../../chizu/core/registry.mjs';
import { today, addDays } from '../../chizu/core/time.mjs';
import { list, walk } from '../../chizu/genesis/spec.mjs';
import { finishOf } from '../../chizu/genesis/stamp.mjs';
import { normalizeApp } from '../../chizu/genesis/normalize.mjs';
import { installApp, specOf, appTables } from '../../chizu/genesis/install.mjs';
import { Runtime, quietUI } from '../../chizu/genesis/runtime.mjs';
import { queryRows, calcOf, groupRows } from '../../chizu/genesis/scope.mjs';
import { TEMPLATES } from '../../chizu/modules/genesis/templates/index.mjs';
import { composeDraft, buildDraft } from '../../chizu/modules/genesis/generate/compose.mjs';
import { planChange, tryChanges, applySpec } from '../../chizu/modules/genesis/apps/change.mjs';

before(async () => { await ready; await import('../../chizu/modules/genesis/module.mjs'); await moreReady(); });
after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
const SPAN = /今年|這一年|年度|這個月|本月|這週|這一週|本週|今天|今日/, LONG_AGO = addDays(today(), -400), specs = TEMPLATES.map((t) => [t.name, normalizeApp(t.make()).spec]);
const made = ['咖啡豆收藏，記產地、購買日期、價格、評分，還有年度回顧和統計', '跑步紀錄，記日期、公里數、心得，還有年度回顧'].map((s) => [s, normalizeApp(buildDraft(composeDraft(s)).spec).spec]), rest = () => new Promise((ok) => setTimeout(ok, 0));

/** 一年多前的資料：每個選項各一筆，日期都是那時候，數字填大一點，勾的都勾起來 */
function oldRows(t) {
  const value = (f, o) => (f.options ? (f.type === 'multi' ? [o?.name] : o?.name) : { date: LONG_AGO, datetime: LONG_AGO + 'T10:00', number: 977, currency: 977000, duration: 977, progress: 97, percent: 97, rating: f.max || 5, check: true, tags: ['很久以前'] }[f.type]);
  const picks = t.fields.filter((f) => f.options?.length), n = Math.max(1, ...picks.map((f) => f.options.length)); return Array.from({ length: n }, (_, i) => ({ title: `很久以前 ${i + 1}`, ...Object.fromEntries(t.fields.map((f) => [f.id, value(f, f.options?.[i % f.options.length])]).filter(([, v]) => v !== undefined)) }));
}
/** 畫面上寫著「今年…」的每一個數字 → Map(哪一格, 算出來的值) */
function timed(spec, rows) {
  const rt = new Runtime({ spec, memory: true, rows, ui: quietUI() }), out = new Map(), at = (v) => { try { return rt.resolve(v, { locals: {} }); } catch { return '算不出來'; } }, says = (v) => typeof v === 'string' && SPAN.test(v.replace(/\{\{.*?\}\}/g, ''));
  for (const s of [...spec.pages, ...spec.dialogs]) walk(list(s.children), (n, info) => {
    const p = n.props || {}, due = JSON.stringify(n.data?.filter || '').includes('"lte"'), none = /(?:今天|今年|這週|這個月).{0,5}(?:還沒|沒有|還是白的)/.test(p.empty || '') && !due && p.empty, beside = n.data?.calc && !n.data.group && !p.label && !p.title && list(info.parent?.children).flatMap((x) => [x.props?.text, x.props?.label]).find(says),
      name = [p.label, p.title, p.text, p.sub].find(says) || none || ((n.data?.calc || n.data?.group || n.type === 'ranking') && /今年|年度/.test(s.title) && s.title) || beside, box = info.parent && [info.parent.props?.title, info.parent.props?.text].find(says), key = `${s.title}／${n.type}／${name || box || ''}／${n.id}`;
    for (const x of list(p.items)) if (says(x?.label)) out.set(`${key}／${x.label}`, at(x.value));
    if (!name) return; for (const k of ['value', 'text', 'sub', 'title', 'label']) if (typeof p[k] === 'string' && p[k].includes('{{') && !p[k].includes('{{item.') && !p[k].includes('{{record.')) out.set(`${key}／${k}`, at(p[k]));
    const src = n.data?.table && rt.table(n.data.table); if (!src || spec.tables.find((t) => t.id === n.data.table)?.kind) return; const { items } = queryRows(src, n.data, at), d = n.data; out.set(key, d.group ? JSON.stringify(groupRows(src, items, d, at).map((g) => [g.name, g.value]).filter(([, v]) => v)) : d.calc ? calcOf(src, items, d, at) : items.length);
  }); return out;
}
test('每個骨架：加了去年的資料，寫著「今年、這個月、這週、今天」的數字都不變', () => {
  const bad = []; let seen = 0; for (const [name, spec] of [...specs, ...made]) {
    const base = Object.fromEntries(spec.tables.filter((t) => !t.kind).map((t) => [t.id, list(t.rows)])), more = Object.fromEntries(spec.tables.filter((t) => !t.kind).map((t) => [t.id, [...list(t.rows), ...oldRows(t)]])), a = timed(spec, base), b = timed(spec, more); seen += a.size;
    for (const [k, v] of a) if (JSON.stringify(v) !== JSON.stringify(b.get(k))) bad.push(`${name}：${k.split('／').filter((x) => !/^n_/.test(x)).join('／')} ${JSON.stringify(v)} → ${JSON.stringify(b.get(k))}`);
  } assert.deepEqual(bad, []); assert.ok(seen > 24, `只看到 ${seen} 個數字`);
});
test('狀態變成完成的那一刻補上日期：新增時直接選也補，自己填的不蓋，只改別的不補', async () => {
  const pairs = [...specs, ...made].flatMap(([name, spec]) => spec.tables.filter((t) => !t.kind && finishOf(t)).map((t) => [name, spec, t, finishOf(t)])); assert.ok(pairs.length >= 5, '有「狀態＋完成日」的骨架'); const bad = [];
  for (const [name, spec, t, { state, done, date }] of pairs) {
    const rt = new Runtime({ spec, memory: true, rows: { [t.id]: [] }, ui: quietUI() }), src = () => rt.table(t.id), yes = done ? done[0] : true, no = done ? state.options.find((o) => !done.includes(o.name))?.name : false, need = Object.fromEntries(t.fields.filter((f) => f.required).map((f) => [f.id, f.type === 'date' ? today() : f.options ? f.options[0].name : 1])), add = (v) => { const r = src().create({ title: '試', ...need, ...v }); return r.id || r; }, at = (id) => src().get(src().item(id), date.id) || '';
    const now = add({ [state.id]: yes }), later = add({ [state.id]: no }), mine = add({ [state.id]: yes, [date.id]: LONG_AGO }); await rest(); await rest(); if (at(now) !== today()) bad.push(`${name}：新增就選「${done?.[0] || state.name}」沒有補日期`); if (at(later)) bad.push(`${name}：還沒完成就補了日期`); if (at(mine) !== LONG_AGO) bad.push(`${name}：蓋掉自己填的日期`);
    src().set(later, state.id, yes); await rest(); await rest(); if (at(later) !== today()) bad.push(`${name}：改成完成沒有補日期`); src().set(later, date.id, ''); await rest(); src().set(later, 'title', '只改名字'); await rest(); await rest(); if (at(later)) bad.push(`${name}：只改名字卻補了日期`);
  } assert.deepEqual(bad, []);
});
test('規格的例子：改成芋泥紫、新增年度觀影報告，報告裡有數字；直接加一筆看完的也算進去', async () => {
  const app = installApp(normalizeApp(TEMPLATES.find((t) => t.id === 'anime').make()).spec, { rows: true }), said = '把首頁改成芋泥紫風格，再新增年度觀影報告，收藏卡片要可以自訂封面。', p = await planChange(app, said, { model: false }); assert.deepEqual(p.changes.map((c) => c.title), ['換成「芋泥」', '多一頁「年度觀影報告」']); assert.match(p.have.join(), /封面/); assert.deepEqual(p.left, []);
  const { spec } = tryChanges(p.spec, p.changes, {}, app); await applySpec(app.id, { ...spec, version: '1.1.0' }); const now = store.peek(app.id), t = appTables(now).find((x) => !x.kind), page = specOf(now).pages.find((x) => x.title === '年度觀影報告'), nodes = []; walk(page.children, (n) => { nodes.push(n); });
  const n = () => { const stat = nodes.find((x) => x.type === 'stat'), src = appTables(store.peek(app.id)).find((x) => !x.kind).source; return calcOf(src, queryRows(src, stat.data, (v) => v).items, stat.data, (v) => v); }, first = n(); assert.ok(first >= 1, '一開始就有看完的那一筆');
  const made = await runTool('app_add_record', { app: app.id, records: [{ 名稱: '海邊的信', 狀態: '已看完' }] }, { source: 'user' }); assert.equal(t.source.get(store.peek(made.ids[0]), 'finished'), today()); assert.equal(n(), first + 1);
  const want = await runTool('app_add_record', { app: app.id, records: [{ 名稱: '山的那一邊', 狀態: '想看' }] }, { source: 'user' }), day = () => t.source.get(store.peek(want.ids[0]), 'finished') || ''; assert.equal(day(), ''); await runTool('app_update_record', { app: app.id, ids: want.ids, set: { 狀態: '已看完' } }, { source: 'user', confirm: async () => true }); assert.equal(day(), today()); assert.equal(n(), first + 2);
  t.source.create({ title: '忘了哪天看的', status: '已看完' }); const rt = new Runtime({ spec: specOf(store.peek(app.id)), memory: true, rows: { works: [{ title: '忘了', status: '已看完' }, { title: '還沒看', status: '想看' }] }, ui: quietUI() }), ask = nodes.find((x) => x.type === 'button' && /沒有日期/.test(x.props.text)); assert.equal(rt.resolve(ask.props.text, { locals: {} }), '有 1 筆沒有日期，沒有算進來'); assert.ok(specOf(now).dialogs.some((d) => d.id === ask.on.click[0].dialog), '按下去要有地方補');
});
test('在內頁按「已看完」也一樣：空著的補今天，自己填過日期的不蓋掉', async () => {
  const bad = []; for (const [name, spec] of specs) for (const t of spec.tables) { const p = !t.kind && finishOf(t); if (!p) continue; const lists = spec.actions.map((a) => a.steps); for (const s of [...spec.pages, ...spec.dialogs]) walk(list(s.children), (n) => { lists.push(...Object.values(n.on || {})); }); for (const l of lists) { const text = JSON.stringify(l); if (text.includes(`"${p.date.id}":"{{today}}"`) && !text.includes(`.${p.date.id} = `)) bad.push(`${name}：${text.slice(0, 160)}`); } } assert.deepEqual(bad, [], '步驟裡不能不看有沒有填就把日期寫成今天');
  const spec = specs.find(([n]) => n === '動漫收藏館')[1], rt = new Runtime({ spec, memory: true, rows: { works: [{ title: '有填', status: '觀看中', finished: LONG_AGO }, { title: '沒填', status: '觀看中' }] }, ui: quietUI() }), src = () => rt.table('works'), at = (t) => { const o = src().items.find((x) => x.title === t); return src().get(o, 'finished') || ''; };
  for (const o of [...src().items]) await rt.play([{ do: 'update', table: 'works', id: o.id, values: { status: '已看完' } }], { locals: {} }); await rest(); await rest(); assert.deepEqual([at('有填'), at('沒填')], [LONG_AGO, today()]);
  const books = new Runtime({ spec: specs.find(([n]) => n === '讀書角')[1], memory: true, ui: quietUI() }), b = () => books.table('books'), one = b().create({ title: '試讀', state: '在讀', pages: 100 }); await books.play([{ do: 'update', table: 'books', id: one.id, values: { state: '讀完' } }], { locals: {} }); await rest(); await rest(); assert.equal(b().get(b().item(one.id), 'finish'), today());
});
