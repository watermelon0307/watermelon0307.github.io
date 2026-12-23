// 各種選取器：日期、時間、時長、顏色、圖示、標籤、連結到其他物件、重複、提醒。
// 每個都有「欄位」版（<DateField value onChange/>）和「函式」版（await pickDate(錨點, 目前值)）。
import { html, useState, useMemo, useEffect, useRef } from '../lib.mjs';
import { cx } from './hooks.mjs';
import { Icon, IconBtn, Btn, Row, Empty } from './base.mjs';
import { Seg, Search, Select, Stepper, Input } from './form.mjs';
import { popover, menu, toast } from './overlay.mjs';
import { store } from '../store.mjs';
import { settings } from '../settings.mjs';
import { has, foldText } from '../find.mjs';
import { kinds, kindInfo, iconOf, titleOf } from '../registry.mjs';
import { today, addDays, addMonths, monthGrid, fmtDate, fmtRelDay, startOfWeek, WEEK, toDate, mins, minsToTime, fmtDuration, weekday } from '../time.mjs';

let lunar = null; const loadLunar = async () => (lunar ||= await import('../../cal/lunar.mjs').catch(() => ({})));

// ---------- 日期 ----------
// value 可以是一天，或好幾天的陣列
export function MonthCal({ value, onPick, marks, min, max, range }) {
  const first = settings.get('week.first', 1), picked = [].concat(value || []), [m, set] = useState((picked[0] || today()).slice(0, 8) + '01'), [lu, setLu] = useState(lunar), t = today(), showLunar = settings.get('cal.lunar', true);
  useEffect(() => { if (showLunar && !lu) loadLunar().then((x) => setLu(x)); }, [showLunar]);
  const days = useMemo(() => monthGrid(m, first), [m, first]), sub = (d) => { if (!showLunar || !lu?.toLunar) return ''; const f = lu.festivals?.(d)?.[0]; if (f) return f.slice(0, 3); const s = lu.solarTerm?.(d); if (s) return s; const l = lu.toLunar(d); return l ? (l.day === 1 ? l.monthName : l.dayName) : ''; };
  const key = (e, d) => { const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!n) return; e.preventDefault(); const x = addDays(d, n); if (x.slice(0, 7) !== m.slice(0, 7)) set(x.slice(0, 8) + '01'); requestAnimationFrame(() => e.target.closest('.cz-mc')?.querySelector(`[data-d="${x}"]`)?.focus()); };
  const dt = toDate(m);
  return html`<div class="cz-mc"><header><button type="button" class="cz-mc-t" onClick=${(e) => menu(e.currentTarget, Array.from({ length: 12 }, (_, i) => ({ label: `${i + 1} 月`, checked: i === dt.getMonth(), run: () => set(`${dt.getFullYear()}-${String(i + 1).padStart(2, '0')}-01`) })), { width: 120 })}><b>${dt.getFullYear()}</b> 年 <b>${dt.getMonth() + 1}</b> 月</button><span class="sp" /><${IconBtn} n="caret-left" label="上個月" size="s" onClick=${() => set(addMonths(m, -1))} /><${IconBtn} n="circle" label="回到今天" size="s" onClick=${() => set(t.slice(0, 8) + '01')} /><${IconBtn} n="caret-right" label="下個月" size="s" onClick=${() => set(addMonths(m, 1))} /></header>
  <div class="cz-mc-w">${Array.from({ length: 7 }, (_, i) => html`<span key=${i}>${WEEK[(i + first) % 7]}</span>`)}</div>
  <div class="cz-mc-g" role="grid">${days.map((d) => { const s = sub(d), off = d.slice(0, 7) !== m.slice(0, 7), dis = (min && d < min) || (max && d > max), inR = range && d >= range[0] && d <= range[1]; return html`<button type="button" key=${d} data-d=${d} disabled=${dis} class=${cx(off && 'is-off', d === t && 'is-today', picked.includes(d) && 'is-on', inR && 'is-in', weekday(d) > 5 && 'is-we')} aria-label=${fmtDate(d)} aria-pressed=${picked.includes(d)} onKeyDown=${(e) => key(e, d)} onClick=${() => onPick(d)}><b>${+d.slice(8)}</b>${showLunar && html`<small>${s}</small>`}${marks?.(d) ? html`<i style=${{ background: marks(d) === true ? undefined : marks(d) }} />` : null}</button>`; })}</div></div>`;
}
export function pickDate(anchor, value, { clear = true, quick = true, ...p } = {}) {
  return popover(anchor, ({ close }) => html`<div class="cz-pick">${quick && html`<div class="cz-pick-q">${[['今天', today()], ['明天', addDays(today(), 1)], ['這週末', addDays(startOfWeek(today()), 5)], ['下週一', addDays(startOfWeek(today()), 7)]].map(([l, d]) => html`<button type="button" key=${l} class=${d === value ? 'is-on' : ''} onClick=${() => close(d)}>${l}</button>`)}</div>`}<${MonthCal} value=${value} onPick=${close} ...${p} />${clear && value && html`<footer><${Btn} kind="plain" size="s" onClick=${() => close(null)}>清除日期</${Btn}></footer>`}</div>`, { width: 316 }).done;
}
// 近的說「後天 12/25」，遠的說「12月30日 週三」
const dayLabel = (v) => { const r = fmtRelDay(v), m = +v.slice(5, 7), d = +v.slice(8, 10); return /^\d/.test(r) ? `${r} 週${WEEK[toDate(v).getDay()]}` : `${r} ${m}/${d}`; };
export const DateField = ({ value, onChange, placeholder = '選日期', clear = true, icon = 'calendar-blank', label = '日期', size, ...p }) => html`<button type="button" class=${cx('cz-sel', size && 'sz-' + size, !value && 'is-empty')} aria-label=${label} onClick=${async (e) => { const v = await pickDate(e.currentTarget, value, { clear, ...p }); if (v !== undefined) onChange(v); }}><${Icon} n=${icon} /><span>${value ? dayLabel(value) : placeholder}</span></button>`;

// ---------- 時間 ----------
export function pickTime(anchor, value, { from = '00:00', step = settings.peek('cal.step', 15), clear = true } = {}) {
  return popover(anchor, ({ close }) => html`<${TimeList} value=${value} from=${from} step=${step} close=${close} clear=${clear} />`, { width: 220 }).done;
}
function TimeList({ value, step, close, clear }) {
  const r = useRef(), [t, set] = useState(value || ''), list = Array.from({ length: Math.floor(1440 / step) }, (_, i) => minsToTime(i * step));
  useEffect(() => { const el = r.current?.querySelector('.is-on') || r.current?.querySelector('[data-t="09:00"]'); if (el) r.current.scrollTop = el.offsetTop - 80; }, []);
  return html`<div class="cz-pick cz-tl"><${Input} type="time" value=${t} onInput=${set} onEnter=${() => t && close(t)} aria-label="輸入時間" end=${html`<${IconBtn} n="check" label="用這個時間" size="s" disabled=${!t} onClick=${() => close(t)} />`} /><div ref=${r}>${list.map((x) => html`<button type="button" key=${x} data-t=${x} class=${cx(x === value && 'is-on', x.endsWith(':00') && 'is-h')} onClick=${() => close(x)}>${x}</button>`)}</div>${clear && value && html`<footer><${Btn} kind="plain" size="s" onClick=${() => close(null)}>不設時間</${Btn}></footer>`}</div>`;
}
export const TimeField = ({ value, onChange, placeholder = '時間', label = '時間', size, clear = true }) => html`<button type="button" class=${cx('cz-sel', size && 'sz-' + size, !value && 'is-empty')} aria-label=${label} onClick=${async (e) => { const v = await pickTime(e.currentTarget, value, { clear }); if (v !== undefined) onChange(v); }}><${Icon} n="clock" /><span>${value || placeholder}</span></button>`;
export const DurationField = ({ value, onChange, options = [15, 30, 45, 60, 90, 120, 180, 240], label = '時長' }) => html`<${Select} label=${label} value=${value} placeholder="多久" options=${[...new Set([...options, ...(value ? [value] : [])])].sort((a, b) => a - b).map((v) => ({ v, label: fmtDuration(v) }))} onChange=${onChange} />`;

// ---------- 顏色與圖示 ----------
export const COLORS = [['cheese', '#FFD66B', '起司黃'], ['caramel', '#E9AF63', '焦糖橘'], ['strawberry', '#F2B5BC', '草莓粉'], ['taro', '#B8B0DF', '芋泥紫'], ['study', '#DFD5F3', '薰衣草'], ['sea', '#A9CBE0', '海鹽藍'], ['work', '#D8E8F3', '晴空'], ['matcha', '#B5CC95', '抹茶綠'], ['fun', '#DCE8CD', '嫩芽'], ['cream', '#F3E3B8', '奶油'], ['cocoa', '#8A6F5C', '可可'], ['slate', '#9AA0A6', '石墨']];
export function pickColor(anchor, value, { clear = true } = {}) {
  return popover(anchor, ({ close }) => html`<div class="cz-pick cz-cp"><div>${COLORS.map(([k, c, n]) => html`<button type="button" key=${k} title=${n} aria-label=${n} class=${value === c ? 'is-on' : ''} style=${{ background: c }} onClick=${() => close(c)} />`)}</div><footer><label class="cz-cp-c"><input type="color" value=${value || '#FFD66B'} onChange=${(e) => close(e.target.value.toUpperCase())} aria-label="自訂顏色" /><span>自訂</span></label>${clear && value && html`<${Btn} kind="plain" size="s" onClick=${() => close(null)}>不上色</${Btn}>`}</footer></div>`, { width: 236 }).done;
}
// 直接排開的顏色圓點（表單用）；colors 放 [值, 名稱]
export const DOTS = [['#FFD66B', '起司黃'], ['#F2B5BC', '草莓粉'], ['#B8B0DF', '芋泥紫'], ['#B5CC95', '抹茶綠'], ['#A9CBE0', '海鹽藍'], ['#D9B48F', '焦糖'], ['#CFCBC4', '石灰']];
export const ColorDots = ({ value, onChange, colors = DOTS, label = '顏色', custom = true }) => html`<div class="cz-cp" role="radiogroup" aria-label=${label}><div>${colors.map(([v, n]) => html`<button type="button" role="radio" key=${v} title=${n} aria-label=${n} aria-checked=${value === v} class=${value === v ? 'is-on' : ''} style=${{ background: v }} onClick=${() => onChange(v)} />`)}${custom && html`<button type="button" class=${value && !colors.some(([v]) => v === value) ? 'is-on' : 'is-more'} aria-label="其他顏色" title="其他顏色" style=${value && !colors.some(([v]) => v === value) ? { background: value } : undefined} onClick=${async (e) => { const v = await pickColor(e.currentTarget, value, { clear: false }); if (v) onChange(v); }}>${(!value || colors.some(([v]) => v === value)) && html`<${Icon} n="plus" />`}</button>`}</div></div>`;
export const ColorField = ({ value, onChange, label = '顏色', clear }) => html`<button type="button" class="cz-swatch" aria-label=${label} title=${label} style=${{ background: value || 'transparent' }} onClick=${async (e) => { const v = await pickColor(e.currentTarget, value, { clear }); if (v !== undefined) onChange(v); }}>${!value && html`<${Icon} n="palette" />`}</button>`;

const EMOJI = '🧀🍞🥐🥯🧈🥞🍰🍮🍪🍩🍓🍋🍑🍇🥝🍵☕🥛🍜🍚🐱🐈🐾🐶🐰🐻🐼🦊🐧🐤🐟🦋🌱🌿🍀🌸🌷🌻🌙⭐✨☁️🌈🔥💧❄️🎈🎀🎁🎨🎧🎵🎬🎮📷📚📖📝✏️📌📎📅⏰💡🔑🏠🏡🌍✈️🚲🚗🏖️⛰️💼💻📱💰🛒💊🏃🧘💤❤️🧡💛💚💙💜🤍😀😊😴🥰🤔😤😭🎉🏆🎯✅❗❓'.match(/\p{Extended_Pictographic}\uFE0F?/gu);
let names = null, said = {};                                                       // said：每個圖示的中文名稱與說法
export function pickIcon(anchor, value) {
  return popover(anchor, ({ close }) => html`<${IconPicker} value=${value} close=${close} />`, { width: 328 }).done;
}
function IconPicker({ value, close }) {
  const [q, set] = useState(''), [tab, setTab] = useState('icon'), [list, setList] = useState(names), scroller = useRef();
  useEffect(() => { if (!names) Promise.all(['names', 'words'].map((f) => fetch(new URL(`../../icons/${f}.json`, import.meta.url)).then((r) => r.json()))).then(([j, w]) => { said = w; names = Object.entries(j); setList(names); }).catch(() => setList([])); }, []);
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [q]);
  // 中文比名稱和說法，英文從每個字的開頭比（cat 不會找到 scatter）；整類的名稱要打兩個字以上才算
  const s = foldText(q.trim()), nameOf = (n) => said[n]?.split(' ')[0] || n, hit = (n) => foldText(said[n]).includes(s) || n.startsWith(s) || n.includes('-' + s), whole = (g) => s.length > 1 && foldText(g).includes(s);
  const shown = (list || []).map(([g, l]) => [g, !s || whole(g) ? l : l.filter(hit)]).filter(([, l]) => l.length), cell = (n) => html`<button type="button" key=${n} title=${nameOf(n)} aria-label=${nameOf(n)} aria-pressed=${n === value} class=${n === value ? 'is-on' : ''} onClick=${() => close(n)}><${Icon} n=${n} /></button>`;
  return html`<div class="cz-pick cz-ip"><${Seg} block size="s" value=${tab} onChange=${setTab} options=${[{ v: 'icon', label: '圖示' }, { v: 'emoji', label: '表情' }]} />${tab === 'icon' && html`<${Search} value=${q} onInput=${set} placeholder="找圖示：貓、書、天氣" />`}<div class="cz-ip-g" ref=${scroller}>${tab === 'icon' ? shown.map(([g, l]) => html`<h4 key=${g}>${g}</h4>${l.map(cell)}`) : EMOJI.map((e) => html`<button type="button" key=${e} aria-label=${e} class=${e === value ? 'is-on' : ''} onClick=${() => close(e)}>${e}</button>`)}</div>${tab === 'icon' && list && !shown.length && html`<p class="cz-dim">沒有找到，換個說法試試</p>`}<footer>${value && html`<${Btn} kind="plain" size="s" onClick=${() => close(null)}>用預設圖示</${Btn}>`}</footer></div>`;
}
export const IconField = ({ value, onChange, fallback = 'cube', color, size = 40 }) => html`<button type="button" class="cz-icon-f" style=${{ '--sz': size + 'px', '--tc': color }} aria-label="選圖示" title="選圖示" onClick=${async (e) => { const v = await pickIcon(e.currentTarget, value); if (v !== undefined) onChange(v); }}><${Icon} n=${value || fallback} /></button>`;

// ---------- 標籤 ----------
export const allTags = () => { const c = new Map(); for (const o of store.everything()) if (!store.veiled(o)) for (const t of o.tags || []) c.set(t, (c.get(t) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1]); };
export function TagField({ value = [], onChange, placeholder = '加標籤', suggest = [] }) {
  const [q, set] = useState(''), r = useRef(), add = (t) => { t = t.replace(/^#/, '').trim(); if (t && !value.includes(t)) onChange([...value, t]); set(''); r.current?.focus(); };
  const hits = q ? allTags().map((x) => x[0]).filter((t) => has(t, q) && !value.includes(t)).slice(0, 6) : [];
  return html`<div class="cz-tags" onClick=${() => r.current?.focus()}>${value.map((t) => html`<span key=${t} class="cz-chip"><span>#${t}</span><button type="button" class="cz-chip-x" aria-label=${'移除 ' + t} onClick=${() => onChange(value.filter((x) => x !== t))}><${Icon} n="x" /></button></span>`)}<input ref=${r} value=${q} placeholder=${value.length ? '' : placeholder} aria-label="加標籤" onInput=${(e) => set(e.target.value)} onKeyDown=${(e) => { if (e.isComposing) return; if ((e.key === 'Enter' || e.key === ',' || e.key === '、' || e.key === ' ') && q.trim()) { e.preventDefault(); add(q); } else if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1)); }} onBlur=${() => setTimeout(() => q.trim() && add(q), 160)} />${(hits.length > 0 || (suggest.length > 0 && !q)) && html`<div class="cz-tags-s">${(q ? hits : suggest.filter((t) => !value.includes(t))).map((t) => html`<button type="button" key=${t} class="cz-chip is-ghost" onMouseDown=${(e) => e.preventDefault()} onClick=${() => add(t)}>#${t}</button>`)}</div>`}</div>`;
}

// ---------- 連到其他物件 ----------
// pickObject(錨點, { kinds:['note','task'], not:[id], create:true }) → 物件或 undefined
export function pickObject(anchor, { kinds: only, not = [], title = '連到哪裡', create } = {}) { return popover(anchor, ({ close }) => html`<${ObjectPicker} only=${only} not=${not} close=${close} title=${title} create=${create} />`, { width: 340 }).done; }
function ObjectPicker({ only, not, close, title, create }) {
  const [q, set] = useState(''), ks = only || [...kinds.values()].filter((k) => k.linkable !== false).map((k) => k.kind);
  const list = useMemo(() => { const s = foldText(q.trim()), pos = (o) => foldText(titleOf(o)).indexOf(s); return ks.flatMap((k) => store.all(k)).filter((o) => !not.includes(o.id) && (!s || has(titleOf(o), s) || (s.length > 1 && has(kindInfo(o.kind).text(o), s)))).sort((a, b) => (s ? pos(a) - pos(b) : 0) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, 40); }, [q]);
  return html`<div class="cz-pick cz-op"><${Search} auto value=${q} onInput=${set} placeholder=${title} onEnter=${() => list[0] && close(list[0])} /><div class="cz-op-l">${list.map((o) => html`<${Row} key=${o.id} icon=${iconOf(o)} title=${titleOf(o)} meta=${kindInfo(o.kind).name} onClick=${() => close(o)} />`)}${!list.length && html`<${Empty} small title=${q ? '沒有找到' : '還沒有可以連的東西'} action=${create && q.trim() && html`<${Btn} size="s" icon="plus" onClick=${() => close(create(q.trim()))}>新增「${q.trim()}」</${Btn}>`} />`}</div></div>`;
}

// ---------- 重複 ----------
const REPEATS = [['', '不重複'], ['daily', '每天'], ['workday', '每個平日'], ['weekly', '每週'], ['biweekly', '隔週'], ['monthly', '每月'], ['yearly', '每年'], ['lunar', '每年農曆這一天'], ['custom', '自訂…']];
export function presetRule(p, date) { const wd = weekday(date || today()), d = +(date || today()).slice(8); return { '': null, daily: { freq: 'daily', interval: 1 }, workday: { freq: 'weekly', interval: 1, byWeekday: [1, 2, 3, 4, 5] }, weekly: { freq: 'weekly', interval: 1, byWeekday: [wd] }, biweekly: { freq: 'weekly', interval: 2, byWeekday: [wd] }, monthly: { freq: 'monthly', interval: 1, byMonthDay: [d] }, yearly: { freq: 'yearly', interval: 1 } }[p]; }
export const presetOf = (r) => (!r ? '' : r.until || r.count ? 'custom' : r.freq === 'lunar-yearly' ? 'lunar' : r.freq === 'daily' && r.interval === 1 ? 'daily' : r.freq === 'weekly' && r.byWeekday?.length === 5 && r.byWeekday.every((x) => x < 6) ? 'workday' : r.freq === 'weekly' && (r.byWeekday?.length || 1) === 1 && r.interval < 3 ? ['', 'weekly', 'biweekly'][r.interval || 1] : r.freq === 'monthly' && r.interval === 1 && !r.bySetPos?.length ? 'monthly' : r.freq === 'yearly' && r.interval === 1 ? 'yearly' : 'custom');
export function RepeatField({ value, date, onChange }) {
  const [desc, set] = useState(''), p = presetOf(value);
  useEffect(() => { if (value) import('../../cal/recur.mjs').then((m) => set(m.describe(value)), () => set('重複')); }, [JSON.stringify(value)]);
  const custom = (a) => popover(a, ({ close }) => html`<${RepeatForm} value=${value} date=${date || today()} close=${close} />`, { width: 320 }).done.then((v) => { if (v !== undefined) onChange(v); });
  return html`<button type="button" class=${cx('cz-sel', !value && 'is-empty')} aria-label="重複" onClick=${(e) => { const a = e.currentTarget; menu(a, REPEATS.map(([k, l]) => ({ label: l, checked: k === p, run: async () => { if (k === 'custom') { custom(a); return; } if (k === 'lunar') { const lu = (await loadLunar()).toLunar?.(date || today()); if (lu) onChange({ freq: 'lunar-yearly', interval: 1, lunar: { month: lu.month, day: lu.day, leap: lu.leap } }); return; } onChange(presetRule(k, date)); } }))); }}><${Icon} n="repeat" /><span>${value ? desc || '重複' : '不重複'}</span></button>`;
}
function RepeatForm({ value, date, close }) {
  const [r, set] = useState(value || presetRule('weekly', date)), up = (x) => set({ ...r, ...x }), end = r.until ? 'until' : r.count ? 'count' : '';
  const setPos = r.freq === 'monthly' && r.bySetPos?.length;
  return html`<div class="cz-pick cz-rf"><div class="cz-line">每 <${Stepper} value=${r.interval || 1} min=${1} max=${60} onChange=${(v) => up({ interval: v })} label="間隔" /> <${Select} value=${r.freq} options=${[{ v: 'daily', label: '天' }, { v: 'weekly', label: '週' }, { v: 'monthly', label: '個月' }, { v: 'yearly', label: '年' }]} onChange=${(f) => set({ freq: f, interval: r.interval || 1, ...(f === 'weekly' ? { byWeekday: [weekday(date)] } : f === 'monthly' ? { byMonthDay: [+date.slice(8)] } : null), until: r.until, count: r.count })} /></div>
  ${r.freq === 'weekly' && html`<div class="cz-wd">${[1, 2, 3, 4, 5, 6, 7].map((d) => html`<button type="button" key=${d} class=${r.byWeekday?.includes(d) ? 'is-on' : ''} aria-pressed=${!!r.byWeekday?.includes(d)} aria-label=${'星期' + WEEK[d % 7]} onClick=${() => { const s = new Set(r.byWeekday || []); if (s.has(d)) s.delete(d); else s.add(d); if (s.size) up({ byWeekday: [...s].sort() }); }}>${WEEK[d % 7]}</button>`)}</div>`}
  ${r.freq === 'monthly' && html`<${Select} label="哪一天" value=${setPos ? 'pos' : r.byMonthDay?.[0] === -1 ? 'last' : 'day'} options=${[{ v: 'day', label: `每月 ${+date.slice(8)} 日` }, { v: 'pos', label: `每月第 ${Math.ceil(+date.slice(8) / 7)} 個星期${WEEK[weekday(date) % 7]}` }, { v: 'last', label: '每月最後一天' }]} onChange=${(v) => set({ ...r, byMonthDay: v === 'day' ? [+date.slice(8)] : v === 'last' ? [-1] : undefined, byWeekday: v === 'pos' ? [weekday(date)] : undefined, bySetPos: v === 'pos' ? [Math.ceil(+date.slice(8) / 7)] : undefined })} />`}
  <div class="cz-line"><${Select} label="結束" value=${end} options=${[{ v: '', label: '一直重複' }, { v: 'until', label: '到某天為止' }, { v: 'count', label: '重複幾次後停' }]} onChange=${(v) => up({ until: v === 'until' ? addMonths(date, 3) : null, count: v === 'count' ? 10 : null })} />${end === 'until' && html`<${DateField} value=${r.until} clear=${false} onChange=${(v) => up({ until: v })} />`}${end === 'count' && html`<${Stepper} value=${r.count} min=${1} max=${999} unit="次" onChange=${(v) => up({ count: v })} label="次數" />`}</div>
  <footer><${Btn} size="s" onClick=${() => close()}>取消</${Btn}><${Btn} size="s" kind="primary" onClick=${() => close(r)}>套用</${Btn}></footer></div>`;
}

// ---------- 提醒 ----------
export const remindText = (m) => (m === 0 ? '開始時' : m % 1440 === 0 ? `提前 ${m / 1440} 天` : m % 60 === 0 ? `提前 ${m / 60} 小時` : `提前 ${m} 分鐘`);
export function ReminderField({ value = [], onChange, options = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080] }) {
  return html`<div class="cz-chips">${value.map((r, i) => html`<span key=${i} class="cz-chip"><${Icon} n="bell-simple" /><span>${remindText(r.offsetMinutes)}</span><button type="button" class="cz-chip-x" aria-label="移除提醒" onClick=${() => onChange(value.filter((_, k) => k !== i))}><${Icon} n="x" /></button></span>`)}<button type="button" class="cz-chip is-ghost" onClick=${(e) => menu(e.currentTarget, options.filter((o) => !value.some((r) => r.offsetMinutes === o)).map((o) => ({ label: remindText(o), run: () => { if (value.length >= 5) { toast('一個行程最多 5 個提醒，太多反而容易忽略'); return; } onChange([...value, { offsetMinutes: o, channel: 'notification' }].sort((a, b) => b.offsetMinutes - a.offsetMinutes)); } })))}><${Icon} n="plus" /><span>${value.length ? '再加一個' : '加提醒'}</span></button></div>`;
}
export { mins };
