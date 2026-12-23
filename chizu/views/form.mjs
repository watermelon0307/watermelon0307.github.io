// 一筆資料的表單（FieldForm），和欄位本身的設定（FieldEditor：名稱、型別、選項、公式、關聯、彙總）。
import { html, useState, useRef, useMemo } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { titleOf, iconOf, kinds } from '../core/registry.mjs';
import { Icon, IconBtn, Btn, Input, Area, Toggle, Select, Field, Stepper, cx, popover, menu, toast, confirm, useSort, moveIn, isPhone } from '../core/ui.mjs';
import { FUNCTIONS } from '../calc/formula.mjs';
import { FIELD_TYPES, typeInfo, fieldIcon, newField, newOption, parseValue, textOf, isEmpty, hasOptions, isNumber, isDate, editable, PALETTE, isLink } from './fields.mjs';
import { ROLLUPS, program } from './compute.mjs';
import { collectionSource, kindSource, live as fresh_, TITLE } from './source.mjs';
import { Cell, Show, toneOf } from './cell.mjs';

/** 一筆資料的所有欄位。show 有給就只列這些；標題不在裡面，由呼叫端自己放大 */
export function FieldForm({ source, item, show, addField: canAdd = true, title = false, class: c }) {
  const [all, setAll] = useState(false), o = source.item(item.id) || item, can = !!source.set, list = (show ? show.map((id) => source.field(id)).filter(Boolean) : source.fields).filter((f) => title || f.id !== TITLE), hide = list.filter((f) => f.hideEmpty && isEmpty(source.get(o, f.id))), open = all ? list : list.filter((f) => !hide.includes(f));
  return html`<div class=${cx('vw-form', c)}>${open.map((f) => html`<div key=${f.id} class="vw-form-r"><${canFields(source) ? 'button' : 'span'} type=${canFields(source) ? 'button' : undefined} class="vw-form-l" title=${f.desc || f.name} onClick=${canFields(source) ? (e) => editField(e.currentTarget, source, f) : undefined}><${Icon} n=${fieldIcon(f)} /><span>${f.name}</span></${canFields(source) ? 'button' : 'span'}>
    <${Cell} field=${f} value=${source.get(o, f.id)} item=${o} source=${source} onChange=${can && editable(f) ? (v) => source.set(o.id, f.id, v, { merge: `form${o.id}${f.id}` }) : undefined} /></div>`)}
    ${hide.length > 0 && html`<button type="button" class="vw-form-m" onClick=${() => setAll(!all)}><${Icon} n=${all ? 'chevron-up' : 'chevron-down'} />${all ? '收起沒填的' : `還有 ${hide.length} 個沒填的欄位`}</button>`}${canAdd && canFields(source) && html`<button type="button" class="vw-form-m" onClick=${(e) => addField(e.currentTarget, source)}><${Icon} n="plus" />加一個欄位</button>`}</div>`;
}
export const canFields = (source) => !!source.saveFields && !source.readonly;

// ── 欄位的增刪改 ── 都是一步可復原
const save = (source, fields, label) => source.saveFields(fields, { label });
export function saveField(source, f, label = '改欄位') { const l = source.fields; save(source, l.some((x) => x.id === f.id) ? l.map((x) => (x.id === f.id ? f : x)) : [...l, f], label); }
/** 選型別 → 新增 → 接著改名稱。回傳新欄位 */
export async function addField(anchor, source, { at, type, name } = {}) {
  const t = type || (await popover(anchor, ({ close }) => html`<${TypeList} onPick=${close} />`, { width: 320 }).done); if (!t) return null; const base = typeInfo(t).name, names = new Set(source.fields.map((f) => f.name)); let n = name || base, i = 2; while (names.has(n)) n = `${name || base} ${i++}`;
  const f = newField(t, n), l = source.fields.slice(); l.splice(at ?? l.length, 0, f); save(source, l, `加欄位「${n}」`); if (!name) await editField(anchor, source, f, { fresh: true }); return f;
}
export function editField(anchor, source, f, { fresh } = {}) { return popover(anchor, ({ close }) => html`<${FieldEditor} source=${source} id=${f.id} close=${close} fresh=${fresh} />`, { width: 340, cls: 'vw-fe-pop' }).done; }
export async function dropField(source, f) {
  const used = source.items.filter((o) => !isEmpty(source.get(o, f.id))).length, by = source.fields.filter((x) => (x.type === 'formula' && String(x.formula).includes(`{${f.name}}`)) || (x.type === 'rollup' && x.rollup?.relation === f.id)); if (used && !(await confirm({ title: `刪掉「${f.name}」？`, text: `有 ${used} 筆填了這一欄${by.length ? `，「${by.map((x) => x.name).join('」「')}」也會用到它` : ''}。刪掉之後可以復原。`, ok: '刪掉', danger: true }))) return false;
  save(source, source.fields.filter((x) => x.id !== f.id), `刪掉欄位「${f.name}」`); toast(`已刪掉「${f.name}」`, { undo: true }); return true;
}
/** 換型別：能換的值照新的型別讀一次，讀不懂的留空。文字變選項時，出現過的值就是選項 */
export function convertField(source, f, type) {
  if (f.type === type) return f; const next = { ...newField(type, f.name), id: f.id, desc: f.desc, width: f.width, required: f.required }; if (hasOptions(f) && hasOptions(next)) next.options = f.options;
  store.tx(`把「${f.name}」換成${typeInfo(type).name}`, () => {
    const make = (name) => { const o = newOption(name, next.options); next.options = [...(next.options || []), o]; return o; }, writes = [];
    if (editable(next)) for (const o of source.items) { const v = source.get(o, f.id); if (isEmpty(v) && v !== 0) continue; const x = isLink(next) ? undefined : isLink(f) && next.type !== 'text' && next.type !== 'longtext' ? undefined : parseValue(next, isNumber(f) && isNumber(next) ? String(v) : isDate(f) && isDate(next) ? String(v?.start || v).slice(0, 10) : textOf(f, v, source.label), { create: hasOptions(next) && (next.options?.length || 0) < 80 ? make : undefined }); writes.push([o.id, x === undefined ? null : x]); }
    saveField(source, next); if (writes.length) { const src = source.collection ? collectionSource(source.collection.id) : source; for (const [id, v] of writes) src.set(id, f.id, v); }
  }); return next;
}

const GROUPS = [...new Set(FIELD_TYPES.map((t) => t.group))];
function TypeList({ onPick, value, title = '要記什麼' }) {
  const [q, set] = useState(''), hit = (t) => !q || (t.name + t.type + t.desc).toLowerCase().includes(q.toLowerCase());
  return html`<div class="vw-types"><${Input} auto=${!isPhone.value} icon="search" value=${q} onInput=${set} placeholder=${title} aria-label="找欄位型別" onEnter=${() => { const t = FIELD_TYPES.find(hit); if (t) onPick(t.type); }} />${GROUPS.map((g) => { const l = FIELD_TYPES.filter((t) => t.group === g && hit(t)); return l.length > 0 && html`<section key=${g}><h4>${g}</h4><div>${l.map((t) => html`<button type="button" key=${t.type} class=${t.type === value ? 'is-on' : ''} title=${t.desc || t.name} onClick=${() => onPick(t.type)}><${Icon} n=${t.icon} /><span>${t.name}</span></button>`)}</div></section>`; })}</div>`;
}

/** 欄位設定。改了馬上存（可以復原） */
export function FieldEditor({ source: s0, id, field, onChange, close, fresh }) {
  const live = fresh_(s0), f = field || live?.fields.find((x) => x.id === id); const [page, setPage] = useState(null); if (!f) return null; const put = (patch, label) => (onChange ? onChange({ ...f, ...patch }) : saveField(live, { ...f, ...patch }, label)), t = typeInfo(f.type), title = f.id === TITLE;
  if (page === 'type') return html`<div class="vw-fe"><header class="vw-fe-h"><${IconBtn} n="chevron-left" size="s" label="回欄位設定" onClick=${() => setPage(null)} /><b>換成哪一種</b></header><${TypeList} value=${f.type} onPick=${(x) => { if (onChange) onChange({ ...newField(x, f.name), id: f.id }); else convertField(live, f, x); setPage(null); }} /></div>`;
  return html`<div class="vw-fe"><div class="vw-fe-n"><${Input} auto=${fresh && !isPhone.value} value=${f.name} aria-label="欄位名稱" onInput=${(name) => rename(live, f, name, put)} onEnter=${() => close?.()} inputRef=${useSelect(fresh)} /></div>
    ${!title && html`<button type="button" class="vw-fe-t" onClick=${() => setPage('type')}><${Icon} n=${t.icon} /><span>${t.name}</span>${t.desc && html`<small>${t.desc}</small>`}<${Icon} n="chevron-right" /></button>`}
    <${Settings} f=${f} put=${put} source=${live} />
    ${!title && !t.auto && html`<div class="vw-fe-sw"><label><span>一定要填</span><${Toggle} on=${f.required} label="一定要填" onChange=${(required) => put({ required })} /></label><label><span>沒填就先收起來</span><${Toggle} on=${f.hideEmpty} label="沒填就先收起來" onChange=${(hideEmpty) => put({ hideEmpty })} /></label></div>`}
    <${Input} value=${f.desc || ''} onInput=${(desc) => put({ desc }, '改欄位說明')} placeholder="說明（填的時候會看到）" aria-label="欄位說明" />
    ${!title && live?.saveFields && html`<footer><${Btn} size="s" kind="plain" icon="copy" onClick=${() => { const n = { ...structuredClone(f), id: newField('text').id, name: f.name + '（副本）' }, l = live.fields.slice(); l.splice(l.findIndex((x) => x.id === f.id) + 1, 0, n); store.tx('複製欄位', () => { save(live, l, '複製欄位'); if (editable(f)) collectionSource(live.collection.id)?.set(live.items.map((o) => o.id), n.id, (o) => live.get(o, f.id) ?? null); }); close?.(); toast(`多了「${n.name}」`, { undo: true }); }}>複製</${Btn}><span class="sp" /><${Btn} size="s" kind="plain" class="t-bad" icon="trash-2" onClick=${async () => { if (await dropField(live, f)) close?.(); }}>刪掉</${Btn}></footer>`}</div>`;
}
const useSelect = (on) => { const r = useRef(); useMemo(() => { if (on) setTimeout(() => { if (!isPhone.peek()) r.current?.select(); }, 140); }, []); return r; };
// 改名的時候，公式裡寫的舊名稱一起換
function rename(source, f, name, put) { if (!source?.saveFields) { put({ name }); return; } const old = `{${f.name}}`; source.saveFields(source.fields.map((x) => (x.id === f.id ? { ...x, name } : x.type === 'formula' && name.trim() && String(x.formula).includes(old) ? { ...x, formula: x.formula.split(old).join(`{${name}}`) } : x)), { label: '欄位改名', merge: 'fname' + f.id }); }

const UNITS = ['元', '個', '次', '公斤', '公克', '毫升', '公里', '頁', '分'], MONEY = [['TWD', '新台幣'], ['JPY', '日圓'], ['USD', '美元'], ['EUR', '歐元'], ['KRW', '韓元'], ['HKD', '港幣'], ['CNY', '人民幣'], ['GBP', '英鎊'], ['THB', '泰銖'], ['SGD', '新加坡幣'], ['AUD', '澳幣'], ['VND', '越南盾']];
function Settings({ f, put, source }) {
  const fmt = (p) => put({ format: { ...f.format, ...p } }); if (hasOptions(f)) return html`<${OptionList} f=${f} put=${put} />`; if (f.type === 'formula') return html`<${FormulaBox} f=${f} put=${put} source=${source} />`; if (f.type === 'rollup') return html`<${RollupBox} f=${f} put=${put} source=${source} />`; if (f.type === 'relation') return html`<${RelationBox} f=${f} put=${put} source=${source} />`;
  if (f.type === 'rating') return html`<${Field} label="最高幾分" row><${Stepper} value=${f.max || 5} min=${3} max=${10} label="最高幾分" onChange=${(max) => put({ max })} /></${Field}>`; if (f.type === 'date' || f.type === 'daterange') return html`<div class="vw-fe-sw"><label><span>加上時刻</span><${Toggle} on=${f.time} label="加上時刻" onChange=${(time) => put({ time })} /></label><label><span>是期限（過了會標出來）</span><${Toggle} on=${f.future} label="是期限" onChange=${(future) => put({ future })} /></label></div>`; if (f.type === 'person') return html`<div class="vw-fe-sw"><label><span>可以選好幾個人</span><${Toggle} on=${f.many} label="可以選好幾個人" onChange=${(many) => put({ many })} /></label></div>`;
  if (f.type === 'autonumber') return html`<${Field} label="前面加上"><${Input} value=${f.format?.prefix || ''} placeholder="例如 A-" onInput=${(prefix) => fmt({ prefix })} /></${Field}>`;
  if (f.type === 'number' || f.type === 'currency' || f.type === 'percent') return html`${f.type === 'currency' && html`<${Field} label="幣別" row><${Select} size="s" label="幣別" value=${f.currency || 'TWD'} options=${MONEY.map(([v, n]) => ({ v, label: n, sub: v }))} onChange=${(currency) => put({ currency })} /></${Field}>`}${f.type === 'number' && html`<${Field} label="單位"><${Input} value=${f.format?.unit || ''} onInput=${(unit) => fmt({ unit })} placeholder=${'例如 ' + UNITS.slice(1, 4).join('、')} /></${Field}>`}<${Field} label="小數" row><${Select} size="s" label="小數位數" value=${f.format?.digits ?? null} options=${[{ v: null, label: '自動' }, ...[0, 1, 2, 3].map((v) => ({ v, label: v ? `${v} 位` : '整數' }))]} onChange=${(digits) => fmt({ digits: digits ?? undefined })} /></${Field}>`; return null;
}
function OptionList({ f, put }) {
  const r = useRef(), [t, set] = useState(''), l = f.options || []; useSort(r, { handle: '.vw-grip', onSort: ({ id, index }) => put({ options: moveIn(l, id, index) }, '調整選項順序') });
  const add = () => { const n = t.trim(); if (n && !l.some((o) => o.name === n)) put({ options: [...l, newOption(n, l)] }, '加選項'); set(''); };
  return html`<div class="vw-optl"><h4>選項</h4><div ref=${r} data-list="o">${l.map((o) => html`<div key=${o.id} data-id=${o.id} class="vw-optl-r"><span class="vw-grip"><${Icon} n="grip-vertical" /></span><button type="button" class=${cx('vw-dot', toneOf(o.color))} aria-label=${'換「' + o.name + '」的顏色'} onClick=${(e) => menu(e.currentTarget, PALETTE.map((c) => ({ label: { cocoa: '可可', cheese: '起司', caramel: '焦糖', strawberry: '草莓', taro: '芋泥', sea: '海鹽', matcha: '抹茶' }[c], color: `var(--${c})`, checked: c === o.color, run: () => put({ options: l.map((x) => (x.id === o.id ? { ...x, color: c } : x)) }, '選項換顏色') })))} /><input value=${o.name} aria-label="選項名稱" onInput=${(e) => put({ options: l.map((x) => (x.id === o.id ? { ...x, name: e.target.value } : x)) })} />
    ${f.type === 'status' && html`<${IconBtn} n="circle-check-big" size="s" on=${!!o.done} label=${o.done ? '算完成' : '不算完成'} onClick=${() => put({ options: l.map((x) => (x.id === o.id ? { ...x, done: !x.done } : x)) }, '哪些算完成')} />`}<${IconBtn} n="x" size="s" label=${'刪掉「' + o.name + '」'} onClick=${() => put({ options: l.filter((x) => x.id !== o.id) }, '刪掉選項')} /></div>`)}</div><${Input} value=${t} onInput=${set} onEnter=${add} placeholder="加一個選項" aria-label="加一個選項" end=${t && html`<${IconBtn} n="plus" size="s" label="加上" onClick=${add} />`} />${l.length > 1 && html`<button type="button" class="vw-lnk" onClick=${() => put({ options: [...l].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')) }, '選項照名稱排')}>照名稱排</button>`}</div>`;
}
// 公式：邊打邊看第一筆算出來的結果；欄位名稱點一下就放進游標的位置
function FormulaBox({ f, put, source }) {
  const [s, set] = useState(f.formula || ''), [fn, setFn] = useState(false), r = useRef(), p = s.trim() ? program(s) : null, one = source?.items.find((o) => !isEmpty(source.get(o, TITLE))) || source?.items[0], shown = f.formula === s ? one && source.get(one, f.id) : null;
  const ins = (t, back = 0) => { const el = r.current, a = el?.selectionStart ?? s.length, b = el?.selectionEnd ?? a, n = s.slice(0, a) + t + s.slice(b); set(n); keep(n); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + t.length - back, a + t.length - back); }); }, keep = (x) => { if (!x.trim() || !program(x).error) put({ formula: x }, '改公式'); }, live = source?.fields.find((x) => x.id === f.id) || f;
  return html`<div class="vw-fx"><${Area} areaRef=${r} class=${cx('is-mono', p?.error && 'is-bad')} value=${s} rows=${2} placeholder="{單價} * {數量}" aria-label="公式" spellcheck=${false} onInput=${(x) => { set(x); keep(x); }} />
    ${p?.error ? html`<p class="vw-bad">${p.error}</p>` : one && s.trim() ? html`<p class="vw-fx-r"><small>${source.title(one)}</small>${isEmpty(shown) && shown !== 0 ? html`<span class="vw-dim">算出來是空的</span>` : html`<${Show} f=${live} v=${shown} source=${source} />`}</p>` : null}
    <div class="vw-fx-f">${source?.fields.filter((x) => x.id !== f.id).map((x) => html`<button type="button" key=${x.id} onMouseDown=${(e) => e.preventDefault()} onClick=${() => ins(`{${x.name}}`)}><${Icon} n=${fieldIcon(x)} />${x.name}</button>`)}</div>
    <button type="button" class="vw-lnk" aria-expanded=${fn} onClick=${() => setFn(!fn)}>${fn ? '收起函數' : '看有哪些函數'}</button>${fn && html`<${FnList} onPick=${(n) => ins(n + '()', 1)} />`}</div>`;
}
function FnList({ onPick }) { const [q, set] = useState(''), l = useMemo(() => FUNCTIONS.filter((x) => !q || (x.name + x.desc).toLowerCase().includes(q.toLowerCase())).slice(0, 40), [q]); return html`<div class="vw-fn"><${Input} icon="search" value=${q} onInput=${set} placeholder="找函數" aria-label="找函數" /><div>${l.map((x) => html`<button type="button" key=${x.name} onMouseDown=${(e) => e.preventDefault()} onClick=${() => onPick(x.name.toLowerCase())}><code>${x.name.toLowerCase()}<i>(${x.args})</i></code><small>${x.desc}</small></button>`)}</div></div>`; }
function RelationBox({ f, put, source }) {
  const r = f.relation || {}, cols = store.all('collection').filter((c) => !c.archived), cur = r.collectionId || r.kind || 'any', opts = [{ v: 'any', label: '任何東西', icon: 'link-2' }, ...cols.map((c) => ({ v: c.id, label: titleOf(c), icon: iconOf(c), sub: '資料庫' })), ...[...kinds.values()].filter((k) => k.linkable !== false && !k.private && !['collection', 'record'].includes(k.kind)).map((k) => ({ v: k.kind, label: k.name, icon: k.icon }))], other = r.collectionId && store.get(r.collectionId), me = source?.collection;
  const pair = (on) => store.tx(on ? '兩邊都看得到' : '只有這邊看得到', () => { if (!on) { const back = r.back; put({ relation: { ...r, back: undefined } }); if (other && back) store.update(other.id, { fields: other.fields.filter((x) => x.id !== back) }); return; } const b = { ...newField('relation', titleOf(me)), relation: { collectionId: me.id, many: true, back: f.id } }; store.update(other.id, { fields: [...store.peek(other.id).fields, b] }); put({ relation: { ...r, back: b.id } }); const src = collectionSource(other.id); for (const o of source.items) for (const to of [].concat(o.props?.[f.id] ?? [])) { const t = src.item(to); if (t) src.set(to, b.id, [...new Set([...[].concat(t.props?.[b.id] ?? []), o.id])]); } });
  return html`<${Field} label="連到"><${Select} label="連到哪裡" value=${cur} options=${opts} onChange=${(v) => put({ relation: { many: r.many !== false, ...(store.peek(v) ? { collectionId: v } : { kind: v }) } }, '改關聯')} /></${Field}><div class="vw-fe-sw"><label><span>可以連好幾筆</span><${Toggle} on=${r.many !== false} label="可以連好幾筆" onChange=${(many) => put({ relation: { ...r, many } })} /></label>${other && me && html`<label><span>「${titleOf(other)}」那邊也看得到</span><${Toggle} on=${!!r.back} label="兩邊都看得到" onChange=${pair} /></label>`}</div>`;
}
function RollupBox({ f, put, source }) {
  const r = f.rollup || {}, rels = (source?.fields || []).filter(isLink), rel = rels.find((x) => x.id === r.relation), to = rel?.relation?.collectionId ? collectionSource(rel.relation.collectionId) : rel?.type === 'person' ? kindSource('person') : rel?.relation?.kind && rel.relation.kind !== 'any' ? kindSource(rel.relation.kind) : null, set = (p) => put({ rollup: { ...r, ...p } }, '改彙總'); if (!rels.length) return html`<p class="vw-none">要先有一個關聯欄位，才能把連到的資料加總。</p>`;
  return html`<${Field} label="看哪個關聯"><${Select} label="看哪個關聯" value=${r.relation} options=${rels.map((x) => ({ v: x.id, label: x.name, icon: fieldIcon(x) }))} onChange=${(relation) => set({ relation, field: TITLE })} /></${Field}>${rel && to && html`<${Field} label="拿哪一欄"><${Select} label="拿哪一欄" value=${r.field} options=${to.fields.filter((x) => x.type !== 'rollup').map((x) => ({ v: x.id, label: x.name, icon: fieldIcon(x) }))} onChange=${(field) => set({ field })} /></${Field}>`}${rel && html`<${Field} label="怎麼算"><${Select} label="怎麼算" value=${r.fn || 'count'} options=${ROLLUPS.map(([v, label]) => ({ v, label }))} onChange=${(fn) => set({ fn })} /></${Field}>`}`;
}
export { TypeList };
