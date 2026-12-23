// 臨時有事：說哪段時間沒空，先看會動到哪些、挪到哪裡，勾選後才套用。固定的不會自己動，列出來讓使用者決定。
import { html, useState, useMemo } from '../../../core/lib.mjs';
import { calTz, occurrences, isTaskOpen, taskBlocks, scheduleOpts } from '../../../core/agenda.mjs';
import { today, addDays, nowISO, hm, mins, minsToTime } from '../../../core/time.mjs';
import { rearrange as plan } from '../../../cal/index.mjs';
import { zonedToISO } from '../../../cal/tz.mjs';
import { sheet, Btn, Field, DateField, TimeField, Chip, toast } from '../../../core/ui.mjs';
import { applyMoves } from '../extras/chain.mjs';
import { cancel } from '../extras/act.mjs';
import { openPlan } from '../open.mjs';
import { Moves, spanText } from './parts.mjs';

export function planAway({ from, until, missed = false, days = 7 }) { const a = from.slice(0, 10), b = addDays(a, days); return plan([...occurrences(a, b), ...taskBlocks(a, b).filter((x) => isTaskOpen(x.event))], { from, until, missed, ...scheduleOpts({ now: nowISO(), days }) }); }
export const rearrange = (args = {}) => sheet(({ close }) => html`<${Away} args=${args} close=${close} />`, { title: '臨時有事', sub: '把這段時間裡能挪的，挪到別的空檔', size: 'm' }).done;
const round = () => minsToTime(Math.min(1425, Math.ceil((mins(hm()) + 1) / 15) * 15));
function Away({ args, close }) {
  const d0 = args.date && args.date >= today() ? args.date : today(), [date, setDate] = useState(d0), [from, setFrom] = useState(args.from || (d0 === today() ? round() : '08:00')), [until, setUntil] = useState(args.until || '23:45'), [off, setOff] = useState([]), [missed, setMissed] = useState(false), [seen, bump] = useState(0);
  const quick = [['到晚上', null, '23:45'], ['下午', '12:00', '18:00'], ['整天', '00:00', '23:45']], bad = until <= from, r = useMemo(() => (bad ? { moves: [], kept: [], failed: [] } : planAway({ from: zonedToISO(date, from, calTz()), until: zonedToISO(date, until, calTz()), missed })), [date, from, until, missed, seen]);
  const stuck = r.kept.filter((k) => k.blocked), apply = (l) => { applyMoves(l, `重新安排 ${l.length} 件`); toast(`已挪 ${l.length} 件`, { undo: true, icon: 'calendar-check' }); close(l.map((m) => m.id)); };
  return html`<div class="cm-panel"><${Field} label="哪段時間沒空" error=${bad ? '結束要在開始之後' : ''}><div class="cm-when"><${DateField} value=${date} clear=${false} min=${today()} onChange=${setDate} /><${TimeField} value=${from} clear=${false} label="從" onChange=${setFrom} /><i>到</i><${TimeField} value=${until} clear=${false} label="到" onChange=${setUntil} /></div><div class="cz-chips cm-gap">${quick.map(([l, a, b]) => html`<${Chip} key=${l} on=${(a ? from === a : true) && until === b && (a !== null || from !== '00:00')} onClick=${() => { if (a) setFrom(a); else setFrom(date === today() ? round() : '08:00'); setUntil(b); }}>${l}</${Chip}>`)}${date === today() && html`<${Chip} on=${missed} onClick=${() => setMissed(!missed)}>今天沒做到的也補排</${Chip}>`}</div></${Field}>
    ${stuck.length > 0 && html`<section class="cm-sec"><h4>這些是固定的，要你決定</h4><div class="cm-stuck">${stuck.map((k) => html`<div key=${k.key}><span><b>${k.title}</b><small>${spanText(k)}</small></span><${Btn} size="s" onClick=${async () => { const o = occurrences(date, addDays(date, 1), { all: true }).find((x) => x.key === k.key); if (o) { await openPlan('free', { event: o }); bump((n) => n + 1); } }}>改時間</${Btn}><${Btn} size="s" onClick=${() => { const o = occurrences(date, addDays(date, 1), { all: true }).find((x) => x.key === k.key); if (o) { cancel(o); bump((n) => n + 1); } }}>取消這次</${Btn}></div>`)}</div></section>`}
    <${Moves} moves=${r.moves} failed=${r.failed} off=${off} setOff=${setOff} ok=${(n) => `挪這 ${n} 件`} onOk=${apply} onCancel=${() => close()} empty=${stuck.length ? '沒有其他可以挪的。' : '這段時間沒有排事情，不用挪。'} /></div>`;
}
