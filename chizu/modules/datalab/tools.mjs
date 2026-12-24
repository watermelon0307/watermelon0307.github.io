// 工具真正做事的地方：找到是哪一份，讀進來，算完就放掉。
import { store } from '../../core/store.mjs';
import { route } from '../../core/router.mjs';
import { titleOf, routeOf, canShareWithAI } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Caller } from './client.mjs';
import { fileOf } from './own.mjs';
import { sayStep, checkSteps } from './engine/steps.mjs';
import { show, TYPES } from './engine/frame.mjs';
import { doubt } from './engine/say.mjs';
import { gist, num } from './parts.mjs';

const say = (t) => { throw new Error(t); }, KINDS = ['dataset', 'sheet', 'collection'];
function pick(id, ctx) {
  const now = route.peek(), open = now.id === 'datalab' && now.path?.[0], at = id || open || (ctx?.ids || []).find((x) => KINDS.includes(store.peek(x)?.kind)), o = (at && store.peek(at)) || (id && KINDS.map((k) => store.all(k).find((x) => titleOf(x) === id)).find(Boolean)); if (!o || o.deletedAt || !KINDS.includes(o.kind)) say(id ? '找不到這份資料' : '要看哪一份資料？先打開一份，或告訴我名字');
  if (ctx?.source === 'ai' && !canShareWithAI(o)) say('這份資料設成不給芝芝看'); return o;
}
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
async function using(o, fn) {
  const live = typeof window !== 'undefined' && window.__lab?.id === o.id && window.__lab; if (live) { await live.ready(); if (live.trouble.peek()) say(live.trouble.peek().text); return fn(live.calls); } const c = new Caller();
  try { if (o.kind !== 'dataset') await c.run('load', { name: '資料.csv', bytes: await bytesOf(await fileOf(o)) }); else for (const p of [{ ...o.file, id: 'main' }, ...(o.parts || [])]) { const b = await blobs.blob(p.blob); if (!b) say(`「${p.name}」不在這台裝置上`); await c.run('load', { id: p.id, name: p.name, sheet: p.sheet, header: p.header, bytes: await bytesOf(b) }); } return await fn(c); } finally { c.end(); }
}
const on = (o) => (o.steps || []).filter((s) => !s.off), rowsOf = (t, max) => t.rows.slice(0, max).map((r) => Object.fromEntries(t.cols.map((c, i) => [c.name, show(r[i], c)])));

export async function analyze({ data, question, steps, limit = 50 }, ctx) {
  const o = pick(data, ctx); return using(o, async (c) => {
    const base = await c.run('run', { steps: on(o) }), open = routeOf(o), ids = [o.id], max = Math.min(200, Math.max(1, limit));
    if (steps?.length) { const r = await c.run('ask', { steps: on(o), spec: { steps, look: { type: 'table' } } }); return { message: `算好了，共 ${num(r.table.n)} 列${r.warn.length ? `。${r.warn[0]}` : ''}`, data: { 做法: r.spec.steps.map((s) => sayStep(s)), 結果: rowsOf(r.table, max) }, ids, open }; }
    if (question) { const r = await c.run('ask', { steps: on(o), q: question }); if (!r) say(`聽不懂這個問法。可以給 steps，欄位有：${base.cols.map((x) => x.name).join('、')}`); return { message: r.text + (doubt(r.spec) && `（${doubt(r.spec)}，先照其他的算）`), data: { 做法: r.spec.steps.map((s) => sayStep(s)), 結果: rowsOf(r.table, max) }, ids, open }; }
    const p = base.profile; return { message: `「${titleOf(o)}」有 ${num(p.n)} 列、${p.cols.length} 欄${p.tips.length ? `，有 ${p.tips.length} 個地方可以整理` : ''}`, data: { 欄位: p.cols.map((x) => ({ 欄名: x.name, 種類: TYPES[x.type], 內容: gist(x), 空白: x.miss })), 重複的列: p.dup, 可以整理: p.tips.map((t) => t.text), 可以問: base.ideas }, ids, open };
  });
}
async function plan({ data, auto, steps }, ctx) {
  const o = pick(data, ctx); return using(o, async (c) => { const base = await c.run('run', { steps: on(o) }); let list = [], bad = []; if (steps?.length) { const r = checkSteps(steps, base.cols); list = r.steps; bad = r.bad; if (!list.length) say(bad[0] || '沒有看得懂的步驟'); } else if (auto !== false) { list = base.profile.tips.filter((t) => t.safe).map((t) => t.step); if (!list.length) say('看起來很乾淨，沒有可以自動整理的地方'); } const next = list.map((s) => ({ id: shortId(6), ...s })), after = await c.run('run', { steps: [...on(o), ...next] }); return { o, base, next, after, bad, report: after.report.slice(-next.length) }; });
}
export const cleanPreview = async (a, ctx) => { const { base, next, after, report } = await plan(a, ctx); return [...next.map((s, i) => ({ title: sayStep(s), before: '', after: report[i].warn || report[i].note || '' })), ...(base.n !== after.n ? [{ title: '列數', before: num(base.n), after: num(after.n) }] : [])]; };
export async function clean(a, ctx) {
  const { o, next, after, report, bad } = await plan(a, ctx); let id = o.id;
  if (o.kind === 'dataset') store.update(id, { steps: [...(store.peek(id).steps || []), ...next] }, { label: '芝芝整理資料' });
  else { const file = await fileOf(o), blob = await blobs.put(file, { name: file.name }); id = store.create('dataset', { title: titleOf(o), file: { blob, name: file.name, size: file.size, header: true }, steps: next, links: [{ to: o.id, rel: '來自' }], shape: { rows: after.n, cols: after.cols.length } }, { label: '芝芝整理資料' }).id; }
  return { message: `加了 ${next.length} 個整理步驟，現在有 ${num(after.n)} 列${o.kind === 'dataset' ? '' : `。原本的「${titleOf(o)}」沒有動`}`, data: { 步驟: next.map((s, i) => `${sayStep(s)}：${report[i].warn || report[i].note || '完成'}`), ...(bad.length ? { 沒做: bad } : {}) }, ids: [id], open: '#/datalab/' + id };
}
