// 芝芝、自動化與指令列叫得到的動作。畫面也用同一份邏輯。
import { store } from '../../core/store.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { guess, designFrom, makeForm, build, cleanDesign } from './make.mjs';
import { TYPE, rowsOf, formTitle, withoutQuestion } from './model.mjs';
import { isInput, isPick, textOf } from './fill/logic.mjs';
import { statOf, sayOf, splitBy } from './stats.mjs';

const clean = (s) => String(s || '').replace(/[《》「」\s]/g, '').toLowerCase();
export const allForms = () => store.all('form', { archived: false }).filter((f) => !f.forId).sort((a, b) => ((a.lastAnswerAt || a.updatedAt) < (b.lastAnswerAt || b.updatedAt) ? 1 : -1));
/** 用編號或名稱找表單；沒說是哪一份時用最近的 */
export function findForm(key) {
  const list = allForms(); if (!key) { if (!list.length) throw new Error('還沒有表單。可以說「做一份聚餐調查」。'); return list[0]; } const byId = store.peek(key); if (byId?.kind === 'form' && !byId.deletedAt) return byId;
  const k = clean(key).replace(/(的)?(表單|問卷)$/, ''), hit = list.find((f) => clean(f.title) === k) || list.find((f) => clean(f.title).includes(k) || (f.title && k.includes(clean(f.title)))); if (!hit) throw new Error(`找不到「${key}」這份表單。現在有：${list.slice(0, 8).map(formTitle).join('、') || '還沒有任何表單'}`); return hit;
}
export const matchCreate = (t) => { const s = t.trim(), m = /^(?:請|麻煩)?(?:你)?(?:幫我|替我|我想要?|我要)?\s*(?:做|建立?|設計|新增|弄|出|開|產生)(?:一)?(?:份|個|張)?.{0,24}(?:問卷|表單|報名表|調查表|意見調查|訂購單|小考)/.exec(s); return m && s.length > 5 ? { args: { text: s }, score: 0.9 } : null; };
export async function create({ text = '', title, questions, look }) {
  if (!text && !questions?.length && !title) throw new Error('說一下想問什麼，例如「聚餐調查，問想吃什麼、哪天有空」。');
  const d = questions?.length ? cleanDesign({ title, questions, thanks: {} }) : await designFrom([title, text].filter(Boolean).join('，')), f = makeForm({ ...d, title: title || d.title, look: look || d.look });
  return { message: `做好《${formTitle(f)}》了，${f.questions.filter(isInput).length} 題。看過沒問題就可以傳給別人填`, ids: [f.id], open: '#/forms/' + f.id, undo: true, data: { id: f.id, 題目: f.questions.map((q) => `${q.title}（${TYPE.get(q.type).name}）`) } };
}
export const matchResults = (t) => { const m = /^(?:看|整理|統計|分析|告訴我|幫我看)?(?:一下)?[《「]?(.{2,30}?)[》」]?的?(?:問卷|表單)?(?:的)?(?:結果|回覆|統計|大家怎麼(?:填|說))(?:怎麼樣|如何|呢)?[？?。]?$/.exec(t.trim()); if (!m) return null; const f = allForms().find((x) => x.title && (clean(x.title).includes(clean(m[1])) || clean(m[1]).includes(clean(x.title)))); return f ? { args: { form: f.id }, score: 0.88 } : null; };
export async function results({ form, question, by }, ctx) {
  const f = findForm(form); if (ctx?.source === 'ai' && !canShareWithAI(f)) throw new Error('這份表單設成不給芝芝看。'); const rows = rowsOf(f), open = `#/forms/${f.id}/answers`; if (!rows.length) return { message: `《${formTitle(f)}》還沒有人填`, ids: [f.id], open, data: { 份數: 0 } };
  const inputs = f.questions.filter(isInput), pick = (k) => inputs.find((q) => q.id === k || clean(q.title).includes(clean(k))), list = question ? [pick(question)].filter(Boolean) : inputs; if (question && !list.length) throw new Error(`沒有「${question}」這一題。題目有：${inputs.map((q) => q.title).join('、')}`);
  const g = by && pick(by); if (by && !(g && isPick(g))) throw new Error('只能依選擇題來分開看。');
  const one = (q, l) => { const s = statOf(q, l); return { 題目: q.title, 結果: sayOf(s), ...(s.kind === 'choice' || s.kind === 'scale' || s.kind === 'date' ? { 明細: Object.fromEntries(s.items.map((o) => [o.name, o.count])) } : {}), ...(s.kind === 'text' ? { 回答: s.items.slice(0, 30).map((x) => x.text.slice(0, 200)) } : {}), ...(s.others?.length ? { 其他: s.others.map((x) => x.text) } : {}) }; };
  return { message: `《${formTitle(f)}》收到 ${rows.length} 份。${list.slice(0, 3).map((q) => `${q.title}：${sayOf(statOf(q, rows))}`).join('；')}`, ids: [f.id], open, data: { 份數: rows.length, 各題: g ? splitBy(g, rows).map((x) => ({ [g.title]: x.name, 份數: x.rows.length, 各題: list.filter((q) => q !== g).map((q) => one(q, x.rows)) })) : list.map((q) => one(q, rows)) } };
}
export async function addQuestion({ form, title, type, options, required, after }) {
  const f = findForm(form), d = build({ questions: [{ ...(type && TYPE.has(type) ? { type } : options?.length ? { type: 'single' } : guess(title)), title, ...(options?.length && { options }), ...(required !== undefined && { required }) }] }), q = d.questions[0], i = after ? f.questions.findIndex((x) => x.id === after || clean(x.title) === clean(after)) + 1 : f.questions.length;
  store.update(f.id, { questions: [...f.questions.slice(0, i || f.questions.length), q, ...f.questions.slice(i || f.questions.length)] }, { label: `加一題「${title}」` }); return { message: `在《${formTitle(f)}》加了一題「${title}」（${TYPE.get(q.type).name}）`, ids: [f.id], open: '#/forms/' + f.id, undo: true };
}
export function questionFor(f, key) { const q = f.questions.find((x) => x.id === key || clean(x.title) === clean(key)) || f.questions.find((x) => clean(x.title).includes(clean(key))); if (!q) throw new Error(`《${formTitle(f)}》裡沒有「${key}」這一題。`); return q; }
export async function removeQuestion({ form, question }) { const f = findForm(form), q = questionFor(f, question); store.update(f.id, withoutQuestion(f, q.id), { label: `刪掉「${q.title}」` }); return { message: `刪掉「${q.title}」了，已經收到的回覆還留著`, ids: [f.id], open: '#/forms/' + f.id, undo: true }; }
export async function importAnswers({ text }) { const { receiveText, summary } = await import('./receive.mjs'), r = await receiveText(text), s = summary(r); if (!s.ok) throw new Error(s.text); return { message: s.text, ids: r.ids, open: r.forms.size === 1 ? `#/forms/${[...r.forms][0]}/answers` : '#/forms' }; }
export async function shareLink({ form }) { const f = findForm(form); if (!f.questions.some(isInput)) throw new Error('這份表單還沒有題目，先加幾題再傳。'); const { linkOf } = await import('./send.mjs'), r = await linkOf(f); return { message: r.url ? `《${formTitle(f)}》的連結做好了` : r.why, ids: [f.id], open: `#/forms/${f.id}/share`, data: r.url ? { 連結: r.url } : { 說明: r.why } }; }
export const answerText = (f, r) => f.questions.filter(isInput).map((q) => `${q.title}：${textOf(q, r.answers[q.id]) || '沒有回答'}`).join('\n');
export { titleOf };
