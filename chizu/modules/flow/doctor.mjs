// UI-012 錯誤診斷：發生什麼、卡在哪一步、一步一步怎麼修，修好就從那一步接著跑。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Empty, Note, Skeleton, copyText, toast, cx } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { ask } from '../../shell/ai.mjs';
import { usePlace } from '../../ai/context.mjs';
import { diagnose, resumeRun, order, nodeType } from '../../flow/index.mjs';
import { ended, start } from './live.mjs';
import { State, fmtMs, dayAt, clock, flowOf, FlowIcon, launch, turn, useRuns } from './parts.mjs';
import { useRun } from './run.mjs';
import { Mini } from './mini.mjs';

const FAILED = ['failed', 'timed_out'], NOT_DONE = [...FAILED, 'partial'];
const idOf = (key) => String(key || '').slice(String(key || '').lastIndexOf('.') + 1);
const nodeOf = (run, key) => run.flow?.nodes?.find((n) => n.id === idOf(key));

// ---------- 卡在哪一步 ----------
function Where({ run, node, key: _, ...p }) {
  const list = order(run.flow, null).map((id) => run.flow.nodes.find((n) => n.id === id)).filter((n) => n && !n.off), top = list.find((n) => n.id === node?.id) || list.find((n) => n.id === node?.parent), i = list.indexOf(top), done = list.filter((n) => run.nodes[n.id]?.status === 'done').length, rest = list.length - done - 1;
  return html`<section class="fs-where"><div class="fs-map"><${Mini} flow=${run.flow} states=${run.nodes} selected=${node?.id} ...${p} /></div>
    <p>${i >= 0 ? html`停在第 <b>${i + 1}</b> 步，共 ${list.length} 步。` : ''}${done ? `前面做好的 ${done} 步都留著，` : '前面還沒有做完的步驟，'}${rest > 0 ? `後面 ${rest} 步還沒開始。` : '後面沒有別的步驟了。'}</p></section>`;
}

// ---------- 一步一步修 ----------
// 去修連線時記住這一頁，改好按返回就能接著跑
const withBack = (path, runId) => (path.startsWith('#/flow/connect/') ? `${path}?back=${encodeURIComponent('#/flow/doctor/' + runId)}` : path);
function Fixes({ steps, pane, runId, onResume }) {
  const [did, setDid] = useState([]);
  const act = async (a, i) => { setDid((l) => [...new Set([...l, i])]); try { if (a.open) return pane.go(withBack(a.open, runId)); const r = await a.run?.(); if (r?.id) onResume(r); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<ol class="fs-fix">${steps.map((s, i) => html`<li key=${i} class=${did.includes(i) ? 'is-did' : ''}><i>${did.includes(i) ? html`<${Icon} n="check" />` : i + 1}</i><span>${s.text}</span>${s.action && html`<${Btn} size="s" onClick=${() => act(s.action, i)}>${s.action.label}</${Btn}>`}</li>`)}</ol>`;
}
// 同一步是不是常常失敗：連續出事的，先停下來比一直重試好
function Again({ run, node, pane }) {
  const [list] = useRuns({ flowId: run.flowId, status: FAILED, days: 30, limit: 60 }, [run.flowId]), flow = store.get(run.flowId), same = (list || []).filter((r) => r.mode === 'live' && idOf(r.error?.node) === node?.id), others = same.filter((r) => r.id !== run.id);
  if (!others.length) return null;
  return html`<section class="fs-again"><h3>最近 30 天，這一步失敗過 ${same.length} 次</h3><ul>${others.slice(0, 5).map((r) => html`<li key=${r.id}><button type="button" onClick=${() => pane.go('#/flow/doctor/' + r.id)}><time>${dayAt(r.startedAt)}</time><span>${r.error?.message}</span><${Icon} n="caret-right" /></button></li>`)}</ul>
    ${same.length > 2 && flow?.enabled && html`<p>修好之前可以先停下來，就不會一直失敗。<${Btn} size="s" icon="pause" onClick=${() => turn(flow, false, pane)}>先暫停這條</${Btn}></p>`}</section>`;
}
function Details({ run, node, s, code }) {
  const [open, set] = useState(false), e = s?.error || run.error || {}, rows = [['時間', `${dayAt(run.startedAt)}（${clock(run.startedAt)}）`], node && ['步驟', `${node.name}（${nodeType(node.type)?.name || node.type}）`], ['代碼', [e.status && `HTTP ${e.status}`, e.code && String(e.code) !== String(e.status) ? e.code : '', !e.status && !e.code && code].filter(Boolean).join('・') || '沒有'], s?.tries > 1 && ['試過', `${s.tries} 次`], e.host && ['對方', e.host], s?.ms != null && ['花了', fmtMs(s.ms)]].filter(Boolean);
  const text = [`流程：${run.name} ${run.version}`, ...rows.map(([k, v]) => `${k}：${v}`), `訊息：${e.message || run.error?.message || ''}`, e.detail && `細節：${e.detail}`, `編號：${run.id}`].filter(Boolean).join('\n');
  return html`<section class="fs-tech"><button type="button" class="cz-more" aria-expanded=${open} onClick=${() => set(!open)}>${open ? '收起細節' : '看細節（給懂技術的人）'}</button>
    ${open && html`<dl class="fs-facts">${rows.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>${e.detail && html`<pre class="fs-json">${e.detail}</pre>`}${s?.input && html`<h4>這一步收到的內容</h4><pre class="fs-json">${JSON.stringify(s.input, null, 2)}</pre>`}<${Btn} size="s" kind="plain" icon="copy" onClick=${async () => toast(await copyText(text) ? '已複製，不含金鑰' : '複製沒有成功，請長按選取')}>複製這些細節</${Btn}>`}</section>`;
}

// ---------- 沒有指定是哪一次 ----------
function Recent({ pane }) {
  const [all, bad] = useRuns({ status: FAILED, days: 90, limit: 60 }), runs = all ? all.filter((r) => r.mode === 'live') : bad ? [] : null;
  return html`<${Page} title="錯誤診斷" back=${() => pane.go('#/flow/runs')}>${runs === null ? html`<${Skeleton} lines=${5} />` : !runs.length ? html`<${Empty} icon="circle-check" title="最近沒有失敗的執行" text="哪一次沒有成功，會在這裡告訴你原因和修法。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/runs')}>看執行紀錄</${Btn}>`} />`
    : html`<div class="fs-going">${runs.map((r) => html`<button type="button" key=${r.id} onClick=${() => pane.go('#/flow/doctor/' + r.id)}><${FlowIcon} flow=${flowOf(r)} size=${36} /><span><b>${r.name}</b><small>${r.error?.message || '沒有留下原因'}</small></span><${State} s=${r.status} label=${dayAt(r.startedAt)} /><${Icon} n="caret-right" /></button>`)}</div>`}</${Page}>`;
}

// ---------- 整頁 ----------
function Report({ run, pane }) {
  const wide = pane.size === 'wide', d = diagnose(run), node = nodeOf(run, d.node), s = run.nodes?.[d.node], flow = store.get(run.flowId), [busy, setBusy] = useState(false);
  const back = (r) => pane.go('#/flow/run/' + (r?.id || run.id));
  const resume = async () => { setBusy(true); try { await start(); const r = await resumeRun(run.id, { from: 'failed' }); if (r === null || r === false) throw new Error('這次執行接不上了，請整條重新執行。'); back(r); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  const help = () => ask(`「${run.name}」${dayAt(run.startedAt)}的執行沒有成功，停在「${node?.name || '某一步'}」：${d.why}\n幫我看看是什麼原因、要怎麼修？（執行編號 ${run.id}）`).catch((e) => toast(e.message, { tone: 'bad' }));
  usePlace({ title: `「${run.name}」失敗的診斷`, ids: [run.flowId], text: () => `執行編號 ${run.id}\n${d.title}\n${d.why}\n${d.steps.map((x, i) => `${i + 1}. ${x.text}`).join('\n')}` });
  // 「從失敗的地方接著跑」有專屬的大按鈕，清單裡就不重複
  const steps = d.steps.filter((x) => !(d.canResume && /重新執行|接著跑|重新開始/.test(x.action?.label || '') && !x.action?.open)), map = html`<${Where} run=${run} node=${node} height=${wide ? undefined : 96} />`;
  const main = html`<header class="fs-dh"><${Face} mood="think" size=${48} /><div><h2>${d.title}</h2><p><${FlowIcon} flow=${flow || run.flow} size=${20} /><span>${run.name}</span><time>${dayAt(run.startedAt)}</time></p></div></header>
    <p class="fs-why1">${d.why}</p>${!wide && map}
    ${d.causes?.length > 0 && html`<section class="fs-cause"><h3>可能的原因</h3><ul>${d.causes.map((c) => html`<li key=${c.text || c}>${c.text || c}</li>`)}</ul></section>`}
    ${steps.length > 0 && html`<section><h3>可以這樣修</h3><${Fixes} steps=${steps} pane=${pane} runId=${run.id} onResume=${back} /></section>`}
    <section class="fs-redo"><div><b>${d.canResume ? '修好之後，從這一步接著跑' : '修好之後，重新執行一次'}</b><small>${d.canResume ? '前面做完的不會重做，也不會重複寄出。' : flow ? '會從第一步開始。' : '原本的流程已經刪掉了，要先從垃圾桶放回來。'}</small></div>
      <footer>${d.canResume && html`<${Btn} kind="primary" icon="play" busy=${busy} onClick=${resume}>接著跑</${Btn}>`}<${Btn} kind=${d.canResume ? 'soft' : 'primary'} icon="rotate-cw" disabled=${!flow} onClick=${() => launch(flow, pane, { mode: run.mode === 'draft' ? 'draft' : 'live', like: run })}>整條重跑</${Btn}></footer></section>
    <button type="button" class="fs-help" onClick=${help}><${Icon} n="sparkles" /><span><b>請芝芝一起看</b><small>會把這次的錯誤說明交給芝芝，不包含金鑰</small></span><${Icon} n="caret-right" /></button>
    <${Again} run=${run} node=${node} pane=${pane} /><${Details} run=${run} node=${node} s=${s} code=${d.code} />`;
  const more = () => [{ label: '看執行過程', icon: 'list-tree', run: () => pane.go('#/flow/run/' + run.id) }, flow && { label: '編輯這條流程', icon: 'workflow', run: () => pane.go(`#/flow/edit/${run.flowId}${node ? '?node=' + node.id : ''}`) }, { label: '這條流程的紀錄', icon: 'history', run: () => pane.go('#/flow/runs?flow=' + run.flowId) }].filter(Boolean);
  return html`<${Page} class=${cx('fs-doc', !wide && 'is-one')} title="錯誤診斷" back=${() => pane.go('#/flow/runs')} more=${more}><div class="fs-doc-in"><div class="fs-doc-l">${main}</div>${wide && html`<aside>${map}</aside>`}</div></${Page}>`;
}
export default function DoctorPage({ route }) {
  const id = route.path[1], pane = usePane(), run = useRun(id || ''); useEffect(() => { start().catch(() => {}); }, []);
  if (!id) return html`<${Recent} pane=${pane} />`;
  if (run === null) return html`<${Page} title="錯誤診斷" back=${() => pane.go('#/flow/runs')}><${Skeleton} lines=${6} /></${Page}>`;
  if (run === false) return html`<${Page} title="錯誤診斷" back=${() => pane.go('#/flow/runs')}><${Empty} icon="history" title="找不到這次執行" text="可能超過保留天數自動清掉了，或是在別台裝置上跑的。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/doctor')}>看其他失敗的</${Btn}>`} /></${Page}>`;
  if (!NOT_DONE.includes(run.status)) return html`<${Page} title="錯誤診斷" back=${() => pane.go('#/flow/runs')}><${Empty} icon=${ended(run) ? 'circle-check' : 'loader'} title=${run.status === 'completed' ? '這次執行是成功的' : ended(run) ? '這次執行沒有出錯' : '還在跑，先看看它的進度'} text=${run.status === 'cancelled' ? '它是被停下來的，不是失敗。' : ''} action=${html`<${Btn} onClick=${() => pane.go('#/flow/run/' + run.id)}>看執行過程</${Btn}>`} />${run.error && html`<${Note} tone="warn">${run.error.message}</${Note}>`}</${Page}>`;
  return html`<${Report} key=${run.id} run=${run} pane=${pane} />`;
}
