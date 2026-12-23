// 一本旅行：上面換頁（行程、票券、行李、花費，出發前或回憶），其他的收在更多。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { calTz } from '../../core/agenda.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Page, Seg, confirm, toast } from '../../core/ui.mjs';
import { Hint, Lazy, attempt, shareText, shortDate } from '../home/life/kit.mjs';
import { dropTrip, linkTo, movedInCalendar, saveTrip, trips, tzOf } from './data.mjs';
import { daysOfTrip, phase } from './facts.mjs';
import { openStop, openTicket, openTrip } from './forms.mjs';
import { dateText } from './view.mjs';

const PAGES = { days: () => import('./days.mjs').then((m) => m.Days), tickets: () => import('./tickets.mjs').then((m) => m.Tickets), pack: () => import('./packing.mjs').then((m) => m.Packing), spend: () => import('./spend.mjs').then((m) => m.Spend), ready: () => import('./ready.mjs').then((m) => m.Ready), memory: () => import('./memory.mjs').then((m) => m.Memory), show: () => import('./tickets.mjs').then((m) => m.Show) };
export function Trip({ id, path = [] }) {
  const pane = usePane(), t = trips.get(id), on = phase(t, today()), late = on === 'past' || on === 'now' ? 'memory' : 'ready', tab = PAGES[path[0]] ? path[0] : 'days', extra = tab === 'days' ? path[0] : path[1];
  if (tab === 'tickets' && path[1]) return html`<${Lazy} key="show" load=${PAGES.show} t=${t} id=${path[1]} />`;
  const list = [['days', '行程'], ['tickets', '票券'], ['pack', '行李'], ['spend', '花費'], tab === 'ready' || (late === 'ready' && tab !== 'memory') ? ['ready', '出發前'] : ['memory', '回憶']], go = (v) => pane.go(linkTo(id, v === 'days' ? '' : v), { replace: true });
  const drop = async () => { if (await confirm({ title: `刪除「${t.title}」？`, text: '行程、票券和日程上的這幾天會一起移到垃圾桶。花費會留在記帳裡。', ok: '刪除', danger: true })) { attempt(() => dropTrip(id), `刪掉「${t.title}」了`); pane.go('#/travel', { replace: true }); } };
  const more = () => [{ label: '改名稱、日期', icon: 'pencil', run: () => openTrip({ id }) }, { label: '分享行程', icon: 'share-2', run: async () => shareText((await import('./plan.mjs')).planText(t), t.title) }, { label: '列印行程', icon: 'printer', run: async () => (await import('./plan.mjs')).printPlan(t) }, tab !== 'ready' && late !== 'ready' && { label: '出發前的清單', icon: 'list-checks', run: () => go('ready') }, late === 'ready' && tab !== 'ready' && { label: '先寫一點回憶', icon: 'notebook-pen', run: () => go('memory') }, '-', { label: '刪除這一本', icon: 'trash-2', danger: true, run: drop }].filter(Boolean);
  const main = { days: ['地點', () => openStop({ tripId: id, date: daysOfTrip(t).includes(extra) ? extra : null })], tickets: ['票', () => openTicket({ tripId: id })], spend: ['花費', () => import('./spend.mjs').then((m) => m.openSpend(t))] }[tab];
  return html`<${Page} title=${t.title} note=${`${dateText(t)}${t.start ? `・${daysOfTrip(t).length} 天` : ''}`} wide=${tab === 'days'} back=${() => pane.go('#/travel')} actions=${main && html`<${Btn} kind="primary" size="s" icon="plus" onClick=${main[1]}>${main[0]}</${Btn}>`} more=${more} tabs=${html`<${Seg} block label="這一本的頁面" value=${tab} onChange=${go} options=${list.map(([v, label]) => ({ v, label }))} />`}>
    <${Moved} t=${t} /><${Zone} t=${t} on=${on} /><${Lazy} key=${tab} load=${PAGES[tab]} t=${t} on=${on} day=${extra} /></${Page}>`;
}
/** 有人在日曆上把這一趟拖走了：問一聲再改 */
function Moved({ t }) { const m = movedInCalendar(t); return m && html`<${Hint} icon="calendar-days">日程上的這一趟改到 ${shortDate(m.start)}–${shortDate(m.end)} 了。<${Btn} size="s" onClick=${() => attempt(() => saveTrip(t.id, m, { move: true }), '行程和票一起移過去了')}>跟著改</${Btn}><${Btn} size="s" kind="plain" onClick=${() => attempt(() => saveTrip(t.id, {}), '日程改回來了')}>改回來</${Btn}></${Hint}>`; }
/** 當地時區不一樣，出發後日程要不要換成當地時間 */
function Zone({ t, on }) {
  const tz = tzOf(t), trip = settings.get('cal.travel', {}), need = on === 'now' && tz !== calTz() && !trip.on;
  return need && html`<${Hint} icon="clock">日程現在還是家裡的時間。<${Btn} size="s" onClick=${async () => { const m = await import('../calendar/extras/travel.mjs'); m.startTravel(tz, { from: t.start, to: t.end }); toast('日程改用當地時間，回來那天過後會自己換回去'); }}>換成當地時間</${Btn}></${Hint}>`;
}
