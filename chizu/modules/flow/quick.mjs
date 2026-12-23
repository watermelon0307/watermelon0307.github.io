// UI-025 快捷執行：大顆、好按，按下去就在那一顆上看得到做到哪一步。整頁、抽屜、今日小工具共用同一顆按鈕。
import { html, useState, useEffect, useRef, effect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane, go } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Icon, Ring, Empty, sheet, confirm, menu, toast, copyText, loadCSS, usePress, useSort, moveIn, cx } from '../../core/ui.mjs';
import { live, stateInfo, cancelRun } from '../../flow/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { flows, FlowIcon, launch, dayAt, quickIds, quickFlows, setQuick } from './parts.mjs';
import { start, ended } from './live.mjs';
import { doneCount, headline } from './progress.mjs';
import { asksOf, Approve } from './asks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);                               // 抽屜和小工具不在工作室裡，樣式要自己帶
const MAIN = { go };                                                               // 不在某一格裡的時候，用整個 App 的導覽
const runningOf = (id) => [...live.value.values()].map((s) => s.value).filter((r) => r.flowId === id && !ended(r)).pop();
const BAD = ['failed', 'timed_out'];

// ---------- 等你確認 ----------
function AskSheet({ id, close, pane }) {
  const run = live.value.get(id)?.value, items = run ? asksOf(run) : [];
  useEffect(() => { if (!items.length) close(); }, [items.length]);
  return html`<div class="fs-asks">${items.map((item) => html`<${Approve} key=${item.key} run=${run} item=${item} />`)}<${Btn} kind="plain" size="s" onClick=${() => { close(); pane.go('#/flow/run/' + id); }}>看整個過程</${Btn}></div>`;
}
// 中斷過、不確定有沒有送出去的，要看過程才答得出來，直接打開執行面板
export const openAsk = (run, pane = MAIN) => (!asksOf(run).length ? pane.go('#/flow/run/' + run.id) : sheet(({ close }) => html`<${AskSheet} id=${run.id} close=${close} pane=${pane} />`, { title: run.name, icon: 'shield-check' }));

// ---------- 一顆按鈕 ----------
const linkTo = (flow) => `${location.origin}${location.pathname}#/flow/quick?run=${flow.id}`;
const place = (id, by) => { const ids = quickFlows().map((f) => f.id), i = ids.indexOf(id); settings.set('flow.quick.list', moveIn(ids, id, Math.max(0, Math.min(ids.length - 1, i + by)))); };
const quickMenu = (flow, pane, last) => [
  { label: '立即執行', icon: 'play', run: () => launch(flow, pane, { open: false }) }, { label: '執行預覽', icon: 'eye', hint: '不會動到任何資料', run: () => launch(flow, pane, { mode: 'draft' }) },
  last && { label: '看上次的過程', icon: 'list-tree', run: () => pane.go('#/flow/run/' + last.id) }, { label: '編輯這條流程', icon: 'workflow', run: () => pane.go('#/flow/edit/' + flow.id) }, '-',
  { label: '複製捷徑連結', icon: 'link', hint: '在同一個瀏覽器打開就會執行', run: async () => toast(await copyText(linkTo(flow)) ? '連結複製好了' : '複製沒有成功') }, { label: '往前移', icon: 'arrow-left', run: () => place(flow.id, -1) }, { label: '往後移', icon: 'arrow-right', run: () => place(flow.id, 1) }, { label: '從快捷面板拿掉', icon: 'x', run: () => setQuick(flow.id, false) }
].filter(Boolean);
export function QuickButton({ flow, pane = MAIN, edit, small }) {
  const run = runningOf(flow.id), last = flow.lastRun, bad = !run && last && BAD.includes(last.status), [a, b] = run ? doneCount(run) : [0, 1], ask = run?.status === 'approval';
  const tap = () => (edit ? undefined : ask ? openAsk(run, pane) : run ? pane.go('#/flow/run/' + run.id) : launch(flow, pane, { open: false }));
  const press = usePress((e) => menu(e, quickMenu(flow, pane, last), { title: flow.title }), tap), sub = run ? headline(run) : last ? (bad ? `${dayAt(last.at).split(' ')[0]} ${stateInfo(last.status).name}` : `${dayAt(last.at)} ${stateInfo(last.status).name}`) : '還沒跑過';
  return html`<div class=${cx('fs-key', run && 'is-run', ask && 'is-ask', small && 'is-small', edit && 'is-edit')} data-id=${flow.id}><button type="button" class="fs-key-main" aria-label=${ask ? `「${flow.title}」等你確認` : run ? `「${flow.title}」${sub}，打開看過程` : `執行「${flow.title}」`} ...${edit ? {} : press}>
      <span class="fs-key-ic">${run ? html`<${Ring} value=${Math.max(0.04, a / (b || 1))} size=${48} width=${3}><${Icon} n=${ask ? 'shield-check' : 'loader'} /></${Ring}>` : html`<${FlowIcon} flow=${flow} size=${small ? 36 : 44} />`}</span><b>${flow.title}</b>${!small && html`<small class=${bad ? 'is-bad' : ''}>${sub}</small>`}${small && run && html`<small>${sub}</small>`}</button>
    ${edit ? html`<${IconBtn} n="x" size="s" label=${`把「${flow.title}」拿掉`} class="fs-key-x" onClick=${() => setQuick(flow.id, false)} data-nodrag />` : run && !ask ? html`<${IconBtn} n="square" size="s" label=${`停止「${flow.title}」`} class="fs-key-x" onClick=${() => cancelRun(run.id)} />` : bad && !small ? html`<button type="button" class="fs-key-why" onClick=${() => pane.go('#/flow/doctor/' + last.id)}>看原因</button>` : null}</div>`;
}

// ---------- 一整面 ----------
const pickMore = (e) => { const have = new Set(quickFlows().map((f) => f.id)), rest = flows().filter((f) => !have.has(f.id)); return rest.length ? menu(e.currentTarget, rest.map((f) => ({ label: f.title, icon: f.icon || 'workflow', run: () => setQuick(f.id, true) })), { title: '放哪一條' }) : toast('全部的流程都在面板上了'); };
export function QuickGrid({ pane, edit }) {
  const list = quickFlows(), box = useRef();
  useSort(box, { disabled: !edit, onSort: ({ id, index }) => settings.set('flow.quick.list', moveIn(quickFlows().map((f) => f.id), id, index)) });
  return html`<div ref=${box} class="fs-keys" data-list="quick" data-axis="grid">${list.map((f) => html`<${QuickButton} key=${f.id} flow=${f} pane=${pane} edit=${edit} />`)}${edit && html`<button type="button" class="fs-key-add" onClick=${pickMore}><${Icon} n="plus" /><span>放一條進來</span></button>`}</div>`;
}
const Nothing = ({ pane }) => html`<${Empty} icon="layout-grid" title="還沒有可以按的流程" text="建立一條「我按下按鈕才做」的流程，它就會出現在這裡。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => pane.go('#/flow/new')}>建立自動化</${Btn}>`} />`;

/** 從指令面板、浮窗打開的抽屜 */
export function openQuick() {
  start().catch(() => {});
  return sheet(({ close }) => { const pane = { go: (h) => { close(); go(h); } }; return html`<div class="fs-qsheet">${flows().length ? html`<${QuickGrid} pane=${pane} /><${Btn} kind="plain" size="s" onClick=${() => pane.go('#/flow/quick')}>整理這一面</${Btn}>` : html`<${Nothing} pane=${pane} />`}</div>`; }, { title: '要跑哪一條？' });
}

// ---------- 從別的地方直接執行 ----------
// 不離開現在的畫面，用提示說結果。等你確認和沒有成功，引擎會照通知設定說；設成「不用」的時候才由這裡說，自己按的總要有個交代
function follow(r, flow) {
  let asked = false; const mute = (what) => settings.peek('flow.notify', {})?.[what] === 'none';
  const stop = effect(() => {
    const run = r.run.value; if (!run) return;
    if (run.status !== 'approval') asked = false;
    else if (!asked && mute('ask')) { asked = true; toast(`「${flow.title}」停下來等你確認`, { tone: 'warn', ms: 12000, action: { label: '看看', run: () => openAsk(run) } }); }
    if (!ended(run)) return;
    queueMicrotask(() => stop());
    if (BAD.includes(run.status)) { if (mute('bad')) toast(`「${flow.title}」沒有成功${run.error?.message ? '：' + run.error.message : ''}`, { tone: 'bad', action: { label: '看原因', run: () => go('#/flow/doctor/' + run.id) } }); } else if (run.status !== 'cancelled') toast(`「${flow.title}」做好了`, { tone: 'ok', action: { label: '看結果', run: () => go('#/flow/run/' + run.id) } });
  });
}
/** ask：先問一聲再跑（從網址進來、又不在快捷面板上的） */
export async function runFromAnywhere(id, { ask = false } = {}) {
  const flow = store.get(id); if (!flow || flow.deletedAt || flow.kind !== 'flow') { toast('這條流程已經不在了，可能刪掉了，或在別的裝置上。', { tone: 'warn' }); return null; }
  if (ask && !(await confirm({ title: `執行「${flow.title}」？`, text: flow.desc || '會照流程的設定跑一次。', ok: '執行', icon: 'play' }))) return null;
  const r = await launch(flow, MAIN, { open: false }); if (!r) return null;
  toast(`開始執行「${flow.title}」`, { icon: 'play', action: { label: '看過程', run: () => go('#/flow/run/' + r.id) } }); follow(r, flow); return r;
}

export default function QuickPage({ route }) {
  const pane = usePane(), [edit, setEdit] = useState(false), any = flows().length > 0, seen = useRef('');
  useEffect(() => { start().catch(() => {}); }, []);
  // 帶著 ?run= 進來的是手機捷徑：自己放在面板上的直接跑，其他的先問一聲
  useEffect(() => { const id = route.query.run; if (!id || seen.current === id) return; seen.current = id; pane.go('#/flow/quick', { replace: true }); runFromAnywhere(id, { ask: !(quickIds() || []).includes(id) }); }, [route.query.run]);
  usePlace({ title: '快捷執行', ids: [], text: () => quickFlows().map((f) => `${f.title}（編號 ${f.id}）`).join('\n') });
  return html`<${Page} class="fs-quick" title="快捷執行" back=${() => pane.go('#/flow')} actions=${any && html`<${Btn} size="s" kind=${edit ? 'primary' : 'soft'} icon=${edit ? 'check' : 'pencil'} onClick=${() => setEdit(!edit)}>${edit ? '好了' : '整理'}</${Btn}>`}>
    ${any ? html`<${QuickGrid} pane=${pane} edit=${edit} /><p class="fs-hint">${edit ? '按住拖曳可以換位置，也可以在每一顆的選單裡往前、往後移。' : '按一下就跑，長按有更多。今日頁的小工具「快速執行」放的是同樣這幾顆。'}</p>` : html`<${Nothing} pane=${pane} />`}
  </${Page}>`;
}
