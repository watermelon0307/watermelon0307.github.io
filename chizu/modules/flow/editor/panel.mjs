// UI-006～008 右側面板：一個步驟（或觸發器）的設定、試一次的結果、出錯時怎麼辦；沒有選步驟時是整條流程的設定。
import { html, useState, useEffect, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { Btn, IconBtn, Icon, Seg, Field, Input, Area, Select, Toggle, Stepper, DateField, DurationField, TagField, IconField, Note, EditText, menu, toast, cx } from '../../../core/ui.mjs';
import { nodeType, triggerType, testNode, renameNode, isContainer, whyNot, edgesOf, portsOf, sampleData, defaultsOf, thisDevice, MODES, LIMITS, TRIGGER } from '../../../flow/index.mjs';
import { FlowForm, FlowField } from '../fields.mjs';
import { Output } from '../run.mjs';
import { flows, fmtMs, askPerms } from '../parts.mjs';
import { nodeInfo } from './words.mjs';
import { pickTrigger } from './library.mjs';

const NO_GUARD = { from: null, until: null, exceptDates: [], minGapMinutes: 0, perDay: 0, dedupe: true };
/** 步驟的選單：右鍵、長按、面板右上角都是這一份 */
export function nodeMenu(doc, id, { pick, test } = {}) {
  const f = doc.f, n = f.nodes.find((x) => x.id === id); if (!n) return []; const many = doc.sel.peek().length > 1 && doc.sel.peek().includes(id), loops = f.nodes.filter((x) => isContainer(x) && x.id !== id && x.id !== n.parent && x.parent !== id), outs = [...portsOf(n), ...(n.onError.mode === 'branch' ? [{ id: 'error', label: '出錯' }] : [])], can = (p) => f.nodes.filter((x) => !whyNot(f, id, p, x.id));
  const link = outs.map((p) => ({ label: p.label ? `「${p.label}」接到` : '接到', icon: 'spline', sub: can(p.id).map((x) => ({ label: x.name, icon: nodeType(x.type)?.icon, run: () => { const w = doc.link(id, p.id, x.id); if (w) toast(w, { tone: 'warn' }); } })) })).filter((x) => x.sub.length), lines = edgesOf(f).filter((e) => e.to === id && e.from !== TRIGGER && e.port !== 'body');
  return [!many && test && { label: '試一次這一步', icon: 'play', run: () => test(id) }, !many && pick && { label: '從畫布上選要接的步驟', icon: 'spline', run: () => pick(id, outs[0].id) }, ...(many ? [] : link), !many && lines.length > 0 && { label: '拿掉前面的線', icon: 'unlink', sub: lines.map((e) => ({ label: f.nodes.find((x) => x.id === e.from).name, run: () => doc.unlink(e) })) },
    !many && loops.length > 0 && { label: '放進迴圈', icon: 'repeat', sub: loops.map((x) => ({ label: x.name, run: () => doc.home(id, x.id) })) }, !many && n.parent && { label: '移出迴圈', icon: 'log-out', run: () => doc.home(id, null) }, '-',
    { label: '再放一個', icon: 'copy', hint: '⌘D', run: () => doc.copy(many ? undefined : [id]) }, { label: n.off ? '恢復這一步' : '先停用', icon: n.off ? 'eye' : 'eye-off', run: () => { const ids = many ? doc.sel.peek() : [id]; doc.set((x) => ({ ...x, nodes: x.nodes.map((k) => (ids.includes(k.id) ? { ...k, off: !n.off } : k)) })); } }, { label: many ? `刪掉這 ${doc.sel.peek().filter((x) => x !== TRIGGER).length} 步` : '刪掉', icon: 'trash-2', danger: true, run: () => doc.remove(many ? undefined : [id]) }].filter(Boolean);
}
const Fix = ({ list, doc }) => list.map((i, k) => html`<${Note} key=${k} tone=${i.level === 'error' ? 'bad' : 'warn'} action=${i.fix && html`<${Btn} size="s" onClick=${() => doc.set(i.fix.apply(doc.f))}>${i.fix.label}</${Btn}>`}>${i.text}</${Note}>`);

function Result({ doc, id, got, busy, onTest }) {
  const f = doc.flow.value, trig = id === TRIGGER, n = trig ? null : f.nodes.find((x) => x.id === id), def = trig ? triggerType(f.trigger.type) : nodeType(n.type), outs = (typeof def?.outputs === 'function' ? def.outputs(n?.params || {}) : def?.outputs) || [], s = got?.run?.nodes[id], reads = def?.level === 'read' || !def?.level, sample = trig ? sampleData(f.trigger) : null;
  return html`<div class="fe-res">${trig ? html`<p class="fs-inn">觸發時會帶來這些資料，後面的步驟都能用。</p>` : html`<${Btn} icon="play" busy=${busy} onClick=${onTest}>${s ? '再試一次' : '試一次這一步'}</${Btn}><p class="fs-inn">${reads ? '用上次的資料（沒有就用範例）跑這一步。' : '只給你看會做什麼，不會真的動手。'}</p>`}
    ${got?.error && html`<${Note} tone="bad">${got.error}</${Note}>`}${s && html`<div class="fe-got">${s.error ? html`<${Note} tone="bad">${s.error.message}</${Note}>` : html`<${Output} s=${s} def=${def} />`}${s.ms > 0 && html`<small>${fmtMs(s.ms)}${s.cost > 0 ? `・${s.cost} 虹幣` : ''}</small>`}</div>`}
    ${outs.length > 0 && html`<section><h3>${trig ? '帶來的資料' : '交給後面的資料'}</h3><dl>${outs.map((o) => html`<div key=${o.id}><dt>${o.name}</dt><dd>${brief(sample?.[o.id] ?? o.sample)}</dd></div>`)}</dl></section>`}</div>`;
}
const brief = (v) => { if (v === null || v === undefined) return ''; const t = Array.isArray(v) ? (v.length ? `${v.length} 筆` : '清單') : typeof v === 'object' ? v.title || v.name || '一筆資料' : String(v).replace(/^#+ |\*\*/gm, '').replace(/\n+/g, ' '); return t.length > 60 ? t.slice(0, 58) + '…' : t; };

const HOW = [{ v: 'stop', label: '停下來' }, { v: 'skip', label: '略過，繼續' }, { v: 'branch', label: '走另一條' }], HOW_TEXT = { stop: '停在這一步並通知你，後面的不做。', skip: '當作沒有這一步，後面照常進行。', branch: '這一步會多一個「出錯」的出口，接上要改做的事。' };
function Advanced({ doc, n, def }) {
  const e = n.onError, put = (p) => doc.patch(n.id, { onError: { ...e, ...p } }), once = typeof def?.once === 'function' ? def.once(n.params) : def?.once, [code, setCode] = useState(n.id), [err, setErr] = useState('');
  useEffect(() => { setCode(n.id); setErr(''); }, [n.id]);
  const rename = () => { if (code === n.id) return; try { doc.set(renameNode(doc.f, n.id, code.trim()), { sel: [code.trim()] }); setErr(''); } catch (x) { setErr(x.message); } };
  return html`<div class="cz-form"><${Field} label="這一步出錯時" hint=${HOW_TEXT[e.mode]}><${Seg} block label="這一步出錯時" value=${e.mode} options=${HOW} onChange=${(v) => put({ mode: v })} /></${Field}>
    ${once ? html`<p class="fs-inn">這一步送出去就收不回來，所以不會自動重試，避免重複。</p>` : html`<${Field} label="自動重試" row hint=${e.retries ? `每次等 ${e.waitSeconds} 秒，之後越等越久` : ''}><${Stepper} label="自動重試" value=${e.retries} min=${0} max=${5} unit="次" onChange=${(v) => put({ retries: v })} /></${Field}>`}
    <${Field} label="最多等多久" row hint="超過就當作失敗"><${Select} label="最多等多久" value=${n.timeoutSeconds || ''} options=${[{ v: '', label: '照預設' }, ...[10, 30, 60, 180, 600].map((v) => ({ v, label: v < 60 ? `${v} 秒` : `${v / 60} 分鐘` }))]} onChange=${(v) => doc.patch(n.id, { timeoutSeconds: +v || null })} /></${Field}>
    <${Field} label="停用這一步" row><${Toggle} on=${n.off} label="停用這一步" onChange=${(v) => doc.patch(n.id, { off: v })} /></${Field}>
    <${Field} label="寫給自己看的話"><${Area} rows=${2} value=${n.note || ''} aria-label="寫給自己看的話" placeholder="為什麼這樣設定" onInput=${(v) => doc.patch(n.id, { note: v }, 'note')} /></${Field}>
    <${Field} label="代號" hint="寫公式時用這個名字指到這一步" error=${err}><${Input} value=${code} class="is-mono" aria-label="代號" spellcheck=${false} onInput=${setCode} onEnter=${rename} onBlur=${rename} /></${Field}></div>`;
}
function Guard({ doc }) {
  const t = doc.flow.value.trigger, g = { ...NO_GUARD, ...t.guard }, put = (p) => doc.patch(TRIGGER, { guard: { ...g, ...p } }), events = !['once', 'repeat', 'schedule', 'manual'].includes(t.type);
  return html`<div class="cz-form"><${Field} label="從哪一天開始"><${DateField} value=${g.from} label="從哪一天開始" onChange=${(v) => put({ from: v || null })} /></${Field}><${Field} label="到哪一天為止"><${DateField} value=${g.until} label="到哪一天為止" onChange=${(v) => put({ until: v || null })} /></${Field}>
    <${Field} label="這幾天不要跑"><div class="fe-days">${(g.exceptDates || []).map((d) => html`<button type="button" key=${d} class="cz-chip" aria-label=${`拿掉 ${d}`} onClick=${() => put({ exceptDates: g.exceptDates.filter((x) => x !== d) })}>${d.slice(5).replace('-', '/')}<${Icon} n="x" /></button>`)}<${DateField} value=${null} label="加一天" placeholder="加一天" onChange=${(v) => v && put({ exceptDates: [...new Set([...g.exceptDates, v])].sort() })} /></div></${Field}>
    ${events && html`<${Field} label="兩次至少隔多久" hint="短時間發生很多次時，只跑第一次"><${DurationField} value=${g.minGapMinutes || 0} label="兩次至少隔多久" onChange=${(v) => put({ minGapMinutes: v || 0 })} /></${Field}><${Field} label="一天最多" row hint="0 是不限"><${Stepper} label="一天最多" value=${g.perDay} min=${0} max=${200} unit="次" onChange=${(v) => put({ perDay: v })} /></${Field}><${Field} label="同一件事只跑一次" row><${Toggle} on=${g.dedupe !== false} label="同一件事只跑一次" onChange=${(v) => put({ dedupe: v })} /></${Field}>`}</div>`;
}

export function NodePanel({ doc, id, onClose, onPick, results, setResult, focusField }) {
  const f = doc.flow.value, trig = id === TRIGGER, n = trig ? null : f.nodes.find((x) => x.id === id), [tab, setTab] = useState('set'), [busy, setBusy] = useState(false), i = (trig || n) && nodeInfo(f, trig ? TRIGGER : n), mine = doc.issues.value.filter((x) => x.node === id);
  useEffect(() => { setTab(focusField ? 'set' : tab === 'more' ? 'set' : tab); }, [id]); if (!i) return null;
  const errors = Object.fromEntries(mine.filter((x) => x.field).map((x) => [x.field, x.text])), loose = mine.filter((x) => !x.field), def = i.def;
  const test = async () => { if (!(await askPerms({ ...doc.f, id: doc.id, granted: store.peek(doc.id)?.granted || [] }, '允許並試一次', id))) return; setTab('out'); setBusy(true); try { setResult(id, { run: await testNode({ ...doc.f, granted: store.peek(doc.id)?.granted || [] }, id) }); } catch (e) { setResult(id, { error: e.message }); } setBusy(false); };
  const swap = async (e) => { const t = await pickTrigger(e.currentTarget, f.trigger.type); if (!t || t === f.trigger.type) return; const { x, y, guard } = f.trigger; doc.set((o) => ({ ...o, trigger: { type: t, ...defaultsOf(triggerType(t)), x, y, guard } })); };
  return html`<div class=${cx('fe-p t-' + i.tone)}><header><span class="nc-ic"><${Icon} n=${i.icon} /></span><div>${trig ? html`<button type="button" class="fe-swap" onClick=${swap}><b>${i.name}</b><${Icon} n="chevron-down" /></button>` : html`<${EditText} tag="b" value=${n.name} onSave=${(v) => doc.patch(id, { name: v || def?.name || n.type })} />`}<small>${trig ? '什麼時候開始' : def?.name === n.name ? i.group : def?.name || n.type}</small></div>${!trig && html`<${IconBtn} n="ellipsis" size="s" label="更多" onClick=${(e) => menu(e.currentTarget, nodeMenu(doc, id, { pick: onPick, test }))} />`}${onClose && html`<${IconBtn} n="x" size="s" label="關閉設定" onClick=${onClose} />`}</header>
    <${Seg} block size="s" label="看哪一部分" value=${tab} onChange=${setTab} options=${[{ v: 'set', label: '設定' }, { v: 'out', label: '結果' }, { v: 'more', label: trig ? '限制' : '出錯時' }]} />
    <div class="fe-p-b cz-scroll" key=${id + tab}>${tab === 'set' ? html`<${Fix} list=${loose} doc=${doc} />${def ? html`${def.desc && html`<p class="fs-inn">${def.desc}</p>`}<${FlowForm} key=${id + (trig ? f.trigger.type : '')} flow=${f} node=${id} def=${def} value=${trig ? f.trigger : n.params} errors=${errors} onChange=${(k, v) => doc.param(id, k, v)} />${!(def.fields || []).length && html`<p class="fs-inn">這一步沒有要設定的。</p>`}` : null}`
      : tab === 'out' ? html`<${Result} doc=${doc} id=${id} got=${results[id]} busy=${busy} onTest=${test} />` : trig ? html`<${Guard} doc=${doc} />` : html`<${Advanced} doc=${doc} n=${n} def=${def} />`}</div></div>`;
}

const TYPES = [{ v: 'text', label: '文字' }, { v: 'number', label: '數字' }, { v: 'toggle', label: '開關' }, { v: 'date', label: '日期' }, { v: 'tags', label: '一串字' }];
function Vars({ doc }) {
  const list = doc.flow.value.variables, put = (v, merge) => doc.set((f) => ({ ...f, variables: v }), { merge }), one = (i, p, merge) => put(list.map((x, k) => (k === i ? { ...x, ...p } : x)), merge && `var${i}${merge}`);
  const add = () => { let k = list.length + 1; while (list.some((v) => v.name === 'v' + k)) k++; put([...list, { name: 'v' + k, note: '', type: 'text', value: '' }]); };
  return html`<div class="fe-vars">${list.map((v, i) => html`<div key=${v.name}><${Input} value=${v.note || ''} placeholder=${v.name} aria-label="變數名稱" onInput=${(x) => one(i, { note: x }, 'n')} /><${Select} label="類型" value=${v.type || 'text'} options=${TYPES} onChange=${(t) => one(i, { type: t, value: undefined })} /><${IconBtn} n="x" size="s" label=${`刪掉變數${v.note || v.name}`} onClick=${() => put(list.filter((_, k) => k !== i))} /><${FlowField} f=${{ id: v.name, type: v.type || 'text', label: '預設值', vars: false }} value=${v.value} onChange=${(x) => one(i, { value: x }, 'v')} /></div>`)}<${Btn} size="s" icon="plus" onClick=${add}>加變數</${Btn}></div>`;
}
const TIMES = [60, 300, 900, 3600, 21600].map((v) => ({ v, label: v < 3600 ? `${v / 60} 分鐘` : `${v / 3600} 小時` }));
export function FlowPanel({ doc, onClose }) {
  const f = doc.flow.value, put = (p, merge) => doc.set((x) => ({ ...x, ...p }), { merge }), lim = { ...LIMITS, ...f.limits }, limit = (k, v) => put({ limits: { ...lim, [k]: v } }, 'lim' + k), others = useMemo(() => flows().filter((x) => x.id !== doc.id), []);
  return html`<div class="fe-p"><header><div><b>這條流程的設定</b></div>${onClose && html`<${IconBtn} n="x" size="s" label="關閉設定" onClick=${onClose} />`}</header><div class="fe-p-b cz-scroll"><div class="cz-form">
    <${Field} label="名稱"><div class="fe-name"><${IconField} value=${f.icon} label="圖示" onChange=${(v) => put({ icon: v })} /><${Input} value=${f.title} aria-label="名稱" onInput=${(v) => put({ title: v }, 'title')} /></div></${Field}><${Field} label="說明"><${Area} rows=${2} value=${f.desc} aria-label="說明" placeholder="這條流程在做什麼" onInput=${(v) => put({ desc: v }, 'desc')} /></${Field}><${Field} label="標籤"><${TagField} value=${f.tags || []} onChange=${(v) => put({ tags: v })} /></${Field}>
    <${Field} label="執行方式" hint=${MODES.find((m) => m.id === f.executionMode)?.desc}><${Select} label="執行方式" value=${f.executionMode} options=${MODES.map((m) => ({ v: m.id, label: m.name }))} onChange=${(v) => put({ executionMode: v })} /></${Field}>
    <h3>變數</h3><p class="fs-inn">會用到很多次、或之後想改的值放這裡，每一步都能用。</p><${Vars} doc=${doc} />
    <h3>上限</h3>${[['maxCostRainbowCoins', '每次最多'], ['maxCostPerDay', '每天最多'], ['maxCostPerMonth', '每月最多']].map(([k, l]) => html`<${Field} key=${k} label=${l} row><${Input} class="fe-num" type="number" inputmode="numeric" min="0" value=${lim[k]} aria-label=${l} end="虹幣" onInput=${(v) => limit(k, Math.max(0, +v || 0))} /></${Field}>`)}
    <${Field} label="最多跑多久" row><${Select} label="最多跑多久" value=${lim.timeoutSeconds} options=${TIMES.some((x) => x.v === lim.timeoutSeconds) ? TIMES : [...TIMES, { v: lim.timeoutSeconds, label: `${lim.timeoutSeconds} 秒` }]} onChange=${(v) => limit('timeoutSeconds', +v)} /></${Field}><${Field} label="同時做幾步" row><${Stepper} label="同時做幾步" value=${lim.maxParallelNodes} min=${1} max=${8} onChange=${(v) => limit('maxParallelNodes', v)} /></${Field}>
    <h3>失敗的時候</h3><${Field} label="做法"><${Select} label="失敗的時候" value=${f.errorPolicy} options=${[{ v: 'stop_and_notify', label: '停下來並通知我' }, { v: 'continue', label: '其他分支照常做完' }, { v: 'rollback', label: '把這次改過的還原' }]} onChange=${(v) => put({ errorPolicy: v })} /></${Field}>${others.length > 0 && html`<${Field} label="接著執行另一條"><${Select} label="接著執行另一條" value=${f.errorFlowId || ''} options=${[{ v: '', label: '不用' }, ...others.map((x) => ({ v: x.id, label: x.title }))]} onChange=${(v) => put({ errorFlowId: v || null })} /></${Field}>`}
    <h3>其他</h3><${Field} label="只在這台裝置自動執行" row hint=${f.onlyDevice && f.onlyDevice !== thisDevice.value ? '現在設定在另一台裝置上' : '好幾台同時開著時，不會重複跑'}><${Toggle} on=${!!f.onlyDevice} label="只在這台裝置自動執行" onChange=${(v) => put({ onlyDevice: v ? thisDevice.peek() : null })} /></${Field}><${Field} label="留下每一步的內容" row hint="關掉後紀錄只有成功或失敗"><${Toggle} on=${f.logging.enabled} label="留下每一步的內容" onChange=${(v) => put({ logging: { ...f.logging, enabled: v } })} /></${Field}></div></div></div>`;
}
