// 屬性欄位：registry 裡每一種 Field 型別要用什麼控制項。認得變數的欄位都能改用變數，畫面上永遠是看得懂的標籤。
import { html, useState, useEffect, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { go, route, usePane } from '../../../core/router.mjs';
import { titleOf, iconOf, kindInfo, moduleList, toolList, modules, PERMS } from '../../../core/registry.mjs';
import { dateOf, timeOf, atISO, today } from '../../../core/time.mjs';
import { secrets, secretsSig } from '../../../core/secrets.mjs';
import { Btn, IconBtn, Icon, Input, Area, Field, Toggle, Select, Seg, Search, Check, DateField, TimeField, TagField, ColorDots, pickObject, sheet, toast, useAsync, cx, menu, showKey, isMac } from '../../../core/ui.mjs';
import { providers } from '../../../ai/providers.mjs';
import { personaList } from '../../../ai/personas.mjs';
import { TRIGGER, OPS, triggerList, triggerType, defaultsOf, resolveFields, isEmpty } from '../../../flow/index.mjs';
import { describeCron, checkCron } from '../../../calc/cron.mjs';
import { VarInput, VarButton } from './vars.mjs';
import { Conditions } from './conditions.mjs';
import { cleanHint, cleanSample } from './words.mjs';
import { has } from '../../../core/find.mjs';

const hasVar = (v) => typeof v === 'string' && v.includes('{{');

// ---------- 時間 ----------
function DateTime({ value, onChange, label }) {
  const day = value && !hasVar(value) ? dateOf(value) : null, time = value && !hasVar(value) ? timeOf(value) || '09:00' : null;
  return html`<div class="fe-pair"><${DateField} value=${day} onChange=${(d) => onChange(d ? atISO(d, time || '09:00') : null)} label=${label + '：日期'} /><${TimeField} value=${time} clear=${false} onChange=${(t) => t && onChange(atISO(day || today(), t))} label=${label + '：時間'} /></div>`;
}
const UNITS = [{ v: 1, label: '分鐘' }, { v: 60, label: '小時' }, { v: 1440, label: '天' }];
/** 時長：存成分鐘，畫面上用最順口的單位 */
function Duration({ value, onChange, label, min = 0, max = Infinity }) {
  const n = Number(value) || 0, fit = n && n % 1440 === 0 ? 1440 : n && n % 60 === 0 ? 60 : 1, [unit, setUnit] = useState(fit), u = n % unit === 0 ? unit : fit, set = (x, k) => onChange(Math.max(min, Math.min(max, Math.round(x * k)))); useEffect(() => { if (n && n % unit) setUnit(fit); }, [n]);
  return html`<div class="fe-pair is-dur"><${Input} type="number" inputmode="numeric" min=${0} value=${n / u} aria-label=${label} onInput=${(v) => v !== '' && set(+v, u)} /><${Select} value=${u} options=${UNITS} label="單位" onChange=${(k) => { setUnit(k); set(n / u, k); }} /></div>`;
}
function Num({ f, value, onChange }) {
  const [text, setText] = useState(value ?? ''), n = Number(text), low = f.min !== undefined && text !== '' && n < f.min, high = f.max !== undefined && text !== '' && n > f.max; useEffect(() => { if (Number(text) !== Number(value) || (value ?? '') === '') setText(value ?? ''); }, [value]);
  const put = (t) => { setText(t); if (t === '') onChange(null); else if (Number.isFinite(+t) && !(f.min !== undefined && +t < f.min) && !(f.max !== undefined && +t > f.max)) onChange(+t); };
  return html`<${Input} type="number" inputmode="decimal" class=${low || high ? 'is-bad' : ''} value=${text} min=${f.min} max=${f.max} placeholder=${f.placeholder || (f.default != null ? String(f.default) : '')} aria-label=${f.label} onInput=${put} onChange=${() => { if (low) put(String(f.min)); else if (high) put(String(f.max)); }} end=${f.unit && html`<em class="fe-unit">${f.unit}</em>`} />${(low || high) && html`<small class="fe-warn">${low ? `最小是 ${f.min}` : `最大是 ${f.max}`}</small>`}`;
}
function Cron({ value, onChange }) { const r = value ? checkCron(value) : null; return html`<${Input} class=${cx('is-mono', r?.error && 'is-bad')} value=${value || ''} placeholder="0 7 * * 1-5" spellcheck="false" autocapitalize="off" aria-label="排程" onInput=${onChange} /><small class=${r?.error ? 'fe-warn' : 'fe-hint'}>${!value ? '依序是 分 時 日 月 星期' : r.error || describeCron(value)}</small>`; }

// ---------- 挑東西 ----------
const KIND = { folder: ['folder'], project: ['project'], collection: ['collection'], file: ['file'], flow: ['flow'], place: ['place'] };
const CALL = { file: '檔案', folder: '資料夾', project: '專案', collection: '資料庫', flow: '流程', place: '地點', note: '筆記', task: '待辦', event: '日程' };
function Thing({ kinds, value, onChange, label, not }) {
  const o = value && typeof value === 'string' ? store.get(value) : null, word = kinds?.length === 1 ? CALL[kinds[0]] || kindInfo(kinds[0]).name : '項目';
  return html`<div class="fe-thing"><button type="button" class=${cx('cz-sel', !o && 'is-empty')} aria-label=${label} onClick=${async (e) => { const r = await pickObject(e.currentTarget, { kinds, not, title: `選${word}` }); if (r?.id) onChange(r.id); }}><${Icon} n=${o ? iconOf(o) : 'search'} /><span>${o ? titleOf(o) : value ? '找不到了，請重新選' : `選${word}`}</span><${Icon} n="caret-down" class="cz-sel-c" /></button>${value && html`<${IconBtn} n="x" size="s" label="清除" onClick=${() => onChange(null)} />`}</div>`;
}
// 去「應用連接」連一個新的：記住是替哪一格去的，連好回來就直接選上
let errand = null;
const ERRAND_MS = 60 * 60000, loadConnect = () => import('../../../connect/index.mjs');
/** can：'files'＝能放檔案的服務；其他是服務的代號或它做得到的事（mail、relay…） */
const fits = (service, can) => (can === 'files' ? !!service?.files : service?.id === can || !!service?.can?.includes(can));
function ConnectNew({ s, id, f, can, onChange, children }) {
  const [m] = useAsync(loadConnect, []), pane = usePane(), me = `${s.id}|${id}|${f.id}`, all = m ? m.connections.value : null;
  useEffect(() => {
    if (!all || errand?.me !== me) return; const made = all.find((c) => !errand.had.has(c.id)), late = Date.now() - errand.at > ERRAND_MS; if (made || late) errand = null;
    if (made && !late && fits(m.serviceOf(made.service), can)) onChange(made.id);
  }, [all]);
  const leave = (service) => { errand = { me, had: new Set(all.map((c) => c.id)), at: Date.now() }; const back = s.id === 'sketch' ? route.peek().hash : `#/flow/edit/${s.id}?node=${id}&field=${f.id}`; pane.go(`#/flow/connect/${service.id}?back=${encodeURIComponent(back)}${f.need?.length ? '&need=' + f.need.join() : ''}`); };
  const pick = (e) => { const list = m.serviceList().filter((x) => fits(x, can)); if (list.length === 1) leave(list[0]); else menu(e, list.map((x) => ({ label: x.name, icon: x.icon || 'plug', run: () => leave(x) })), { title: '要連接哪一個' }); };
  return html`<${Btn} size="s" icon="plus" disabled=${!m} onClick=${pick}>${children}</${Btn}>`;
}
function Connection({ s, id, f, value, onChange }) {
  const [m] = useAsync(loadConnect, []); if (!m) return html`<div class="cz-sel is-empty"><span>載入中…</span></div>`;
  const list = m.connections.value.filter((c) => fits(m.serviceOf(c.service), f.service)), service = m.serviceOf(f.service), said = service?.name || { mail: '信箱', relay: '代讀服務', http: '連線' }[f.service] || '應用', name = /^[A-Za-z]/.test(said) ? ' ' + said : said;
  return html`<div class="fe-pair is-conn">${list.length > 0 ? html`<${Select} value=${value || ''} placeholder="選一個連線" label=${f.label} options=${[...(f.required ? [] : [{ v: '', label: '不指定' }]), ...list.map((c) => ({ v: c.id, label: c.name, icon: 'plug' }))]} onChange=${onChange} />` : html`<p class="fe-hint">還沒有連接${name}。</p>`}<${ConnectNew} s=${s} id=${id} f=${f} can=${f.service} onChange=${onChange}>${list.length ? '連接新的' : `連接${name}`}</${ConnectNew}></div>`;
}
function Secret({ value, onChange, label }) { const n = secretsSig.value, [list] = useAsync(() => secrets.list(), [n]); return html`<div class="fe-pair is-conn"><${Select} value=${value || null} placeholder=${list?.length ? '選一個機密' : '還沒有存任何機密'} label=${label} options=${(list || []).map((x) => ({ v: x.name, label: x.name, sub: x.note || (x.tail ? `結尾 ${x.tail}` : ''), icon: 'key-round' }))} onChange=${onChange} /><${Btn} size="s" icon="plus" onClick=${() => go('#/flow/keys')}>新增</${Btn}></div>`; }
function Model({ value, onChange, label }) { const v = value && typeof value === 'object' ? `${value.provider}${value.model ? '/' + value.model : ''}` : value || 'auto', list = [{ v: 'auto', label: '智能路由', sub: '照 AI 中心的設定挑', icon: 'route' }, ...providers().filter((p) => p.model || p.type === 'warmth').map((p) => ({ v: p.id, label: p.name, sub: p.type === 'warmth' ? '' : p.model, icon: 'cpu' }))]; if (!list.some((o) => o.v === v)) list.push({ v, label: v, icon: 'cpu' }); return html`<${Select} value=${v} options=${list} label=${label} onChange=${onChange} />`; }
const Persona = ({ value, onChange, label }) => html`<${Select} value=${value || ''} label=${label} options=${[{ v: '', label: '一般', icon: 'sparkles' }, ...personaList().map((p) => ({ v: p.id, label: p.title, sub: p.desc, icon: p.icon || 'bot' }))]} onChange=${onChange} />`;

function ToolSheet({ value, onChange, close }) {
  const [q, setQ] = useState(''), [on, setOn] = useState(value), all = toolList().filter((t) => !t.quiet), w = q.trim().toLowerCase(), list = w ? all.filter((t) => has([t.title, t.name, t.desc || t.description], w)) : all, by = new Map(); for (const t of list) (by.get(t.module || '') || by.set(t.module || '', []).get(t.module || '')).push(t);
  const flip = (n) => { const next = on.includes(n) ? on.filter((x) => x !== n) : [...on, n]; setOn(next); onChange(next); };
  return html`<div class="fe-toolpick"><${Search} placeholder="找工具" value=${q} onInput=${setQ} /><div>${[...by].map(([m, l]) => html`<section key=${m}><h4>${modules.get(m)?.name || '共用'}</h4>${l.map((t) => html`<label key=${t.name}><${Check} on=${on.includes(t.name)} label=${t.title || t.name} onChange=${() => flip(t.name)} /><span><b>${t.title || t.name}</b><small>${t.desc || t.description || ''}</small></span><em class=${`t-${t.perm === 'read' ? 'sea' : t.perm === 'create' ? 'matcha' : 'caramel'}`}>${PERMS[t.perm] || ''}</em></label>`)}</section>`)}${!list.length && html`<p class="fe-none">找不到「${q}」</p>`}</div><footer><span>${on.length ? `已選 ${on.length} 個` : '還沒選，助手只能看資料'}</span><${Btn} kind="primary" onClick=${() => close()}>完成</${Btn}></footer></div>`;
}
function Tools({ value, onChange }) { const list = Array.isArray(value) ? value : [], name = (n) => toolList().find((t) => t.name === n)?.title || n; return html`<div class="fe-chips">${list.map((n) => html`<span key=${n} class="cz-chip"><span>${name(n)}</span><button type="button" class="cz-chip-x" aria-label=${`拿掉${name(n)}`} onClick=${() => onChange(list.filter((x) => x !== n))}><${Icon} n="x" /></button></span>`)}<${Btn} size="s" icon="plus" onClick=${() => sheet(({ close }) => html`<${ToolSheet} value=${list} onChange=${onChange} close=${close} />`, { title: '可以用的工具', size: 'm' })}>${list.length ? '再挑' : '挑工具'}</${Btn}></div>`; }

function Place({ s, id, f, value, onChange }) {
  const saved = value && typeof value === 'string' ? store.get(value) : null, [busy, setBusy] = useState(false);
  const here = () => { if (!navigator.geolocation) { toast('這個瀏覽器沒有定位功能，請改填地名', { tone: 'warn' }); return; } setBusy(true); navigator.geolocation.getCurrentPosition((p) => { setBusy(false); onChange(`${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`); }, () => { setBusy(false); toast('沒有拿到位置。請允許瀏覽器使用定位，或直接填地名。', { tone: 'warn' }); }, { timeout: 12000, maximumAge: 600000 }); };
  return html`${saved ? html`<${Thing} kinds=${KIND.place} value=${value} onChange=${onChange} label=${f.label} />` : f.vars ? html`<${VarInput} s=${s} id=${id} value=${value && typeof value === 'object' ? value.name || value.title || `${value.lat},${value.lng}` : value} onChange=${onChange} label=${f.label} placeholder=${f.placeholder || '地名'} />` : html`<${Input} value=${typeof value === 'object' ? value?.name || '' : value || ''} placeholder=${f.placeholder || '緯度,經度'} aria-label=${f.label} onInput=${onChange} />`}
    <div class="fe-links"><button type="button" onClick=${async (e) => { const r = await pickObject(e.currentTarget, { kinds: KIND.place, title: '選地點' }); if (r?.id) onChange(r.id); }}><${Icon} n="map-pin" />存過的地點</button><button type="button" disabled=${busy} onClick=${here}><${Icon} n="locate-fixed" />${busy ? '定位中…' : '現在的位置'}</button></div>`;
}
function Keys({ value, onChange, label }) {
  const [on, set] = useState(false), ref = useRef();
  const down = (e) => { if (!on) return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') { set(false); return; } if (['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)) return; const mod = isMac ? e.metaKey : e.ctrlKey, k = /^Key|^Digit/.test(e.code) ? e.code.replace(/^Key|^Digit/, '').toLowerCase() : e.key === ' ' ? 'space' : e.key.toLowerCase(), combo = [mod && 'mod', isMac && e.ctrlKey && 'ctrl', e.shiftKey && 'shift', e.altKey && 'alt', k].filter(Boolean); if (combo.length < 2 && !/^f\d+$/.test(k)) { toast('要搭配 Ctrl、Alt 或 Shift，才不會打字時誤觸'); return; } onChange(combo.join('+')); set(false); };
  return html`<div class="fe-pair is-conn"><button type="button" ref=${ref} class=${cx('cz-sel', on && 'is-rec', !value && !on && 'is-empty')} aria-label=${label} onClick=${() => set(!on)} onKeyDown=${down} onBlur=${() => set(false)}><${Icon} n="keyboard" /><span>${on ? '按下你要的組合鍵' : value ? showKey(value) : '按一下，再按組合鍵'}</span></button>${value && html`<${IconBtn} n="x" size="s" label="清除" onClick=${() => onChange('')} />`}</div>`;
}

// ---------- 一整組的 ----------
/** 名稱＝值。名稱還沒填好的那一列先留在畫面上，不寫進流程 */
function Pairs({ s, id, value, onChange, vars, label }) {
  const from = (o) => Object.entries(o && typeof o === 'object' ? o : {}), [rows, setRows] = useState(() => from(value)), last = useRef(JSON.stringify(value || {}));
  useEffect(() => { const now = JSON.stringify(value || {}); if (now !== last.current) { last.current = now; setRows(from(value)); } }, [value]);
  const put = (list) => { setRows(list); const o = Object.fromEntries(list.filter(([k]) => k.trim()).map(([k, v]) => [k.trim(), v])); last.current = JSON.stringify(o); onChange(o); }, set = (i, k, v) => put(rows.map((r, j) => (j === i ? [k, v] : r))), twice = (k, i) => k.trim() && rows.some((r, j) => j !== i && r[0].trim() === k.trim());
  return html`<div class="fe-map-f">${rows.map(([k, v], i) => html`<div key=${i} class="fe-kv"><${Input} class=${cx('is-key', twice(k, i) && 'is-bad')} value=${k} placeholder="名稱" aria-label=${`${label}：第 ${i + 1} 個名稱`} title=${twice(k, i) ? '名稱重複了，只會留最後一個' : ''} onInput=${(x) => set(i, x, v)} />${vars ? html`<${VarInput} s=${s} id=${id} value=${typeof v === 'string' ? v : JSON.stringify(v)} label=${k || '值'} placeholder="值" onChange=${(x) => set(i, k, x)} />` : html`<${Input} value=${v} placeholder="值" aria-label=${k || '值'} onInput=${(x) => set(i, k, x)} />`}<${IconBtn} n="x" size="s" label="拿掉這一列" onClick=${() => put(rows.filter((_, j) => j !== i))} /></div>`)}<${Btn} size="s" icon="plus" onClick=${() => put([...rows, ['', '']])}>加一列</${Btn}></div>`;
}
function Cases({ s, id, value, onChange }) {
  const list = Array.isArray(value) ? value : [], set = (i, p) => onChange(list.map((c, j) => (j === i ? { ...c, ...p } : c))), un = (op) => OPS.find((o) => o.id === op)?.unary;
  const add = () => { let n = list.length + 1; while (list.some((c) => c.id === 'case' + n)) n++; onChange([...list, { id: 'case' + n, label: '', op: 'eq', value: '' }]); };
  return html`<div class="fe-cases">${list.map((c, i) => html`<div key=${c.id} class="fe-rule"><div class="fe-rule-1"><b class="fe-num">${i + 1}</b><${Input} value=${c.label || ''} placeholder=${`第 ${i + 1} 路的名稱（可以不填）`} aria-label=${`第 ${i + 1} 路的名稱`} onInput=${(label) => set(i, { label })} /><${IconBtn} n="arrow-up" size="s" label="往上移" disabled=${!i} onClick=${() => { const l = [...list]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; onChange(l); }} /><${IconBtn} n="x" size="s" label="拿掉這一路" disabled=${list.length < 2} onClick=${() => onChange(list.filter((_, j) => j !== i))} /></div><div class="fe-rule-2"><${Select} value=${c.op || 'eq'} options=${OPS.map((o) => ({ v: o.id, label: o.name }))} label="比較方式" onChange=${(op) => set(i, { op })} />${!un(c.op) && html`<${VarInput} s=${s} id=${id} value=${c.value} label="值" placeholder="填值" onChange=${(v) => set(i, { value: v })} />`}</div></div>`)}<${Btn} size="s" icon="plus" onClick=${add}>加一路</${Btn}></div>`;
}
const ASK = [{ v: 'text', label: '一行字' }, { v: 'longtext', label: '一段字' }, { v: 'number', label: '數字' }, { v: 'toggle', label: '是或否' }, { v: 'select', label: '選一個' }, { v: 'date', label: '日期' }, { v: 'time', label: '時間' }, { v: 'tags', label: '標籤' }];
function Asks({ value, onChange }) {
  const list = Array.isArray(value) ? value : [], set = (i, p) => onChange(list.map((c, j) => (j === i ? { ...c, ...p } : c))), add = () => { let n = list.length + 1; while (list.some((c) => c.id === 'answer' + n)) n++; onChange([...list, { id: 'answer' + n, label: '', type: 'text', required: true }]); };
  return html`<div class="fe-cases">${list.map((c, i) => html`<div key=${c.id} class="fe-rule"><div class="fe-rule-1"><${Input} value=${c.label || ''} placeholder="問什麼，例如 今天的心情" aria-label=${`第 ${i + 1} 題`} onInput=${(label) => set(i, { label })} /><${IconBtn} n="x" size="s" label="拿掉這一題" disabled=${list.length < 2} onClick=${() => onChange(list.filter((_, j) => j !== i))} /></div><div class="fe-rule-2"><${Select} value=${c.type || 'text'} options=${ASK} label="回答的形式" onChange=${(type) => set(i, { type, ...(type === 'select' && !c.options ? { options: [] } : null) })} /><label class="fe-must"><${Toggle} size="s" on=${!!c.required} label="一定要填" onChange=${(required) => set(i, { required })} />必填</label></div>${c.type === 'select' && html`<${TagField} value=${(c.options || []).map((o) => o.label)} placeholder="選項，按 Enter 加一個" onChange=${(l) => set(i, { options: l.map((x) => ({ v: x, label: x })) })} />`}</div>`)}<${Btn} size="s" icon="plus" onClick=${add}>再問一題</${Btn}></div>`;
}
function Code({ value, onChange, label, json, placeholder }) {
  const box = useRef(), text = typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value, null, 2), rows = text.split('\n').length; let wrong = ''; if (json && text.trim() && !hasVar(text)) { try { JSON.parse(text); } catch (e) { const at = /position (\d+)/.exec(e.message)?.[1]; wrong = `JSON 格式不對${at ? `，問題在第 ${text.slice(0, +at).split('\n').length} 行附近` : ''}`; } }
  const key = (e) => { if (e.key !== 'Tab' || e.shiftKey || e.isComposing) return; e.preventDefault(); const t = e.currentTarget, a = t.selectionStart, b = t.selectionEnd; onChange(text.slice(0, a) + '  ' + text.slice(b)); requestAnimationFrame(() => { if (box.current) box.current.selectionStart = box.current.selectionEnd = a + 2; }); };
  return html`<div class=${cx('fe-code', wrong && 'is-bad')}><pre aria-hidden="true">${Array.from({ length: Math.max(rows, 4) }, (_, i) => i + 1).join('\n')}</pre><textarea ref=${box} value=${text} rows=${Math.max(4, rows)} spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" aria-label=${label} placeholder=${placeholder} onInput=${(e) => onChange(e.target.value)} onKeyDown=${key} /></div>${wrong ? html`<small class="fe-warn">${wrong}</small>` : json && text.trim() && !hasVar(text) && html`<div class="fe-links"><button type="button" onClick=${() => onChange(JSON.stringify(JSON.parse(text), null, 2))}><${Icon} n="align-left" />排整齊</button></div>`}`;
}
/** 等某件事發生：巢狀的觸發器 */
function Inner({ s, value, onChange }) {
  const t = value?.type ? value : null, d = t && triggerType(t.type);
  return html`<div class="fe-inner"><${Select} value=${t?.type || null} placeholder="選一件事" label="等哪件事" options=${triggerList().filter((x) => !['manual', 'schedule', 'repeat', 'once'].includes(x.type)).map((x) => ({ v: x.type, label: x.name, icon: x.icon }))} onChange=${(type) => onChange({ ...defaultsOf(triggerType(type)), type })} />${d && resolveFields(d, t).map((f) => html`<${FieldRow} key=${f.id} s=${s} id=${TRIGGER} f=${f} params=${t} onChange=${(v) => onChange({ ...t, [f.id]: v })} />`)}</div>`;
}
const Chips = ({ value, options, onChange, label }) => { const on = Array.isArray(value) ? value : []; return html`<div class="fe-chips" role="group" aria-label=${label}>${options.map((o) => html`<button type="button" key=${o.v} role="checkbox" aria-checked=${on.includes(o.v)} class=${cx('fe-chip', on.includes(o.v) && 'is-on')} onClick=${() => onChange(on.includes(o.v) ? on.filter((x) => x !== o.v) : options.filter((x) => on.includes(x.v) || x.v === o.v).map((x) => x.v))}>${o.icon && html`<${Icon} n=${o.icon} />`}${o.label}</button>`)}</div>`; };
const DAYS = '一二三四五六日';
const Week = ({ value, onChange }) => { const on = (Array.isArray(value) ? value : []).map(Number); return html`<div class="fe-week" role="group" aria-label="星期幾">${[...DAYS].map((d, i) => html`<button type="button" key=${d} role="checkbox" aria-checked=${on.includes(i + 1)} aria-label=${`星期${d}`} class=${on.includes(i + 1) ? 'is-on' : ''} onClick=${() => onChange(on.includes(i + 1) ? on.filter((x) => x !== i + 1) : [...on, i + 1].sort((a, b) => a - b))}>${d}</button>`)}</div>`; };
const isWeek = (f) => f.type === 'multi' && f.options?.length === 7 && f.options.every((o, i) => +o.v === i + 1);
const isShort = (f) => f.options?.length > 1 && f.options.length <= 4 && f.options.every((o) => o.v !== '' && !o.sub) && f.options.reduce((n, o) => n + [...String(o.label)].length + 1.6, 0) <= 17;

// ---------- 一個欄位 ----------
const TEXTY = ['text', 'longtext', 'list', 'map', 'json', 'code', 'conditions', 'cases', 'fields', 'trigger', 'place', 'tools', 'keys', 'cron'];
function Control({ s, id, f, value, set }) {
  const p = { value, onChange: set, label: f.label }, vars = f.vars === true && id !== TRIGGER;
  switch (f.type) {
    case 'text': return vars ? html`<${VarInput} s=${s} id=${id} ...${p} placeholder=${f.placeholder} />` : html`<${Input} value=${value ?? ''} placeholder=${f.placeholder} aria-label=${f.label} onInput=${set} />`;
    case 'longtext': return vars ? html`<${VarInput} multi s=${s} id=${id} ...${p} placeholder=${f.placeholder} />` : html`<${Area} rows=${3} value=${value ?? ''} placeholder=${f.placeholder} aria-label=${f.label} onInput=${set} />`;
    case 'number': return html`<${Num} f=${f} ...${p} />`;
    case 'toggle': return html`<${Toggle} on=${!!value} label=${f.label} onChange=${set} />`;
    case 'select': if (f.connect) return html`<div class="fe-pair is-conn"><${Select} value=${value ?? null} options=${f.options || []} onChange=${set} label=${f.label} placeholder=${f.placeholder || '選一個'} /><${ConnectNew} s=${s} id=${id} f=${f} can=${f.connect} onChange=${set}>連接新的</${ConnectNew}></div>`;
      return isShort(f) ? html`<${Seg} block value=${value} options=${f.options} onChange=${set} label=${f.label} />` : html`<${Select} value=${value ?? null} options=${f.options || []} onChange=${set} label=${f.label} placeholder=${f.placeholder || '選一個'} />`;
    case 'multi': return isWeek(f) ? html`<${Week} ...${p} />` : html`<${Chips} ...${p} options=${f.options || []} />`;
    case 'date': return html`<${DateField} value=${value || null} onChange=${set} label=${f.label} />`;
    case 'time': return html`<${TimeField} value=${value || null} clear=${!f.required} onChange=${set} label=${f.label} />`;
    case 'datetime': return html`<${DateTime} ...${p} />`;
    case 'cron': return html`<${Cron} ...${p} />`;
    case 'duration': return html`<${Duration} ...${p} min=${f.min ?? 0} max=${f.max ?? Infinity} />`;
    case 'tags': return html`<${TagField} value=${Array.isArray(value) ? value : value ? [value] : []} onChange=${set} placeholder=${f.placeholder || '加一個，按 Enter'} />`;
    case 'color': return html`<${ColorDots} ...${p} />`;
    case 'json': return html`<${Code} json ...${p} placeholder=${f.placeholder || '{ }'} />`;
    case 'code': return html`<${Code} ...${p} placeholder=${f.placeholder || 'return { text: input.text };'} />`;
    case 'conditions': return html`<${Conditions} s=${s} id=${id} ...${p} />`;
    case 'cases': return html`<${Cases} s=${s} id=${id} ...${p} />`;
    case 'fields': return html`<${Asks} ...${p} />`;
    case 'trigger': return html`<${Inner} s=${s} ...${p} />`;
    case 'list': return !value || (hasVar(value) && /^\s*\{\{[^{}]*\}\}\s*$/.test(value)) ? html`<${VarButton} s=${s} id=${id} value=${value} onChange=${set} label="選一份清單" want="一份清單" /><div class="fe-links">${value ? html`<button type="button" onClick=${() => set('')}><${Icon} n="x" />清除</button>` : html`<button type="button" onClick=${() => set('第一筆\n第二筆')}><${Icon} n="list" />自己寫，一行一筆</button>`}</div>` : html`<${VarInput} multi s=${s} id=${id} value=${Array.isArray(value) ? value.join('\n') : value} onChange=${set} label=${f.label} placeholder="一行一筆" />`;
    case 'map': return html`<${Pairs} s=${s} id=${id} vars=${id !== TRIGGER} ...${p} />`;
    case 'object': return html`<${Thing} kinds=${f.kinds} ...${p} />`;
    case 'collection': case 'folder': case 'project': case 'file': return html`<${Thing} kinds=${KIND[f.type]} ...${p} />`;
    case 'flow': return html`<${Thing} kinds=${KIND.flow} not=${[s.id]} ...${p} />${value && store.get(value) && html`<div class="fe-links"><button type="button" onClick=${() => go('#/flow/edit/' + value)}><${Icon} n="external-link" />打開這條流程</button></div>`}`;
    case 'connection': return html`<${Connection} s=${s} id=${id} f=${f} ...${p} />`;
    case 'secret': return html`<${Secret} ...${p} />`;
    case 'model': return html`<${Model} ...${p} />`;
    case 'persona': return html`<${Persona} ...${p} />`;
    case 'tools': return html`<${Tools} ...${p} />`;
    case 'module': return html`<${Select} value=${value || ''} label=${f.label} options=${f.options || moduleList().map((m) => ({ v: m.id, label: m.name, icon: m.icon }))} onChange=${set} />`;
    case 'keys': return html`<${Keys} ...${p} />`;
    case 'place': return html`<${Place} s=${s} id=${id} f=${f} ...${p} />`;
    default: return html`<${VarInput} multi mono s=${s} id=${id} value=${typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value, null, 2)} label=${f.label} onChange=${(t) => { try { set(/^\s*[[{]/.test(t) && !hasVar(t) ? JSON.parse(t) : t); } catch { set(t); } }} />`;
  }
}
/** 一列：標題、說明、錯誤，加上「改用變數」。inline：標題在左、控制項在右 */
export function FieldRow({ s, id, f: raw0, params, onChange, error, inline }) {
  const f = raw0.placeholder?.includes('{{') || raw0.hint?.includes?.('{{') ? { ...raw0, placeholder: cleanSample(raw0.placeholder), hint: cleanHint(raw0.hint) } : raw0;
  const raw = params?.[f.id], value = raw === undefined ? f.default : raw, free = f.vars === true && id !== TRIGGER && !TEXTY.includes(f.type), asVar = free && hasVar(value), [open, setOpen] = useState(false), box = useRef(), want = s.field.value;
  // 從檢查結果點過來：捲到那一格並打開輸入
  useEffect(() => { if (want && want.id === id && want.field === f.id && box.current) { box.current.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => box.current?.querySelector('input,textarea,[contenteditable=true],button:not(.cz-ib)')?.focus({ preventScroll: true }), 200); } }, [want]);
  const mode = free && html`<${IconBtn} n=${asVar || open ? 'mouse-pointer-2' : 'braces'} size="s" class="fe-swap" label=${asVar || open ? '改回用選的' : '改用變數'} onClick=${() => { if (asVar || open) { setOpen(false); onChange(f.default ?? null); } else setOpen(true); }} />`;
  const body = asVar || open ? html`<${VarInput} s=${s} id=${id} value=${hasVar(value) ? value : ''} label=${f.label} placeholder="選一個變數" onChange=${onChange} />` : html`<${Control} s=${s} id=${id} f=${f} value=${value} set=${onChange} />`, row = inline || f.type === 'toggle';
  return html`<div ref=${box} class=${cx('fe-f', row && 'is-row', error && 'is-bad')} data-field=${f.id}><${Field} label=${html`${f.label}${f.required && html`<i class="fe-req" title="一定要填">必填</i>`}`} hint=${f.hint} error=${error} row=${row} end=${mode}>${body}</${Field}></div>`;
}
/** 哪些欄位還沒填 */
export const missingOf = (fields, params) => fields.filter((f) => f.required && isEmpty(params?.[f.id])).map((f) => f.id);
