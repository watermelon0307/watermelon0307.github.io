// 每天跑幾次的小長條：成功是底，沒成功的疊在上面、顏色重很多，一眼就看得出哪一天出過事。
// 天數多的時候自動併成每週、每月；點一根就只看那幾天。紀錄頁、診斷頁、首頁小工具共用。
import { html, useState } from '../../core/lib.mjs';
import { today, addDays, toDate, weekday, startOfMonth, endOfMonth, WEEK } from '../../core/time.mjs';
import { cx } from '../../core/ui.mjs';

export const firstDay = (days) => (days >= 3650 ? '0000-01-01' : addDays(today(), 1 - days));
const ZERO = { total: 0, ok: 0, failed: 0, cancelled: 0 };
const add = (a, b) => ({ total: a.total + (b.total || 0), ok: a.ok + (b.ok || 0), failed: a.failed + (b.failed || 0), cancelled: a.cancelled + (b.cancelled || 0) });
/** 這段日子的合計（只算完整的日子，和長條、清單對得起來） */
export function totalsOf(stats, days) { const from = firstDay(days); return Object.entries(stats?.byDay || {}).filter(([d]) => d >= from).reduce((s, [, v]) => add(s, v), ZERO); }

const md = (d) => `${toDate(d).getMonth() + 1}/${toDate(d).getDate()}`, full = (d) => `${toDate(d).getMonth() + 1}月${toDate(d).getDate()}日`;
const nameOf = (d) => (d === today() ? '今天' : d === addDays(today(), -1) ? '昨天' : `${full(d)}・星期${WEEK[toDate(d).getDay()]}`);
/** → [{ from, to, tick（軸上的字）, name（完整說法）, total, ok, failed, cancelled }]，由舊到新 */
export function bucketsOf(stats, days) {
  const by = stats?.byDay || {}, end = today(), have = Object.keys(by).sort(), start = days >= 3650 ? have[0] || addDays(end, -6) : firstDay(days), span = Math.round((toDate(end) - toDate(start)) / 86400000) + 1, out = [];
  if (span <= 31) for (let d = start; d <= end; d = addDays(d, 1)) out.push({ from: d, to: d, tick: d === end ? '今天' : span <= 7 ? WEEK[toDate(d).getDay()] : md(d), name: nameOf(d) });
  else if (span <= 120) for (let d = addDays(start, 1 - weekday(start)); d <= end; d = addDays(d, 7)) { const a = d < start ? start : d, z = addDays(d, 6) > end ? end : addDays(d, 6); out.push({ from: a, to: z, tick: md(a), name: `${full(a)}到${z === end ? '今天' : full(z)}` }); }
  else for (let d = startOfMonth(start); d <= end; d = addDays(endOfMonth(d), 1)) { const y = toDate(d); out.push({ from: d, to: endOfMonth(d), tick: `${y.getMonth() + 1}月`, name: `${y.getFullYear()}年${y.getMonth() + 1}月` }); }
  for (const b of out) Object.assign(b, have.filter((d) => d >= b.from && d <= b.to).reduce((s, d) => add(s, by[d]), ZERO));
  return out;
}
const said = (b) => (b.total ? [b.ok && `成功 ${b.ok}`, b.failed && `失敗 ${b.failed}`, b.cancelled && `取消 ${b.cancelled}`].filter(Boolean).join('、') || `${b.total} 次還沒結束` : '沒有執行');
// 軸上的字太擠就隔幾根寫一個；最後一根（今天）一定寫
const showTick = (i, n) => n <= 12 || (n - 1 - i) % Math.ceil(n / 8) === 0;

export function DayBars({ stats, days, value, onPick, height = 72 }) {
  const list = bucketsOf(stats, days), max = Math.max(1, ...list.map((b) => b.ok + b.failed + b.cancelled)), [at, setAt] = useState(-1), hot = list[at];
  // 再少也看得見：一次失敗在五十次裡也有 4px
  const px = (n) => (n ? Math.max(4, Math.round((n / max) * (height - 6))) : 0);
  return html`<div class="fs-bars" onPointerLeave=${() => setAt(-1)}><p aria-hidden="true">${hot ? html`<b>${hot.name}</b>${said(hot)}` : days > 120 ? '每月執行次數' : days > 31 ? '每週執行次數' : '每天執行次數'}</p>
    <div role="group" aria-label="執行次數">${list.map((b, i) => { const on = value?.from === b.from && value?.to === b.to, T = onPick ? 'button' : 'span'; return html`<${T} type=${onPick ? 'button' : undefined} key=${b.from} class=${cx(on && 'is-on', value && !on && 'is-dim', !b.total && 'is-none')} aria-label=${`${b.name}，${said(b)}`} aria-pressed=${onPick ? on : undefined} onPointerEnter=${() => setAt(i)} onFocus=${() => setAt(i)} onBlur=${() => setAt(-1)} onClick=${onPick && (() => onPick(on ? null : { from: b.from, to: b.to, name: b.name }))}>
      <i style=${{ height: height + 'px' }}>${b.failed > 0 && html`<u class="is-bad" style=${{ height: px(b.failed) + 'px' }} />`}${b.cancelled > 0 && html`<u class="is-off" style=${{ height: px(b.cancelled) + 'px' }} />`}${b.ok > 0 && html`<u style=${{ height: px(b.ok) + 'px' }} />`}</i><small>${showTick(i, list.length) ? b.tick : ''}</small></${T}>`; })}</div></div>`;
}
