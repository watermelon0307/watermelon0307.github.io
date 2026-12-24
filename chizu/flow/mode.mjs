// 沒有人挑過執行方式的流程，看每一步會做什麼來決定：
//   只是讀、算、通知自己、在芝芝裡新增筆記／待辦／日程這類內容 → 完全自動
//   會花虹幣、改到或刪掉既有的東西、送到外面或分享出去 → 先給人看過再動手（確認後執行）
// 記在流程上的 modeSet：false 跟著步驟走（換了步驟就重新看）｜true 使用者挑的｜'default' 照自動化設定裡選的預設｜沒有這個欄位＝以前的流程或作者寫好的，不動它。
import { settings } from '../core/settings.mjs';
import { nodeType, isOnce } from './registry.mjs';
import { linkMode } from './model.mjs';

let flowById = () => null;                                                          // 「執行另一條流程」要看那一條會做什麼；由 triggers.mjs 接上來，這裡不必載入物件庫
export const linkFlows = (fn) => { flowById = fn; };

const OUTSIDE = /^(?:service|mail|mcp)\./, SAFE = new Set(['mail.draft', 'error.undo']);   // 草稿不會寄出去；撤銷只收回這一次自己做的
const PAYS = '會花虹幣', SENDS = '會送到外面', LEVEL = { delete: '會刪掉東西', share: '會分享出去', update: '會改到既有的東西' };
const most = (def, params) => { try { const c = typeof def.cost === 'function' ? def.cost(params) : def.cost; return Math.max(0, ...[c].flat().map((x) => Number(x) || 0)); } catch { return 0; } };
/** 這一步為什麼要先問 → 一句話；不用問是空的；認不得這種步驟是 null */
function whyOf(step, seen) {
  const def = nodeType(step.type), params = step.params || {}; if (!def) return null;
  if (step.type === 'logic.subflow') return whyInside(params.flowId?.id || params.flowId, seen);
  if (most(def, params) > 0) return PAYS; if (SAFE.has(step.type) || !def.level || def.level === 'read') return '';
  if (LEVEL[def.level] && def.level !== 'update') return LEVEL[def.level];
  if (OUTSIDE.test(step.type) || def.level === 'external') return def.level === 'external' && !isOnce(def, params) ? '' : SENDS;   // 只是連出去讀資料（天氣、訂閱）不算
  if (step.type === 'backup.run') return params.prune ? '會刪掉備份那邊的檔案' : '';    // 備份到自己連好的空間：每晚都要按一次確認，就失去自動備份的意思了
  return LEVEL[def.level] || '';
}
// 那一條自己會先問的，這裡就不必再問一次
function whyInside(id, seen) {
  const child = id && !seen.includes(id) && seen.length < 5 ? flowById(id) : null; if (!child?.nodes) return '會執行另一條流程'; if (['approval', 'draft'].includes(child.executionMode)) return '';
  const first = stepsToAsk(child, [...seen, id])[0]; return first ? `會執行「${child.title}」，裡面的「${first.name}」${first.why}` : '';
}
/** 要先給人看過的那幾步 → [{ id, name, why }]；連出錯時換的備援也看 */
export function stepsToAsk(flow, seen = flow.id ? [flow.id] : []) {
  return (flow.nodes || []).filter((n) => !n.off).map((n) => ({ id: n.id, name: n.name || '這一步', why: [n, n.onError?.fallback].filter((s) => s?.type).map((s) => whyOf(s, seen)).find(Boolean) || '' })).filter((x) => x.why);
}
/** 沒有人挑過的，照現在的步驟重新決定；步驟的定義還沒載入時先不動 */
export function followSteps(flow) {
  if (flow.modeSet !== false || (flow.nodes || []).some((n) => !n.off && !nodeType(n.type))) return flow;
  const executionMode = stepsToAsk(flow).length ? 'approval' : 'auto'; return flow.executionMode === executionMode ? flow : { ...flow, executionMode };
}

/** 使用者在自動化設定裡挑過的預設；沒挑過是空的 */
export const myDefault = () => settings.peek('flow.defaults', {})?.executionMode || '';
/** 新流程一開始怎麼執行：使用者挑過預設就照他的，再來是作者寫的 said，都沒有就看步驟 */
export function startMode(said) { const mine = myDefault(); return mine ? { executionMode: mine, modeSet: 'default' } : said ? { executionMode: said } : { modeSet: false }; }
/** 為什麼是這一種，給畫面用的一句話 */
export function modeWhy(flow) {
  if (!(flow.nodes || []).some((n) => !n.off)) return '還沒有步驟，放好之後會看它們做什麼再決定。';
  const list = stepsToAsk(flow); if (!list.length) return '每一步都只是讀資料、整理、通知你，或在芝芝裡新增內容，不用每次問你。';
  return `${list.slice(0, 2).map((x) => `「${x.name}」${x.why}`).join('，')}${list.length > 2 ? `，另外還有 ${list.length - 2} 步也要留意` : ''}，所以先給你看過。`;
}

linkMode(followSteps);                                                              // normalize() 從這裡開始會照步驟決定；執行、編輯、存檔都經過它
