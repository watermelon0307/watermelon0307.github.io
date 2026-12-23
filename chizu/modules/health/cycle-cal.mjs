// 週期的月曆：記過的是實心底，推估可能開始的日子是虛線框。小點是當天有寫狀況。
import { html, useState } from '../../core/lib.mjs';
import { addMonths, fmtDate, monthGrid, toDate, today, WEEK } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { IconBtn, cx } from '../../core/ui.mjs';
import { dayNote, guessNext, periods } from './data.mjs';
import { marks, nameOf } from './cycle.mjs';
import { Legend } from './parts.mjs';

const DROPS = { spot: 1, light: 1, medium: 2, heavy: 3 };
export function CycleCal({ onPick, value }) {
  const now = today(), first = settings.get('week.first', 1), [m, set] = useState((value || now).slice(0, 8) + '01'), g = guessNext(now), map = marks(periods(), g, now), days = monthGrid(m, first), d0 = toDate(m), has = [...map.values()], legend = [['is-rec', '記過的'], ...(has.some((x) => x.guess) ? [['is-guess', '沒記結束，照平常的長度']] : []), ...(g.ok && !g.late ? [['is-est', '推估可能開始的日子']] : [])];
  const cell = (d) => { const k = map.get(d), n = dayNote(d), off = d.slice(0, 7) !== m.slice(0, 7), drops = n && DROPS[n.flow], dot = n && !drops && (n.symptoms?.length || n.mood?.length || n.pain != null || n.meds || n.note), what = k?.rec ? '經期' : k?.guess ? '經期，沒記結束' : k?.est ? '推估可能開始' : ''; return html`<button type="button" key=${d} disabled=${d > now && !k?.est} class=${cx('hl-c', off && 'is-off', d === now && 'is-now', d === value && 'is-on', k?.rec && 'is-rec', k?.guess && 'is-guess', k?.est && 'is-est', k?.first && 'is-a', k?.last && 'is-z')} aria-label=${[fmtDate(d), what, n?.flow && '流量' + nameOf(n.flow), dot && '有紀錄'].filter(Boolean).join('，')} onClick=${() => onPick(d, k)}><b>${+d.slice(8)}</b><span>${drops ? Array.from({ length: drops }, (_, i) => html`<i key=${i} class=${n.flow === 'spot' ? 'is-spot' : ''} />`) : dot ? html`<i class="is-dot" />` : null}</span></button>`; };
  return html`<div class="hl-cal"><header><b>${d0.getFullYear()} 年 ${d0.getMonth() + 1} 月</b>${m.slice(0, 7) !== now.slice(0, 7) && html`<button type="button" class="hl-more" onClick=${() => set(now.slice(0, 8) + '01')}>回今天</button>`}<${IconBtn} n="chevron-left" label="上個月" onClick=${() => set(addMonths(m, -1))} /><${IconBtn} n="chevron-right" label="下個月" onClick=${() => set(addMonths(m, 1))} /></header><div class="hl-cal-w" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => html`<span key=${i}>${WEEK[(i + first) % 7]}</span>`)}</div><div class="hl-cal-g">${days.map(cell)}</div><${Legend} items=${legend} /></div>`;
}
