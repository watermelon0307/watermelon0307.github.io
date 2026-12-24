// 流程的欄位：節點、觸發器、模板都用這一份表單。變數顯示成有名字的小標籤，不用看大括號。
//   <FlowForm flow node def value onChange(欄位, 值) errors basic />   def 是節點或觸發器的定義；node 是節點代號（決定有哪些變數可用），沒有流程時不給
import { html, useState, useRef, useEffect, useLayoutEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf, modules, tools } from '../../core/registry.mjs';
import { secrets, secretsSig } from '../../core/secrets.mjs';
import { connectionsFor, connections } from '../../connect/index.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, IconBtn, Icon, Field, Input, Area, Select, Seg, Options, Toggle, DateField, TimeField, TagField, ColorField, Search, popover, pickObject, toast, cx, loadCSS } from '../../core/ui.mjs';
import { ToolPicker } from '../../core/ui/toolform.mjs';
import { OPS, resolveFields, variablesFor, split, isEmpty, describeTrigger } from '../../flow/index.mjs';
import { keysText } from '../../flow/nodes/triggers.mjs';
import { pointOf } from '../../flow/nodes/triggers.mjs';
import { varInfo, varText } from './editor/words.mjs';

loadCSS(new URL('./fields.css', import.meta.url).href);
const wrapVar = (path) => `{{${path}}}`, onlyVar = (v) => { if (typeof v !== 'string' || !v.includes('{{')) return null; const p = split(v.trim()); return p.length === 1 && p[0].expr !== undefined ? p[0].expr : null; };

// ---------- 挑變數 ----------
const say = (v) => { if (v === null || v === undefined || v === '') return ''; if (Array.isArray(v)) return v.length ? `${v.length} 筆・${say(v[0])}` : '空的清單'; if (typeof v === 'object') return v.title || v.name || Object.values(v).find((x) => typeof x === 'string') || ''; return String(v).split('\n')[0]; };
export function VarList({ list, onPick }) {
  const [q, set] = useState(''), s = q.trim().toLowerCase(), by = new Map();
  for (const v of list) { if (s && !`${v.name} ${v.label} ${v.path}`.toLowerCase().includes(s)) continue; if (!by.has(v.node)) by.set(v.node, []); by.get(v.node).push(v); }
  return html`<div class="fv-vars">${list.length > 9 && html`<${Search} value=${q} onInput=${set} placeholder="找變數" />`}<div>${[...by].map(([id, vs]) => html`<section key=${id} class=${'t-' + (vs[0].tone || 'gray')}><h6><${Icon} n=${vs[0].icon || 'zap'} />${vs[0].label}</h6>${vs.map((v) => html`<button type="button" key=${v.path} onClick=${() => onPick(v)}><b>${v.name}</b><small>${say(v.sample).slice(0, 40)}</small></button>`)}</section>`)}${!by.size && html`<p class="cz-none">沒有符合的變數</p>`}</div></div>`;
}
export const pickVar = (anchor, list) => popover(anchor, ({ close }) => html`<${VarList} list=${list} onPick=${(v) => close(v)} />`, { width: 320 }).done;
// 只顯示合得來的：要清單時先列清單類
const fit = (list, type) => (type === 'list' ? list.filter((v) => v.type === 'list' || v.type === 'json') : list.filter((v) => v.type !== 'json' || v.path === 'item'));

// 可以放變數的文字框：變數是一顆刪得掉的標籤，存的時候換回 {{…}}
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const chipHTML = (flow, expr) => { const v = varInfo(flow, expr); return `<span class="fv-chip t-${v.missing ? 'red' : v.from.tone}" contenteditable="false" data-expr="${esc(expr)}" title="${esc(varText(v))}">${esc(v.from.id === 'global' || v.from.id === 'item' || v.formula ? v.label : `${v.from.name}・${v.label}`)}${v.pipes.length ? `<i>${esc(v.pipes.join('、'))}</i>` : ''}</span>`; };
const toHTML = (flow, text) => { let parts; try { parts = split(String(text ?? '')); } catch { return esc(String(text)); } return parts.map((p) => (p.expr !== undefined ? chipHTML(flow, p.expr) : esc(p.text).replace(/\n/g, '<br>'))).join('') + (/\n$/.test(text) ? '<br>' : ''); };
function read(el) { let out = ''; const go = (n) => { for (const c of n.childNodes) { if (c.nodeType === 3) out += c.data.replace(/\u200b/g, ''); else if (c.dataset?.expr !== undefined) out += `{{${c.dataset.expr}}}`; else if (c.tagName === 'BR') out += '\n'; else if (c.tagName === 'DIV' || c.tagName === 'P') { if (out && !out.endsWith('\n')) out += '\n'; go(c); } else go(c); } }; go(el); return out; }
export function VarText({ flow, value, onChange, vars, label, placeholder, multi, bad }) {
  const el = useRef(), last = useRef(null), range = useRef(null), ime = useRef(false);
  useLayoutEffect(() => { if (value === last.current && last.current !== null) return; last.current = value ?? ''; el.current.innerHTML = toHTML(flow, value ?? ''); }, [value]);
  const emit = () => { if (ime.current) return; let t = read(el.current); if (t === '\n') t = ''; else if (el.current.lastChild?.tagName === 'BR' && t.endsWith('\n')) t = t.slice(0, -1); if (!multi) t = t.replace(/\n/g, ' '); last.current = t; onChange(t || undefined); };
  const keep = () => { const s = getSelection(); if (s.rangeCount && el.current.contains(s.anchorNode)) range.current = s.getRangeAt(0).cloneRange(); };
  const insert = (htmlText) => { const box = el.current; box.focus({ preventScroll: true }); const s = getSelection(); let r = range.current; if (!r || !box.contains(r.startContainer)) { r = document.createRange(); r.selectNodeContents(box); r.collapse(false); } r.deleteContents(); const t = document.createElement('template'); t.innerHTML = htmlText; const f = t.content, end = f.lastChild; r.insertNode(f); if (end) { r.setStartAfter(end); r.collapse(true); } s.removeAllRanges(); s.addRange(r); range.current = r.cloneRange(); emit(); };
  const add = async (e) => { const v = await pickVar(e.currentTarget, fit(vars, 'text')); if (v) insert(chipHTML(flow, v.type === 'list' ? `${v.path} | list` : v.path)); };
  const empty = !value;
  return html`<div class=${cx('fv-text', multi && 'is-multi', bad && 'is-bad')}>
    <div ref=${el} contenteditable="true" role="textbox" aria-multiline=${!!multi} aria-label=${label} data-ph=${empty ? placeholder || '' : ''} spellcheck=${false}
      onInput=${emit} onCompositionStart=${() => { ime.current = true; }} onCompositionEnd=${() => { ime.current = false; emit(); }} onBlur=${keep} onKeyUp=${keep} onPointerUp=${keep}
      onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (multi) { keep(); insert('<br>' + (el.current.lastChild?.tagName === 'BR' ? '' : '<br>')); const s = getSelection(), b = range.current; if (b?.startContainer === el.current && el.current.childNodes[b.startOffset - 1]?.tagName === 'BR' && !el.current.childNodes[b.startOffset]) { /* 最後一行要多一個換行才看得到游標 */ s.collapse(el.current, el.current.childNodes.length - 1); keep(); } } } }}
      onPaste=${(e) => { e.preventDefault(); keep(); const t = e.clipboardData.getData('text/plain'); insert(toHTML(flow, multi ? t : t.replace(/\s*\n\s*/g, ' '))); }} onDrop=${(e) => { e.preventDefault(); const p = e.dataTransfer.getData('application/x-chizu-var'); if (p) insert(chipHTML(flow, p)); }} />
    ${vars?.length > 0 && html`<button type="button" class="fv-add" aria-label=${`在「${label}」插入變數`} title="插入變數" onPointerDown=${keep} onClick=${add}><${Icon} n="braces" /></button>`}</div>`;
}

// ---------- 各種欄位 ----------
const usable = (f, vars) => vars?.length && (f.vars || ['text', 'longtext', 'list'].includes(f.type));
// 已經放了變數的欄位（數字、日期、選單…）：顯示標籤，可以拿掉
const VarOnly = ({ flow, value, label, vars, type, onChange }) => { const e = onlyVar(value), v = varInfo(flow, e); return html`<div class="fv-one"><button type="button" class=${'fv-chip t-' + (v.missing ? 'red' : v.from.tone)} aria-label=${`${label}：${varText(v)}，換一個`} onClick=${async (ev) => { const p = await pickVar(ev.currentTarget, fit(vars, type)); if (p) onChange(wrapVar(p.path)); }}>${varText(v)}</button><${IconBtn} n="x" size="s" label=${`拿掉「${label}」的變數`} onClick=${() => onChange(undefined)} /></div>`; };

function Pick({ f, value, onChange, label }) {
  const kinds = f.kinds || { collection: ['collection'], folder: ['folder'], project: ['project'], file: ['file'], flow: ['flow'], object: undefined }[f.type], o = typeof value === 'string' ? store.get(value) : null, gone = value && !o;
  const go = async (e) => { const r = await pickObject(e.currentTarget, { kinds, title: f.placeholder || `選${label}` }), id = typeof r === 'string' ? r : r?.id; if (id) onChange(id); };
  return html`<div class="fv-pick"><button type="button" class=${cx('cz-sel', !o && 'is-none')} onClick=${go} aria-label=${label}>${o && html`<${Icon} n=${iconOf(o)} />`}<span>${o ? titleOf(o) : gone ? '原本選的已經不在了' : '選一個'}</span></button>${value && html`<${IconBtn} n="x" size="s" label=${`不指定${label}`} onClick=${() => onChange(undefined)} />`}</div>`;
}
const MINS = [0, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440, 2880, 4320, 10080], minutes = (n) => (n === 0 ? '不提早' : n % 1440 === 0 ? `${n / 1440} 天` : n % 60 === 0 ? `${n / 60} 小時` : `${n} 分鐘`);
function Duration({ f, value, onChange, label }) { const v = value ?? f.default, opts = [...new Set([...MINS, +v || 0])].sort((a, b) => a - b); return html`<${Select} label=${label} value=${v} options=${opts.map((n) => ({ v: n, label: n === 0 && !/提早|提前/.test(label) ? '馬上' : minutes(n) }))} onChange=${(x) => onChange(+x)} />`; }
function Place({ value, onChange, label, placeholder }) {
  const [busy, set] = useState(false), o = typeof value === 'string' ? store.get(value) : null, name = o ? titleOf(o) : typeof value === 'object' ? value?.name || '' : value || '';
  const here = () => { if (!navigator.geolocation) return toast('這個瀏覽器拿不到位置'); set(true); navigator.geolocation.getCurrentPosition((p) => { set(false); onChange({ name: '目前位置', lat: +p.coords.latitude.toFixed(4), lng: +p.coords.longitude.toFixed(4) }); }, (e) => { set(false); toast(e.code === 1 ? '沒有允許使用位置，改成打城市名稱也可以' : '現在拿不到位置，等一下再試', { tone: 'warn' }); }, { timeout: 12000 }); };
  const find = async () => { const s = String(name).trim(); if (!s || pointOf({ place: value })) return; try { const { locate } = await import('../../flow/nodes/world.mjs'); onChange(await locate(s)); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  return html`<div class="fv-place"><${Input} label=${label} aria-label=${label} value=${name} placeholder=${placeholder || '台北'} icon="map-pin" onInput=${(v) => onChange(v || undefined)} onChange=${find} /><${Btn} size="s" busy=${busy} onClick=${here}>用目前位置</${Btn}></div>`;
}
function Connection({ f, value, onChange, label }) {
  const pane = usePane(), list = f.service || f.can ? connectionsFor({ service: f.service, can: f.can }) : connections.value, more = html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => pane.go('#/flow/connect' + (f.service ? '/' + f.service : ''))}>加入連線</${Btn}>`;
  return list.length ? html`<div class="fv-conn"><${Select} label=${label} value=${value || ''} placeholder="選一個" options=${list.map((c) => ({ v: c.id, label: c.name || c.title || c.service }))} onChange=${onChange} />${more}</div>` : html`<div class="fv-conn is-none"><span>還沒有可以用的連線</span>${more}</div>`;
}
function Secret({ value, onChange, label }) {
  const pane = usePane(), n = secretsSig.value, [list, set] = useState([]); useEffect(() => { let on = true; secrets.list().then((l) => on && set(l)); return () => { on = false; }; }, [n]);
  const cur = String(value || '').replace(/^\{\{\s*secret:|\s*\}\}$/g, ''); return html`<div class="fv-conn"><${Select} label=${label} value=${cur} placeholder="選一把金鑰" options=${[{ v: '', label: '不使用' }, ...list.map((s) => ({ v: s.name, label: s.name + (s.tail ? `（尾碼 ${s.tail}）` : '') }))]} onChange=${(v) => onChange(v ? `{{secret:${v}}}` : undefined)} /><${Btn} size="s" kind="plain" icon="plus" onClick=${() => pane.go('#/flow/keys')}>新增金鑰</${Btn}></div>`;
}
function Keys({ value, onChange, label }) {
  const [on, set] = useState(false);
  const down = (e) => { if (!on) return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') return set(false); const k = e.key.toLowerCase(); if (['control', 'shift', 'alt', 'meta'].includes(k)) return; const m = [(e.ctrlKey || e.metaKey) && 'mod', e.altKey && 'alt', e.shiftKey && 'shift'].filter(Boolean); if (!m.length && !/^f\d+$/.test(k)) return toast('要搭配 Ctrl、Alt 或 Shift，才不會打字時誤觸'); onChange([...m, k === ' ' ? 'space' : k].join('+')); set(false); };
  return html`<button type="button" class=${cx('cz-sel fv-keys', on && 'is-on')} aria-label=${label} onClick=${() => set(!on)} onKeyDown=${down} onBlur=${() => set(false)}><span>${on ? '按下想用的組合鍵' : value ? keysText(value) : '按一下來設定'}</span></button>`;
}
// 名稱＝內容 的清單
function MapRows({ flow, value, onChange, label, vars }) {
  const [rows, set] = useState(() => Object.entries(value || {}).concat(Object.keys(value || {}).length ? [] : [['', '']])), last = useRef(value);
  useEffect(() => { if (JSON.stringify(value || {}) !== JSON.stringify(last.current || {})) set(Object.entries(value || {}).concat(value && Object.keys(value).length ? [] : [['', '']])); last.current = value; }, [value]);
  const put = (r) => { set(r); const o = Object.fromEntries(r.filter(([k]) => k.trim()).map(([k, v]) => [k.trim(), v ?? ''])); last.current = o; onChange(Object.keys(o).length ? o : undefined); };
  return html`<div class="fv-rows">${rows.map(([k, v], i) => html`<div key=${i}><${Input} value=${k} placeholder="名稱" aria-label=${`${label}第 ${i + 1} 項的名稱`} onInput=${(x) => put(rows.map((r, j) => (j === i ? [x, r[1]] : r)))} /><${VarText} flow=${flow} value=${typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v)} vars=${vars} placeholder="內容" label=${`${label}第 ${i + 1} 項的內容`} onChange=${(x) => put(rows.map((r, j) => (j === i ? [r[0], x ?? ''] : r)))} /><${IconBtn} n="x" size="s" label=${`拿掉第 ${i + 1} 項`} onClick=${() => put(rows.filter((_, j) => j !== i))} /></div>`)}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => set([...rows, ['', '']])}>加一項</${Btn}></div>`;
}
// 條件：一條一條，全部成立或其中一條
export function Conditions({ flow, value, onChange, vars = [], of }) {
  const c = Array.isArray(value) ? { op: 'and', rules: value } : { op: 'and', rules: [], ...value }, rules = c.rules, put = (r) => onChange(r.length ? { ...c, rules: r } : undefined), edit = (i, p) => put(rules.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const all = of === 'item' && !vars.some((v) => v.path === 'item') ? [{ node: 'item', label: '每一筆', tone: 'strawberry', icon: 'repeat', path: 'item.title', name: '標題' }, { node: 'item', label: '每一筆', tone: 'strawberry', icon: 'repeat', path: 'item.priority', name: '重要度' }, { node: 'item', label: '每一筆', tone: 'strawberry', icon: 'repeat', path: 'item.due', name: '期限' }, { node: 'item', label: '每一筆', tone: 'strawberry', icon: 'repeat', path: 'item.tags', name: '標籤' }, ...vars] : vars;
  return html`<div class="fv-cond">${rules.length > 1 && html`<${Seg} size="s" label="條件怎麼算" value=${c.op} options=${[{ v: 'and', label: '全部成立' }, { v: 'or', label: '其中一條' }]} onChange=${(op) => onChange({ ...c, op })} />`}
    ${rules.map((r, i) => { const op = OPS.find((o) => o.id === r.op); return html`<div class="fv-rule" key=${i}><${VarText} flow=${flow} value=${String(r.left ?? '')} vars=${all} label=${`條件 ${i + 1} 看什麼`} placeholder="選一個值" onChange=${(v) => edit(i, { left: v ?? '' })} /><${Select} label=${`條件 ${i + 1} 怎麼比`} value=${r.op} options=${OPS.map((o) => ({ v: o.id, label: o.name }))} onChange=${(v) => edit(i, { op: v })} />${!op?.unary && html`<${VarText} flow=${flow} value=${String(r.right ?? '')} vars=${all} label=${`條件 ${i + 1} 和什麼比`} placeholder="值" onChange=${(v) => edit(i, { right: v !== undefined && /^-?\d+(\.\d+)?$/.test(v) ? +v : v ?? '' })} />`}<${IconBtn} n="x" size="s" label=${`拿掉條件 ${i + 1}`} onClick=${() => put(rules.filter((_, j) => j !== i))} /></div>`; })}
    <${Btn} size="s" kind="plain" icon="plus" onClick=${() => onChange({ ...c, rules: [...rules, { left: '', op: 'eq', right: '' }] })}>${rules.length ? '再加一條' : '加條件'}</${Btn}></div>`;
}
const nextId = (l) => { for (const c of 'abcdefghijklmnopqrstuvwxyz') if (!l.some((x) => x.id === c)) return c; return 'c' + l.length; };
function Cases({ flow, value = [], onChange, vars }) {
  const edit = (i, p) => onChange(value.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return html`<div class="fv-cond">${value.map((r, i) => html`<div class="fv-rule" key=${r.id}><${Input} value=${r.label || ''} aria-label=${`第 ${i + 1} 條路的名稱`} placeholder="這條路的名稱" onInput=${(v) => edit(i, { label: v })} /><${Select} label=${`第 ${i + 1} 條路怎麼比`} value=${r.op || 'eq'} options=${OPS.map((o) => ({ v: o.id, label: o.name }))} onChange=${(v) => edit(i, { op: v })} />${!OPS.find((o) => o.id === r.op)?.unary && html`<${VarText} flow=${flow} value=${String(r.value ?? '')} vars=${vars} label=${`第 ${i + 1} 條路的值`} placeholder="值" onChange=${(v) => edit(i, { value: v ?? '' })} />`}<${IconBtn} n="x" size="s" label=${`拿掉第 ${i + 1} 條路`} onClick=${() => onChange(value.filter((_, j) => j !== i))} /></div>`)}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => onChange([...value, { id: nextId(value), label: `第 ${value.length + 1} 條`, op: 'eq', value: '' }])}>加一條路</${Btn}></div>`;
}
const ASK = [{ v: 'text', label: '一行字' }, { v: 'longtext', label: '一段字' }, { v: 'number', label: '數字' }, { v: 'date', label: '日期' }, { v: 'time', label: '時間' }, { v: 'toggle', label: '是或否' }, { v: 'select', label: '選單' }];
function FormFields({ value = [], onChange }) {
  const edit = (i, p) => onChange(value.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return html`<div class="fv-cond">${value.map((r, i) => html`<div class="fv-rule is-form" key=${r.id}><${Input} value=${r.label || ''} aria-label=${`第 ${i + 1} 格的名稱`} placeholder="要填什麼" onInput=${(v) => edit(i, { label: v })} /><${Select} label=${`第 ${i + 1} 格的種類`} value=${r.type || 'text'} options=${ASK} onChange=${(v) => edit(i, { type: v })} /><${IconBtn} n="x" size="s" label=${`拿掉第 ${i + 1} 格`} onClick=${() => onChange(value.filter((_, j) => j !== i))} />${r.type === 'select' && html`<${TagField} value=${(r.options || []).map((o) => o.label ?? o)} placeholder="加一個選項" onChange=${(l) => edit(i, { options: l.map((x) => ({ v: x, label: x })) })} />`}</div>`)}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => { let n = value.length + 1; while (value.some((x) => x.id === 'field' + n)) n++; onChange([...value, { id: 'field' + n, label: '', type: 'text' }]); }}>加一格</${Btn}></div>`;
}
function Tools({ value = [], onChange, label }) {
  const add = (e) => popover(e.currentTarget, ({ close }) => html`<${ToolPicker} filter=${(t) => !value.includes(t.name)} onPick=${(t) => { onChange([...value, t.name]); close(); }} />`, { width: 340 });
  return html`<div class="fv-tools">${value.map((n) => { const t = tools.get(n); return html`<span class="cz-chip" key=${n}><${Icon} n=${t?.icon || 'wrench'} />${t?.title || n}<button type="button" aria-label=${`拿掉「${t?.title || n}」`} onClick=${() => onChange(value.filter((x) => x !== n))}><${Icon} n="x" /></button></span>`; })}<${Btn} size="s" icon="plus" onClick=${add}>加工具</${Btn}></div>`;
}
function Json({ value, onChange, label, vars, flow }) {
  const show = (v) => (v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v, null, 2)), [t, set] = useState(show(value)), last = useRef(value);
  useEffect(() => { if (value !== last.current) { set(show(value)); last.current = value; } }, [value]);
  if (typeof value === 'string' && value.includes('{{')) return html`<${VarText} flow=${flow} value=${value} vars=${vars} label=${label} multi onChange=${(v) => { last.current = v; onChange(v); }} />`;
  const put = (v) => { set(v); let out = v.trim() ? v : undefined; if (out) try { out = JSON.parse(v); } catch { /* 還在打字，先當文字存著 */ } last.current = out; onChange(out); };
  return html`<div class="fv-json"><${Area} value=${t} rows=${3} class="is-mono" aria-label=${label} placeholder=${'{"名稱": "內容"}'} onInput=${put} />${vars?.length > 0 && html`<button type="button" class="fv-add" title="改用變數" aria-label=${`在「${label}」用變數`} onClick=${async (e) => { const v = await pickVar(e.currentTarget, vars); if (v) { last.current = wrapVar(v.path); onChange(last.current); } }}><${Icon} n="braces" /></button>`}</div>`;
}
const CRON = [['0 9 * * 1-5', '平日 09:00'], ['0 * * * *', '每小時'], ['*/15 * * * *', '每 15 分鐘'], ['0 9,18 * * *', '每天 09:00 和 18:00']];
const Cron = ({ value, onChange, label }) => html`<div class="fv-cron"><${Input} value=${value || ''} aria-label=${label} class="is-mono" onInput=${onChange} /><p>${describeTrigger({ type: 'schedule', cron: value })}</p><div>${CRON.map(([v, t]) => html`<button type="button" class=${cx('cz-chip', v === value && 'is-on')} key=${v} onClick=${() => onChange(v)}>${t}</button>`)}</div></div>`;
const Code = ({ value, onChange, label }) => html`<${Area} class="is-mono fv-code" value=${value || ''} rows=${8} max=${520} aria-label=${label} spellcheck=${false} onInput=${onChange} onKeyDown=${(e) => { if (e.key !== 'Tab' || e.shiftKey) return; e.preventDefault(); const t = e.target; t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end'); onChange(t.value); }} />`;
function DateTime({ value, onChange, label }) { const [d = '', t = ''] = String(value || '').split('T'); const put = (x, y) => onChange(x ? `${x}T${y || '09:00'}` : undefined); return html`<div class="fv-dt"><${DateField} value=${d || null} label=${label} onChange=${(v) => put(v, t.slice(0, 5))} /><${TimeField} value=${t.slice(0, 5) || null} label=${`${label}的時間`} onChange=${(v) => put(d, v)} /></div>`; }

function Control({ f, value, onChange, flow, vars, bad }) {
  const label = f.label, v = value ?? f.default, opt = (f.options || []).map((o) => (typeof o === 'object' ? o : { v: o, label: String(o) }));
  if (onlyVar(value) && !['text', 'longtext', 'json'].includes(f.type)) return html`<${VarOnly} flow=${flow} value=${value} label=${label} type=${f.type} vars=${vars} onChange=${onChange} />`;
  if (f.options && ['select', 'persona', 'model'].includes(f.type)) return opt.length > 1 && opt.length <= 4 && opt.every((o) => o.label.length <= 6) && opt.reduce((n, o) => n + o.label.length, 0) < 16 ? html`<${Seg} label=${label} value=${v} options=${opt} onChange=${onChange} />` : html`<${Select} label=${label} value=${v ?? ''} options=${opt} placeholder="選一個" onChange=${(x) => onChange(typeof (opt.find((o) => String(o.v) === String(x)) || {}).v === 'number' ? +x : x)} />`;
  switch (f.type) {
    case 'text': case 'longtext': return usable(f, vars) ? html`<${VarText} flow=${flow} value=${value ?? f.default ?? ''} vars=${vars} label=${label} placeholder=${f.placeholder} multi=${f.type === 'longtext'} bad=${bad} onChange=${onChange} />` : f.type === 'longtext' ? html`<${Area} value=${v ?? ''} rows=${3} aria-label=${label} placeholder=${f.placeholder} onInput=${(x) => onChange(x || undefined)} />` : html`<${Input} value=${v ?? ''} aria-label=${label} placeholder=${f.placeholder} onInput=${(x) => onChange(x || undefined)} />`;
    case 'list': return html`<button type="button" class="cz-sel is-none" aria-label=${label} onClick=${async (e) => { const p = await pickVar(e.currentTarget, fit(vars || [], 'list')); if (p) onChange(wrapVar(p.path)); }}><span>${value?.length ? `${value.length} 筆固定資料` : '選前面步驟的清單'}</span></button>`;
    case 'number': return html`<${Input} type="number" inputmode="decimal" value=${v ?? ''} min=${f.min} max=${f.max} aria-label=${label} onInput=${(x) => onChange(x === '' ? undefined : +x)} />`;
    case 'multi': return html`<${Options} multi label=${label} value=${v || []} options=${opt} onChange=${onChange} />`;
    case 'duration': return html`<${Duration} f=${f} value=${value} label=${label} onChange=${onChange} />`;
    case 'date': return html`<${DateField} value=${v || null} label=${label} onChange=${(x) => onChange(x || undefined)} />`;
    case 'time': return html`<${TimeField} value=${v || null} label=${label} onChange=${(x) => onChange(x || undefined)} />`;
    case 'datetime': return html`<${DateTime} value=${v} label=${label} onChange=${onChange} />`;
    case 'tags': return html`<${TagField} value=${[].concat(v || [])} placeholder=${f.placeholder || '加一個'} onChange=${(x) => onChange(x.length ? x : undefined)} />`;
    case 'color': return html`<${ColorField} value=${v} label=${label} onChange=${onChange} />`;
    case 'cron': return html`<${Cron} value=${v} label=${label} onChange=${onChange} />`;
    case 'code': return html`<${Code} value=${v} label=${label} onChange=${onChange} />`;
    case 'json': return html`<${Json} value=${v} label=${label} vars=${usable(f, vars) ? vars : null} flow=${flow} onChange=${onChange} />`;
    case 'conditions': return html`<${Conditions} flow=${flow} value=${v} vars=${vars} of=${f.of} onChange=${onChange} />`;
    case 'cases': return html`<${Cases} flow=${flow} value=${v} vars=${vars} onChange=${onChange} />`;
    case 'formfields': return html`<${FormFields} value=${v} onChange=${onChange} />`;
    case 'map': return html`<${MapRows} flow=${flow} value=${v} vars=${vars} label=${label} onChange=${onChange} />`;
    case 'place': return html`<${Place} value=${v} label=${label} placeholder=${f.placeholder} onChange=${onChange} />`;
    case 'connection': return html`<${Connection} f=${f} value=${v} label=${label} onChange=${onChange} />`;
    case 'secret': return html`<${Secret} value=${v} label=${label} onChange=${onChange} />`;
    case 'keys': return html`<${Keys} value=${v} label=${label} onChange=${onChange} />`;
    case 'tools': return html`<${Tools} value=${v} label=${label} onChange=${onChange} />`;
    case 'module': return html`<${Select} label=${label} value=${v || ''} placeholder="選一個功能" options=${[...modules.values()].filter((m) => !m.hidden).map((m) => ({ v: m.id, label: m.name }))} onChange=${onChange} />`;
    case 'object': case 'collection': case 'folder': case 'project': case 'file': case 'flow': return html`<${Pick} f=${f} value=${v} label=${label} onChange=${onChange} />`;
    default: return html`<${Input} value=${typeof v === 'object' ? JSON.stringify(v) : v ?? ''} aria-label=${label} onInput=${(x) => onChange(x || undefined)} />`;
  }
}
const SELF = new Set(['text', 'longtext', 'json', 'map', 'conditions', 'cases', 'list', 'formfields', 'code', 'cron']);   // 自己就有放變數的地方
export function FlowField({ f, value, onChange, flow, vars, error }) {
  const can = usable(f, vars) && !SELF.has(f.type) && !onlyVar(value);
  if (f.type === 'toggle' && !onlyVar(value)) return html`<${Field} label=${f.label} hint=${f.hint} error=${error} row><${Toggle} on=${!!(value ?? f.default)} label=${f.label} onChange=${onChange} /></${Field}>`;
  return html`<${Field} label=${f.label} hint=${f.hint?.replace(/\{\{([^}]+)\}\}/g, '「$1」')} error=${error} end=${can && html`<button type="button" class="fv-use" aria-label=${`「${f.label}」改用變數`} title="改用變數" onClick=${async (e) => { const p = await pickVar(e.currentTarget, fit(vars, f.type)); if (p) onChange(wrapVar(p.path)); }}><${Icon} n="braces" /></button>`}><${Control} f=${f} value=${value} onChange=${onChange} flow=${flow} vars=${vars} bad=${!!error} /></${Field}>`;
}
export function FlowForm({ flow, node, def, value = {}, onChange, errors = {}, basic }) {
  const fields = resolveFields(def, value), vars = useMemo(() => (flow && node ? variablesFor(flow, node) : null), [flow, node]), main = fields.filter((f) => !f.advanced), rest = fields.filter((f) => f.advanced);
  const [open, setOpen] = useState(() => rest.some((f) => errors[f.id])), one = (f) => html`<${FlowField} key=${f.id} f=${f} value=${value[f.id]} flow=${flow} vars=${vars} error=${errors[f.id]} onChange=${(v) => onChange(f.id, v)} />`;
  return html`<div class="cz-form fv">${main.map(one)}${!basic && rest.length > 0 && html`<button type="button" class="fv-more" aria-expanded=${open} onClick=${() => setOpen(!open)}><${Icon} n=${open ? 'chevron-down' : 'caret-right'} />更多設定<small>${rest.map((f) => f.label).join('、')}</small></button>`}${open && rest.map(one)}</div>`;
}
export const unfilled = (def, value) => resolveFields(def, value).filter((f) => f.required && isEmpty(value[f.id] ?? f.default));
