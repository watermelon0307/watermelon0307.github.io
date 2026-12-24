// 房間的設定：名字、樣子、進門時要發生什麼。改了就存，不用按儲存。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { allThemes } from '../../core/theme.mjs';
import { Input, Area, Field, Select, Seg, Toggle, Slider, TimeField, Btn, cx, sheet, toast, confirm } from '../../core/ui.mjs';
import { WEEK } from '../../core/time.mjs';
import { TYPES, leave, here, inside, pageInfo } from './data.mjs';
import { Room } from './art.mjs';
import { SOUNDS, playing } from '../focus/sound.mjs';

const TINT = [['cheese', '起司黃'], ['caramel', '焦糖'], ['strawberry', '草莓'], ['matcha', '抹茶'], ['sea', '海鹽'], ['taro', '芋泥'], ['cocoa', '可可']];
export const Tints = ({ value, onChange }) => html`<div class="sp-tints" role="radiogroup" aria-label="牆的顏色">${TINT.map(([id, name]) => html`<button type="button" key=${id} role="radio" aria-checked=${value === id} aria-label=${name} title=${name} class=${value === id ? 'is-on' : ''} style=${{ '--c': `var(--${id})` }} onClick=${() => onChange(id)} />`)}</div>`;
export const ArtPick = ({ value, onPick }) => html`<div class="sp-arts" role="radiogroup" aria-label="房間的樣子">${TYPES.map((t) => html`<button type="button" key=${t.id} role="radio" aria-checked=${value === t.id} class=${cx(value === t.id && 'is-on')} onClick=${() => onPick(t)}><${Room} art=${t.id} color=${t.color} /><span>${t.name}</span></button>`)}</div>`;

export const editRoom = (id) => sheet(({ close }) => html`<${Edit} id=${id} close=${close} />`, { title: '這間房', side: true, size: 'm' });
function Edit({ id, close }) {
  const r = store.get(id); if (!r || r.deletedAt) return null; const set = (p, label = '改房間') => store.update(id, p, { label, merge: 'room' + id }), look = r.look || {}, w = r.when || {}, am = here()?.id === id;
  const setLook = (k, v) => { const n = { ...look, [k]: v }; if (v == null) delete n[k]; set({ look: Object.keys(n).length ? n : null }); };
  const opens = [{ v: 'last', label: '回到上次離開的畫面' }, { v: 'room', label: '這間房' }, ...(r.pages || []).map((h) => ({ v: h, label: pageInfo(h)?.name || h }))];
  return html`<div class="cz-form sp-edit">
    <${Field} label="名字"><${Input} value=${r.title} onInput=${(title) => set({ title })} aria-label="名字" /></${Field}><${Field} label="這間房做什麼"><${Input} value=${r.desc} onInput=${(desc) => set({ desc })} placeholder="可以不寫" aria-label="這間房做什麼" /></${Field}
    ><${Field} label="樣子"><${ArtPick} value=${r.art} onPick=${(t) => set({ art: t.id })} /><${Tints} value=${r.color} onChange=${(color) => set({ color })} /></${Field}>
    <h3>進門的時候</h3><${Field} label="先看到" row><${Select} label="先看到" value=${opens.some((o) => o.v === r.open) ? r.open : 'last'} options=${opens} onChange=${(open) => set({ open })} /></${Field}><${Field} label="日夜" row><${Seg} size="s" label="日夜" value=${look.mode || ''} options=${[{ v: '', label: '不變' }, { v: 'light', label: '白天' }, { v: 'dark', label: '夜晚' }]} onChange=${(v) => setLook('mode', v || null)} /></${Field}><${Field} label="主題" row><${Select} label="主題" value=${look.id || ''} options=${[{ v: '', label: '不變' }, ...allThemes().map((t) => ({ v: t.id, label: t.name }))]} onChange=${(v) => { const n = { ...look }; if (v) { n.id = v; n.night = null; } else { delete n.id; delete n.night; } set({ look: Object.keys(n).length ? n : null }); }} /></${Field}
    ><${Field} label="收著提醒" row hint="緊急的照樣會響"><${Toggle} on=${!!r.quiet} label="收著提醒" onChange=${(quiet) => { set({ quiet }); if (am) settings.set('remind.hush', quiet || undefined); }} /></${Field}><${Field} label="開始專注" row><${Select} label="開始專注" value=${r.focus || 0} options=${[0, 15, 25, 45, 50, 60, 90].map((v) => ({ v, label: v ? `${v} 分鐘` : '不用' }))} onChange=${(focus) => set({ focus })} /></${Field}><${Field} label="放聲音" row><${Toggle} on=${!!r.sound} label="放聲音" onChange=${(on) => set({ sound: on ? { rain: 0.4 } : null })} /></${Field}>
    ${r.sound && html`<div class="sp-snd">${SOUNDS.map((s) => html`<label key=${s.id}><span>${s.name}</span><${Slider} value=${Math.round((r.sound[s.id] || 0) * 100)} label=${s.name} onChange=${(v) => { set({ sound: { ...r.sound, [s.id]: v / 100 } }); if (am && playing.peek()) import('../focus/sound.mjs').then((m) => m.setSound(s.id, v / 100)); }} /></label>`)}</div>`}
    <h3>其他</h3><${Field} label="新增的東西放進這裡" row hint="人在這間房裡新增的待辦、筆記會自動歸進來"><${Toggle} on=${r.catch !== false} label="新增的東西放進這裡" onChange=${(v) => set({ catch: v })} /></${Field}
    ><${Field} label="時間到了提醒我進來" row><${TimeField} value=${w.time || ''} placeholder="不用" label="幾點提醒" onChange=${(time) => set({ when: time ? { days: [], ...w, time } : null })} /></${Field}>${w.time && html`<div class="cz-wd" role="group" aria-label="哪幾天">${[1, 2, 3, 4, 5, 6, 7].map((d) => { const l = w.days || [], on = !l.length || l.includes(d); return html`<button type="button" key=${d} aria-pressed=${on} class=${on ? 'is-on' : ''} onClick=${() => { const all = l.length ? l : [1, 2, 3, 4, 5, 6, 7], n = on ? all.filter((x) => x !== d) : [...all, d].sort(); if (n.length) set({ when: { ...w, days: n.length === 7 ? [] : n } }); }}>${WEEK[d % 7]}</button>`; })}</div>`}
    <${Field} label="在這裡，芝芝要記得"><${Area} value=${r.brief || ''} rows=${2} onInput=${(brief) => set({ brief })} placeholder="例如：講解文法時附上例句和讀音" aria-label="在這裡，芝芝要記得" /></${Field}>
    <${Btn} kind="danger" icon="trash" onClick=${async () => { const n = inside(id).length; if (!(await confirm({ title: `拆掉「${r.title}」？`, text: n ? `裡面的 ${n} 樣東西都會留著，只是不再歸在這間房。` : '房間會移到垃圾桶。', ok: '拆掉', danger: true }))) return; if (am) await leave({ quiet: true }); store.tx('拆掉房間', () => { store.updateMany(inside(id).map((o) => o.id), { spaceId: null }); store.remove([id]); }); close(); location.hash = '#/spaces'; toast(`「${r.title}」拆掉了`, { undo: true, icon: 'trash' }); }}>拆掉這間房</${Btn}></div>`;
}
