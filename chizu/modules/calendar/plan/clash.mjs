// 撞到時的畫面：撞到誰、三個替代時間與理由。表單裡是 <ClashLine>，拖曳時是 askConflict()。
import { html, useMemo } from '../../../core/lib.mjs';
import { Icon, Btn, Chip, dialog, cx } from '../../../core/ui.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { clashOf, placesFor, placesForSeries, settle, fullness } from './check.mjs';
import { leaveBell } from './road.mjs';
import { sayDay, saySpan, localDay, localTime } from '../create/words.mjs';
import { lengthOf } from '../create/draft.mjs';

const more = (list, max) => (list.length > max ? ` 等 ${list.length} 個` : '');
export function hitText(hits, checked) {
  const names = [...new Set(hits.map((h) => `「${h.title}」`))]; if (checked > 1) return `接下來 ${checked} 次裡有 ${new Set(hits.map((h) => h.date)).size} 次撞到${names.slice(0, 2).join('、')}${more(names, 2)}`;
  const h = hits[0]; return hits.length > 1 ? `撞到${names.slice(0, 3).join('、')}${more(names, 3)}` : h.kind === 'tight' ? `和「${h.title}」中間太趕` : `和「${h.title}」重疊 ${h.minutes} 分鐘`;
}
// 一格一個時間：上面時刻，下面理由
export const Places = ({ list, onPick, value, day }) => html`<div class="cm-times" role="group" aria-label="可以改到的時間">${list.map((p) => html`<button type="button" key=${p.startAt} class=${cx(value === p.startAt && 'is-on')} onClick=${() => onPick(p)}><b>${p.series || p.date === day ? '' : html`<i>${sayDay(p.date)}</i>`}${p.start} – ${p.end}</b><small>${p.why}</small></button>`)}</div>`;

export function ClashLine({ form: f, set, exclude }) {
  const sign = [f.date, f.start, f.end, f.endDate, f.allDay, f.busy, f.flexibility, f.location, f.travelMinutes, f.conflict, JSON.stringify(f.recurrence), JSON.stringify(f.constraints)].join('|');
  const r = useMemo(() => { if (!f.date || !f.start || f.allDay) return null; const c = clashOf(f, { exclude }); if (!c.hits.length) return { ...c, full: fullness(f.date, lengthOf(f) || 0) }; return { ...c, places: f.recurrence ? placesForSeries(f, { exclude }) : placesFor(f, { exclude }), settled: f.conflict === 'find_free' || f.conflict === 'skip' ? settle(f) : null }; }, [sign]);
  if (!r) return null; const pick = (p) => set({ date: p.series ? f.date : p.date, start: p.start, end: p.end, conflict: 'ask' });
  if (r.soft) return html`<p class="cm-ok is-soft"><${Icon} n="circle-dashed" />${f.busy === 'free' && f.flexibility !== 'tentative' ? '標成有空，不算撞期' : '還沒確定，先不擋別的安排'}</p>`;
  if (!r.hits.length && r.roads.length) return html`<${RoadLine} list=${r.roads} form=${f} set=${set} />`;
  const maybe = r.maybe[0]?.title, open = r.checked > 1 ? `接下來 ${r.checked} 次都有空` : '這段時間是空的';
  if (!r.hits.length) return html`<p class=${cx('cm-ok', r.full && 'is-full')}><${Icon} n=${r.full ? 'gauge' : 'circle-check'} />${r.full || (maybe ? `可以排，只疊到還沒確定的「${maybe}」` : open)}</p>`;
  const m = r.settled?.moved || [], h = r.hits[0];
  // 單次撞到時，最下面的按鈕就是「還是排這個時間」，這裡不用再放一顆一樣的
  const ways = [f.conflict !== 'ask' && ['ask', '看其他時間'], f.recurrence && f.conflict !== 'find_free' && ['find_free', '只改撞到的那幾次'], f.recurrence && f.conflict !== 'skip' && ['skip', '跳過那幾次'], f.conflict !== 'keep' && (f.recurrence || f.conflict !== 'ask') && ['keep', '照樣排這裡']].filter(Boolean);
  return html`<section class="cm-clash" aria-live="polite"><p><${Icon} n="triangle-alert" /><span><b>${hitText(r.hits, r.checked)}</b>${r.checked === 1 && html`<small>${h.span}</small>`}</span></p>
    ${f.conflict === 'keep' ? html`<p class="cm-then">照你說的，還是排在這裡。</p>`
    : m.length ? html`<p class="cm-then">${f.recurrence ? `撞到的那幾次會改到：${m.slice(0, 3).map((x) => `${sayDay(x.to.date, { plain: true })} ${x.to.start}`).join('、')}${more(m, 3)}` : `會改到 ${m[0].to.date === f.date ? '' : sayDay(m[0].to.date) + ' '}${m[0].to.start} – ${m[0].to.end}`}</p>`
    : f.conflict === 'skip' ? html`<p class="cm-then">${f.recurrence ? '撞到的那幾次會跳過。' : '這一件會先不建立。'}</p>` : ''}
    ${f.conflict === 'ask' && r.places.length > 0 && html`<${Places} list=${r.places} day=${f.date} onPick=${pick} />`}
    ${ways.length > 0 && html`<footer>${ways.map(([conflict, label]) => html`<${Chip} key=${conflict} onClick=${() => set({ conflict })}>${label}</${Chip}>`)}</footer>`}</section>`;
}

// 前後兩件在不同地點、來不及過去：挪一下、提早出發，或說這件不用算。兩邊都來不及時，往哪邊挪都沒用，就只說清楚
function RoadLine({ list, form: f, set }) {
  const r = list[0], before = r.side === 'before', at = r.move.startAt, bell = f.reminders?.some((x) => x.offsetMinutes === r.need), from = (x) => (x.side === 'before' ? `從「${x.other}」（${x.fromPlace}）過來` : `接著要去「${x.other}」（${x.toPlace}）`);
  return html`<section class="cm-clash" aria-live="polite"><p><${Icon} n="route" /><span>${list.map((x) => html`<b key=${x.side}>${x.text}</b><small>${from(x)}</small>`)}</span></p>
    <footer>${list.length < 2 && html`<${Chip} onClick=${() => set({ date: localDay(at), start: localTime(at), end: localTime(r.move.endAt) })}>改到 ${saySpan(at, r.move.endAt)}</${Chip}>`}${before && !bell && html`<${Chip} onClick=${() => set({ reminders: leaveBell(f.reminders, r) })}>提早 ${r.need} 分提醒我出發</${Chip}>`}${before && html`<${Chip} onClick=${() => set({ travelMinutes: 0 })}>這件不用算</${Chip}>`}</footer></section>`;
}

// 拖到有事的時間：先問要放哪裡。沒撞到就直接回 {}；null＝放回原位
export async function askConflict(ev, { exclude } = {}) {
  const c = clashOf(ev, { exclude }); if (!c.hits.length) return {}; const day = localDay(ev.startAt), list = ev.recurrence ? placesForSeries(ev, { exclude }) : placesFor(ev, { exclude });
  return (await dialog(({ close }) => html`<div class="cm-ask"><h3>${hitText(c.hits, c.checked)}</h3><p>「${titleOf(ev)}」要放在哪裡？</p>
    ${list.length > 0 && html`<div class="cm-pick">${list.map((p) => html`<button type="button" key=${p.startAt} onClick=${() => close(p)}><b>${p.date === day ? '' : sayDay(p.date) + ' '}${p.start} – ${p.end}</b><small>${p.why}</small></button>`)}</div>`}
    <footer><${Btn} kind="plain" onClick=${() => close(null)}>放回原位</${Btn}><${Btn} onClick=${() => close({})} data-auto>還是放 ${saySpan(ev.startAt, ev.endAt)}</${Btn}></footer></div>`, { bare: true, title: '撞到其他日程' }).done) || null;
}
