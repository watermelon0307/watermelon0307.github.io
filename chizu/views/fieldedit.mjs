// 欄位設定：加欄位、改型別（先看會變成什麼）、選項的顏色與排序、公式、關聯與彙總。
import { html, useState, useRef, useMemo } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Input, Area, Field, Select, Toggle, Stepper, Seg, Note, sheet, menu, prompt, confirm, toast, useSort, moveIn, isPhone } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { titleOf, kindInfo } from '../core/registry.mjs';
import { FUNCTIONS } from '../calc/formula.mjs';
import { TONES, STATS, statsFor, TYPES, TYPE_GROUPS, typeInfo, TONE_NAMES, newField, newOption, CURRENCIES, isComputed, iconFor, toText, isErr, isEmpty } from './fields.mjs';
import { ROLLUPS, rollupsFor, computeField, formulaLoop, compileFormula } from './compute.mjs';
import { familyOf } from './filter.mjs';
import { Cell, toneProps, Value } from './cell.mjs';
import { shownFields } from './source.mjs';
import { canRange, canUnique, dupesOf, outside } from './rules.mjs';

const REL_KINDS = ['task', 'note', 'project', 'event', 'person', 'goal', 'place', 'media', 'habit'];
const ORDER_WORDS = { number: ['由小到大', '由大到小'], date: ['由早到晚', '由晚到早'], range: ['由早到晚', '由晚到早'], option: ['照選項的順序', '照選項倒過來'], options: ['照選項的順序', '照選項倒過來'], check: ['沒勾的在前', '勾選的在前'], text: ['由前到後', '由後到前'] };
export const sortWords = (source, f) => ORDER_WORDS[familyOf(f, source)] || ORDER_WORDS.text;
export const setSort = (view, field, dir) => { const cur = view.sort?.find((s) => s.field === field); return { sort: cur && (cur.dir || 'asc') === dir ? view.sort.filter((s) => s !== cur) : [{ field, dir }, ...(view.sort || []).filter((s) => s.field !== field)] }; };

/** 表頭選單。patch(要改的視圖設定, { open:'filter' }) 會順便打開條件面板。 */
export function headMenu({ source, field: f, view, patch, ro, anchor }) {
  const own = !ro && source.editable?.(f), [up, down] = sortWords(source, f), cur = view.sort?.find((s) => s.field === f.id), show = () => shownFields(source, view).map((x) => x.id), rename = async () => { const name = await prompt({ title: '欄位名稱', value: f.name, validate: (v) => (!v.trim() ? '要有名字' : '') }); if (name) { if (f.main) source.renameTitle(name); else source.updateField(f.id, { name }, { label: '欄位改名' }); } };
  return [
    (own || (f.main && !ro && source.renameTitle)) && { label: '改名', icon: 'pencil-simple', run: rename }, f.main && !ro && source.titleRule && { label: '欄位設定', icon: 'sliders-horizontal', run: () => editField(source, f.id) }, own && { label: '欄位設定與型別', icon: 'sliders-horizontal', run: () => editField(source, f.id, { view, patch }) }, '-',
    { label: up, icon: 'arrow-up', checked: !!cur && cur.dir !== 'desc' || undefined, run: () => patch(setSort(view, f.id, 'asc')) }, { label: down, icon: 'arrow-down', checked: cur?.dir === 'desc' || undefined, run: () => patch(setSort(view, f.id, 'desc')) },
    !f.main && !['longtext', 'json', 'file', 'image', 'autonumber'].includes(f.type) && { label: view.group === f.id ? '取消分組' : '用這一欄分組', icon: 'rows', run: () => patch({ group: view.group === f.id ? null : f.id }) }, { label: '用這一欄篩選', icon: 'funnel', run: () => patch({ filter: { op: view.filter?.op || 'and', rules: [...(view.filter?.rules || []), { field: f.id }] } }, { open: 'filter' }) },
    !ro && source.addField && '-', !ro && source.addField && { label: '在右邊加欄位', icon: 'plus', run: () => editField(source, null, { after: f.main ? null : f.id, view, patch, anchor }) }, own && { label: '複製欄位', icon: 'copy-simple', run: () => { const c = source.copyField(f.id); if (view.show) { const s = show(); s.splice(s.indexOf(f.id) + 1, 0, c.id); patch({ show: s }); } } },
    !f.main && { label: '在這個視圖隱藏', icon: 'eye-closed', run: () => { patch({ show: show().filter((x) => x !== f.id) }); toast(`「${f.name}」藏起來了，資料還在`); } }, !f.main && view.type === 'table' && { label: '底部統計', icon: 'sigma', sub: statsFor(f, familyOf(f, source)).map((k) => ({ label: STATS[k], checked: k === (view.opts?.stats?.[f.id] || 'none'), run: () => patch({ opts: { ...view.opts, stats: { ...view.opts?.stats, [f.id]: k } } }) })) }, own && '-', own && { label: '刪除欄位', icon: 'trash', danger: true, run: () => dropField(source, f, view, patch) }
  ];
}
export async function dropField(source, f, view, patch) {
  const n = source.items.filter((it) => !isEmpty(source.get(it, f.id))).length; if (n && !isComputed(f) && !(await confirm({ title: `刪除「${f.name}」？`, text: `有 ${n} 筆填了這一欄，會一起拿掉。可以按復原救回來。`, ok: '刪除', danger: true }))) return;
  source.dropField(f.id); if (view?.show?.includes(f.id)) patch?.({ show: view.show.filter((x) => x !== f.id), ...(view.group === f.id ? { group: null } : null) }); toast(`已刪除欄位「${f.name}」`, { undo: true });
}

/** 打開欄位設定；id 是 null 就是新增。回傳存好的欄位或 undefined。 */
export function editField(source, id, { after, view, patch } = {}) {
  const f = id ? source.fields.find((x) => x.id === id) : null;
  return sheet(({ close }) => html`<${FieldSheet} source=${source.again?.() || source} field=${f} close=${close} after=${after} view=${view} patch=${patch} />`, { title: f ? '欄位設定' : '加欄位', size: 'm', center: true }).done;
}
function FieldSheet({ source, field, close, after, view, patch }) {
  const [d, set] = useState(() => (field ? { ...field } : { type: null, name: '' })), [err, setErr] = useState(''), swap = field && d.type !== field.type, look = useMemo(() => (swap && !isComputed(d) ? source.previewType(field.id, d) : null), [swap, d.type, d.options, d.relation, source]);
  const pickType = (type) => { const same = field?.type === type ? field : newField(type, { name: d.name || '' }); set((o) => ({ ...same, id: field?.id || same.id, name: o.name, desc: o.desc })); };
  const save = () => {
    const name = d.name.trim() || (d.type && typeInfo(d.type).name); if (!d.type) return setErr('先選一種型別。'); if (d.type === 'relation' && !d.relation?.collectionId && !d.relation?.kind) return setErr('先選要關聯到哪裡。'); if (d.type === 'rollup' && !d.rollup?.relation) return setErr('先選要看哪一個關聯。');
    if (d.type === 'formula') { const c = compileFormula(d.formula || ''); if (d.formula?.trim() && c.error) return setErr(c.error); const loop = d.formula?.trim() && formulaLoop(source.fields, field?.id || 'new', d.formula); if (loop) return setErr(`公式會繞回自己：${loop.join(' → ')}`); }
    const now = source.again?.() || source; if (d.unique && field && !swap && dupesOf(now, d).length) return setErr('還有重複的，改好才能打開「不能重複」。'); if (canRange(d) && d.min != null && d.max != null && d.min > d.max) return setErr('範圍的最小比最大還大，改一下。');
    if (field?.main) { if (name !== field.name) source.renameTitle(name); if (!!d.unique !== !!field.unique) source.titleRule({ unique: !!d.unique }); close(d); return d; }
    const { id, ...rest } = { ...d, name }; let out;
    try { if (!field) { out = source.addField(rest, { after }); if (view?.show && patch) { const s = shownFields(source, view).map((x) => x.id), i = after ? s.indexOf(after) + 1 : after === null ? 0 : s.length; s.splice(i, 0, out.id); patch({ show: s }); } } else if (swap) { out = source.changeType(field.id, rest); toast(`「${name}」已經改成${typeInfo(d.type).name}`, { undo: true }); } else out = source.updateField(field.id, rest); } catch (e) { return setErr(e.message); }
    close(out); return out;
  };
  return html`<div class="vw-fe"><${FieldEditor} field=${d} onChange=${(n) => { set(n); setErr(''); }} onType=${pickType} source=${source} fresh=${!field} />${look && html`<${TypePreview} look=${look} source=${source} to=${d} />`}${swap && isComputed(d) && html`<${Note} tone="warn">換過去之後會由程式自動算，原本填的內容會拿掉。</${Note}>`}${err && html`<${Note} tone="bad">${err}</${Note}>`}<footer class="vw-foot"><${Btn} kind="primary" block onClick=${save}>${!field ? '加入欄位' : swap ? `改成${typeInfo(d.type).name}` : '儲存'}</${Btn}></footer></div>`;
}
/** 換型別之前先看會變成什麼 */
function TypePreview({ look, source, to }) {
  const rows = look.values.map((v, i) => [source.get(source.items[i], look.from.id), v]).filter(([a]) => !isEmpty(a)), seen = new Set(), picks = rows.filter(([a]) => { const k = toText(look.from, a, source); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5); if (!rows.length) return null;
  return html`<div class="vw-look"><div class="vw-look-h"><span>${look.from.name}（現在）</span><span>${typeInfo(to.type).name}（之後）</span></div>${picks.map(([a, b], i) => html`<div key=${i}><span><${Value} field=${look.from} value=${a} source=${source} /></span><${Icon} n="arrow-right" /><span>${isEmpty(b) && b !== false ? html`<em>空白</em>` : html`<${Value} field=${look.field} value=${b} source=${source} />`}</span></div>`)}${look.lost > 0 && html`<${Note} tone="warn">有 ${look.lost} 筆看不懂，換過去會變空白。</${Note}>`}${look.cut > 0 && html`<${Note} tone="warn">有 ${look.cut} 筆選了好幾個，只會留下第一個。</${Note}>`}</div>`;
}

/** 受控的欄位設定表單：field 是欄位定義，onChange(新的定義)。 */
const COMMON = ['text', 'longtext', 'number', 'select', 'status', 'multi', 'check', 'date', 'image', 'relation', 'currency', 'formula'];
export function FieldEditor({ field: f, onChange, onType, source, fresh }) {
  const [types, setTypes] = useState(fresh && !f.type), [more, setMore] = useState(!!(f.main || f.unique || f.required || f.desc || f.min != null || (canRange(f) && f.max != null))), [every, setEvery] = useState(!!f.type && !COMMON.includes(f.type)), put = (p) => onChange({ ...f, ...p }), type = (t) => { setTypes(false); if (onType) onType(t); else onChange(newField(t, { id: f.id, name: f.name, desc: f.desc })); }, tile = (t) => html`<button type="button" key=${t} class=${f.type === t ? 'is-on' : ''} onClick=${() => type(t)}><${Icon} n=${TYPES[t].icon} /><span>${TYPES[t].name}</span></button>`,
    grid = html`<div class="vw-types">${every ? TYPE_GROUPS.map(([g, list]) => html`<section key=${g}><h4>${g}</h4><div>${list.map(tile)}</div></section>`) : html`<section><div>${COMMON.map(tile)}</div></section><${Btn} kind="plain" size="s" icon="caret-down" class="vw-more" onClick=${() => setEvery(true)}>全部型別</${Btn}>`}</div>`;
  const S = SETTINGS[f.type], plainType = canUnique(f), bound = (k) => (v) => put({ [k]: String(v).trim() === '' || Number.isNaN(+v) ? undefined : +v }), odd = canRange(f) && source?.items ? outside(source, f).length : 0, canDef = !f.main && ['text', 'number', 'select', 'status', 'check', 'currency', 'percent', 'progress', 'rating', 'multi', 'tags'].includes(f.type);
  return html`<div class="cz-form"><${Field} label="名稱"><${Input} value=${f.name} onInput=${(name) => put({ name })} placeholder=${f.type ? typeInfo(f.type).name : '這一欄要記什麼'} maxlength="60" auto=${fresh && !isPhone.value} /></${Field}>
    ${!f.main && html`<${Field} label="型別">${types ? grid : html`<button type="button" class="cz-sel" onClick=${() => setTypes(true)}><${Icon} n=${iconFor(f)} /><span>${typeInfo(f.type).name}</span><${Icon} n="caret-down" class="cz-sel-c" /></button>`}</${Field}>`}
    ${!types && S && html`<${S} f=${f} put=${put} source=${source} />`}
    ${!types && f.type && (more ? html`${canDef && html`<${Field} label="新增時先填"><div class="vw-def"><${Cell} field=${{ ...f, unique: false }} value=${f.def ?? null} source=${{ ...source, editable: () => false }} onChange=${(def) => put({ def })} placeholder="不用" /></div></${Field}>`}${canRange(f) && html`<${Field} label="範圍" hint=${odd ? `現在有 ${odd} 筆不在範圍裡，先留著，改到時才會擋` : ''}><div class="vw-range"><${Input} inputmode="decimal" value=${f.min ?? ''} placeholder="最小" aria-label="最小" onChange=${bound('min')} /><span>到</span><${Input} inputmode="decimal" value=${f.max ?? ''} placeholder="最大" aria-label="最大" onChange=${bound('max')} /></div></${Field}>`}${!f.main && html`<${Field} label="說明"><${Input} value=${f.desc || ''} onInput=${(desc) => put({ desc })} placeholder="給自己看的提醒" /></${Field}>`}${plainType && html`<${Field} label="不能重複" row><${Toggle} on=${!!f.unique} label="不能重複" onChange=${(unique) => put({ unique })} /></${Field}>${f.unique && !fresh && html`<${Dupes} source=${source} field=${f} />`}`}${!isComputed(f) && !f.main && html`<${Field} label="一定要填" row><${Toggle} on=${!!f.required} label="一定要填" onChange=${(required) => put({ required })} /></${Field}>`}` : html`<${Btn} kind="plain" size="s" icon="caret-down" class="vw-more" onClick=${() => setMore(true)}>更多設定</${Btn}>`)}</div>`;
}

/** 打開「不能重複」時，現在就重複的先列出來：一筆一筆改，或一次處理掉 */
function Dupes({ source, field: f }) {
  const now = source.again?.() || source, all = dupesOf(now, f); if (!all.length) return null; const plain = { ...f, unique: false };
  const put = (list, label) => { try { now.setMany(list, { label }); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  const tidy = () => { put(all.flatMap((g) => g.items.slice(1).map((o, i) => ({ id: o.id, field: f.id, value: f.main ? `${o.title} ${i + 2}` : null }))), f.main ? '重複的名稱加上編號' : `清掉重複的「${f.name}」`); toast(f.main ? '重複的都加上編號了' : '每組只留第一筆的，其他清空了', { undo: true }); };
  return html`<div class="vw-dupe"><p>現在有 ${all.length} 組重複，改好才能儲存。</p>${all.slice(0, 12).map((g) => html`<section key=${g.text}>${g.items.map((o) => html`<div key=${o.id}>${!f.main && html`<span>${o.title || '沒有名稱'}</span>`}<${Cell} field=${plain} value=${now.get(o, f.id)} item=${o} source=${now} onChange=${(value) => put([{ id: o.id, field: f.id, value }], '改掉重複的')} /></div>`)}</section>`)}${all.length > 12 && html`<p>還有 ${all.length - 12} 組。</p>`}<${Btn} size="s" onClick=${tidy}>${f.main ? '重複的加上編號' : '每組只留第一筆的，其他清空'}</${Btn}></div>`;
}

// ---------- 各型別自己的設定 ----------
const NumberSet = ({ f, put }) => html`<${Field} label="顯示"><div class="vw-row"><${Seg} value=${f.format || 'plain'} onChange=${(format) => put({ format })} options=${[{ v: 'plain', label: '1200' }, { v: 'comma', label: '1,200' }]} /><${Select} label="小數" value=${f.decimals ?? -1} options=${[{ v: -1, label: '小數照原樣' }, { v: 0, label: '不要小數' }, { v: 1, label: '1 位小數' }, { v: 2, label: '2 位小數' }]} onChange=${(v) => put({ decimals: v < 0 ? undefined : v })} /></div></${Field}><${Field} label="單位"><${Input} value=${f.unit || ''} onInput=${(unit) => put({ unit })} placeholder="例如 本、公斤" maxlength="12" /></${Field}>`;
const SETTINGS = {
  number: NumberSet, select: OptionSet, multi: OptionSet, status: OptionSet, formula: FormulaSet, rollup: RollupSet, relation: RelationSet,
  currency: ({ f, put }) => html`<${Field} label="幣別"><${Select} label="幣別" value=${f.currency || 'TWD'} options=${CURRENCIES} onChange=${(currency) => put({ currency })} /></${Field}>`,
  rating: ({ f, put }) => html`<${Field} label="最多幾顆星" row><${Stepper} value=${f.max || 5} min=${3} max=${10} onChange=${(max) => put({ max })} label="最多幾顆星" /></${Field}>`,
  date: ({ f, put }) => html`<${DateSet} f=${f} put=${put} /><${Field} label="過期時變紅" row><${Toggle} on=${!!f.due} label="過期時變紅" onChange=${(due) => put({ due })} /></${Field}>`, daterange: DateSet,
  person: ({ f, put }) => html`<${Field} label="可以選好幾個人" row><${Toggle} on=${f.many !== false} label="可以選好幾個人" onChange=${(many) => put({ many })} /></${Field}>`,
  autonumber: ({ f, put }) => html`<${Field} label="前面加字"><${Input} value=${f.prefix || ''} onInput=${(prefix) => put({ prefix })} placeholder="例如 BUG-" maxlength="12" /></${Field}><${Field} label="補到幾位數" row><${Stepper} value=${f.digits || 0} min=${0} max=${8} onChange=${(digits) => put({ digits })} label="補到幾位數" /></${Field}>`
};
function DateSet({ f, put }) { return html`<${Field} label="顯示"><${Seg} block value=${f.format || 'rel'} onChange=${(format) => put({ format })} options=${[{ v: 'rel', label: '今天、3 月 15 日' }, { v: 'abs', label: '2027/03/15' }]} /></${Field}><${Field} label="可以填時刻" row><${Toggle} on=${!!f.time} label="可以填時刻" onChange=${(time) => put({ time })} /></${Field}>`; }

function OptionSet({ f, put }) {
  const list = f.options || [], ref = useRef(), [t, set] = useState(''), save = (options) => put({ options }), one = (id, p) => save(list.map((o) => (o.id === id ? { ...o, ...p } : o))), add = () => { const names = t.split(/[、,，\n]/).map((x) => x.trim()).filter((x) => x && !list.some((o) => o.name === x)); if (!names.length) return; save(names.reduce((l, n) => [...l, newOption(n, l)], list)); set(''); };
  useSort(ref, { handle: '.vw-grip', onSort: ({ id, index }) => save(moveIn(list, id, index)) });
  const more = (e, o, i) => menu(e.currentTarget, [...TONES.map((c) => ({ label: TONE_NAMES[c], color: `var(--${c === 'gray' ? 'ink-3' : c === 'red' ? 'bad' : c})`, checked: o.color === c, run: () => one(o.id, { color: c }) })), '-', i > 0 && { label: '往上移', icon: 'arrow-up', run: () => save(moveIn(list, o.id, i - 1)) }, i < list.length - 1 && { label: '往下移', icon: 'arrow-down', run: () => save(moveIn(list, o.id, i + 1)) }], { width: 180 });
  return html`<${Field} label="選項"><div class="vw-ops"><div data-list="ops" ref=${ref}>${list.map((o, i) => { const p = toneProps(o.color || 'gray'); return html`<div class="vw-op" key=${o.id} data-id=${o.id}><span class="vw-grip" aria-hidden="true"><${Icon} n="grip-vertical" /></span><button type="button" class=${cx('vw-op-c', p.class)} style=${p.style} aria-label=${`「${o.name}」的顏色與順序`} onClick=${(e) => more(e, o, i)}><i /></button><input value=${o.name} aria-label="選項名稱" onInput=${(e) => one(o.id, { name: e.target.value })} />${f.type === 'status' && html`<button type="button" class=${cx('vw-op-d', o.done && 'is-on')} aria-pressed=${!!o.done} title="選到這個就算完成" onClick=${() => one(o.id, { done: !o.done })}><${Icon} n="check-circle" />${o.done ? '算完成' : ''}</button>`}<${IconBtn} n="x" size="s" label=${`拿掉「${o.name}」`} onClick=${() => save(list.filter((x) => x.id !== o.id))} /></div>`; })}</div><${Input} value=${t} onInput=${set} onEnter=${add} onBlur=${add} placeholder="新增選項，用頓號可以一次加好幾個" icon="plus" aria-label="新增選項" /></div></${Field}>`;
}
export const relationTargets = (selfId) => [...store.all('collection').filter((c) => !c.system).map((c) => ({ v: c.id, label: titleOf(c) + (c.id === selfId ? '（自己）' : ''), icon: c.icon || 'database' })), ...REL_KINDS.map((k) => ({ v: 'kind:' + k, label: kindInfo(k).name, icon: kindInfo(k).icon }))];
function RelationSet({ f, put, source }) {
  const r = f.relation || {}, v = r.collectionId || (r.kind && 'kind:' + r.kind) || null, set = (p) => put({ relation: { ...r, ...p } }), db = !!r.collectionId, self = r.collectionId === source?.id;
  return html`<${Field} label="關聯到"><${Select} label="關聯到" value=${v} placeholder="選資料庫或種類" options=${relationTargets(source?.id)} onChange=${(x) => put({ relation: x.startsWith('kind:') ? { kind: x.slice(5), many: r.many !== false } : { collectionId: x, many: r.many !== false, two: true } })} /></${Field}><${Field} label="可以選好幾筆" row><${Toggle} on=${r.many !== false} label="可以選好幾筆" onChange=${(many) => set({ many })} /></${Field}>
    ${db && (r.back ? html`<p class="vw-hint">兩邊會一起更新。</p>` : html`<${Field} label=${self ? '互相的關係' : '對面也看得到'} hint=${self ? '選了 B，B 那邊也會出現 A' : `「${titleOf(store.peek(r.collectionId) || {})}」會多一欄，兩邊一起更新`} row><${Toggle} on=${!!r.two} label="對面也看得到" onChange=${(two) => set({ two })} /></${Field}>${r.two && !self && html`<${Field} label="對面那一欄叫"><${Input} value=${r.backName || ''} onInput=${(backName) => set({ backName })} placeholder=${source?.name || ''} /></${Field}>`}`)}`;
}
function RollupSet({ f, put, source }) {
  const r = f.rollup || {}, rels = source.fields.filter((x) => x.type === 'relation'), rel = rels.find((x) => x.id === r.relation), target = rel && source.related(rel), tf = target?.fields.find((x) => x.id === r.field), set = (p) => put({ rollup: { ...r, ...p } }), first = rel && source.items.find((it) => source.get(it, rel.id).length), v = first && computeField(source, first, f);
  if (!rels.length) return html`<${Note}>彙總是把關聯到的那幾筆算在一起。先加一個關聯欄位再來。</${Note}>`;
  return html`<${Field} label="看哪一個關聯"><${Select} label="看哪一個關聯" value=${r.relation} options=${rels.map((x) => ({ v: x.id, label: x.name, icon: 'link-2' }))} onChange=${(relation) => put({ rollup: { relation, fn: 'count' } })} /></${Field}>${target && html`<${Field} label="看哪一欄"><${Select} label="看哪一欄" value=${r.field || 'title'} options=${target.fields.map((x) => ({ v: x.id, label: x.name, icon: iconFor(x) }))} onChange=${(field) => { const ok = rollupsFor(target.fields.find((x) => x.id === field)); set({ field, fn: ok.includes(r.fn) ? r.fn : ok[2] || 'count' }); }} /></${Field}><${Field} label="怎麼算"><${Select} label="怎麼算" value=${r.fn || 'count'} options=${rollupsFor(tf || target.fields[0]).map((k) => ({ v: k, label: ROLLUPS[k] }))} onChange=${(fn) => set({ fn })} /></${Field}>`}${first && html`<p class="vw-hint">例如「${titleOf(first)}」：${isErr(v) ? v.message : toText(f, v, source) || '空白'}</p>`}`;
}
function FormulaSet({ f, put, source }) {
  const area = useRef(), src = f.formula || '', c = compileFormula(src || '0'), loop = src.trim() && !c.error && formulaLoop(source.fields, f.id, src), first = source.items[0], v = src.trim() && !c.error && !loop && first ? computeField(source, first, f) : null, add = (s, back = 0) => { const el = area.current, a = el?.selectionStart ?? src.length, b = el?.selectionEnd ?? a; put({ formula: src.slice(0, a) + s + src.slice(b) }); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + s.length - back, a + s.length - back); }); };
  const groups = useMemo(() => { const m = new Map(); for (const x of FUNCTIONS) m.set(x.group, [...(m.get(x.group) || []), x]); return [...m]; }, []), fns = (e) => menu(e.currentTarget, groups.map(([g, list]) => ({ label: g, sub: list.map((x) => ({ label: x.name, hint: x.desc, run: () => add(x.name + '()', 1) })) })), { title: '函式', width: 260 });
  return html`<${Field} label="公式" error=${src.trim() ? c.error || (loop ? `會繞回自己：${loop.join(' → ')}` : isErr(v) ? v.message : '') : ''}><${Area} areaRef=${area} class="is-code" value=${src} onInput=${(formula) => put({ formula })} rows=${2} spellcheck=${false} placeholder="{單價} * {數量}" aria-label="公式" /></${Field}>
    <div class="vw-chips">${source.fields.filter((x) => x.id !== f.id).map((x) => html`<button type="button" key=${x.id} class="cz-chip" onClick=${() => add(`{${x.name}}`)}><${Icon} n=${iconFor(x)} /><span>${x.name}</span></button>`)}<button type="button" class="cz-chip is-ghost" onClick=${fns}><${Icon} n="square-function" /><span>函式</span></button></div>
    ${first && v !== null && !isErr(v) && html`<p class="vw-hint">「${titleOf(first)}」會是 <b>${toText(f, v, source) || '空白'}</b></p>`}
    <${Field} label="結果當成"><${Select} label="結果當成" value=${f.as || 'auto'} options=${[{ v: 'auto', label: '照算出來的樣子' }, { v: 'currency', label: '金額' }, { v: 'percent', label: '百分比' }, { v: 'duration', label: '時長' }]} onChange=${(as) => put({ as: as === 'auto' ? undefined : as, currency: as === 'currency' ? f.currency || 'TWD' : undefined })} /></${Field}>`;
}
