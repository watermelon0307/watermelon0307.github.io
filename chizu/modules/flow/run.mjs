// UI-009 執行面板：看它一步一步做事。左邊時間線，右邊流程圖；等你確認時直接在那一步回答。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Note, Empty, ObjRow, Skeleton, confirm, download, toast, cx } from '../../core/ui.mjs';
import { live, getRun, dropRuns, exportRuns, cancelRun, pauseRun, resumeRun, rollback, runFlow, stateInfo, runsSig } from '../../flow/index.mjs';
import { Face } from '../../core/ui/face.mjs';
import { usePlace } from '../../ai/context.mjs';
import { phone } from '../../shell/state.mjs';
import { ended, start } from './live.mjs';
import { State, fmtMs, clock, dayAt, coinText, modeInfo, launch, askPerms } from './parts.mjs';
import { Timeline, useTick, doing } from './timeline.mjs';
import { madeBy, resultLine } from './output.mjs';
import { asksOf } from './asks.mjs';
import { Mini } from './mini.mjs';

// 正在跑的看即時的，跑完的從紀錄讀
export function useRun(id) {
  const now = live.value.get(id)?.value, n = runsSig.value, [old, set] = useState(null);
  useEffect(() => { if (now) return; let on = true; getRun(id).then((r) => on && set(r || false), () => on && set(false)); return () => { on = false; }; }, [id, !now, !now && n]);
  return now || old;
}
const nodeAt = (run, key) => run.flow.nodes.find((n) => n.id === key.slice(key.lastIndexOf('.') + 1));
const doneCount = (run) => { const top = run.flow.nodes.filter((n) => !n.parent && !n.off); return [top.filter((n) => ['done', 'skipped', 'failed'].includes(run.nodes[n.id]?.status)).length, top.length]; };
const MOOD = { completed: 'happy', partial: 'happy', failed: 'sad', timed_out: 'sad', approval: 'ask', paused: 'sleep', cancelled: 'idle', rolled_back: 'idle' };

// 最上面一句話：現在在做什麼，或這次的結果
function headline(run) {
  if (run.status === 'approval') return '停下來等你確認';
  if (run.status === 'paused') return '先暫停在這裡';
  if (run.status === 'completed') return run.mode === 'draft' ? '預覽好了，沒有動到任何資料' : '都做好了';
  if (run.status === 'partial') return '大部分做好了，有幾步沒有成功';
  if (run.status === 'failed') return '沒有做完';
  if (run.status === 'timed_out') return '超過時間上限，停下來了';
  if (run.status === 'cancelled') return '你停止了這次執行';
  if (run.status === 'rolled_back') return '這次的變更已經撤銷';
  const key = Object.keys(run.nodes).filter((k) => ['running', 'retrying', 'waiting'].includes(run.nodes[k].status)).pop();
  return key ? doing(nodeAt(run, key), run.nodes[key]) : run.status === 'queued' ? '排隊中，馬上輪到' : '正在安排下一步';
}
function Now({ run }) {
  const busy = !ended(run), [a, b] = doneCount(run); useTick(busy && !['approval', 'paused'].includes(run.status), 100);
  const ms = busy ? Date.now() - Date.parse(run.startedAt) : run.ms;
  return html`<header class=${cx('fs-now t-' + stateInfo(run.status).tone, 's-' + run.status)}><${Face} mood=${MOOD[run.status] || 'busy'} size=${44} /><div aria-live="polite"><h2>${headline(run)}</h2><p>${busy ? html`第 ${Math.min(a + 1, b)} 步，共 ${b} 步` : html`${dayAt(run.startedAt)}・${b} 個步驟`}${run.cost > 0 && html`・${coinText(run.cost)}`}</p></div><time>${fmtMs(ms)}</time></header>`;
}

// ---------- 控制 ----------
function Controls({ run, size, pane }) {
  const flow = store.get(run.flowId), again = async (mode) => { if (!flow) return toast('原本的流程已經刪掉了，沒辦法再執行。', { tone: 'warn' }); await launch(flow, pane, { mode, data: run.trigger?.data }); }, undo = Object.values(run.nodes).some((s) => s.undoId);
  if (!ended(run)) return html`${run.status === 'paused' ? html`<${Btn} size=${size} kind="primary" icon="play" onClick=${() => resumeRun(run.id)}>繼續</${Btn}>` : run.status !== 'approval' && html`<${Btn} size=${size} icon="pause" onClick=${() => { if (pauseRun(run.id) === false) toast('這一步停不下來，做完會再看一次。', { tone: 'warn' }); }}>暫停</${Btn}>`}<${Btn} size=${size} icon="square" onClick=${() => cancelRun(run.id)}>停止</${Btn}>`;
  if (run.status === 'failed' || run.status === 'timed_out') return html`<${Btn} size=${size} kind="primary" onClick=${() => pane.go('#/flow/doctor/' + run.id)}>看原因和修法</${Btn}><${Btn} size=${size} icon="rotate-cw" onClick=${() => again(run.mode)}>重新執行</${Btn}>`;
  return html`${run.mode === 'draft' ? html`<${Btn} size=${size} kind="primary" icon="play" disabled=${!flow} onClick=${() => again('live')}>真的執行</${Btn}>` : html`<${Btn} size=${size} icon="rotate-cw" disabled=${!flow} onClick=${() => again('live')}>再執行一次</${Btn}>`}${undo && run.status !== 'rolled_back' && html`<${Btn} size=${size} icon="undo-2" onClick=${() => undoRun(run)}>撤銷這次的變更</${Btn}>`}`;
}
async function undoRun(run) {
  const n = madeBy(run).length;
  if (!(await confirm({ title: '撤銷這次做的變更？', text: `${n ? `建立或改過的 ${n} 個項目會回到執行之前的樣子。` : '改過的內容會回到執行之前的樣子。'}之後你自己又改過的部分也會一起退回；寄出的信、送到外面的資料收不回來。`, ok: '撤銷', icon: 'undo-2' }))) return;
  try { const { undone, kept } = await rollback(run.id); toast(kept?.length ? `退回 ${undone} 項，${kept.length} 項收不回來` : undone ? `已退回 ${undone} 項` : '沒有可以退回的東西', { tone: kept?.length ? 'warn' : 'ok' }); } catch (e) { toast(e.message, { tone: 'bad' }); }
}

// ---------- 做出來的東西 ----------
function Made({ run }) {
  const ids = madeBy(run), last = run.flow.nodes.filter((n) => !n.parent && run.nodes[n.id]?.status === 'done').pop(), line = last && !ids.length ? resultLine(last, run.nodes[last.id]) : '';
  if (!ended(run) || run.mode === 'draft' || (!ids.length && !line)) return null;
  return html`<section class="fs-made"><h3>${ids.length ? '做出來的' : '最後的結果'}</h3>${ids.length ? html`<div class="fs-objs">${ids.slice(0, 8).map((id) => html`<${ObjRow} key=${id} id=${id} />`)}</div>${ids.length > 8 && html`<p class="fs-inn">還有 ${ids.length - 8} 個，在下面各步驟裡</p>`}` : html`<p>${line}</p>`}</section>`;
}
const Facts = ({ run }) => html`<dl class="fs-facts"><div><dt>開始</dt><dd>${dayAt(run.startedAt)}（${clock(run.startedAt)}）</dd></div>${run.endedAt && html`<div><dt>結束</dt><dd>${clock(run.endedAt)}</dd></div>`}<div><dt>方式</dt><dd>${run.mode === 'draft' ? '預覽' : run.mode === 'test' ? '試跑一步' : modeInfo(run.flow.executionMode).name}</dd></div><div><dt>版本</dt><dd>${run.version}</dd></div>${run.mode === 'live' && html`<div><dt>花費</dt><dd>${run.cost > 0 ? coinText(run.cost) : '沒有花虹幣'}</dd></div>`}</dl>`;
function Log({ run }) {
  const [open, set] = useState(false); if (!run.log?.length) return null;
  return html`<section class="fs-log"><button type="button" class="cz-more" aria-expanded=${open} onClick=${() => set(!open)}>${open ? '收起過程紀錄' : `過程紀錄（${run.log.length}）`}</button>${open && html`<ol>${run.log.slice(-200).map((l, i) => html`<li key=${i} class=${l.level === 'error' ? 't-bad' : l.level === 'warn' ? 't-warn' : ''}><time>${clock(l.at)}</time><span>${l.node && html`<b>${nodeAt(run, l.node)?.name || l.node}</b>`}${l.text}</span></li>`)}</ol>`}</section>`;
}

export default function RunPage({ route }) {
  const id = route.path[1], pane = usePane(), run = useRun(id), [sel, setSel] = useState(null), narrow = pane.size !== 'wide', small = phone.value;
  useEffect(() => { start().catch(() => {}); }, []);
  usePlace(run ? { title: `「${run.name}」的執行`, ids: [run.flowId], text: () => [`狀態：${stateInfo(run.status).name}`, ...run.flow.nodes.map((n) => `${n.name}：${run.nodes[n.id]?.status || 'idle'} ${resultLine(n, run.nodes[n.id]) || run.nodes[n.id]?.error?.message || ''}`)].join('\n').slice(0, 4000) } : { title: '執行面板' });
  if (run === null) return html`<${Page} title="執行面板" back=${() => pane.go('#/flow/runs')}><${Skeleton} lines=${6} /></${Page}>`;
  if (run === false) return html`<${Page} title="執行面板" back=${() => pane.go('#/flow/runs')}><${Empty} icon="history" title="找不到這次執行" text="可能超過保留天數自動清掉了，或是在別台裝置上跑的。執行紀錄只留在執行它的那台裝置。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/runs')}>看其他紀錄</${Btn}>`} /></${Page}>`;
  const flow = store.get(run.flowId), more = () => [flow && { label: '編輯這條流程', icon: 'workflow', run: () => pane.go('#/flow/edit/' + run.flowId) }, flow && { label: '這條流程的紀錄', icon: 'history', run: () => pane.go('#/flow/runs?flow=' + run.flowId) }, { label: '下載這次的紀錄', icon: 'download', hint: '不含金鑰', run: async () => download(await exportRuns([run.id]), `${run.name} 執行紀錄.json`, 'application/json') }, ended(run) && '-', ended(run) && { label: '刪除這筆紀錄', icon: 'trash-2', danger: true, run: async () => { if (await confirm({ title: '刪除這筆紀錄？', text: '紀錄刪掉就找不回來了，做出來的東西不會動。', ok: '刪除', danger: true })) { await dropRuns([run.id]); pane.go('#/flow/runs', { replace: true }); } } }].filter(Boolean);
  const map = html`<${Mini} flow=${run.flow} states=${run.nodes} selected=${sel} onPick=${(n) => setSel(n)} height=${narrow ? 92 : undefined} />`;
  return html`<${Page} wide class=${cx('fs-run', narrow && 'is-one')} title=${run.name} note=${run.mode === 'draft' ? '預覽' : run.mode === 'test' ? '試跑一步' : ''} back=${() => pane.go('#/flow/runs')} actions=${!small && html`<${Controls} run=${run} size="s" pane=${pane} />`} more=${more} foot=${small && html`<div class="fs-ctl"><${Controls} run=${run} pane=${pane} /></div>`}>
    <div class="fs-run-in"><div class="fs-run-l"><${Now} run=${run} />${narrow && html`<div class="fs-map">${map}</div>`}<${Made} run=${run} /><${Timeline} run=${run} sel=${sel} onSel=${setSel} /><${Log} run=${run} /></div>
      ${!narrow && html`<aside class="fs-run-r"><div class="fs-map">${map}</div><${Facts} run=${run} /></aside>`}</div>${narrow && html`<${Facts} run=${run} />`}
  </${Page}>`;
}
