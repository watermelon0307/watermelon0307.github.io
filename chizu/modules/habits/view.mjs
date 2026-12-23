// 習慣島。#/habits 島（或清單）　#/habits/new 新增　#/habits/<id> 一個習慣的紀錄
import { html, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Empty, toast } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import * as L from './logic.mjs';
import { Island, ArtView } from './island.mjs';
import { HabitList } from './list.mjs';
import { Detail } from './detail.mjs';
import { openForm, createHabit, dataOf, draftOf } from './form.mjs';

export const STARTERS = [
  { title: '喝水', how: 'count', target: 8, unit: '杯', art: 'well', color: '#A9CBE0' }, { title: '看書', how: 'time', target: 20, unit: '分鐘', art: 'book', color: '#FFD66B' }, { title: '運動', schedule: { type: 'weekly', times: 3 }, art: 'windmill', color: '#B5CC95' }, { title: '十一點前睡', art: 'lamp', color: '#B8B0DF' },
  { title: '背單字', art: 'boat', color: '#F2B5BC' }, { title: '寫三行日記', art: 'mail', color: '#A9CBE0' }, { title: '整理房間', schedule: { type: 'every', interval: 7 }, art: 'cabin', color: '#D9B48F' }, { title: '少喝手搖', how: 'avoid', target: 2, unit: '杯', schedule: { type: 'weekly' }, art: 'fire', color: '#F2B5BC' }
];
const add = (s) => { const h = createHabit(dataOf(draftOf(null, s))); toast(`「${s.title}」放到島上了`, { undo: true }); return h; };
const First = () => html`<div class="hab-first"><p>想從哪一個開始？點一下就放到島上，之後都可以改。</p><div class="hab-start">${STARTERS.map((s) => html`<button type="button" key=${s.title} onClick=${() => add(s)}><${ArtView} id=${s.art} h=${{ color: s.color }} lv=${3} size=${64} /><b>${s.title}</b><small>${L.describe(dataOf(draftOf(null, s)))}</small></button>`)}</div><${Btn} kind="primary" size="l" icon="plus" onClick=${() => openForm()}>自己寫一個</${Btn}></div>`;
export default function Habits({ path, pane }) {
  const mode = settings.get('habits.view', 'island'), all = L.live(), list = all.filter((h) => !h.paused), paused = all.filter((h) => h.paused), t = L.todayCount(today()), id = path[0];
  usePlace({ title: '習慣島', kinds: ['habit'], text: () => list.map((h) => `${h.title}：${L.scheduleText(h)}，${L.progressText(h)}`).join('\n') });
  useEffect(() => { if (id === 'new') { openForm(); pane.go('#/habits', { replace: true }); } }, [id]); if (id && id !== 'new') return html`<${Detail} key=${id} id=${id} />`;
  const more = [{ label: '提醒', icon: 'bell', checked: settings.get('habits.remind', true), run: () => { const on = !settings.peek('habits.remind', true); settings.set('habits.remind', on); toast(on ? '習慣的提醒打開了' : '習慣都不會提醒了'); } }];
  return html`<${Page} title="習慣島" class="hab" sub=${t.all ? `今天 ${t.done}／${t.all}` : ''} more=${all.length > 0 && more} actions=${all.length > 0 && html`<${Seg} size="s" label="看法" value=${mode} onChange=${(v) => settings.set('habits.view', v)} options=${[{ v: 'island', icon: 'tree-palm', title: '島' }, { v: 'list', icon: 'list-checks', title: '清單' }]} /><${IconBtn} n="plus" label="新的習慣" onClick=${() => openForm()} />`}>
    ${!all.length ? html`<${First} />` : mode === 'list' ? html`<${HabitList} list=${list} paused=${paused} edit=${openForm} />` : html`${list.length > 0 && html`<${Island} list=${list} edit=${openForm} />`}${!list.length && html`<${Empty} icon="pause" title="習慣都在休息" text="想繼續的時候，從清單打開就好。" action=${html`<${Btn} onClick=${() => settings.set('habits.view', 'list')}>看清單</${Btn}>`} />`}`}</${Page}>`;
}
