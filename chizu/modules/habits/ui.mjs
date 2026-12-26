// 習慣島共用的外框：自己的導航、葉幣、今天要按的那一下。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { leaves } from '../../core/leaf.mjs';
import { Page, Icon, IconBtn, Btn, Stepper, popover, toast, cx } from '../../core/ui.mjs';
import { useStudio, StudioBack } from '../../shell/studio.mjs';
import { usePlace } from '../../ai/context.mjs';
import { doneOn, valOn, goalOf, howOf, hit, hitTiny, setOn, slip, unslip, typeOf, weekDone, timesOf, streakOf, whenOf, restOn, planOf, nextOf, alive } from './data.mjs';

const at = (...l) => (r) => r.id === 'habits' && l.includes(r.path[0] || ''), SUB = ['', 'shop', 'trail', 'album', 'me', 'folk', 'visit', 'links'];
export const WORLD = {
  id: 'habits', name: '習慣島', sub: 'Habitopia', icon: 'island', home: '#/habits', bar: ['isle', 'list', 'trail', 'shop', 'me'],
  action: { label: '新的習慣', icon: 'plus', run: () => import('./edit.mjs').then((m) => m.create()) },
  items: [
    { id: 'isle', label: '島嶼', icon: 'island', href: '#/habits', on: at('') }, { id: 'list', label: '習慣', icon: 'sprout', href: '#/habits/list', on: (r) => r.id === 'habits' && !SUB.includes(r.path[0] || '') }, { id: 'trail', label: '足跡', icon: 'footprints', href: '#/habits/trail', on: at('trail', 'album') },
    { id: 'shop', label: '商店', icon: 'store', href: '#/habits/shop', on: at('shop') }, '-', { id: 'me', label: '我的', icon: 'user-round', href: '#/habits/me', on: at('me', 'folk', 'visit', 'links') }
  ]
};
export const Leaf = ({ n = leaves(), onClick }) => html`<${onClick ? 'button' : 'span'} type=${onClick ? 'button' : undefined} class="hi-leaf" title="葉幣" aria-label=${`葉幣 ${n}`} onClick=${onClick}><${Icon} n="leaf" /><b>${n}</b></${onClick ? 'button' : 'span'}>`;

/** 每一頁的外框。top：底部分頁那幾頁，左上角是回芝芝；其他頁是返回 */
export function Frame({ title, sub, top, back, actions, more, tabs, children, class: c, ids = [], place = '習慣島', wide }) {
  const pane = usePane(), main = useStudio(WORLD); usePlace({ title: place, ids });
  return html`<${Page} class=${cx('hi', c)} wide=${wide} title=${title} sub=${sub} hub=${false} start=${false} back=${top ? undefined : back || (() => pane.back())} tabs=${tabs} more=${more}
    actions=${html`${top && main && pane.size === 'narrow' && html`<span class="hi-out"><${StudioBack} /></span>`}${actions}`}>${children}</${Page}>`;
}
export const Box = ({ title, side, action, children, class: c, ...p }) => html`<section class=${cx('hi-box', c)} ...${p}>${(title || action) && html`<header><h3>${title}</h3>${side != null && html`<span class="cz-side">${side}</span>`}${action}</header>`}${children}</section>`;

const showValue = (h, e) => popover(e.currentTarget, ({ close }) => html`<${Value} id=${h.id} close=${close} />`, { width: 260 });
function Value({ id, close }) {
  const h = store.get(id), T = today(), n = valOn(h, T), g = goalOf(h), step = howOf(h) === 'timer' ? 5 : g >= 1000 ? 500 : g >= 100 ? 50 : 1;
  return html`<div class="cz-pick hi-dp"><header><b>${titleOf(h)}</b><span class="cz-side">${g} ${h.unit}</span></header><div class="hi-form-r"><span>今天</span><${Stepper} value=${n} min=${0} max=${99999} step=${step} unit=${h.unit} label="今天多少" onChange=${(v) => setOn(id, T, v)} /></div>${n < g && html`<${Btn} icon="check" onClick=${() => { setOn(id, T, g); close(); }}>記成 ${g} ${h.unit}</${Btn}>`}</div>`;
}
/** 開始計時：到時候自動加進這個習慣 */
export async function startTimer(h, go) { const m = await import('../focus/clock.mjs'); const left = Math.max(1, goalOf(h) - valOn(h, today())); m.start({ minutes: left, title: titleOf(h), habitId: h.id }); toast(`開始 ${left} 分鐘`, { icon: 'timer', action: go && { label: '打開專注', run: () => go('#/focus') } }); }
/** 主要按鈕按下去會怎樣，照它怎麼記 */
export function press(h, e, go) {
  const w = howOf(h), ok = doneOn(h, today()); if (w === 'timer' && !ok) return startTimer(h, go); if (w === 'value' || (w === 'timer' && ok)) return showValue(h, e); if (h.link && !ok) return showValue(h, e);
  hit(h.id);
}
/** 今天這一下：一次就好的打勾，要累積的加一，計時的開始，數值的填數字 */
export function Hit({ h, big, go }) {
  const T = today(), n = valOn(h, T), g = goalOf(h), ok = n >= g, u = h.unit || '次', w = howOf(h), one = w === 'once' || (g === 1 && w === 'count'), face = h.quit ? (ok ? '守住了' : '今天守住了') : ok ? '今天做了' : '做了';
  return html`<button type="button" class=${cx('hi-hit', ok && 'is-on', big && 'is-big')} aria-pressed=${one ? ok : undefined} aria-label=${one ? `今天做了「${titleOf(h)}」` : w === 'timer' ? `「${titleOf(h)}」開始計時，現在 ${n}／${g} ${u}` : w === 'value' ? `「${titleOf(h)}」填今天的數字，現在 ${n}／${g} ${u}` : `「${titleOf(h)}」加一${u}，現在 ${n}／${g}`} onClick=${(e) => { e.stopPropagation(); press(h, e, go); }}><i style=${{ width: Math.min(100, (n / g) * 100) + '%' }} /><span><${Icon} n=${ok ? 'check' : one ? (h.quit ? 'shield' : 'circle') : w === 'timer' ? 'play' : w === 'value' ? 'pencil-simple' : 'plus'} />${one ? face : html`<em><b>${n}</b>/${g} ${u}</em>`}</span></button>`;
}
/** 清單右邊的小圓鈕 */
export function Dot({ h, go }) {
  const T = today(), n = valOn(h, T), g = goalOf(h), ok = n >= g, w = howOf(h), one = w === 'once' || (g === 1 && w === 'count'), p = Math.min(1, n / g);
  return html`<button type="button" class=${cx('hi-dot', ok && 'is-on')} style=${{ '--p': p * 360 + 'deg' }} aria-pressed=${one ? ok : undefined} aria-label=${one ? `今天做了「${titleOf(h)}」` : `「${titleOf(h)}」記一次，現在 ${n}／${g} ${h.unit}`} onClick=${(e) => press(h, e, go)}><i>${(ok || !one) && html`<${Icon} n=${ok ? 'check' : w === 'timer' ? 'play' : w === 'value' ? 'pencil-simple' : 'plus'} />`}</i></button>`;
}
/** 一行說明：做到了、差多少、還是只是它的頻率 */
export function lineOf(h, T = today()) {
  if (h.paused) return '先停著'; if (restOn(h, T)) return '今天休息'; const n = valOn(h, T), g = goalOf(h), p = planOf(h), s = streakOf(h);
  if (h.quit && h.slips?.[T] && !doneOn(h, T)) return '記下來了，明天再試'; if (doneOn(h, T)) return h.small?.[T] ? '做了一小步' : s.n > 1 ? `已完成・連續 ${s.n} ${s.unit}` : '已完成'; if (n > 0) return `${n}/${g} ${h.unit}`;
  if (p && !p.over) return `第 ${p.at} 天，共 ${p.days} 天`; const a = h.after && store.peek(h.after); if (a && !a.deletedAt) return `接在「${titleOf(a)}」後面`; if (h.cue) return `接在「${h.cue}」後面`;
  if (typeOf(h) === 'weekly') return `這週 ${weekDone(h)}/${timesOf(h)} 次`; return s.n > 1 ? `連續 ${s.n} ${s.unit}` : typeOf(h) === 'daily' ? '每日習慣' : whenOf(h);
}
/** 前一件已經做了，接下來就是它 */
export const isNext = (h, T = today()) => { const a = h.after && store.get(h.after); return !!a && !a.deletedAt && doneOn(a, T) && !doneOn(h, T); };
export const followers = (id) => alive().filter((h) => h.after === id && !h.paused);
/** 選單裡多出來的幾項 */
export const extraActs = (h, T = today()) => [!doneOn(h, T) && h.tiny && { label: `只做「${h.tiny}」`, icon: 'feather', run: () => { hitTiny(h.id); toast('一小步也算', { undo: true, icon: 'sprout' }); } }, h.quit && !doneOn(h, T) && (h.slips?.[T] ? { label: '取消「沒守住」', icon: 'arrow-counter-clockwise', run: () => unslip(h.id) } : { label: '今天沒守住', icon: 'cloud-sun', hint: '只記下來，不扣什麼', run: () => { slip(h.id); toast('記下來了，明天再試', { undo: true }); } }), howOf(h) === 'timer' && !doneOn(h, T) && { label: '直接填分鐘數', icon: 'pencil-simple', run: () => setOn(h.id, T, goalOf(h)) }].filter(Boolean);
export { nextOf, iconOf };
