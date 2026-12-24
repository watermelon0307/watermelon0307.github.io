// 訂目標、改目標、拆成小段、收尾上一段。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { sheet, Btn, Icon, IconBtn, Input, Area, Seg, Select, Field, Check, Spinner, ColorField, isPhone, cx, menu, toast } from '../../core/ui.mjs';
import { aiReady } from '../../ai/agent.mjs';
import { METHODS, all, colorOf, createGoal, makeKr, readGoal, splitFor, addParts, leftBehind, moveGoal, setStatus, progressOf, pct, num } from './data.mjs';
import { periodOf, levelOf, shift, sayOf, nameOf, shortOf, spanOf } from './period.mjs';
import { pickPeriod, reach, tint } from './parts.mjs';

export const openNew = (first = {}) => sheet(({ close }) => html`<${Form} close=${close} first=${first} />`, { title: '新的目標', size: 'm', center: true }).done;
export const openEdit = (id) => sheet(({ close }) => html`<${Form} close=${close} id=${id} />`, { title: '改這個目標', size: 'm', center: true }).done;
export const PeriodField = ({ value, onChange, label = '什麼時候做到' }) => html`<button type="button" class="cz-sel" aria-label=${`${label}：${nameOf(value)}`} onClick=${(e) => pickPeriod(e.currentTarget, value, onChange)}><${Icon} n="calendar-blank" /><span>${sayOf(value)}${sayOf(value) !== nameOf(value) ? html` <small>${levelOf(value) === 'week' ? shortOf(value) : nameOf(value)}</small>` : ''}</span><${Icon} n="caret-down" /></button>`;
const HINT = { plain: '做完打勾就好，適合「學會」「搬完」這種。', smart: '有起點和終點，進度自己算（SMART）。', okr: '一個方向，配幾個看得到數字的成果（OKR）。' };

/** 成果的數字：從多少到多少，或接到習慣、專注自己算 */
export function KrEdit({ list, onChange, single, seed }) {
  const up = (i, p) => onChange(list.map((k, n) => (n === i ? { ...k, ...p } : k))), habits = store.all('habit', { archived: false }), src = (e, i) => menu(e.currentTarget, [{ label: '自己填', icon: 'pencil-simple', checked: !list[i].from, run: () => up(i, { from: undefined }) }, { label: '專注的時數', icon: 'timer', hint: '連著的待辦', checked: list[i].from === 'focus', run: () => up(i, { from: 'focus', unit: '小時', start: 0 }) }, ...habits.slice(0, 12).map((h) => ({ label: `「${titleOf(h)}」做到的天數`, icon: h.icon || 'island', checked: list[i].from === h.id, run: () => up(i, { from: h.id, unit: '天', start: 0, ...(!list[i].title && !single && { title: titleOf(h) }) }) }))], { title: '數字從哪裡來' });
  return html`<div class="pl-ke">${list.map((k, i) => html`<div key=${k.id}>${!single && html`<div class="pl-ke-t"><${Input} value=${k.title} onInput=${(title) => up(i, { title })} placeholder=${`成果 ${i + 1}，例如：訂戶到 500 人`} aria-label=${`成果 ${i + 1}`} /><${IconBtn} n="x" size="s" label="拿掉這個成果" onClick=${() => onChange(list.filter((_, n) => n !== i))} /></div>`}<div class="pl-ke-n">${!k.from && html`<span>從</span><${Input} value=${String(k.start ?? 0)} inputmode="decimal" aria-label="現在是多少" onInput=${(start) => up(i, { start })} />`}<span>到</span><${Input} value=${String(k.target ?? '')} inputmode="decimal" aria-label="要到多少" onInput=${(target) => up(i, { target })} /><${Input} value=${k.unit} aria-label="單位" placeholder="單位" onInput=${(unit) => up(i, { unit })} /><${IconBtn} n=${k.from === 'focus' ? 'timer' : k.from ? 'island' : 'link'} on=${!!k.from} label="數字從哪裡來" onClick=${(e) => src(e, i)} /></div>${k.from && html`<small>${k.from === 'focus' ? '從專注紀錄自己算' : `從習慣「${titleOf(store.peek(k.from)) || '已刪除'}」自己算`}</small>`}</div>`)}${!single && list.length < 6 && html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => onChange([...list, seed()])}>加一個成果</${Btn}>`}</div>`;
}
const blank = () => ({ ...makeKr({ target: 10 }), target: '' });
function Form({ id, first = {}, close }) {
  const g = id && store.peek(id), r = useRef(), mine = useRef(new Set()), [raw, set] = useState(() => (g ? { title: g.title, period: g.period, method: g.method || 'plain', krs: g.keyResults || [], why: g.why || '', parentId: g.parentId, color: g.color } : { title: '', period: periodOf('quarter'), method: 'plain', krs: [], why: '', parentId: null, color: null, ...first }));
  const up = (p) => { for (const k in p) mine.current.add(k); set((x) => ({ ...x, ...p })); }, read = !g && raw.title.trim() ? readGoal(raw.title) : null, v = { ...raw };
  if (read?.period && !mine.current.has('period')) v.period = read.period; if (read?.measure && !mine.current.has('method') && !mine.current.has('krs')) { v.method = 'smart'; v.krs = [{ ...blank(), id: 'read', ...read.measure }]; }
  const krs = v.method === 'plain' ? [] : v.method === 'smart' ? [v.krs[0] || { ...blank(), id: 'one' }] : v.krs.length ? v.krs : [{ ...blank(), id: 'one' }], ok = krs.every((k) => k.target !== '' && Number.isFinite(+k.target) && Number.isFinite(+k.start || 0) && +k.target !== (+k.start || 0)), ups = all().filter((x) => x.id !== id && x.period !== v.period && spanOf(x.period).from <= spanOf(v.period).from && spanOf(x.period).to >= spanOf(v.period).to && x.status !== 'done');
  useEffect(() => { if (g) return; const t = setTimeout(() => r.current?.focus(), isPhone.peek() ? 260 : 60); return () => clearTimeout(t); }, []);
  const save = () => { const title = (read?.title || v.title).trim(); if (!title) { r.current?.focus(); return; } if (!ok) return; const keyResults = krs.map((k) => { const o = g?.keyResults?.find((x) => x.id === k.id); return makeKr({ ...k, current: o ? (o.current === o.start && +k.start !== +o.start ? undefined : o.current) : undefined }); }), parentId = ups.some((x) => x.id === v.parentId) ? v.parentId : null, p = { title, period: v.period, level: levelOf(v.period), method: v.method, keyResults, why: v.why.trim(), parentId }; if (g) { store.update(id, { ...p, color: v.color || g.color || colorOf(g) }, { label: `改「${titleOf(g)}」` }); close(store.peek(id)); } else close(createGoal({ ...p, color: v.color })); };
  return html`<div class="pl-form"><div class="pl-form-t"><${Input} inputRef=${r} value=${v.title} onInput=${(title) => up({ title })} onEnter=${save} placeholder="例如：今年看 24 本書" aria-label="想做到什麼" />${!v.parentId && html`<${ColorField} value=${v.color || (g ? colorOf(g) : '#F2B5BC')} label="顏色" onChange=${(color) => up({ color })} />`}</div>
    <div class="pl-form-r"><span>什麼時候做到</span><${PeriodField} value=${v.period} onChange=${(period) => up({ period })} /></div>
    <${Field} label="怎麼算做到" hint=${HINT[v.method]}><${Seg} block value=${v.method} options=${METHODS} label="怎麼算做到" onChange=${(method) => up({ method, krs: v.krs })} />${krs.length > 0 && html`<${KrEdit} list=${krs} single=${v.method === 'smart'} seed=${blank} onChange=${(l) => up({ krs: l })} />`}</${Field}>
    ${ups.length > 0 && html`<div class="pl-form-r"><span>為了哪個大目標</span><${Select} value=${v.parentId || ''} label="為了哪個大目標" options=${[{ v: '', label: '沒有' }, ...ups.map((x) => ({ v: x.id, label: titleOf(x) }))]} onChange=${(x) => up({ parentId: x || null })} /></div>`}
    <${Field} label="為什麼想做到"><${Area} value=${v.why} onInput=${(why) => up({ why })} rows=${2} placeholder="寫一句給撐不下去時的自己看" aria-label="為什麼想做到" /></${Field}>
    <footer class="pl-foot"><${Btn} kind="primary" disabled=${!v.title.trim() || !ok} onClick=${save}>${g ? '改好了' : '訂下來'}</${Btn}></footer></div>`;
}

// ── 拆小 ──
export const openSplit = (id) => sheet(({ close }) => html`<${Split} id=${id} close=${close} />`, { title: '拆小一點', sub: titleOf(store.peek(id)), size: 'm', center: true }).done;
function Split({ id, close }) {
  const g = store.peek(id), [r, setR] = useState(null), [err, setErr] = useState(''), [l, setL] = useState([]), [off, setOff] = useState(() => new Set()), low = levelOf(g.period) === 'week';
  const ask = async () => { setErr(''); setR(null); setOff(new Set()); try { const x = await splitFor(g), blankParts = x.list.length ? x.list : (await import('./period.mjs')).partsOf(g.period).filter((p) => p.length !== 10 && spanOf(p).to >= today()).map((p) => ({ title: '', period: p, target: null })); setL(blankParts); setR(x); } catch (e) { setErr(e.message); setR({ by: 'rule', list: [] }); } };
  useEffect(() => { if (!low) ask(); }, []); const keep = l.filter((x, i) => !off.has(i) && x.title.trim());
  if (low) return html`<div class="pl-form"><p class="cz-dim">一週的目標已經夠小了，直接加待辦排到哪一天就好。</p></div>`;
  return html`<div class="pl-form">${!r ? html`<p class="pl-wait"><${Spinner} />正在想怎麼拆</p>` : html`${err && html`<p class="cz-note t-bad">${err}</p>`}<p class="cz-dim">${r.by === 'ai' ? '芝芝想的，改成你要的樣子再加。' : r.list.length ? '剩下的平均分到每一段，可以直接改。' : '每一段想先做到什麼？空著的不會加。'}</p><div class=${cx('pl-split', r.by === 'ai' && 't-ai')}>${l.map((x, i) => html`<div key=${i}><small>${shortOf(x.period)}</small><${Input} value=${x.title} aria-label=${`${shortOf(x.period)}的目標`} placeholder="想先做到什麼" onInput=${(title) => setL((o) => o.map((y, n) => (n === i ? { ...y, title, ...(y.target && !title.includes(num(y.target)) && { target: readGoal(title).measure?.target || null }) } : y)))} />${x.title.trim() && html`<${Check} on=${!off.has(i)} label=${`加上${shortOf(x.period)}`} onChange=${(v) => setOff((o) => { const n = new Set(o); if (v) n.delete(i); else n.add(i); return n; })} />`}</div>`)}</div>`}
    <footer class="pl-foot">${aiReady('write', 'plan') && r && html`<${Btn} kind="plain" icon="refresh-cw" onClick=${ask}>重想</${Btn}>`}<${Btn} kind="primary" disabled=${!keep.length} onClick=${() => { addParts(g, keep.map((x) => ({ ...x, title: x.title.trim() }))); toast(`加了 ${keep.length} 個小目標`, { undo: true }); close(true); }}>${keep.length ? `加這 ${keep.length} 個` : '加進計畫'}</${Btn}></footer></div>`;
}

// ── 收尾上一段 ──
export const openWrap = (period) => sheet(({ close }) => html`<${Wrap} period=${period} close=${close} />`, { title: `${sayOf(shift(period, -1))}還沒收尾的`, size: 's', center: true }).done;
function Wrap({ period, close }) {
  store.all('goal'); const l = leftBehind(period); useEffect(() => { if (!l.length) close(true); }, [l.length]);
  return html`<div class="pl-wrap">${l.map((g) => html`<div key=${g.id} style=${tint(g)}><p><i /><b>${titleOf(g)}</b><small>${pct(progressOf(g).v)}</small></p><span><${Btn} size="s" onClick=${() => moveGoal(g, period)}>搬到${sayOf(period)}</${Btn}><${Btn} size="s" kind="plain" onClick=${() => reach(g)}>達成了</${Btn}><${Btn} size="s" kind="plain" onClick=${() => setStatus(g, 'paused')}>先放著</${Btn}></span></div>`)}</div>`;
}
