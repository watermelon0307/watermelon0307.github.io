// UI-009 執行面板：看著每一步進行，要確認的停下來給你看，隨時可以停、暫停、撤銷。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { alerts, dismiss } from '../../core/remind.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { useNow, Page, Btn, IconBtn, Icon, Note, Empty, Progress, Area, Input, Skeleton, menu, confirm, toast, copyText, cx } from '../../core/ui.mjs';
import { live, getRun, approve, pauseRun, cancelRun, resumeRun, rollback, runFlow, order, nodeType, stateInfo } from '../../flow/index.mjs';
import { Md } from '../../core/ui/md.mjs';
import { ended } from './live.mjs';
import { Up } from './studio.mjs';
import { FlowField } from './fields.mjs';
import { NODE_STATES, statesOf } from './node-card.mjs';
import { nodeInfo } from './editor/words.mjs';
import { Mini } from './mini.mjs';
import { State, SOURCES, fmtMs, dayAt, clock, coinText, launch } from './parts.mjs';

/** 一次執行：正在跑的看即時的，跑完的讀紀錄 */
export function useRun(id) {
  const sig = live.value.get(id), now = sig?.value, [old, set] = useState(undefined);
  useEffect(() => { if (now) return; let on = true; getRun(id).then((r) => on && set(r), () => on && set(null)); return () => { on = false; }; }, [id, !!now]);
  return now || old;
}
// 已經打開來看了，那張提醒卡就收掉
export const useSeen = (hash) => useEffect(() => { if (hash) for (const a of alerts.value) if (a.open === hash) dismiss(a.key); }, [hash, alerts.value]);
const asText = (v) => { if (v === null || v === undefined || v === '') return ''; if (typeof v === 'string') return /^\d{4}-\d\d-\d\dT\d\d:\d\d[\d:.]*(?:Z|[+-]\d\d:\d\d)?$/.test(v) ? dayAt(v) : v; if (Array.isArray(v)) return v.map((x) => '- ' + (typeof x === 'object' && x ? x.title || x.name || x.text || JSON.stringify(x) : String(x))).join('\n'); if (typeof v === 'boolean') return ''; if (typeof v === 'object') return v.text || v.message || JSON.stringify(v, null, 2); return String(v); };
const linkOf = (o) => { const c = o && typeof o === 'object' ? [o.open, o.note?.url, o.event?.url, o.task?.url, o.url] : []; return c.find((u) => typeof u === 'string' && u.startsWith('#/')); };
/** 一步的輸出 → 給人看的樣子 */
export function Output({ s, def }) {
  const o = s.output; if (s.draft) return html`<div class="fs-out"><small>試跑，不會真的做</small><${Md} text=${asText(s.preview ?? o)} /></div>`;
  if (!o || typeof o !== 'object') return asText(o) ? html`<div class="fs-out"><${Md} text=${asText(o)} /></div>` : null;
  const outs = (typeof def?.outputs === 'function' ? def.outputs(s.input || {}) : def?.outputs) || [], main = typeof o.text === 'string' && o.text ? 'text' : outs.find((x) => typeof o[x.id] !== 'boolean')?.id, rest = outs.filter((x) => x.id !== main && o[x.id] !== undefined && o[x.id] !== null && o[x.id] !== '' && typeof o[x.id] !== 'object' && !/Id$/.test(x.id)).map((x) => (typeof o[x.id] === 'boolean' ? { ...x, yes: true } : x));
  return html`<div class="fs-out">${asText(o[main]) && html`<${Md} text=${asText(o[main]).slice(0, 6000)} />`}${rest.length > 0 && html`<dl>${rest.slice(0, 6).map((x) => html`<div key=${x.id}><dt>${x.name}</dt><dd>${x.yes ? (o[x.id] ? '是' : '否') : asText(o[x.id])}</dd></div>`)}</dl>`}</div>`;
}

// 停下來等你：流程整份先看過、某一步要確認、或要你填資料
export function AskBox({ run, k, s }) {
  const a = s.ask || {}, [val, set] = useState(null), [vals, setVals] = useState(() => Object.fromEntries((a.fields || []).map((f) => [f.id, f.default]))), [note, setNote] = useState(''), [busy, setBusy] = useState(false), name = run.flow?.nodes?.find((n) => n.id === k.split('.').pop())?.name;
  const go = async (ok, extra = {}) => { setBusy(true); try { await approve(run.id, k, { ok, ...extra }); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); }, text = asText(a.show);
  if (a.kind === 'input') return html`<section class="fs-gate"><h2><${Icon} n="pencil" />${a.title || '幫我填一下'}</h2><div class="cz-form">${(a.fields || []).map((f) => html`<${FlowField} key=${f.id} f=${{ ...f, vars: false }} value=${vals[f.id]} onChange=${(v) => setVals({ ...vals, [f.id]: v })} />`)}</div><footer><${Btn} kind="plain" onClick=${() => go(false)}>不填，停在這裡</${Btn}><${Btn} kind="primary" busy=${busy} onClick=${() => go(true, { value: vals })}>送出，繼續</${Btn}></footer></section>`;
  if (a.kind === 'plan') return html`<section class="fs-gate"><h2><${Icon} n="shield-check" />${a.title || '這些會真的動手，可以嗎？'}</h2><ul class="fs-plan">${(a.list || []).map((x) => { const d = nodeInfo(run.flow, run.flow.nodes.find((n) => n.id === x.id) || 'trigger'); return html`<li key=${x.id} class=${'t-' + d.tone}><span class="nc-ic"><${Icon} n=${x.icon || d.icon} /></span><span><b>${x.name}</b><small>${asText(x.text) || d.sum}</small></span></li>`; })}</ul><footer><${Btn} kind="plain" onClick=${() => go(false)}>先不要</${Btn}><${Btn} kind="primary" busy=${busy} onClick=${() => go(true)}>可以，開始做</${Btn}></footer></section>`;
  return html`<section class="fs-gate"><h2><${Icon} n="shield-check" />${a.title || name || '這樣可以嗎？'}</h2>${a.edit && val !== null ? html`<${Area} value=${val} rows=${8} max=${520} aria-label="修改內容" onInput=${set} />` : text && html`<div class="fs-show"><${Md} text=${text} /></div>`}
    ${note !== '' || (a.edit && val !== null) ? html`<${Input} value=${note} aria-label="補充" placeholder="想補充什麼（可以不填）" onInput=${setNote} />` : null}
    <footer>${a.edit && val === null && html`<${Btn} kind="plain" icon="pencil" onClick=${() => set(text)}>先改一下</${Btn}>`}<span class="sp" /><${Btn} onClick=${() => go(false, { note })}>不同意</${Btn}><${Btn} kind="primary" busy=${busy} onClick=${() => go(true, { value: val ?? undefined, note })}>${val !== null ? '用改好的，繼續' : '同意，繼續'}</${Btn}></footer></section>`;
}

const timeline = (run) => { const keys = Object.keys(run.nodes || {}), rank = new Map(); const walk = (parent) => { for (const id of order(run.flow, parent)) { rank.set(id, rank.size); walk(id); } }; try { walk(null); } catch { /* 舊紀錄 */ } const at = (k) => Date.parse(run.nodes[k].startedAt) || 9e15; return keys.sort((a, b) => at(a) - at(b) || (rank.get(a.split('.').pop()) ?? 99) - (rank.get(b.split('.').pop()) ?? 99)); };
function Step({ run, k, open, onOpen }) {
  const pane = usePane(), s = run.nodes[k], id = k.split('.').pop(), node = run.flow?.nodes?.find((n) => n.id === id), i = node ? nodeInfo(run.flow, node) : { name: id, icon: 'puzzle', tone: 'gray', sum: '' }, st = NODE_STATES[s.status], turnNo = /\[(\d+)\]/.exec(k)?.[1], has = s.output || s.preview || s.error || s.draft, href = linkOf(s.output);
  return html`<li class=${cx('fs-step', 's-' + s.status, open && 'is-open')}><button type="button" onClick=${() => onOpen(open ? null : k)} aria-expanded=${open} disabled=${!has && !s.input}>
      <span class=${'nc-ic t-' + i.tone}><${Icon} n=${i.icon} /></span><span class="fs-step-t"><b>${i.name}${turnNo !== undefined && html`<em>第 ${+turnNo + 1} 筆</em>`}</b><small>${s.error?.message || (s.status === 'skipped' ? '這次用不到' : i.sum)}</small></span>
      <span class=${cx('fs-st t-' + (st?.tone || 'gray'), 's-' + s.status)}>${st && html`<${Icon} n=${st.icon} />`}${s.status === 'done' ? fmtMs(s.ms) : st?.text || '還沒開始'}</span></button>
    ${s.status === 'running' && s.progress > 0 && s.progress < 1 && html`<${Progress} value=${s.progress} label=${`${i.name}的進度`} />`}
    ${open && html`<div class="fs-step-b">${s.error && html`<${Note} tone="bad">${s.error.message}</${Note}>`}<${Output} s=${s} def=${node && nodeType(node.type)} />${href && html`<${Btn} size="s" iconEnd="arrow-right" onClick=${() => pane.go(href)}>打開看看</${Btn}>`}<p class="fs-meta">${[s.tries > 1 && `試了 ${s.tries} 次`, s.cost > 0 && coinText(s.cost), s.passed && '這次沿用上次的結果', s.undone && '已撤銷'].filter(Boolean).join('・')}</p></div>`}</li>`;
}

export default function RunPage({ route }) {
  const id = route.path[1], pane = usePane(), run = useRun(id), going = run && !ended(run), [open, setOpen] = useState(null), [log, setLog] = useState(false); useNow(going ? 1000 : 60000); useSeen(run && '#/flow/run/' + id);
  if (run === undefined) return html`<${Page} title="執行面板"><${Skeleton} lines=${6} /></${Page}>`;
  if (!run) return html`<${Page} title=${html`<${Up} to="#/flow/runs" /><h1>執行面板</h1>`}><${Empty} icon="history" title="找不到這次執行" text="紀錄可能已經超過保留天數，清掉了。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/runs')}>看所有紀錄</${Btn}>`} /></${Page}>`;
  const flow = run.flow, keys = timeline(run), asks = keys.filter((k) => run.nodes[k].status === 'approval'), gate = asks.map((k) => [k, run.nodes[k]]), count = Object.values(statesOf(run)), done = count.filter((s) => ['done', 'skipped'].includes(s.status)).length, total = flow.nodes.filter((n) => !n.off).length, ms = going ? Date.now() - Date.parse(run.startedAt) : run.ms, real = store.get(run.flowId), draft = run.mode !== 'live', undoable = !going && run.status !== 'rolled_back' && !draft && keys.some((k) => run.nodes[k].undoId || run.nodes[k].status === 'done' && nodeType(flow.nodes.find((n) => n.id === k.split('.').pop())?.type)?.undo), failed = ['failed', 'timed_out'].includes(run.status), last = [...keys].reverse().find((k) => { const s = run.nodes[k], o = s.output; return s.status === 'done' && (s.preview || (o && typeof o === 'object' ? o.text || linkOf(o) : asText(o))); });
  const undo = async () => { if (!(await confirm({ title: '撤銷這次改過的東西？', text: '把這次新增和修改的還原。已經寄出或送到外面的收不回來，會列給你看。', ok: '撤銷' }))) return; try { const r = await rollback(run.id), left = r?.kept?.length || 0; toast(left ? `撤銷了能還原的，有 ${left} 步收不回來` : '這次改過的都還原了', { tone: left ? 'warn' : 'ok' }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const again = async () => { if (real) return launch(real, pane, { mode: run.mode === 'draft' ? 'draft' : 'live', data: run.trigger?.data }); const r = await runFlow(flow, { mode: 'draft' }); pane.go('#/flow/run/' + r.id); };
  const more = (e) => menu(e.currentTarget, [real && { label: '編輯流程', icon: 'workflow', run: () => pane.go('#/flow/edit/' + run.flowId) }, { label: '這條流程的紀錄', icon: 'history', run: () => pane.go('#/flow/runs?flow=' + run.flowId) }, { label: '複製日誌', icon: 'copy', run: () => { copyText((run.log || []).map((l) => `${clock(l.at)} ${l.text}`).join('\n')); toast('已複製日誌'); } }].filter(Boolean));
  const shown = open ?? (!going && !gate.length ? last : null);
  return html`<${Page} class="fs-run" wide title=${html`<${Up} to="#/flow/runs" label="回執行紀錄" /><h1>${run.name || flow.title}</h1>`} actions=${html`${going ? html`${run.status === 'paused' ? html`<${Btn} icon="play" onClick=${() => resumeRun(run.id)}>繼續</${Btn}>` : html`<${Btn} icon="pause" class="fs-hide-s" onClick=${() => pauseRun(run.id)}>暫停</${Btn}>`}<${Btn} icon="square" onClick=${() => cancelRun(run.id)}>停止</${Btn}>` : html`${undoable && html`<${Btn} icon="undo-2" class="fs-hide-s" onClick=${undo}>撤銷這次</${Btn}>`}<${Btn} icon="rotate-cw" onClick=${again}>再跑一次</${Btn}>`}<${IconBtn} n="ellipsis" label="更多" onClick=${more} />`}>
    <div class="fs-run-in">
      <div class="fs-run-h"><${State} s=${run.status} />${draft && html`<span class="cz-chip">${run.mode === 'test' ? '測試一步' : '試跑，沒有動到資料'}</span>`}<span>${dayAt(run.startedAt)}・${(SOURCES[run.source] || SOURCES.manual)[0]}</span><span>${fmtMs(ms) || '剛開始'}</span>${run.cost > 0 && html`<span>${coinText(run.cost)}</span>`}${going && html`<${Progress} value=${total ? done / total : 0} label="整體進度" />`}</div>
      ${gate.map(([k, s]) => html`<${AskBox} key=${k} run=${run} k=${k} s=${s} />`)}
      ${count.some((s) => s.status === 'unknown' || s.unknown) ? html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${() => pane.go('#/flow/doctor/' + run.id)}>去確認</${Btn}>`}>中斷的時候有一步正要送到外面，不確定有沒有成功。先看過實際結果，再決定要不要重做。</${Note}>` : failed && html`<${Note} tone="bad" action=${html`<${Btn} size="s" onClick=${() => pane.go('#/flow/doctor/' + run.id)}>看怎麼修</${Btn}>`}>${run.error?.message || stateInfo(run.status).name}</${Note}>`}
      <div class="fs-run-g"><section class="fs-steps"><h2>步驟<small>${done}／${total}</small></h2><ol>${keys.map((k) => html`<${Step} key=${k} run=${run} k=${k} open=${shown === k} onOpen=${(v) => setOpen(v || '')} />`)}</ol>
        ${run.log?.length > 0 && html`<button type="button" class="fv-more" aria-expanded=${log} onClick=${() => setLog(!log)}><${Icon} n=${log ? 'chevron-down' : 'caret-right'} />執行日誌<small>${run.log.length} 行</small></button>`}${log && html`<ol class="fs-log">${run.log.map((l, i) => html`<li key=${i} class=${'is-' + l.level}><time>${clock(l.at)}</time><span>${l.text}</span></li>`)}</ol>`}</section>
      ${pane.size !== 'narrow' && html`<aside class="fs-stage"><${Mini} flow=${flow} states=${run.nodes} dir=${flow.nodes.length > 3 ? 'y' : undefined} selected=${shown?.split?.('.').pop()} onPick=${(n) => { const k = [...keys].reverse().find((x) => x.split('.').pop() === n); if (k) setOpen(k); }} /></aside>`}</div>
    </div></${Page}>`;
}
