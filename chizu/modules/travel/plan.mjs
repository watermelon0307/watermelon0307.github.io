// 把行程變成文字、紙本。
import { printHTML } from '../../fmt/print.mjs';
import { fmtDate } from '../../core/time.mjs';
import { portName, stopsOf, stopsOn, ticketsOf } from './data.mjs';
import { daysOfTrip } from './facts.mjs';

const lineOf = (k) => [k.at, k.title, k.to && `${portName(k.from)}→${portName(k.to)}`, k.toAt && `${k.toAt} 到`].filter(Boolean).join(' ');
export function dayRows(t, date) { const all = ticketsOf(t.id), rows = [...all.filter((k) => k.type !== 'stay' && k.date === date).map((k) => ({ at: k.at || '', text: lineOf(k) })), ...stopsOn(t.id, date).map((s) => ({ at: s.at || '', text: [s.at, s.title].filter(Boolean).join(' '), note: s.note }))]; const timed = rows.filter((r) => r.at).sort((a, b) => a.at.localeCompare(b.at)); return { rows: [...timed, ...rows.filter((r) => !r.at)], stay: all.find((k) => k.type === 'stay' && k.date <= date && date < (k.toDate || k.date)) }; }
export function planText(t) {
  const days = daysOfTrip(t), out = [t.title]; days.forEach((d, i) => { const { rows, stay } = dayRows(t, d); out.push('', `第 ${i + 1} 天 ${fmtDate(d)}`, ...(rows.length ? rows.map((r) => `・${r.text}${r.note ? `（${r.note}）` : ''}`) : ['・還沒排']), ...(stay ? [`住 ${stay.title}`] : [])); }); const free = stopsOf(t.id).filter((s) => !s.date); if (free.length) out.push('', '想去', ...free.map((s) => `・${s.title}`)); return out.join('\n');
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function printPlan(t) {
  const days = daysOfTrip(t).map((d, i) => { const { rows, stay } = dayRows(t, d); return `<h2>第 ${i + 1} 天　${fmtDate(d)}</h2><ul>${rows.map((r) => `<li>${esc(r.text)}${r.note ? `<br><small>${esc(r.note)}</small>` : ''}</li>`).join('') || '<li>還沒排</li>'}</ul>${stay ? `<p>住 <b>${esc(stay.title)}</b>${stay.address ? `　${esc(stay.address)}` : ''}${stay.phone ? `　${esc(stay.phone)}` : ''}</p>` : ''}`; }).join('');
  const kept = ticketsOf(t.id); return printHTML(`<h1>${esc(t.title)}</h1>${days}${kept.length ? `<h2>票券</h2><ul>${kept.map((k) => `<li>${esc([k.date, lineOf(k), k.code && `訂位代號 ${k.code}`, k.seat].filter(Boolean).join('　'))}</li>`).join('')}</ul>` : ''}`, t.title, { footer: false });
}
