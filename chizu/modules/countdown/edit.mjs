// 新增、修改一個倒數
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, toDate, WEEK } from '../../core/time.mjs';
import { LUNAR_MONTHS, LUNAR_DAYS, festivalName, toLunar } from '../../cal/lunar.mjs';
import { sheet, Field, Input, Options, Seg, Select, ColorDots, Btn, IconBtn, Img, Area, Toggle, TimeField, Chip, toast, pickObject, loadCSS } from '../../core/ui.mjs';
import { dateOfObject } from './link.mjs';
import { pickPhoto } from './photo.mjs';
import { nextDate } from './days.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const MODES = [{ v: 'until', label: '等那一天', icon: 'hourglass' }, { v: 'since', label: '從那天算起', icon: 'footprints' }, { v: 'yearly', label: '每年這一天', icon: 'cake' }];
const REMIND = [[0, '當天'], [1, '前一天'], [3, '前三天'], [7, '前一週'], [30, '前一個月']];
const FESTS = ['春節', '情人節', '母親節', '端午節', '父親節', '中秋節', '聖誕節', '跨年夜'];
const full = (d) => { const x = toDate(d); return x ? `${x.getFullYear()} 年 ${x.getMonth() + 1} 月 ${x.getDate()} 日，星期${WEEK[x.getDay()]}` : ''; };

export function openEdit(id, init) { return sheet(({ close }) => html`<${Form} id=${id} init=${init} close=${close} />`, { title: id ? '修改倒數' : '新的倒數', icon: 'hourglass' }).done; }

function LunarPick({ value, onChange }) {
  const v = value || { month: 1, day: 1 }, set = (x) => onChange({ leap: false, ...v, ...x });
  return html`<div class="cd-lunar"><${Select} label="農曆月" value=${v.month} options=${LUNAR_MONTHS.map((n, i) => ({ v: i + 1, label: n }))} onChange=${(month) => set({ month })} /><${Select} label="農曆日" value=${v.day} options=${LUNAR_DAYS.map((n, i) => ({ v: i + 1, label: n }))} onChange=${(day) => set({ day })} /><${Input} type="number" inputmode="numeric" placeholder="哪一年（可不填）" aria-label="開始的西元年" value=${v.year || ''} onInput=${(y) => set({ year: +y || undefined })} /></div>`;
}
// 每年這一天可以是國曆、農曆或節日
const calOf = (d) => (d.festival ? 'fest' : d.lunar ? 'lunar' : 'solar');

function Form({ id, init, close }) {
  const old = id && store.peek(id), [d, setD] = useState(() => ({ title: '', mode: 'until', date: '', lunar: null, festival: null, color: '#F2B5BC', cover: null, remind: [0, 1], time: '09:00', note: '', first: false, ...init, ...old }));
  const [err, setErr] = useState({}), [more, setMore] = useState(!!old?.note || !!old?.first), set = (x) => { setD((o) => ({ ...o, ...x })); setErr({}); }, cal = calOf(d);
  const setCal = (v) => set({ festival: v === 'fest' ? '春節' : null, lunar: v === 'lunar' ? { month: toLunar(d.date || today())?.month || 1, day: toLunar(d.date || today())?.day || 1, leap: false } : null });
  const save = () => {
    const bad = {}; if (!d.title.trim()) bad.title = '寫一下這是什麼日子'; if (cal === 'solar' && !d.date) bad.date = '選一個日期'; if (d.lunar?.year && (d.lunar.year < 1900 || d.lunar.year > 2100)) bad.date = '農曆只算得到 1900 到 2100 年'; if (Object.keys(bad).length) return setErr(bad);
    const keep = d.mode === 'yearly' ? {} : { lunar: null, festival: null }, data = { ...d, ...keep, title: d.title.trim(), date: d.date || today() };
    const o = id ? store.update(id, data, { label: '修改倒數' }) : store.create('countdown', data, { label: '加倒數' }); toast(id ? '改好了' : `「${o.title}」加好了`, { undo: true, tone: 'ok' }); close(o);
  };
  const photo = async (e) => { try { const b = await pickPhoto({ at: e.currentTarget }); if (b) set({ cover: b }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const from = async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['event', 'task', 'project', 'person'], title: '從日程、待辦或人物帶入' }); if (o) set(dateOfObject(o)); };
  const next = d.mode === 'yearly' && (cal !== 'solar' || d.date) ? nextDate({ ...d, date: d.date || today() }, today()) : cal === 'solar' ? d.date : null;
  return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <${Field} label="什麼日子" error=${err.title}><${Input} value=${d.title} onInput=${(title) => set({ title })} placeholder="例如：N3 考試、媽媽生日" auto=${!id} maxlength="60" end=${!id && html`<${IconBtn} n="calendar-search" size="s" label="從日程或人物帶入" onClick=${from} />`} /></${Field}>
    <${Options} label="怎麼算" value=${d.mode} options=${MODES} onChange=${(mode) => set({ mode })} />
    <${Field} label=${d.mode === 'yearly' ? '每年的哪一天' : '哪一天'} error=${err.date} hint=${next ? (d.mode === 'yearly' ? '下一次是 ' : '') + full(next) : ''} end=${d.mode === 'yearly' && html`<span class="sp" /><${Seg} size="s" label="曆法" value=${cal} onChange=${setCal} options=${[{ v: 'solar', label: '國曆' }, { v: 'lunar', label: '農曆' }, { v: 'fest', label: '節日' }]} />`}>
      ${cal === 'fest' && d.mode === 'yearly' ? html`<div class="cz-chips">${FESTS.map((f) => html`<${Chip} key=${f} on=${d.festival === f} onClick=${() => set({ festival: f, ...((!d.title || festivalName(d.title)) && { title: f }) })}>${f}</${Chip}>`)}</div>`
    : cal === 'lunar' && d.mode === 'yearly' ? html`<${LunarPick} value=${d.lunar} onChange=${(lunar) => set({ lunar })} />`
    : html`<${Input} type="date" aria-label="日期" value=${d.date} min="0100-01-01" max="9999-12-31" onInput=${(date) => set({ date })} />`}</${Field}>
    <${Field} label="底色或照片"><div class="cd-look"><${ColorDots} value=${d.color} custom=${false} onChange=${(color) => set({ color, cover: null })} />${d.cover ? html`<span class="cd-th"><${Img} id=${d.cover} alt="" /><${IconBtn} n="x" size="s" kind="glass" label="不用照片" onClick=${() => set({ cover: null })} /></span>` : html`<${Btn} size="s" icon="image" onClick=${photo}>放照片</${Btn}>`}</div></${Field}>
    ${d.mode !== 'since' && html`<${Field} label="提醒"><div class="cz-chips">${REMIND.map(([n, l]) => html`<${Chip} key=${n} on=${d.remind.includes(n)} onClick=${() => set({ remind: d.remind.includes(n) ? d.remind.filter((x) => x !== n) : [...d.remind, n].sort((a, b) => a - b) })}>${l}</${Chip}>`)}</div></${Field}>`}
    ${d.mode === 'since' && html`<${Field} row label="整數日提醒我" hint="滿 100 天、1,000 天、週年"><${Toggle} label="整數日提醒我" on=${d.remind.length > 0} onChange=${(on) => set({ remind: on ? [0] : [] })} /></${Field}>`}
    ${!more ? html`<${Btn} kind="plain" size="s" class="cd-more" icon="caret-down" onClick=${() => setMore(true)}>更多</${Btn}>` : html`
      <${Field} row label="幾點提醒"><${TimeField} size="s" value=${d.time} clear=${false} onChange=${(time) => set({ time })} /></${Field}>
      ${d.mode === 'since' && html`<${Field} row label="第一天也算一天"><${Toggle} label="第一天也算一天" on=${d.first} onChange=${(first) => set({ first })} /></${Field}>`}
      <${Field} label="備註"><${Area} value=${d.note} onInput=${(note) => set({ note })} placeholder="想記住的事" rows=${2} /></${Field}>`}
    <${Btn} kind="primary" size="l" block type="submit">${id ? '儲存' : '加進倒數'}</${Btn}>
  </form>`;
}

