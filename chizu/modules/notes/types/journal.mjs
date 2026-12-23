// 日記：今天幾號、心情、天氣。心情記在「心情盒」的同一份紀錄裡，不另外存一份。
import { html } from '../../../core/lib.mjs';
import { Icon, DateField, Btn, cx } from '../../../core/ui.mjs';
import { store } from '../../../core/store.mjs';
import { modules } from '../../../core/registry.mjs';
import { today } from '../../../core/time.mjs';
import { go } from '../../../core/router.mjs';
import { LEVELS, addMood } from '../../mood/data.mjs';
import { nameOf, dayOf } from '../data.mjs';
import { infoOf } from './kit.mjs';

const FACE = { 1: 'frown', 2: 'annoyed', 3: 'meh', 4: 'smile', 5: 'laugh' }, SKY = [['sun', '晴'], ['cloud-sun', '多雲'], ['cloud', '陰'], ['cloud-rain', '雨'], ['cloud-lightning', '雷雨'], ['wind', '風大'], ['snowflake', '冷']], WEEK = '日一二三四五六';
export default function Journal({ note, save }) {
  const [info, set] = infoOf(note, save, '改日記資料'), date = note.daily || info.date || today(), d = new Date(date + 'T00:00:00'), saved = info.moodId && store.get(info.moodId), mood = saved && !saved.deletedAt ? saved.value : info.mood, book = !!modules.get('journal')?.kinds?.length;
  const feel = (v) => store.tx('記心情', () => { if (saved && !saved.deletedAt) { store.update(saved.id, { value: v }); set({ mood: v }); } else if (date <= today()) set({ mood: v, moodId: addMood(v, { date }).id }); else set({ mood: v }); });
  const past = store.all('note').filter((n) => n.id !== note.id && !n.sealed && n.title !== undefined && dayOf(n).slice(5) === date.slice(5) && dayOf(n) < date).sort((a, b) => (dayOf(a) < dayOf(b) ? 1 : -1))[0];
  return html`<div class="ntty-day">${note.daily ? null : html`<div class="ntty-date"><b>${d.getMonth() + 1}/${d.getDate()}</b><span>${d.getFullYear()} 年　週${WEEK[d.getDay()]}</span><${DateField} size="s" value=${date} clear=${false} onChange=${(v) => v && set({ date: v })} /></div>`}
    <div class="ntty-feel" role="radiogroup" aria-label="今天的心情">${LEVELS.map((l) => html`<button type="button" key=${l.v} role="radio" aria-checked=${mood === l.v} aria-label=${l.name} title=${l.name} class=${cx(mood === l.v && 'is-on')} onClick=${() => feel(l.v)}><${Icon} n=${FACE[l.v]} /></button>`)}</div>
    <div class="ntty-feel" role="radiogroup" aria-label="天氣">${SKY.map(([n, label]) => html`<button type="button" key=${n} role="radio" aria-checked=${info.sky === n} aria-label=${label} title=${label} class=${cx(info.sky === n && 'is-on')} onClick=${() => set({ sky: info.sky === n ? null : n })}><${Icon} n=${n} /></button>`)}</div>
    ${(past || book) && html`<div class="ntty-acts">${past && html`<${Btn} size="s" kind="plain" icon="history" onClick=${() => go('#/notes/' + past.id)}>${+date.slice(0, 4) - +dayOf(past).slice(0, 4)} 年前的今天：${nameOf(past).slice(0, 16)}</${Btn}>`}${book && html`<${Btn} size="s" kind="plain" icon="notebook" onClick=${() => go('#/journal/' + date)}>手帳</${Btn}>`}</div>`}</div>`;
}
