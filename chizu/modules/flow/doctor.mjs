// UI-012 錯誤診斷：說清楚哪一步、為什麼、怎麼修，修好就從那一步接著做。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Note, Empty, Skeleton, toast, copyText } from '../../core/ui.mjs';
import { diagnose, resumeRun, rollback, nodeType } from '../../flow/index.mjs';
import { ended } from './live.mjs';
import { Up } from './studio.mjs';
import { useRun, useSeen, Output } from './run.mjs';
import { Mini } from './mini.mjs';
import { nodeInfo } from './editor/words.mjs';
import { State, dayAt, launch } from './parts.mjs';

export default function Doctor({ route }) {
  const id = route.path[1], pane = usePane(), run = useRun(id), [busy, set] = useState(''), [raw, setRaw] = useState(false); useSeen(run && '#/flow/doctor/' + id);
  if (run === undefined) return html`<${Page} title="錯誤診斷"><${Skeleton} lines=${5} /></${Page}>`;
  const back = html`<${Up} to="#/flow/runs" label="回執行紀錄" />`;
  if (!run) return html`<${Page} title=${html`${back}<h1>錯誤診斷</h1>`}><${Empty} icon="history" title="找不到這次執行" text="紀錄可能已經超過保留天數，清掉了。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/runs')}>看所有紀錄</${Btn}>`} /></${Page}>`;
  const d = diagnose(run), key = d.node, nid = String(key || '').split('.').pop(), node = run.flow.nodes.find((n) => n.id === nid), s = run.nodes?.[key], real = store.get(run.flowId), i = node && nodeInfo(run.flow, node);
  const act = async (name, fn) => { set(name); try { const r = await fn(); if (r?.id) pane.go('#/flow/run/' + r.id); } catch (e) { toast(e.message, { tone: 'bad' }); } set(''); };
  const steps = d.steps.filter((x) => !(x.action?.run && d.canResume)), before = node ? node.dependsOn.map((x) => x.split(':')[0]).map((x) => [run.flow.nodes.find((n) => n.id === x), run.nodes?.[x]]).filter(([n, v]) => n && v?.output) : [];
  if (!ended(run)) return html`<${Page} title=${html`${back}<h1>錯誤診斷</h1>`}><${Empty} icon="loader" title="這次還在跑" text="跑完如果有問題，會在這裡說原因。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/run/' + run.id)}>看執行面板</${Btn}>`} /></${Page}>`;
  if (['completed', 'partial'].includes(run.status) && !s?.error && !d.unsure) return html`<${Page} title=${html`${back}<h1>錯誤診斷</h1>`}><${Empty} icon="circle-check" title="這次沒有出錯" text="每一步都做完了。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/run/' + run.id)}>看執行面板</${Btn}>`} /></${Page}>`;
  return html`<${Page} class="fs-doc" title=${html`${back}<h1>哪裡出錯</h1>`} sub=${html`${run.name}・${dayAt(run.startedAt)}`}>
    <section class="fs-dx"><header>${i ? html`<span class=${'nc-ic t-' + i.tone}><${Icon} n=${i.icon} /></span>` : null}<div><small>${d.name || i?.name || '整條流程'}</small><h2>${d.title}</h2></div><${State} s=${run.status} /></header><p>${d.why}</p></section>
    ${steps.length > 0 && html`<section class="fs-fix"><h2>怎麼修</h2><ol>${steps.map((x, n) => html`<li key=${n}><b>${n + 1}</b><span>${x.text}</span>${x.action && html`<${Btn} size="s" busy=${busy === 'x' + n} onClick=${() => (x.action.open ? pane.go(x.action.open) : act('x' + n, x.action.run))}>${x.action.label}</${Btn}>`}</li>`)}</ol></section>`}
    <div class="fs-doc-a">${d.unsure ? html`<${Btn} kind="primary" busy=${busy === 'skip'} onClick=${() => act('skip', () => resumeRun(run.id, { confirmUnknown: 'done' }))}>我看過了，已經成功</${Btn}><${Btn} busy=${busy === 'redo'} onClick=${() => act('redo', () => resumeRun(run.id, { confirmUnknown: true }))}>沒有成功，重做這一步</${Btn}>` : d.canResume && html`<${Btn} kind="primary" icon="play" busy=${busy === 'go'} onClick=${() => act('go', () => resumeRun(run.id))}>從這一步接著做</${Btn}>`}
      ${real && html`<${Btn} icon="workflow" onClick=${() => pane.go(`#/flow/edit/${run.flowId}${nid ? '?node=' + nid : ''}`)}>打開這一步的設定</${Btn}><${Btn} kind="plain" onClick=${() => launch(real, pane, { mode: 'draft' })}>先試跑一次</${Btn}>`}
      ${run.status !== 'rolled_back' && Object.values(run.nodes || {}).some((n) => n.undoId) && html`<${Btn} kind="plain" icon="undo-2" busy=${busy === 'undo'} onClick=${() => act('undo', async () => { const r = await rollback(run.id); toast(r?.kept?.length ? `有 ${r.kept.length} 步收不回來，其他都還原了` : '前面做的都還原了'); })}>撤銷前面做的</${Btn}>`}</div>
    <section class="fs-where"><h2>停在哪裡</h2><div class="fs-stage"><${Mini} flow=${run.flow} states=${run.nodes} selected=${nid} /></div></section>
    ${before.length > 0 && html`<section class="fs-got"><h2>這一步拿到的資料</h2>${before.map(([n, v]) => html`<details key=${n.id}><summary>${n.name}</summary><${Output} s=${v} def=${nodeType(n.type)} /></details>`)}</section>`}
    <button type="button" class="fv-more" aria-expanded=${raw} onClick=${() => setRaw(!raw)}><${Icon} n=${raw ? 'chevron-down' : 'caret-right'} />原始訊息<small>${[d.code, d.status].filter(Boolean).join('・')}</small></button>
    ${raw && html`<div class="fs-raw"><pre>${[d.detail || s?.error?.detail || s?.error?.message || run.error?.message, s?.error?.line && `第 ${s.error.line} 行`].filter(Boolean).join('\n')}</pre><${Btn} size="s" icon="copy" onClick=${() => { copyText(JSON.stringify({ node: d.name, code: d.code, status: d.status, message: s?.error?.message || run.error?.message, detail: d.detail }, null, 2)); toast('已複製'); }}>複製</${Btn}></div>`}
    ${run.mode === 'draft' && html`<${Note}>這是試跑，沒有動到任何資料。</${Note}>`}</${Page}>`;
}
