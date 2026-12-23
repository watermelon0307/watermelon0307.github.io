// 學院各頁共用的小零件：分頁外框、倒數說法、一堂課的一行、讀書計時
import { html, useEffect, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Seg, cx } from '../../core/ui.mjs';
import { dateOf, diffDays, timeOf, today } from '../../core/time.mjs';
import { courseOf, isMoved, isOff, logStudy } from './data.mjs';

const TABS = [{ v: '', label: '今天' }, { v: 'timetable', label: '課表' }, { v: 'lang', label: '語言' }, { v: 'exams', label: '考試' }, { v: 'read', label: '教材' }];
/** 有分頁列的主要頁面。次要的地方（作業、口語、學習檔案）收在「更多」 */
export function Frame({ tab = '', title, more = [], children, ...p }) {
  const pane = usePane(), go = (to) => () => pane.go('#/academy/' + to);
  const rest = [{ label: '全部作業', icon: 'file-text', run: go('work') }, { label: '口語與面試', icon: 'messages-square', run: go('talk') }, { label: '學習檔案', icon: 'chart-pie', run: go('report') }];
  return html`<${Page} title=${title} class=${cx('ac', p.wide && 'is-ac-wide')} ...${p} more=${() => [...more.filter(Boolean), ...(more.filter(Boolean).length ? ['-'] : []), ...rest]} tabs=${html`<${Seg} block label="學院" value=${tab} options=${TABS} onChange=${(v) => pane.go('#/academy' + (v ? '/' + v : ''))} />`}>${children}</${Page}>`;
}
export const Sub = ({ children, class: c, ...p }) => html`<${Page} back class=${cx('ac', c)} ...${p}>${children}</${Page}>`;

export const leftText = (date) => { const n = diffDays(today(), date); return n === 0 ? '今天' : n === 1 ? '明天' : n === 2 ? '後天' : n > 0 ? `${n} 天後` : n === -1 ? '昨天' : `過了 ${-n} 天`; };
export const Name = ({ course }) => { const c = typeof course === 'string' ? courseOf(course) : course; return c ? html`<span class="ac-co" style=${{ '--c': c.color }}>${c.title}</span>` : null; };

/** 今天的一堂課：左邊時間、中間科目的顏色、右邊教室 */
export function ClassLine({ o, now = Date.now(), onClick, href }) {
  const c = courseOf(o.event), off = isOff(o), past = new Date(o.endAt) < now, on = !off && !past && new Date(o.startAt) <= now, T = onClick ? 'button' : 'a';
  return html`<${T} type=${onClick ? 'button' : undefined} class=${cx('ac-cl', off && 'is-off', past && 'is-past', on && 'is-now')} style=${{ '--c': o.event.color || c?.color }} href=${onClick ? undefined : href || `#/academy/course/${o.event.courseId}`} onClick=${onClick}>
    <time class="num"><b>${timeOf(o.startAt)}</b><small>${timeOf(o.endAt)}</small></time><i></i><span><b>${o.event.title}</b><small>${off ? '停課' : [o.event.location, c?.teacher].filter(Boolean).join('・') || '沒有填教室'}</small></span>${on ? html`<em>上課中</em>` : isMoved(o) ? html`<em class="is-plain">調課</em>` : null}
  </${T}>`;
}
export const dayText = (o) => leftText(dateOf(o.startAt));

/** 待在這一頁讀書的時間：切到別的分頁、五分鐘沒有動作就不算。離開時記成一筆，不到一分鐘不記 */
export function useStudyClock(info) {
  const box = useRef(info); box.current = info;
  useEffect(() => {
    let last = Date.now(), touched = last, total = 0; const alive = () => { touched = Date.now(); }, names = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    const tick = () => { const now = Date.now(); if (!document.hidden && now - touched < 300000) total += Math.min(now - last, 4000); last = now; }, save = () => { tick(); if (total >= 60000 && box.current) logStudy({ ...box.current, seconds: total / 1000 }); if (total >= 60000) total = 0; };
    const t = setInterval(tick, 1000); names.forEach((n) => addEventListener(n, alive, { passive: true, capture: true })); addEventListener('pagehide', save);
    return () => { clearInterval(t); names.forEach((n) => removeEventListener(n, alive, { capture: true })); removeEventListener('pagehide', save); save(); };
  }, []);
}
