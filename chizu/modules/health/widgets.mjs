// 首頁的健康小工具。寫的是健康管理裡的同一筆，不另外存。
import { html } from '../../core/lib.mjs';
import { today, hm, fmtDuration } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, IconBtn, Check, cx } from '../../core/ui.mjs';
import { Box, Go } from '../today/widgets.mjs';
import * as H from './data.mjs';
import { Glass, GlassDef, MoodRow, MoodNote, Night, Dose, Cycle } from './parts.mjs';
import { openLog, openMed } from './forms.mjs';

const Line = ({ id, name, say, off, children }) => { const x = H.ITEM[id]; return html`<div class=${cx('he-line-w', 't-' + x.tint, off && 'is-off')}><${Icon} n=${x.icon} /><${Go} to="#/health"><b>${name || x.name}</b><small>${say}</small></${Go}>${children}</div>`; };
export function day({ size }) {
  const T = today(), on = H.tracked(), ml = H.waterOn(T), z = H.one('sleep', T), wait = H.waitingDoses(T), next = wait[0], c = on.includes('cycle') && H.cycleNow(T), v = H.nextVisit(), max = { s: 3, m: 4, l: 7 }[size], rows = [];
  if (on.includes('water')) rows.push(html`<${Line} key="w" id="water" say=${ml ? `${ml.toLocaleString('en-US')}／${H.goalOf('water').toLocaleString('en-US')} ml` : '今天還沒喝'} off=${!ml}><${Btn} size="s" onClick=${() => H.drink(H.cup())}>記一杯</${Btn}></${Line}>`);
  if (on.includes('sleep')) rows.push(html`<${Line} key="z" id="sleep" say=${z ? fmtDuration(z.value) : '待記錄'} off=${!z}>${!z && html`<${Btn} size="s" onClick=${() => openLog({ type: 'sleep' })}>記錄</${Btn}>`}</${Line}>`);
  if (on.includes('med') && H.meds().length) rows.push(html`<${Line} key="m" id="med" say=${next ? `${next.time} ${next.med.title}　待確認` : '今天都確認了'} off=${!next}>${next && html`<${Check} label=${`吃了「${next.med.title}」`} on=${false} onChange=${() => H.take(next.med.id, T, next.time, hm())} />`}</${Line}>`);
  if (c) rows.push(html`<${Line} key="c" id="cycle" say=${`第 ${c.day} 天`} />`);
  for (const id of H.BODY) if (on.includes(id) && (size === 'l' || H.on(id, T).length)) { const o = H.on(id, T).at(-1) || H.lastOf(id); if (o || size === 'l') rows.push(html`<${Line} key=${id} id=${id} say=${o ? `${H.show(id, o)} ${H.unitOf(id)}` : '還沒記過'} off=${!o}><${IconBtn} n="plus" size="s" label=${`記${H.ITEM[id].name}`} onClick=${() => openLog({ type: id })} /></${Line}>`); }
  if (v && size !== 's') rows.push(html`<div class="he-line-w t-sea" key="v"><${Icon} n="stethoscope" /><${Go} to="#/health/visits"><b>${v.title || '看診'}</b><small>${+v.date.slice(5, 7)}月${+v.date.slice(8)}日 ${v.time || ''}</small></${Go}></div>`);
  return html`<${Box} title="健康紀錄" to="#/health" action=${html`<${IconBtn} n="plus" size="s" label="記一筆健康紀錄" onClick=${() => openLog()} />`}>${rows.length ? html`<div>${rows.slice(0, max)}</div>` : html`<p class="td-quiet">還沒有要追蹤的項目。</p>`}</${Box}>`;
}
export function mood({ half }) { const o = H.lastMood(today()); return html`<${Box} title="今日心情" to="#/health"><div class=${cx('he-w-mood', half && 'is-half')}><${MoodRow} size=${26} />${half ? html`<p>${H.moodOf(o?.value)?.say || '現在是什麼天氣？'}</p>` : o && html`<${MoodNote} o=${o} />`}</div></${Box}>`; }
export function water({ size }) {
  const T = today(), ml = H.waterOn(T), one = H.cup(), n = Math.min(size === 's' ? 6 : 12, Math.max(H.cupsWanted(), Math.ceil(ml / one)));
  return html`<${Box} title="飲水" to="#/health" note=${ml ? `${ml.toLocaleString('en-US')} ml` : ''} action=${html`<${IconBtn} n="plus" size="s" label="喝了一杯" onClick=${() => H.drink(one)} />`}><${GlassDef} /><div class="he-cups" style=${{ '--n': n }}>${Array.from({ length: n }, (_, i) => { const p = ml / one - i; return html`<button type="button" key=${i} aria-label=${`喝到第 ${i + 1} 杯`} aria-pressed=${p >= 1} onClick=${() => H.setWater(p >= 1 && p < 2 ? i * one : (i + 1) * one)}><${Glass} p=${p} /></button>`; })}</div></${Box}>`;
}
export function sleep() {
  const T = today(), o = H.one('sleep', T), u = H.usualSleep(), pane = usePane(), g = o?.start ? o : u;
  return html`<${Box} title="睡眠" to="#/health" note=${o ? fmtDuration(o.value) : '昨晚還沒記'}><div class="t-taro">${(!o || o.start) && html`<${Night} start=${g.start} end=${g.end} ghost=${!o} onDone=${(v) => H.setSleep(T, v)} />`}</div><div class="he-w-go">${!o && html`<${Btn} size="s" onClick=${() => H.setSleep(T, u)}>記下來</${Btn}>`}${o && !o.start && html`<p class="td-quiet">只記了時間長度。</p><${Btn} size="s" onClick=${() => pane.go('#/health')}>看紀錄</${Btn}>`}</div></${Box}>`;
}
export function med({ size }) {
  const T = today(), l = H.dosesOn(T), n = l.filter((x) => !x.done).length, any = H.meds().length > 0, max = size === 's' ? 3 : 6;
  return html`<${Box} title="用藥" to="#/health" note=${n ? `${n} 次待確認` : l.length ? '都確認了' : ''} action=${html`<${IconBtn} n="plus" size="s" label="加用藥" onClick=${() => openMed()} />`}>${l.length ? html`<div class="he-doses">${[...l.filter((x) => !x.done), ...l.filter((x) => x.done)].slice(0, max).map((x) => html`<${Dose} key=${x.med.id + x.time} x=${x} d=${T} bare />`)}</div>` : html`<p class="td-quiet">${any ? '今天不用吃藥。' : '固定要吃的藥，時間到會提醒你。'}</p>`}</${Box}>`;
}
// 外框由首頁負責，只借用那張卡裡面的東西
export const cycle = () => html`<div class="he-w-cyc"><${Cycle} d=${today()} /></div>`;
// 收成一行的樣子
const water1 = () => { const ml = H.waterOn(today()); return ml ? `喝了 ${ml.toLocaleString('en-US')} ml` : ''; }, sleep1 = () => { const o = H.one('sleep', today()); return o ? `睡了 ${fmtDuration(o.value)}` : ''; }, more = (text, type) => ({ text, to: '#/health', act: { label: '記錄', run: () => openLog({ type }) } });
day.line = () => { const n = H.waitingDoses(today()).length; return more([water1(), sleep1(), n && `${n} 次用藥待確認`].filter(Boolean).join('・') || '今天還沒記'); };
mood.line = () => { const m = H.moodOf(H.lastMood(today())?.value); return more(m?.say || '記錄現在的感受', 'mood'); };
water.line = () => ({ text: water1() || '今天還沒喝', to: '#/health', act: { label: '記一杯', run: () => H.drink(H.cup()) } });
sleep.line = () => more(sleep1() || '昨晚還沒記', 'sleep');
med.line = () => { const n = H.waitingDoses(today()).length, any = H.meds().length > 0; return { text: n ? `還有 ${n} 次待確認` : any ? '今天都確認了' : '還沒有用藥', to: '#/health', blank: !any, act: any ? undefined : { label: '加用藥', run: () => openMed() } }; };
cycle.line = () => { const c = H.cycleNow(today()); return { text: c ? `第 ${c.day} 天` : '還沒記過', to: '#/health', blank: !c, act: { label: '記錄', run: () => openLog({ type: 'cycle' }) } }; };
