// 家的表單：家事、常見的家事一次勾好、家裡有誰、出門幾天、提醒。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { addDays, fmtShort, today } from '../../core/time.mjs';
import { Btn, Check, DateField, Field, Icon, IconBtn, Input, TimeField, Toggle, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { MultiChips, openForm } from './life/form.mjs';
import { Foot, attempt } from './life/kit.mjs';
import { addChore, chores, everyText, inkFor, people, tripNow } from './data.mjs';
import { COMMON, choreIcon, readChore } from './facts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const RATES = [[1, '每天'], [2, '2 天'], [3, '3 天'], [7, '每週'], [14, '2 週'], [30, '每個月'], [91, '每季'], [182, '半年']], WEEK = '一二三四五六日';
/** 一件家事。名稱裡寫「每兩週」會自己讀出來 */
export const openChore = ({ id, value } = {}) => { const c = id ? chores.peek(id) : null, names = people(); return openForm({
  title: c ? '修改家事' : '加家事', size: 's', ok: c ? '儲存' : '加進來', remove: c && (() => attempt(() => chores.drop(id, `刪除「${c.title}」`), '刪掉了')), value: { mode: c?.days?.length ? 'days' : 'every', every: 7, days: [], who: [], ...c, ...value }, fields: [
    { id: 'title', label: '做什麼', required: '寫一下要做什麼', auto: !c, placeholder: '每兩週洗廁所', change: (t) => { const r = readChore(t); return r.days ? { mode: 'days', days: r.days } : r.every ? { mode: 'every', every: r.every } : {}; } },
    { id: 'mode', label: '多久一次', type: 'seg', options: [{ v: 'every', label: '隔幾天' }, { v: 'days', label: '固定星期幾' }] },
    { id: 'every', type: 'node', when: (d) => d.mode !== 'days', render: ({ value, put }) => html`<div class="hm-rate"><div class="cz-chips">${RATES.map(([n, l]) => html`<button type="button" key=${n} class=${'cz-chip' + (value === n ? ' is-on' : '')} aria-pressed=${value === n} onClick=${() => put(n)}><span>${l}</span></button>`)}</div><${Input} inputmode="numeric" value=${value ?? ''} aria-label="幾天一次" onInput=${(v) => put(v === '' ? null : Math.max(1, Math.min(3650, parseInt(v, 10) || 1)))} end=${html`<span class="lf-unit">天一次</span>`} /></div>` },
    { id: 'days', type: 'multi', label: '星期幾', when: (d) => d.mode === 'days', options: [...WEEK].map((label, i) => ({ v: i + 1, label })) },
    { id: 'who', type: 'node', label: '誰做', hint: (d) => (d.who?.length > 1 ? `照這個順序輪：${d.who.join(' → ')}` : '選兩個以上就會輪流'), render: ({ value, put }) => html`<${PickWho} value=${value || []} onChange=${put} names=${names} />` },
    { id: 'at', label: '幾點', type: 'time', half: true, more: true, hint: '像垃圾車的時間，會提前 10 分鐘提醒' }, { id: 'last', label: '上次做是哪天', type: 'date', half: true, more: true }, { id: 'note', label: '備註', type: 'area', rows: 1, more: true, placeholder: '清潔劑在洗手台下面' }],
  save: ({ mode, days, every, title, ...d }) => { const r = readChore(title), name = r.title || title; if (mode === 'days' && !days?.length) throw Object.assign(new Error('選一個以上的星期'), { field: 'days' }); if (mode !== 'days' && !(every > 0)) throw new Error('幾天做一次？'); const v = { ...d, title: name, icon: choreIcon(name), every: mode === 'days' ? null : every, days: mode === 'days' ? days : null }; if (v.who?.length) remember(v.who); return c ? chores.save(id, { ...v, turn: Math.min(c.turn || 0, Math.max(0, (v.who?.length || 1) - 1)) }) : addChore(v); }
}).then((r) => { if (r?.id && !c) toast(`${r.title}，${everyText(r)}`, { undo: true }); return r; }); };
const remember = (names) => { const old = settings.peek('home.people', []), add = names.filter((n) => !old.includes(n)); if (add.length) settings.set('home.people', [...old, ...add]); };
function PickWho({ value, onChange, names }) {
  const [extra, setExtra] = useState([]), [t, set] = useState(''), all = [...new Set([...(names.length ? names : ['我']), ...extra, ...value])], add = () => { const n = t.trim(); if (!n) return; setExtra([...extra, n]); if (!value.includes(n)) onChange([...value, n]); set(''); };
  return html`<div class="hm-pick"><${MultiChips} value=${value} label="誰做" options=${all} onChange=${onChange} /><${Input} value=${t} placeholder="加一個人" aria-label="加一個人" onInput=${set} onEnter=${add} end=${html`<${Btn} size="s" disabled=${!t.trim()} onClick=${add}>加入</${Btn}>`} /></div>`;
}
/** 常見的家事：勾一勾，一次加好 */
export const openCommon = () => sheet(({ close }) => html`<${Common} close=${close} />`, { title: '常見的家事', sub: '勾家裡有在做的，多久一次之後都能改', size: 's' }).done;
function Common({ close }) {
  const have = new Set(chores.all().map((c) => c.title)), [on, set] = useState(() => new Set(have.size ? [] : ['倒垃圾', '洗衣服', '吸地', '洗廁所'])), list = COMMON.filter((c) => !have.has(c.title)), flip = (t) => { const n = new Set(on); if (n.has(t)) n.delete(t); else n.add(t); set(n); };
  const save = () => attempt(() => store.tx(`加了 ${on.size} 件家事`, () => list.filter((c) => on.has(c.title)).forEach((c, i) => addChore({ ...c, last: addDays(today(), -Math.floor((c.every * (i % 3)) / 3)) }))), `加了 ${on.size} 件家事`).then((r) => r && close());
  return html`<div class="lf-form"><ul class="lf-full hm-common">${list.map((c) => html`<li key=${c.title}><label><${Check} on=${on.has(c.title)} label=${c.title} onChange=${() => flip(c.title)} /><${Icon} n=${choreIcon(c.title)} /><span>${c.title}</span><small>${everyText(c)}</small></label></li>`)}</ul>${!list.length && html`<p class="lf-note">這些你都有了。其他的按「加家事」自己寫。</p>`}<${Foot} ok=${on.size ? `加 ${on.size} 件` : '加進來'} disabled=${!on.size} onOk=${save} /></div>`;
}
export const openPeople = () => sheet(({ close }) => html`<${People} close=${close} />`, { title: '家裡有誰', sub: '輪流做家事時用的名字', size: 's' }).done;
function People({ close }) {
  const start = people(), [list, set] = useState(start.map((name) => ({ was: name, name }))), save = () => attempt(() => store.tx('改了家裡的人', () => {
    const names = list.map((x) => x.name.trim()).filter(Boolean), swap = new Map(list.filter((x) => x.was && x.name.trim()).map((x) => [x.was, x.name.trim()])); settings.set('home.people', [...new Set(names)]);
    for (const c of chores.all()) if (c.who?.length) { const who = c.who.map((n) => swap.get(n)).filter(Boolean), log = (c.log || []).map((l) => ({ ...l, who: swap.get(l.who) || l.who })); chores.save(c.id, { who, log, turn: who.length ? (c.turn || 0) % who.length : 0 }); }
  }), '記好了').then((r) => r && close());
  return html`<div class="lf-form"><ul class="lf-full hm-people">${list.map((x, i) => html`<li key=${i}><i style=${{ background: inkFor(x.name || '？') }}></i><${Input} value=${x.name} placeholder="名字" aria-label="名字" onInput=${(name) => set(list.map((y, j) => (j === i ? { ...y, name } : y)))} /><${IconBtn} n="x" label=${`拿掉${x.name}`} onClick=${() => set(list.filter((_, j) => j !== i))} /></li>`)}</ul><div class="lf-full"><${Btn} icon="plus" onClick=${() => set([...list, { name: '' }])}>加一個人</${Btn}></div><${Foot} ok="儲存" onOk=${save} /></div>`;
}
/** 出門幾天：這段時間家事先停，附一張出門前的檢查單 */
const LEAVE = ['關瓦斯', '關窗、鎖門', '冷氣和延長線拔掉', '冰箱會壞的吃完', '垃圾倒掉', '植物澆飽、請人來看', '毛孩託人照顧'];
export const openAway = () => sheet(({ close }) => html`<${Away} close=${close} />`, { title: '出門幾天', sub: '這段時間家事不會催你，回來隔天重新開始', size: 's' }).done;
function Away({ close }) {
  const old = settings.peek('home.away', null), live = old && old.to >= today() ? old : null, [from, setFrom] = useState(live?.from || today()), [to, setTo] = useState(live?.to || addDays(today(), 3)), [on, setOn] = useState([]), trip = tripNow();
  return html`<div class="lf-form"><div class="lf-half"><${Field} label="哪天出門"><${DateField} value=${from} label="哪天出門" onChange=${(d) => { setFrom(d); if (to < d) setTo(d); }} /></${Field}></div><div class="lf-half"><${Field} label="哪天回來"><${DateField} value=${to} label="哪天回來" onChange=${setTo} /></${Field}></div>
    <div class="lf-full"><${Field} label="出門前看一眼"><ul class="hm-common">${LEAVE.map((t) => html`<li key=${t}><label><${Check} on=${on.includes(t)} label=${t} onChange=${(v) => setOn(v ? [...on, t] : on.filter((x) => x !== t))} /><span>${t}</span></label></li>`)}</ul></${Field}></div>
    <div class="lf-full"><${Field} label="「旅行」有行程的那幾天自動停" hint=${trip ? `現在正在${trip.title}` : null} row><${Toggle} on=${settings.get('home.awayWithTrip', true)} label="旅行時自動停" onChange=${(v) => settings.set('home.awayWithTrip', v)} /></${Field}></div>
    <${Foot} ok="就這幾天" disabled=${!from || !to || to < from} onOk=${() => { settings.set('home.away', { from, to }); toast(`${fmtShort(from)} 到 ${fmtShort(to)} 家事先停`); close(true); }} left=${live && html`<${Btn} size="l" onClick=${() => { settings.set('home.away', null); toast('家事照常'); close(true); }}>回來了</${Btn}>`} /></div>`;
}
export const openReminders = () => sheet(() => html`<${Prefs} />`, { title: '家裡的提醒', size: 's' });
function Prefs() {
  const [, tick] = useState(0), put = (k, v) => { settings.set(k, v); tick((n) => n + 1); }, on = settings.get('home.remind', true);
  return html`<div class="lf-form"><div class="lf-full"><${Field} label="有家事可以做的那天提醒" hint="一天說一次；有寫時間的，提前 10 分鐘另外說" row><${Toggle} on=${on} label="家事提醒" onChange=${(v) => put('home.remind', v)} /></${Field}></div>${on && html`<div class="lf-full"><${Field} label="什麼時候提醒"><${TimeField} value=${settings.get('home.remindAt', '19:10')} label="提醒時間" onChange=${(v) => v && put('home.remindAt', v)} /></${Field}></div>`}<div class="lf-full"><${Field} label="濾網、耗材該換的時候提醒" row><${Toggle} on=${settings.get('home.remindParts', true)} label="耗材提醒" onChange=${(v) => put('home.remindParts', v)} /></${Field}></div></div>`;
}
