// 還沒存的流程要怎麼給人看：一步一步、需要的允許、大約花費、還差哪些設定，以及存起來。
// 生成頁（create.mjs）和模板頁（market.mjs）共用，兩邊說法才會一樣。
import { html, signal, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go, route } from '../../core/router.mjs';
import { Btn, Icon, Select, Skeleton, useAsync, toast, loadCSS, cx } from '../../core/ui.mjs';
import { MODES, validate, normalize, nodeType, triggerType, TRIGGER, setNode, estimate, modeWhy } from '../../flow/index.mjs';
import { explainSteps } from '../../flow/generate.mjs';
import { missingPerms, triggerText, coinText, yuan, turn, launch, upcoming, dayAt } from './parts.mjs';

loadCSS(new URL('./market.css', import.meta.url).href);
const manual = (flow) => flow.trigger.type === 'manual';

// ---------- 一步一步 ----------
/** 白話的步驟。flow 還在長出來時也能畫，新的一行會淡入 */
export function Steps({ flow, fresh }) {
  const rows = useMemo(() => { try { return explainSteps(flow); } catch (e) { console.warn('步驟說明排不出來', e); return []; } }, [flow]), t = triggerType(flow.trigger.type);
  return html`<ol class=${cx('fm-steps', fresh && 'is-fresh')}>
    <li class="is-when"><i><${Icon} n=${t?.icon || 'clock'} /></i><span>${manual(flow) ? '你按下執行的時候' : triggerText(flow)}</span></li>
    ${rows.map((r) => html`<li key=${r.id} class=${cx('t-' + (r.ai ? 'ai' : r.tone))} style=${r.depth ? { '--d': Math.min(r.depth, 3) } : undefined}><i><${Icon} n=${r.icon} /></i><span>${r.branch && html`<em>${r.branch}</em>`}${r.text}</span>${r.ai && html`<small>AI</small>`}</li>`)}</ol>`;
}

// ---------- 需要什麼 ----------
const RISK = { read: 0, create: 1, update: 2, share: 3, external: 3, delete: 4 };
/** 啟用時會請你允許的事。只列出來，真的允許是按「啟用」之後 */
export function Perms({ flow }) {
  const list = useMemo(() => { try { return missingPerms({ ...flow, granted: [] }).sort((a, b) => RISK[b.level] - RISK[a.level]); } catch (e) { console.warn(e); return []; } }, [flow]);
  if (!list.length) return html`<p class="fm-calm">不需要特別的允許。</p>`;
  return html`<ul class="fm-perms">${list.map((p) => html`<li key=${p.id}><${Icon} n=${p.icon} /><span><b>${p.name}</b>${p.steps.length > 0 && html`<small>${p.steps.join('、')}</small>`}</span><em class=${cx(RISK[p.level] > 2 && 'is-out')}>${p.levelName}</em></li>`)}</ul>`;
}
const usesAI = (flow) => flow.nodes.some((n) => /^ai\.|^image\.describe|^audio\.transcribe/.test(n.type));
/** 大約花費。沒有設定模型時 AI 步驟會改用內建規則，所以是 0 */
export function costText(flow) {
  let e; try { e = estimate(flow); } catch { return { main: '算不出來', sub: '' }; } const [low, high] = e.perRun.map(Math.round), often = manual(flow) ? '' : `一個月大約 ${e.runsPerMonth} 次`;
  if (!high) return { main: '不花錢', sub: usesAI(flow) ? '還沒有設定會收費的模型。AI 的步驟用內建規則或你自己的模型做。' : `全部在這台裝置上做${often ? `，${often}` : ''}。` };
  return { main: `每次 ${low === high ? coinText(high) : `${low.toLocaleString('zh-TW')}～${coinText(high)}`}`, sub: often ? `${often}，最多約 ${yuan(high * e.runsPerMonth)}` : `最多約 ${yuan(high)}` };
}
export const Cost = ({ flow }) => { const c = useMemo(() => costText(flow), [flow]); return html`<div class="fm-cost"><b>${c.main}</b>${c.sub && html`<small>${c.sub}</small>`}</div>`; };

/**
 * 執行方式：選單加一行說明。suggest 比現在寬鬆時，提醒可以不用每次確認。
 * steps：給了流程就多一個「看步驟決定」（選到時 onChange 收到空字串）；流程的 modeSet 是 false 就是正在跟著步驟走，說明寫出現在是哪一種、為什麼
 */
export function Mode({ value, onChange, suggest, steps }) {
  const m = MODES.find((x) => x.id === value) || MODES[1], follows = steps?.modeSet === false, easy = !follows && suggest === 'auto' && value === 'approval', list = MODES.map((x) => ({ v: x.id, label: x.name, sub: x.desc, icon: x.icon }));
  return html`<div class="fm-mode"><${Select} value=${follows ? '' : m.id} label="執行方式" options=${steps ? [{ v: '', label: '看步驟決定', sub: '照這條流程會做什麼來決定要不要先問你', icon: 'route' }, ...list] : list} onChange=${onChange} /><p>${follows ? `現在是「${m.name}」。${modeWhy(steps)}` : easy ? html`這條只會在芝芝裡新增筆記和通知，可以不用每次確認。<button type="button" class="cz-link" onClick=${() => onChange('auto')}>改成完全自動</button>` : m.desc + '。'}</p></div>`;
}

// ---------- 還差什麼 ----------
/** 還沒填、不填就不能啟用的設定：[{ node, name, field(定義), text }] */
export function gapsOf(flow) {
  try {
    return validate(normalize(flow)).filter((x) => x.level === 'error').map((x) => {
      const n = x.node === TRIGGER ? flow.trigger : flow.nodes.find((k) => k.id === x.node), d = x.node === TRIGGER ? triggerType(n?.type) : nodeType(n?.type), f = d?.fields?.find((k) => k.id === x.field);
      return { node: x.node, name: x.node === TRIGGER ? d?.name || '觸發方式' : n?.name || d?.name || '', field: x.open ? null : f || null, text: x.text, open: x.open };
    });
  } catch (e) { console.warn('檢查不了流程', e); return []; }
}
const row = () => import('./editor/fields.mjs').then(async (m) => { await loadCSS(new URL('./editor/style.css', import.meta.url).href); return m.FieldRow; });
/** 一個可以直接填的欄位，用編輯器同一套控制項。變數在這裡用不到，一律用選的或直接填 */
export function Blank({ f, value, onChange, flow, error }) {
  const [Row] = useAsync(row, []), s = useMemo(() => ({ id: 'sketch', field: signal(null), flow: signal(flow) }), []), opts = typeof f.options === 'function' ? f.options({ [f.id]: value }) : f.options;
  if (!Row) return html`<${Skeleton} lines=${1} />`;
  return html`<${Row} s=${s} id=${TRIGGER} f=${{ ...f, vars: false, options: opts }} params=${{ [f.id]: value }} onChange=${onChange} error=${error} />`;
}
/** 缺的欄位。填好的還留在畫面上，不然字才打一個就消失；換了步驟才重新算 */
export function useGaps(flow) {
  const seen = useRef([]), now = useMemo(() => gapsOf(flow), [flow]), key = (g) => g.node + '|' + (g.field?.id || g.text), alive = (g) => g.field && (g.node === TRIGGER || flow.nodes.some((n) => n.id === g.node && nodeType(n.type)?.fields?.includes(g.field)));
  const list = [...seen.current.filter((g) => alive(g) && !now.some((x) => key(x) === key(g))).map((g) => ({ ...g, done: true })), ...now]; list.sort((a, b) => order(seen.current, key(a), key) - order(seen.current, key(b), key)); seen.current = list; return { list, left: now.length };
}
const order = (list, k, key) => { const i = list.findIndex((x) => key(x) === k); return i < 0 ? 999 : i; };
/** 直接在這裡把缺的填完，不必打開編輯器 */
export function Gaps({ flow, list, onChange }) {
  return html`<div class="fm-gaps">${list.map((g) => (g.field ? html`<div key=${g.node + g.field.id} class=${cx(g.done && 'is-done')}><${Blank} flow=${flow} f=${{ ...g.field, hint: `用在「${g.name}」這一步。${g.field.hint || ''}` }} value=${(g.node === TRIGGER ? flow.trigger : flow.nodes.find((n) => n.id === g.node)?.params)?.[g.field.id]} onChange=${(v) => onChange(fillGap(flow, g, v))} /></div>` : html`<p key=${g.node + g.text} class="fm-gap"><${Icon} n="circle-alert" /><span>${g.text}</span>${g.open && html`<${Btn} size="s" onClick=${() => go(`${g.open.path}?back=${encodeURIComponent(route.peek().hash)}`)}>${g.open.label}</${Btn}>`}</p>`))}</div>`;
}
export const fillGap = (flow, g, v) => (g.node === TRIGGER ? setNode(flow, TRIGGER, { [g.field.id]: v }) : setNode(flow, g.node, { params: { ...flow.nodes.find((n) => n.id === g.node).params, [g.field.id]: v } }));

// ---------- 存起來 ----------
const draftOf = (flow) => { const { id, createdAt, updatedAt, ...rest } = flow; return { ...rest, enabled: false, granted: [], lastRun: null }; };
/** 存成一條新的流程。then：'on' 啟用、'run' 存好並執行一次、'edit' 進編輯器、'' 只存草稿。存起來一定會成功；沒啟用成功時留著草稿 */
export async function keep(flow, pane, then = '') {
  let f; try { f = store.create('flow', draftOf(flow), { label: `新增「${flow.title}」` }); } catch (e) { toast(e.message, { tone: 'bad' }); return null; }
  if (then === 'edit') { pane.go('#/flow/edit/' + f.id, { replace: true }); return f; }
  if (then === 'on' && !(await turn(f, true, pane))) { toast(`先存成草稿了，準備好再到「我的工作流」打開`, { action: { label: '去看看', run: () => pane.go('#/flow/list') } }); pane.go('#/flow/list'); return f; }
  if (then === 'run') { if (!(await launch(f, pane))) pane.go('#/flow/list'); return f; }
  if (!then) toast(`已存成草稿「${f.title}」`, { action: { label: '打開', run: () => pane.go('#/flow/edit/' + f.id) } });
  pane.go(then === 'on' ? '#/flow' : '#/flow/list'); return f;
}
export const firstRun = (flow) => { try { const at = upcoming({ ...flow, id: 'sketch' + JSON.stringify(flow.trigger), enabled: true })[0]; return at ? dayAt(at) : ''; } catch { return ''; } };
export { manual };
