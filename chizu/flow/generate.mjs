// 一句話 ↔ 流程：生成、用一句話修改、用白話說明。
// 有模型時請模型排，但排好一定再檢查一次：沒有的節點、沒被要求的對外步驟都會拿掉，修不好就用規則排的那份。沒有模型時全程用規則，一樣能用。
import { buildFlow } from './gen/build.mjs';
import { context } from './gen/context.mjs';
import { editByRules } from './gen/edit.mjs';
import { draftByModel, editByModel, modelReady, loadBrain } from './gen/ai.mjs';
import { layout, order, TRIGGER } from './model.mjs';
export { explainFlow, explainSteps } from './gen/explain.mjs';
export { modelReady };

const wait = (ms, signal) => new Promise((ok) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
/** 讓畫面上的節點一個一個長出來 */
async function play(flow, onStep, pace, signal) {
  const ids = order(flow); for (let i = 0; i <= ids.length && !signal?.aborted; i++) { const on = new Set(ids.slice(0, i)); onStep({ ...flow, nodes: flow.nodes.filter((n) => on.has(n.id) || on.has(n.parent)) }); if (i < ids.length) await wait(pace, signal); }
}
/**
 * text → { flow, questions:[{ id, text, options:[{ label, value, best }], input, hint }], notes:[給使用者看的話], by:'ai'|'rules', known }
 * answers：{ [問題 id]: 答案 }，把問題的答案帶進來再生成一次。mode：指定執行方式。onStep(flow)：生成途中的流程，節點逐步變多。
 * known 為 false 代表看不懂要做什麼（flow 可能沒有步驟），畫面要請使用者換個說法。
 */
export async function generateFlow(text, { answers = {}, onStep, signal, mode, ai = true, pace = 160, complete, ctx } = {}) {
  const said = String(text || '').trim(); if (!said) throw new Error('先寫下想自動完成的事。');
  const now = ctx || await context(), rules = buildFlow(said, now, answers); let out = { ...rules, by: 'rules' }; if (ai && !complete) await loadBrain();
  if (ai && (complete || modelReady())) { const r = await draftByModel({ text: said, answers, rules, ctx: now, onStep, signal, complete }); out = r.flow ? { ...rules, ...r, by: 'ai' } : { ...out, notes: [...out.notes, ...(r.note ? [r.note] : [])] }; }
  if (signal?.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError' });
  if (mode && !rules.plan.ctl.mode) out.flow = { ...out.flow, executionMode: mode };
  if (onStep && out.by === 'rules' && out.flow.nodes.length) await play(out.flow, onStep, pace, signal);
  const { flow, notes, known, by } = out; return { flow, questions: rules.questions.slice(0, 2), notes, by, known: by === 'ai' ? flow.nodes.length > 0 : known };
}
/** 用一句話改流程 → { flow, changes:[改了什麼], notes, by }。看不懂時 changes 是空的，flow 原封不動。 */
export async function editFlow(flow, text, { ai = true, signal, complete, ctx } = {}) {
  const said = String(text || '').trim(); if (!said) return { flow, changes: [], notes: [], by: 'rules' };
  const now = ctx || await context(), r = editByRules(flow, said, now); if (ai && !complete && r.left) await loadBrain(); if (r.changes.length && !r.left) return { flow: layout(r.flow), changes: r.changes, notes: r.notes, by: 'rules' };
  if (ai && (complete || modelReady())) { const m = await editByModel({ flow: r.flow, text: r.left || said, ctx: now, signal, complete }); if (m.flow) return { flow: layout(m.flow), changes: [...r.changes, ...m.changes], notes: [...r.notes, ...(m.notes || [])], by: 'ai' }; if (m.note) r.notes.push(m.note); }
  if (r.left) r.notes.push(r.changes.length ? `「${r.left}」這一句我看不懂，先沒有改。` : '這句我看不懂。可以說「改成八點」「加上天氣」「不要通知我」「先給我看再存」。');
  return { flow: r.changes.length ? layout(r.flow) : flow, changes: r.changes, notes: r.notes, by: 'rules' };
}
export { TRIGGER };
