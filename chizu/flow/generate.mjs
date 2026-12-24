// 一句話 ↔ 流程：生成、用一句話修改、用白話說明。
// 有模型時請模型排，但排好一定再檢查一次：沒有的節點、沒被要求的對外步驟都會拿掉，修不好就用規則排的那份。沒有模型時全程用規則，一樣能用。
import { buildFlow } from './gen/build.mjs';
import { context } from './gen/context.mjs';
import { editByRules } from './gen/edit.mjs';
import { draftByModel, editByModel, modelReady, loadBrain } from './gen/ai.mjs';
import { modelFor } from './gen/explain.mjs';
import { layout, order, TRIGGER } from './model.mjs';
import { understood } from '../ai/hant.mjs';
export { explainFlow, explainSteps } from './gen/explain.mjs';
export { modelReady };

// 打簡體、用另一邊的說法（导入视频）也要聽得懂：換成繁體去比對，名稱與內容再換回原本打的字
const byRules = async (said, now, answers) => { const u = await understood(said); return u.back(buildFlow(u.text, now, answers)); };
const wait = (ms, signal) => new Promise((ok) => { const t = setTimeout(ok, ms); signal?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
/** 讓畫面上的節點一個一個長出來 */
async function play(flow, onStep, pace, signal) {
  const ids = order(flow); for (let i = 0; i <= ids.length && !signal?.aborted; i++) { const on = new Set(ids.slice(0, i)); onStep({ ...flow, nodes: flow.nodes.filter((n) => on.has(n.id) || on.has(n.parent)) }); if (i < ids.length) await wait(pace, signal); }
}
// 有些步驟沒有模型就做不到（寫詩、翻譯、聽錄音）：排好就先說，不要等到執行失敗才知道
const NEED = { speech: '要用能聽錄音的模型', vision: '要用看得懂圖片的模型', write: '要接上模型才做得到' };
async function modelNote(flow) {
  const n = flow.nodes.find(modelFor); if (!n) return ''; const use = modelFor(n), ai = await import('../ai/providers.mjs').catch(() => null); let ready = false; try { ready = !!ai?.pickProvider(use); } catch { /* 沒有設定 */ }
  return ready ? '' : `「${n.name}」${NEED[use]}，還沒設定的話，啟用前先到「AI 中心」選一個。`;
}
/**
 * text → { flow, questions:[{ id, text, options:[{ label, value, best }], input, hint }], notes:[給使用者看的話], by:'ai'|'rules', known }
 * answers：{ [問題 id]: 答案 }，把問題的答案帶進來再生成一次。mode：指定執行方式。onStep(flow)：生成途中的流程，節點逐步變多。
 * known 為 false 代表看不懂要做什麼（flow 可能沒有步驟），畫面要請使用者換個說法。suggest 是照內容建議的執行方式，給畫面提醒用；modeSaid 是句子裡有沒有自己說執行方式。
 */
export async function generateFlow(text, { answers = {}, onStep, signal, mode, ai = true, pace = 160, complete, ctx } = {}) {
  const said = String(text || '').trim(); if (!said) throw new Error('先寫下想自動完成的事。');
  const now = ctx || await context(), rules = await byRules(said, now, answers); let out = { ...rules, by: 'rules' }; if (ai && !complete) await loadBrain();
  if (ai && (complete || modelReady())) { const r = await draftByModel({ text: said, answers, rules, ctx: now, onStep, signal, complete }); out = r.flow ? { ...rules, ...r, by: 'ai' } : { ...out, notes: [...out.notes, ...(r.note ? [r.note] : [])] }; }
  if (signal?.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError' });
  // 「要先問過我」「等我確認後再做」「先給我看」：有通知以外的產出時，流程裡會多一步「先給你看過」；只有通知的不會多那一步，
  // 所以整條改成確認後執行，不然這句話等於沒說（畫面還會寫「不用每次問你」）
  const ctl = rules.plan.ctl, asks = !ctl.mode && !!ctl.approve && !out.flow.nodes.some((n) => n.type === 'user.approval' && !n.off);
  // suggest 是給畫面提醒「可以不用每次確認」用的：使用者自己說要先問，就不要再勸他改成完全自動
  const suggest = asks ? 'approval' : out.flow.executionMode; if (asks) out.flow = { ...out.flow, executionMode: 'approval' }; else if (mode && !ctl.mode) out.flow = { ...out.flow, executionMode: mode };
  if (onStep && out.by === 'rules' && out.flow.nodes.length) await play(out.flow, onStep, pace, signal);
  // modeSaid：執行方式是使用者在句子裡自己說的（「不用問我」「只要草稿」，或上面那種「先給我看」），畫面不能再照步驟改掉
  const { flow, known, by } = out, hint = await modelNote(flow), notes = hint ? [...out.notes, hint] : out.notes; return { flow, questions: rules.questions.slice(0, 2), notes, by, known: by === 'ai' ? flow.nodes.length > 0 : known, suggest, modeSaid: !!ctl.mode || asks };
}
/**
 * 回答問題之後的流程。規則排的重新排一次（很快）；模型排的只換掉這個答案影響到的設定，步驟不動，不必再等一次模型。
 * prev 是 generateFlow 的結果，before 是上一次的答案。
 */
export async function answerFlow(prev, text, answers, { before = {}, mode, ctx } = {}) {
  const now = ctx || await context(); if (prev.by !== 'ai') return generateFlow(text, { answers, mode, ctx: now, ai: false });
  const [old, next] = await Promise.all([byRules(text, { ...now }, before), byRules(text, { ...now }, answers)]), same = (a, b) => JSON.stringify(a) === JSON.stringify(b); let flow = prev.flow;
  if (!same(old.flow.trigger, next.flow.trigger)) flow = { ...flow, trigger: { ...next.flow.trigger, x: null, y: null } };
  for (const n of next.flow.nodes) {
    const was = old.flow.nodes.find((x) => x.id === n.id && x.type === n.type)?.params || {}, diff = Object.fromEntries(Object.entries(n.params).filter(([k, v]) => !same(v, was[k]) && typeof v !== 'object'));
    if (Object.keys(diff).length) flow = { ...flow, nodes: flow.nodes.map((x) => (x.type === n.type ? { ...x, params: { ...x.params, ...diff } } : x)) };
  }
  return { ...prev, flow: layout(flow), questions: next.questions.slice(0, 2) };
}
/** 用一句話改流程 → { flow, changes:[改了什麼], notes, by }。看不懂時 changes 是空的，flow 原封不動。 */
export async function editFlow(flow, text, { ai = true, signal, complete, ctx } = {}) {
  const said = String(text || '').trim(); if (!said) return { flow, changes: [], notes: [], by: 'rules' };
  const now = ctx || await context(), r = editByRules(flow, (await understood(said)).text, now); if (ai && !complete && r.left) await loadBrain(); if (r.changes.length && !r.left) return { flow: layout(r.flow), changes: r.changes, notes: r.notes, by: 'rules' };
  if (ai && (complete || modelReady())) { const m = await editByModel({ flow: r.flow, text: r.left || said, ctx: now, signal, complete }); if (m.flow) return { flow: layout(m.flow), changes: [...r.changes, ...m.changes], notes: [...r.notes, ...(m.notes || [])], by: 'ai' }; if (m.note) r.notes.push(m.note); }
  if (r.left) r.notes.push(r.changes.length ? `「${r.left}」這一句我看不懂，先沒有改。` : '這句我看不懂。可以說「改成八點」「加上天氣」「不要通知我」「先給我看再存」。');
  return { flow: r.changes.length ? layout(r.flow) : flow, changes: r.changes, notes: r.notes, by: 'rules' };
}
export { TRIGGER };
