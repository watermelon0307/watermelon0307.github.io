// 資料庫的表單視圖 → 可以分享的表單。題目就是那幾個欄位，別人填好的直接加進同一個資料庫，不另外長出一個「… 的回覆」。
import { store } from '../../core/store.mjs';
import { confirm } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { asksOf } from '../../views/ask.mjs';
import { createForm } from './model.mjs';

const chips = (f) => (f.options || []).map((o) => ({ id: o.id, name: o.name }));
const between = (f) => ({ ...(f.min !== undefined && f.min !== null && f.min !== '' && { min: +f.min }), ...(f.max !== undefined && f.max !== null && f.max !== '' && { max: +f.max }) });
// as：對方填的和資料庫存的樣子不同，收下時要換過（model.mjs 的 AS）
const ASK = {
  title: () => ({ type: 'short' }), text: () => ({ type: 'short' }), longtext: () => ({ type: 'long' }), url: () => ({ type: 'short', format: 'url' }), email: () => ({ type: 'short', format: 'email' }), phone: () => ({ type: 'short', format: 'phone' }),
  number: (f) => ({ type: 'number', ...(f.unit && { unit: f.unit }), ...between(f) }), currency: (f) => ({ type: 'number', ...(f.currency && f.currency !== 'TWD' ? { unit: f.currency } : { money: true }), ...between(f) }), duration: (f) => ({ type: 'number', unit: '分鐘', integer: true, min: 0, ...between(f) }),
  percent: () => ({ type: 'slider', min: 0, max: 100, step: 5, unit: '%' }), progress: () => ({ type: 'slider', min: 0, max: 100, step: 5, unit: '%' }), rating: (f) => ({ type: 'rating', max: f.max || 5, icon: 'star' }),
  select: (f) => (f.options?.length ? { type: f.options.length > 8 ? 'select' : 'single', options: chips(f) } : null), multi: (f) => (f.options?.length ? { type: 'multi', options: chips(f) } : null), check: () => ({ type: 'single', as: 'check', options: [{ id: 'yes', name: '是' }, { id: 'no', name: '不是' }] }),
  date: (f) => ({ type: 'date', want: f.time ? 'datetime' : 'date' }), time: () => ({ type: 'date', want: 'time' }), tags: () => ({ type: 'short', as: 'tags', hint: '好幾個用頓號隔開' }), location: () => ({ type: 'short', as: 'place' }), image: () => ({ type: 'file', accept: 'image', max: 3, mb: 10 }), file: () => ({ type: 'file', accept: 'any', max: 3, mb: 10 })
};
ASK.status = ASK.select;
/** → { questions, left }。left：人、關聯這種要在自己的資料裡選的，別人填不了 */
export function questionsFrom(source, view) {
  const questions = [], left = [];
  for (const { id, field: f, desc, need } of asksOf(source, view)) { const q = ASK[f.main ? 'title' : f.type]?.(f); if (q) questions.push({ id, title: f.name, ...(desc && { desc }), ...(need && { required: true }), ...q }); else left.push(f.name); }
  return { questions, left };
}
export const sharedOf = (collectionId, viewId) => store.all('form', { archived: false }).find((f) => f.into === viewId && f.collectionId === collectionId) || null;
/** 照視圖現在的欄位更新題目；自己另外加的題目、外觀都留著 */
function merge(old, questions, source) { const mine = old.filter((q) => !questions.some((x) => x.id === q.id) && (!source.field(q.id) || q.id.startsWith('q'))); return [...questions.map((q) => { const was = old.find((x) => x.id === q.id); return was?.type === q.type ? { ...was, desc: undefined, required: undefined, ...q } : q; }), ...mine]; }
const plain = (l) => JSON.stringify(l.map((q) => [q.id, q.title, q.desc || '', !!q.required, q.type, q.options]));
export function makeShared(source, view, { renew = false } = {}) {
  const { questions } = questionsFrom(source, view), had = sharedOf(source.id, view.id);
  if (!had) return createForm({ title: view.opts?.title || source.name, desc: view.opts?.desc || '', questions, collectionId: source.id, into: view.id });
  return renew ? store.update(had.id, { questions: merge(had.questions, questions, source) }, { label: '照資料庫更新題目' }) || had : had;
}
/** 視圖上的「給別人填」：先說清楚會發生什麼，按了才做 */
export async function shareView(source, view) {
  const { questions, left } = questionsFrom(source, view), had = sharedOf(source.id, view.id); let renew = false;
  if (!had) { if (!(await confirm({ icon: 'send', title: '開成可以分享的表單？', text: `別人填好送回來的，會直接加進「${source.name}」。${left.length ? `「${left.join('」「')}」要從你自己的資料裡選，別人填不了，不會放進去。` : ''}`, ok: '開成表單' }))) return null; }
  else if (plain(merge(had.questions, questions, source)) !== plain(had.questions)) renew = !!(await confirm({ title: '之前開過一份了', text: '欄位和那時候不一樣。要照現在的更新題目嗎？外觀和你另外加的題目都會留著。', ok: '更新', cancel: '不用' }));
  const f = makeShared(source, view, { renew }); go(`#/forms/${f.id}/share`); return f;
}
