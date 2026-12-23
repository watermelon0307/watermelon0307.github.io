// 輪班表：點一下換班別。只有自己時是一張月曆，有別人時是「人 × 日期」的表；也能反過來看每個班有誰。
import { html, useRef, useLayoutEffect } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { today, daysOf, monthGrid, startOfMonth, endOfMonth, weekday } from '../../../core/time.mjs';
import { Btn, Icon, Seg, menu, cx, loadCSS } from '../../../core/ui.mjs';
import { WeekHead, WEEK_ZH, monthOf } from '../mini.mjs';
import { DayNote, weekName, md } from './parts.mjs';
import { shiftSetup, shiftMap, setShift, minutesOf } from './shift-data.mjs';
import { Badge, openTypes, openFill, addPerson, personMenu } from './shift-sheets.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
export { shiftSetup, shiftMap, setShift, fillShifts } from './shift-data.mjs';

/** 一格的行為：點一下換下一種班，長按或右鍵直接選 */
function useCell(map, types) {
  const idOn = (who, d) => map.get(`${who}|${d}`)?.event.shift.type;
  const next = (who, d) => { const i = types.findIndex((t) => t.id === idOn(who, d)); setShift(who, d, types[i + 1]?.id || null, { map }); };
  const pick = (e, who, d) => {
    e.preventDefault(); const cur = idOn(who, d), row = (t) => ({ label: `${t.full}${t.start ? `　${t.start}–${t.end}` : ''}`, icon: cur === t.id ? 'check' : 'clock', checked: cur === t.id, run: () => setShift(who, d, t.id, { map }) });
    menu(e.currentTarget, [...types.map(row), cur && '-', cur && { label: '清掉', icon: 'x', run: () => setShift(who, d, null, { map }) }].filter(Boolean), { title: `${md(d)} ${weekName(d)}` });
  };
  return (who, d, more) => {
    const t = types.find((x) => x.id === idOn(who, d));
    return {
      t, type: 'button', 'data-date': d, class: cx('cv-shc', t && 'cv-own', d === today() && 'is-today', weekday(d) > 5 && 'is-we', more), style: t ? { '--own': t.color } : undefined,
      'aria-label': `${md(d)} ${weekName(d)}，${t ? t.full : '沒有排班'}，點一下換班別`, onClick: () => next(who, d), onContextMenu: (e) => pick(e, who, d)
    };
  };
}
/** 這個月每種班幾天、一共幾小時 */
function Sum({ map, who, days, types }) {
  const list = days.map((d) => types.find((t) => t.id === map.get(`${who}|${d}`)?.event.shift.type)).filter(Boolean), min = list.reduce((sum, t) => sum + minutesOf(t), 0), count = (t) => list.filter((x) => x === t).length;
  return html`<p class="cv-shs">${types.filter(count).map((t) => html`<span key=${t.id}><${Badge} t=${t} />${count(t)} 天</span>`)}
    ${min > 0 ? html`<b>共 ${+(min / 60).toFixed(1)} 小時</b>` : html`<small>點日期排班，再點一下換下一種。</small>`}</p>`;
}
/** 只排自己的：一張月曆 */
function Solo({ ctx, grid, month, cell }) {
  const long = ctx.size !== 'narrow';
  return html`<${WeekHead} first=${ctx.first} long=${long} /><div class="cv-shm">${grid.map((d) => { const { t, ...p } = cell('me', d, monthOf(d) !== month && 'is-off'); return html`<button key=${d} ...${p}><b>${+d.slice(8)}</b>${long && html`<${DayNote} date=${d} />`}<span>${t ? t.name : ''}</span></button>`; })}</div>`;
}
const HeadRow = ({ days }) => html`<tr><th scope="col" />${days.map((d) => html`<th key=${d} scope="col" class=${cx(d === today() && 'is-today', weekday(d) > 5 && 'is-we')}><small>${WEEK_ZH[weekday(d)]}</small><b>${+d.slice(8)}</b></th>`)}</tr>`;
/** 看人：一列一個人 */
const PersonRow = ({ p, days, cell }) => html`<tr><th scope="row"><button type="button" onClick=${(e) => personMenu(e, p)}>${p.name}<${Icon} n="chevron-down" /></button></th>
  ${days.map((d) => { const { t, ...q } = cell(p.id, d); return html`<td key=${d}><button ...${q}>${t ? t.name : ''}</button></td>`; })}</tr>`;
/** 看班別：一列一種班，格子裡是那天上這個班的人 */
const TypeRow = ({ t, days, people, map }) => html`<tr><th scope="row"><${Badge} t=${t} />${t.full}</th>${days.map((d) => {
  const who = people.filter((p) => map.get(`${p.id}|${d}`)?.event.shift.type === t.id); return html`<td key=${d} class="cv-who" title=${who.map((p) => p.name).join('、')}>${who.map((p) => html`<span key=${p.id}>${[...p.name].slice(-2).join('')}</span>`)}</td>`;
})}</tr>`;

export function ShiftsView({ ctx }) {
  const month = monthOf(ctx.date), grid = monthGrid(month + '-01', ctx.first), days = daysOf(startOfMonth(ctx.date), endOfMonth(ctx.date)), { types, people } = shiftSetup(), solo = people.length === 1, by = settings.get('cal.shiftBy', 'people');
  const map = shiftMap(grid[0], grid.at(-1)), cell = useCell(map, types), box = useRef(), from = month === monthOf(today()) ? today() : month + '-01';
  useLayoutEffect(() => { const el = box.current?.querySelector('.is-today'); if (el) box.current.scrollLeft = Math.max(0, el.offsetLeft - box.current.clientWidth / 2); }, [month, by, solo]);
  const tools = html`<div class="cv-bar1">${!solo && html`<${Seg} size="s" label="怎麼看" value=${by} options=${[{ v: 'people', label: '看人' }, { v: 'type', label: '看班別' }]} onChange=${(v) => settings.set('cal.shiftBy', v)} />`}
    <${Btn} size="s" icon="repeat" onClick=${() => openFill(from)}>排一輪</${Btn}><${Btn} size="s" kind="plain" icon="clock" onClick=${openTypes}>班別</${Btn}><${Btn} size="s" kind="plain" icon="plus" onClick=${addPerson}>加人</${Btn}></div>`;
  if (solo) return html`<div class="cv-scroll cv-shw">${tools}<${Solo} ctx=${ctx} grid=${grid} month=${month} cell=${cell} /><${Sum} map=${map} who="me" days=${days} types=${types} /></div>`;
  const rows = by === 'people' ? people.map((p) => html`<${PersonRow} key=${p.id} p=${p} days=${days} cell=${cell} />`) : types.map((t) => html`<${TypeRow} key=${t.id} t=${t} days=${days} people=${people} map=${map} />`);
  return html`<div class="cv-scroll cv-shw">${tools}<div class="cv-sht" ref=${box} data-noswipe><table><thead><${HeadRow} days=${days} /></thead><tbody>${rows}</tbody></table></div>
    ${by === 'people' && people.map((p) => html`<div key=${p.id} class="cv-shp"><h3>${p.name}</h3><${Sum} map=${map} who=${p.id} days=${days} types=${types} /></div>`)}</div>`;
}
