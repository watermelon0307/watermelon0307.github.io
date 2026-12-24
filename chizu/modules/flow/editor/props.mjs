// 右側屬性面板：選到一步就是那一步的設定，選到好幾步是整批操作，什麼都沒選就是整條流程的設定。
import { html, useState, useEffect } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { Btn, IconBtn, Icon, Input, Area, Field, Toggle, Select, Seg, EditText, Stepper, Radio, toast, cx } from '../../../core/ui.mjs';
import { TRIGGER, MODES, nodeType, nodeList, resolveFields, isContainer, isEmpty, renameNode, defaultsOf, neededPermissions, modeWhy } from '../../../flow/index.mjs';
import { NODE_STATES, nodeInfo } from '../node-card.mjs';
import { fmtMs, askPerms, coinText } from '../parts.mjs';
import { FieldRow } from './fields.mjs';
import { Json } from './json.mjs';
import { TriggerProps } from './trigger.mjs';
import { stepMenu } from './canvas.mjs';
import { pickStep } from './library.mjs';

export function Fold({ title, note, id, open: first = false, children }) {
  const key = id && 'flow.edit.fold.' + id, [open, set] = useState(key ? settings.peek(key, first) : first);
  return html`<section class=${cx('fe-fold', open && 'is-open')}><button type="button" class="fe-fold-h" aria-expanded=${open} onClick=${() => { set(!open); if (key) settings.set(key, !open); }}><${Icon} n=${open ? 'chevron-down' : 'chevron-right'} /><b>${title}</b>${note && !open && html`<small>${note}</small>`}</button>${open && html`<div class="fe-fold-b">${children}</div>`}</section>`;
}

// ---------- 這一步的問題 ----------
function Issues({ s, id }) {
  const list = s.issues.value.filter((x) => x.node === id && !(x.level === 'error' && x.field)); if (!list.length) return null;
  return html`<div class="fe-iss">${list.map((x) => html`<div key=${x.key} class=${`fe-is t-${x.level === 'error' ? 'bad' : 'warn'}`}><${Icon} n="circle-alert" /><span>${x.text}</span>${x.fix && html`<${Btn} size="s" onClick=${() => fixIssue(s, x)}>${x.fix.label}</${Btn}>`}</div>`)}</div>`;
}
export function fixIssue(s, x) { try { s.edit(x.fix.label, (f) => x.fix.apply(f)); toast(`已修好：${x.fix.label}`, { tone: 'ok', action: { label: '復原', run: s.undo } }); } catch (e) { toast(e.message, { tone: 'bad' }); } }

// ---------- 只跑這一步 ----------
function Trial({ s, node, def }) {
  const r = s.resultOf(node.id), st = NODE_STATES[r?.status], busy = r?.status === 'running' || r?.status === 'retrying', outs = typeof def.outputs === 'function' ? def.outputs(node.params) : def.outputs || [], names = Object.fromEntries(outs.map((o) => [o.id, o.name])), [show, setShow] = useState('out');
  const lack = neededPermissions({ ...s.flow.value, nodes: [node] }).filter((p) => !s.flow.value.granted.includes(p)), writes = !['read', undefined].includes(def.level);
  const run = async () => { if (lack.length && !(await askPerms({ ...s.flow.peek(), nodes: [node] }, '允許並試跑'))) return; const got = await s.test(node.id); if (got?.status === 'failed') toast(got.error?.message || '這一步沒有成功', { tone: 'bad' }); };
  return html`<section class="fe-try"><header><b>結果</b>${st && !busy && html`<span class=${'fe-tag t-' + st.tone}><${Icon} n=${st.icon} />${st.text}${r.ms ? `・${fmtMs(r.ms)}` : ''}</span>`}<${Btn} size="s" icon="play" busy=${busy} onClick=${run}>${busy ? '執行中' : '只跑這一步'}</${Btn}></header>
    ${writes && !r && html`<p class="fe-hint">${/read$/.test(def.perm || '') ? '這一步會連到外面的網站拿資料。' : `這一步會真的${{ external: '送到外面', delete: '刪除東西', update: '修改資料', create: '新增資料', share: '分享出去' }[def.level] || '變更資料'}。`}前面的步驟沒跑過時，會用示範資料。</p>`}
    ${r?.status === 'failed' && html`<p class="fe-is t-bad"><${Icon} n="circle-alert" /><span>${r.error?.message || '沒有成功'}</span></p>`}
    ${r && !busy && html`${r.input && html`<${Seg} size="s" value=${show} options=${[{ v: 'out', label: '輸出' }, { v: 'in', label: '輸入' }]} onChange=${setShow} label="看哪一邊" />`}${show === 'in' && r.input ? html`<${Json} value=${r.input} title="輸入" />` : r.output ? html`<${Json} value=${r.output} path=${node.id} names=${names} title="輸出" />` : null}`}
    ${!r && outs.length > 0 && html`<p class="fe-outs">會給後面用：${outs.map((o) => o.name).join('、')}</p>`}</section>`;
}

// ---------- 進階 ----------
const MODE = [{ v: 'stop', label: '停下來並通知我' }, { v: 'skip', label: '略過，繼續往下' }, { v: 'branch', label: '走另一條路' }];
function OnError({ s, node, def }) {
  const e = node.onError, set = (patch, label = '修改出錯時的處理') => s.set(node.id, (n) => ({ onError: { ...n.onError, ...patch } }), label, node.id + '.onError'), alt = e.fallback?.type && nodeType(e.fallback.type), kin = nodeList({ withTools: false }).filter((d) => d.group === def.group && !d.container);
  return html`<div class="fe-f"><${Field} label="重試幾次" row hint=${e.retries ? `每次隔 ${e.waitSeconds || 0} 秒` : '只有連線、逾時這類問題才會重試'}><${Stepper} value=${e.retries} min=${0} max=${5} label="重試幾次" onChange=${(retries) => set({ retries })} /></${Field}></div>
    ${e.retries > 0 && html`<div class="fe-f"><${Field} label="每次隔幾秒" row><${Stepper} value=${e.waitSeconds || 0} min=${0} max=${600} step=${5} label="每次隔幾秒" onChange=${(waitSeconds) => set({ waitSeconds })} /></${Field}></div>`}
    <div class="fe-f"><${Field} label="還是出錯時"><${Select} value=${e.mode} options=${MODE} label="還是出錯時" onChange=${(mode) => set({ mode })} /></${Field}>${e.mode === 'branch' && html`<div class="fe-links"><button type="button" onClick=${(ev) => pickStep(ev.currentTarget, s, { after: node.id, port: 'error', insert: false }, { title: '出錯時做什麼？' })}><${Icon} n="plus" />接出錯時要做的事</button></div>`}</div>
    <div class="fe-f"><${Field} label="改用備援" hint="這一步失敗時，換另一種方式做同一件事"><${Select} value=${e.fallback?.type || ''} label="備援步驟" options=${[{ v: '', label: '沒有備援' }, ...kin.map((d) => ({ v: d.type, label: d.name, icon: d.icon }))]} onChange=${(type) => set({ fallback: type ? { type, params: type === node.type ? structuredClone(node.params) : { ...defaultsOf(nodeType(type)), ...Object.fromEntries(Object.entries(node.params).filter(([k]) => nodeType(type).fields.some((f) => f.id === k && !f.options))) } } : null })} /></${Field}>
      ${alt && html`<div class="fe-inner">${resolveFields(alt, e.fallback.params).filter((f) => !f.advanced).map((f) => html`<${FieldRow} key=${f.id} s=${s} id=${node.id} f=${f} params=${e.fallback.params} onChange=${(v) => set({ fallback: { ...e.fallback, params: { ...e.fallback.params, [f.id]: v } } })} />`)}</div>`}</div>`;
}
function Ident({ s, node }) { const [v, set] = useState(node.id), [err, setErr] = useState(''); useEffect(() => { set(node.id); setErr(''); }, [node.id]); const save = () => { if (v === node.id) return; try { s.edit('改代號', (f) => renameNode(f, node.id, v.trim())); s.choose([v.trim()]); setErr(''); } catch (e) { setErr(e.message); } }; return html`<div class="fe-f"><${Field} label="代號" hint="寫程式或變數時用的名字。改了之後，用到它的地方會一起改。" error=${err}><${Input} class="is-mono" value=${v} aria-label="代號" autocapitalize="off" spellcheck="false" onInput=${set} onChange=${save} onEnter=${save} /></${Field}></div>`; }

// 規格指定要一眼看到的 AI 設定：模型、輸出格式、最大費用
const AI_TOP = ['model', 'format', 'maxCost'];
const topField = (f) => ({ ...f, hint: '', ...(f.id === 'maxCost' ? { unit: '虹幣', label: '最大費用' } : f.id === 'model' ? { label: '模型' } : { label: '輸出格式', options: f.options?.map((o) => (o.v === 'markdown' ? { ...o, label: 'Markdown', sub: o.label } : o)) }) });
function StepProps({ s, node, onClose }) {
  const def = nodeType(node.type), info = nodeInfo(s.flow.value, node), set = (k, v) => s.setParam(node.id, k, v), errs = new Map(s.issues.value.filter((x) => x.node === node.id && x.field).map((x) => [x.field, x.text]));
  if (!def) return html`<${Head} s=${s} node=${node} info=${info} onClose=${onClose} /><div class="fe-pn-b"><p class="fe-is t-bad"><${Icon} n="circle-alert" /><span>這一步（${node.type}）需要的功能沒有安裝或被關掉了。可以先停用它，或刪掉換成別的。</span></p><div class="fe-row-btns"><${Btn} onClick=${() => s.toggleOff([node.id])}>${node.off ? '啟用' : '停用'}</${Btn}><${Btn} icon="trash-2" onClick=${() => s.remove([node.id])}>刪除</${Btn}></div><${Json} value=${node.params} title="原本的設定" /></div>`;
  const all = resolveFields(def, node.params), top = def.group === 'ai' ? AI_TOP.map((k) => all.find((f) => f.id === k)).filter(Boolean) : [], rest = all.filter((f) => !top.includes(f)), basic = rest.filter((f) => !f.advanced), more = rest.filter((f) => f.advanced), touched = more.filter((f) => !isEmpty(node.params[f.id]) && JSON.stringify(node.params[f.id]) !== JSON.stringify(f.default));
  const row = (f, inline) => html`<${FieldRow} key=${f.id} s=${s} id=${node.id} f=${inline ? topField(f) : f} params=${node.params} error=${errs.get(f.id)} inline=${inline} onChange=${(v) => set(f.id, v)} />`;
  return html`<${Head} s=${s} node=${node} info=${info} onClose=${onClose} /><div class="fe-pn-b" key=${node.id}>${node.off && html`<div class="fe-is t-gray"><${Icon} n="eye-off" /><span>這一步已停用，執行時會跳過。</span><${Btn} size="s" onClick=${() => s.toggleOff([node.id])}>啟用</${Btn}></div>`}<${Issues} s=${s} id=${node.id} />
    ${basic.map((f) => row(f))}${top.length > 0 && html`<div class="fe-ai">${top.map((f) => row(f, true))}</div>`}${!all.length && html`<p class="fe-hint">這一步不用設定。</p>`}
    ${isContainer(node) && html`<div class="fe-links"><button type="button" onClick=${(e) => pickStep(e.currentTarget, s, { parent: node.id })}><${Icon} n="plus" />在迴圈裡加一步</button></div>`}
    <${Trial} s=${s} node=${node} def=${def} />
    <${Fold} title="進階設定" id="more" note=${[...touched.map((f) => f.label), node.onError.retries && `重試 ${node.onError.retries} 次`, node.onError.mode === 'skip' && '出錯時略過', node.onError.mode === 'branch' && '出錯時走另一條路', node.note && '有備註'].filter(Boolean).join('、')}>
      ${more.map((f) => row(f))}<${OnError} s=${s} node=${node} def=${def} />
      <div class="fe-f"><${Field} label="最久等幾秒" row hint=${`不填就用整條流程的上限（${s.flow.value.limits.timeoutSeconds} 秒）`}><${Input} type="number" inputmode="numeric" class="is-num" min=${1} max=${3600} value=${node.timeoutSeconds ?? ''} placeholder="不限" aria-label="最久等幾秒" onInput=${(v) => s.set(node.id, { timeoutSeconds: v === '' ? null : Math.max(1, Math.min(3600, Math.round(+v)))}, '修改逾時', node.id + '.timeout')} /></${Field}></div>
      <div class="fe-f"><${Field} label="停用這一步" row><${Toggle} on=${node.off} label="停用這一步" onChange=${() => s.toggleOff([node.id])} /></${Field}></div>
      <div class="fe-f"><${Field} label="備註"><${Area} rows=${2} value=${node.note || ''} placeholder="寫給以後的自己看" aria-label="備註" onInput=${(note) => s.set(node.id, { note }, '修改備註', node.id + '.note')} /></${Field}></div><${Ident} s=${s} node=${node} />
    </${Fold}></div>`;
}
export const Head = ({ s, node, info, onClose }) => html`<header class=${'fe-pn-h t-' + info.tone}><span class="fe-ic is-l"><${Icon} n=${info.icon} /></span><div><${EditText} tag="b" value=${info.name} onSave=${(name) => name && s.set(node === TRIGGER ? TRIGGER : node.id, { name }, '改名')} /><small>${node === TRIGGER ? '觸發器' : info.def?.name === info.name ? info.def?.desc : info.def?.name || node.type}</small></div><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => stepMenu(e, s, node === TRIGGER ? TRIGGER : node.id)} />${onClose && html`<${IconBtn} n="x" label="關閉" onClick=${onClose} />`}</header>`;

// ---------- 選到好幾個 ----------
function Many({ s, ids }) {
  const flow = s.flow.value, steps = flow.nodes.filter((n) => ids.includes(n.id)), off = steps.length > 0 && steps.every((n) => n.off), c = s.canvas?.surface, act = (icon, label, run, off2) => html`<button type="button" disabled=${off2} onClick=${run}><${Icon} n=${icon} /><span>${label}</span></button>`;
  const group = ids.length === 1 && (flow.groups || []).find((g) => g.id === ids[0]), note = ids.length === 1 && flow.notes.find((n) => n.id === ids[0]);
  if (group) return html`<header class="fe-pn-h"><span class="fe-ic is-l"><${Icon} n="group" /></span><div><b>群組</b><small>一起移動的步驟</small></div></header><div class="fe-pn-b"><div class="fe-f"><${Field} label="名稱"><${Input} value=${group.name} placeholder="例如 收集資料" aria-label="群組名稱" onInput=${(name) => s.edit('群組改名', (f) => ({ ...f, groups: f.groups.map((g) => (g.id === group.id ? { ...g, name } : g)) }), { merge: group.id })} /></${Field}></div><div class="fe-acts">${act('ungroup', '解散群組', () => c?.ungroup())}</div></div>`;
  if (note) return html`<header class="fe-pn-h t-cheese"><span class="fe-ic is-l"><${Icon} n="sticky-note" /></span><div><b>便條</b><small>只是寫給自己看，不影響執行</small></div></header><div class="fe-pn-b"><div class="fe-f"><${Field} label="內容"><${Area} rows=${5} value=${note.text} aria-label="便條內容" onInput=${(text) => s.edit('改便條', (f) => ({ ...f, notes: f.notes.map((n) => (n.id === note.id ? { ...n, text } : n)) }), { merge: note.id })} /></${Field}></div><div class="fe-f"><${Field} label="顏色"><div class="fe-dots-f">${['cheese', 'taro', 'matcha', 'strawberry', 'sea', 'cocoa'].map((t) => html`<button type="button" key=${t} class=${cx('t-' + t, (note.fill || 'cheese-soft') === t + '-soft' && 'is-on')} aria-label=${{ cheese: '起司', taro: '芋頭', matcha: '抹茶', strawberry: '草莓', sea: '海鹽', cocoa: '可可' }[t]} onClick=${() => s.edit('便條換色', (f) => ({ ...f, notes: f.notes.map((n) => (n.id === note.id ? { ...n, fill: t + '-soft' } : n)) }))} />`)}</div></${Field}></div><div class="fe-acts">${act('trash-2', '刪除便條', () => s.remove([note.id]))}</div></div>`;
  return html`<header class="fe-pn-h"><span class="fe-ic is-l"><${Icon} n="layers" /></span><div><b>選了 ${ids.length} 個</b><small>${steps.slice(0, 3).map((n) => n.name).join('、')}${steps.length > 3 ? '…' : ''}</small></div></header><div class="fe-pn-b"><div class="fe-acts">
    ${act('copy', '再來一份', () => s.duplicate(ids))}${act(off ? 'eye' : 'eye-off', off ? '啟用' : '停用', () => s.toggleOff(ids), !steps.length)}${act('group', '組成群組', () => c?.group(), !c)}${act('align-horizontal-justify-center', '靠齊成一排', () => c?.align('middle'), !c)}${act('align-vertical-justify-center', '靠齊成一欄', () => c?.align('center'), !c)}${act('trash-2', '刪除', () => s.remove(ids))}</div></div>`;
}

// ---------- 整條流程 ----------
// 「看步驟決定」不是第五種執行方式：是還沒有人挑，由 flow/mode.mjs 看每一步會做什麼，在完全自動和確認後執行之間選
const STEPS = 'steps', STEPS_SUB = '只是讀、整理、通知你或新增內容就直接做；會花虹幣、改到既有的東西或送到外面，就先給你看';
const POLICY = [{ v: 'stop_and_notify', label: '停下來並通知我' }, { v: 'continue', label: '略過出錯的步驟，繼續做完' }, { v: 'rollback', label: '停下來，把這次的變更撤銷' }];
export function FlowProps({ s }) {
  const f = s.flow.value, follows = f.modeSet === false, set = (patch, label, key) => s.edit(label, (x) => ({ ...x, ...patch }), { merge: key }), limit = (k, v) => s.edit('修改上限', (x) => ({ ...x, limits: { ...x.limits, [k]: v } }), { merge: 'limit.' + k });
  const num = (k, label, unit, hint) => html`<div class="fe-f"><${Field} label=${label} row hint=${hint}><${Input} type="number" inputmode="numeric" class="is-num" min=${0} value=${f.limits[k]} aria-label=${label} onChange=${(v) => limit(k, Math.max(0, Math.round(+v || 0)))} end=${html`<em class="fe-unit">${unit}</em>`} /></${Field}></div>`;
  return html`<header class="fe-pn-h"><span class="fe-ic is-l"><${Icon} n="sliders-horizontal" /></span><div><b>流程設定</b><small>點畫布上的步驟，就能改那一步</small></div></header><div class="fe-pn-b">
    <div class="fe-f"><${Field} label="說明"><${Area} rows=${2} value=${f.desc} placeholder="這條流程在做什麼" aria-label="說明" onInput=${(desc) => set({ desc }, '修改說明', 'desc')} /></${Field}></div>
    <div class="fe-f"><${Field} label="怎麼執行"><${Radio} value=${follows ? STEPS : f.executionMode} options=${[{ v: STEPS, label: '看步驟決定', sub: follows ? `現在是「${MODES.find((m) => m.id === f.executionMode)?.name}」。${modeWhy(f)}` : STEPS_SUB }, ...MODES.map((m) => ({ v: m.id, label: m.name, sub: m.desc }))]} onChange=${(v) => (v === STEPS ? set({ modeSet: false }, '執行方式改成看步驟決定') : set({ executionMode: v, modeSet: true }, '修改執行方式'))} label="怎麼執行" /></${Field}></div>
    <div class="fe-f"><${Field} label="有步驟出錯時"><${Select} value=${f.errorPolicy} options=${POLICY} label="有步驟出錯時" onChange=${(errorPolicy) => set({ errorPolicy }, '修改出錯時的處理')} /></${Field}></div>
    <${FieldRow} s=${s} id=${TRIGGER} f=${{ id: 'errorFlowId', label: '出錯後再跑另一條流程', type: 'flow' }} params=${f} onChange=${(errorFlowId) => set({ errorFlowId }, '修改出錯時的處理')} />
    <${Fold} title="上限" id="limits" open note=${`${coinText(f.limits.maxCostRainbowCoins)}・${f.limits.timeoutSeconds} 秒`}>${num('maxCostRainbowCoins', '單次最多花', '虹幣')}${num('maxCostPerDay', '每天最多花', '虹幣')}${num('timeoutSeconds', '最久跑多久', '秒', '超過就停下來')}${num('maxParallelNodes', '同時跑幾步', '步')}</${Fold}></div>`;
}

export function Props({ s, onClose }) {
  const flow = s.flow.value, one = s.one.value, ids = s.sel.value; s.issues.value; s.tests.value; s.states.value;
  if (one === TRIGGER) return html`<${TriggerProps} s=${s} onClose=${onClose} />`; const node = one && flow.nodes.find((n) => n.id === one);
  return node ? html`<${StepProps} s=${s} node=${node} onClose=${onClose} />` : ids.length ? html`<${Many} s=${s} ids=${ids} />` : html`<${FlowProps} s=${s} />`;
}
