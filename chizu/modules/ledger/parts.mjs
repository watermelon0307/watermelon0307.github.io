// 收支共用的零件：一筆、分類圖示、月份切換、進度條。
import { html, useState } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Icon, IconBtn, Btn, menu, popover, usePress, toast, cx } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { openEntry } from './form.mjs';
import { splitSay, openRefund } from './share.mjs';
import { bookOf } from './split.mjs';
import { bookShut } from './lock.mjs';

export const CatIcon = ({ c, size }) => html`<span class=${cx('le-ci', 't-' + c.tint, size && 'sz-' + size)} aria-hidden="true"><${Icon} n=${c.icon} /></span>`;
const MOVE = { icon: 'arrow-right', tint: 'gray', name: '轉帳' };
export const iconFor = (e) => (e.settle ? { icon: 'hand-coins', tint: 'gray', name: '還錢' } : e.adjust ? { icon: 'check-circle', tint: 'gray', name: '對帳調整' } : e.type === 'move' ? MOVE : e.refundOf ? { ...L.catOf(e.category, 'out'), icon: 'undo-2' } : L.catOf(e.category, e.type));
// 分帳的：清單上寫自己那一份，下面小字寫整筆多少；在帳本裡看的是整筆
export const Amount = ({ e, whole }) => { const cur = e.currency || L.base(), me = whole || !e.split ? e.amount : L.mine(e), v = cur === L.base() ? null : L.toBase(e, me), under = me !== e.amount ? `整筆 ${L.fmt(e.amount, cur)}` : v != null ? L.fmt(v) : cur !== L.base() && !L.isPoint(cur) ? '沒有匯率' : ''; return html`<span class=${cx('le-a', 'is-' + e.type)}><b>${e.type === 'in' ? '+' : ''}${L.fmt(me, cur)}</b>${under && html`<small>${under}</small>`}</span>`; };

export const entryMenu = (e) => [
  { label: '改', icon: 'pencil-simple', run: () => openEntry({ id: e.id }) },
  !e.settle && !e.refundOf && !e.adjust && { label: '今天再記一筆', icon: 'copy', run: () => { const { type, amount, currency, rate, category, account, to, title, note, projectId, shop, tags, need, split, payer, bookId } = e; L.save({ type, amount, currency, rate, category, account, to, title, note, projectId, shop, tags, need, split, payer, bookId, date: today() }); toast(`再記一筆「${L.nameOf(e)}」`, { undo: true, icon: 'check-circle' }); } },
  e.type === 'out' && L.refunded(e.id) < e.amount && { label: '退款', icon: 'undo-2', run: () => openRefund(e) },
  !e.fixId && !e.settle && !e.refundOf && !e.adjust && !e.bookId && { label: '變成固定收支', icon: 'repeat', run: () => import('./fixed.mjs').then((m) => m.openSub(null, { type: e.type, amount: e.amount, currency: e.currency, category: e.category, account: e.account, to: e.to, title: e.title, start: e.date })) },
  '-', { label: '刪除', icon: 'trash', danger: true, run: () => { L.drop(e); toast(`刪除「${L.nameOf(e)}」`, { undo: true, icon: 'trash' }); } }
].filter(Boolean);
export function Entry({ e, day, book }) {
  const own = !book && e.bookId && bookOf(e.bookId); if (own && bookShut(own)) return html`<div class="le-row"><button type="button" class="le-row-b" onClick=${() => { location.hash = '#/ledger/book/' + own.id; }}><${CatIcon} c=${{ icon: 'lock', tint: 'gray' }} /><span class="le-row-t"><b>「${titleOf(own)}」的一筆</b><small>${day ? fmtShort(e.date) + '・' : ''}上鎖了</small></span></button></div>`;
  if (book && book.role === 'view') return html`<div class="le-row is-still"><${CatIcon} c=${iconFor(e)} /><span class="le-row-t"><b>${L.nameOf(e)}</b><small>${[e.split && splitSay(e), e.note].filter(Boolean).join('・')}</small></span><${Amount} e=${e} whole /></div>`;
  const c = iconFor(e), press = usePress((at) => menu(at, entryMenu(e), { title: L.nameOf(e) }), () => openEntry({ id: e.id })), a = L.accOf(e.account), b = L.accOf(e.to), sub = [day && `${+e.date.slice(5, 7)}/${+e.date.slice(8)}`, e.type === 'move' ? (a && b ? `${titleOf(a)} → ${titleOf(b)}` : a ? titleOf(a) : b ? titleOf(b) : '') : [!book && e.bookId && bookOf(e.bookId) && titleOf(bookOf(e.bookId)), e.title && c.name, e.shop, !e.split && a && titleOf(a)].filter(Boolean).join('・'), e.split && splitSay(e), ...(e.tags || []).slice(0, 3).map((x) => '#' + x), e.note].filter(Boolean).join('・'), gone = e.type === 'out' ? L.refunded(e.id) : 0;
  return html`<button type="button" class="le-row" ...${press}><${CatIcon} c=${c} /><span class="le-row-t"><b>${L.nameOf(e)}</b>${sub && html`<small>${sub}</small>`}</span>${gone > 0 && html`<span class="le-tagb">${gone >= e.amount ? '全退' : '退一部分'}</span>`}${(e.receipt || e.invoice || e.fixId) && html`<${Icon} n=${e.receipt ? 'paperclip' : e.invoice ? 'receipt' : 'repeat'} />`}<${Amount} e=${e} whole=${!!book} /></button>`;
}

/** 月份切換：左右一個月，點名稱挑別的月份 */
export function MonthNav({ m, go }) {
  const now = L.monthKey(), pick = (e) => popover(e.currentTarget, ({ close }) => html`<${Months} m=${m} go=${(x) => { close(); go(x); }} />`, { width: 260 });
  return html`<span class="le-mn"><${IconBtn} n="caret-left" size="s" label="上個月" onClick=${() => go(L.stepMonth(m, -1))} /><button type="button" onClick=${pick}>${L.monthName(m)}</button><${IconBtn} n="caret-right" size="s" label="下個月" disabled=${m >= now} onClick=${() => go(L.stepMonth(m, 1))} /></span>`;
}
function Months({ m, go }) {
  const now = L.monthKey(), [y, setY] = useState(+m.slice(0, 4));
  return html`<div class="le-ms"><header><${IconBtn} n="caret-left" size="s" label="前一年" onClick=${() => setY(y - 1)} /><b>${y}年</b><${IconBtn} n="caret-right" size="s" label="後一年" disabled=${y >= +now.slice(0, 4)} onClick=${() => setY(y + 1)} /></header><div>${Array.from({ length: 12 }, (_, i) => { const k = `${y}-${String(i + 1).padStart(2, '0')}`; return html`<button type="button" key=${k} disabled=${k > now} class=${k === m ? 'is-on' : ''} onClick=${() => go(k)}>${i + 1}月</button>`; })}</div></div>`;
}

/** 預算條：深色是花掉的，小線是照天數今天該到哪裡 */
export const Bar = ({ b, thin }) => { const p = Math.min(1, b.used / b.amount); return html`<div class=${cx('le-bar', thin && 'is-thin', b.over ? 'is-over' : p > b.pace + 0.12 && 'is-fast')} role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(p * 100)} aria-label="預算用了多少"><i style=${{ width: p * 100 + '%' }} />${b.pace > 0 && b.pace < 1 && html`<u style=${{ left: b.pace * 100 + '%' }} title="今天的位置" />`}</div>`; };
export const budgetSay = (b) => (b.over ? `超過 ${L.fmt(-b.left)}` : `還剩 ${L.fmt(b.left)}${b.day ? `・一天約 ${L.fmt(Math.floor(b.day))}` : ''}`);

/** 到期的固定收支：確認之後才記 */
export function Due() {
  const l = L.dueSubs().filter((s) => !s.auto); if (!l.length) return null;
  return html`<section class="le-due">${l.map((s) => html`<div key=${s.id}><${CatIcon} c=${iconFor(s)} /><span class="le-row-t"><b>${L.nameOf(s)}</b><small>${s.next === today() ? '今天' : `${+s.next.slice(5, 7)}/${+s.next.slice(8)} `}到期・${L.fmt(s.amount, s.currency)}</small></span><${Btn} size="s" kind="plain" onClick=${() => { L.settle(s.id, { skip: true }); toast(`這次不記「${L.nameOf(s)}」`, { undo: true }); }}>跳過</${Btn}><${Btn} size="s" onClick=${() => { L.settle(s.id); toast(`記下「${L.nameOf(s)}」`, { undo: true, icon: 'check-circle' }); }}>記下來</${Btn}></div>`)}</section>`;
}
