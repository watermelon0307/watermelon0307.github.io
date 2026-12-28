// 收支共用的零件：一筆、分類圖示、月份切換、進度條。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Icon, IconBtn, Btn, menu, popover, usePress, useMore, toast, cx } from '../../core/ui.mjs';
import * as L from './data.mjs';
import {candidate,editPreset} from './presets.mjs';
import { openEntry } from './form.mjs';
import { splitSay, openRefund } from './share.mjs';
import { bookOf } from './split.mjs';
import { bookShut } from './lock.mjs';

export const CatIcon = ({ c, size }) => html`<span class=${cx('le-ci', 't-' + c.tint, size && 'sz-' + size)} aria-hidden="true"><${Icon} n=${c.icon} /></span>`;
export const CatLine = ({ g, top, onClick, more }) => html`<button type="button" class=${cx('le-cl', 't-' + g.cat.tint)} disabled=${!onClick} onClick=${onClick}><${CatIcon} c=${g.cat} size="s" /><span><b>${g.cat.name}</b><small>${Math.round(g.part * 100)}%${more ? '・' + more : ''}</small></span><em>${L.fmt(g.amount)}</em><i><u style=${{ width: (g.amount / top) * 100 + '%' }} /></i></button>`;
const MOVE = { icon: 'arrow-right', tint: 'gray', name: '轉帳' };
export const iconFor = (e) => (e.settle ? { icon: 'hand-coins', tint: 'gray', name: '還錢' } : e.adjust ? { icon: 'check-circle', tint: 'gray', name: '對帳調整' } : e.type === 'move' ? MOVE : e.refundOf ? { ...L.catOf(e.category, 'out'), icon: 'undo-2' } : L.catOf(e.category, e.type));
// 分帳的：清單上寫自己那一份，下面小字寫整筆多少；在帳本裡看的是整筆
export const Amount = ({ e, whole, money=L.fmt,account }) => {
  if(account&&e.type==='move'){
    const a=L.accOf(account),n=a&&L.accountDelta(e,a);
    if(n!=null)return html`<span class="le-a is-move"><b>${a.hide||L.veiled()?'••••':(n>0?'+':n<0?'−':'')+money(Math.abs(n),a.currency||L.base())}</b></span>`;
  }
  const cur = e.currency || L.base(), me = whole || !e.split ? e.amount : L.mine(e), v = cur === L.base() ? null : L.toBase(e, me), under = e.type==='move'&&e.targetAmount&&e.targetCur ? '→ '+money(e.targetAmount,e.targetCur) : me !== e.amount ? `整筆 ${money(e.amount, cur)}` : v != null ? money(v) : cur !== L.base() && !L.isPoint(cur) ? '沒有匯率' : ''; return html`<span class=${cx('le-a', 'is-' + e.type)}><b>${e.type === 'in' ? '+' : ''}${money(me, cur)}</b>${under && html`<small>${under}</small>`}</span>`; };

export const entryMenu = (e) => [
  { label: '改', icon: 'pencil-simple', run: () => openEntry({ id: e.id }) },
  !e.settle && !e.refundOf && !e.adjust && { label: '今天再記一筆', icon: 'copy', run: () => { const { type, amount, currency, rate, rateTo, category, categoryPath, account, to, title, note, projectId, shop, tags, need, split, payer, bookId } = e; L.save({ type, amount, currency, rate, rateTo, category, categoryPath, account, to, title, note, projectId, shop, tags, need, split, payer, bookId, date: today() }); toast(`再記一筆「${L.nameOf(e)}」`, { undo: true, icon: 'check-circle' }); } },
  e.account&&!e.adjust&&e.type!=='move'&&e.currency&&e.currency!==L.accOf(e.account)?.currency&&!L.veiled()&&!L.accOf(e.account)?.hide&&L.paidByMe(e)&&
    {label:'核對外幣入帳',icon:'arrow-left-right',run:()=>import('./posting-check.mjs').then(m=>m.openPostings(e.account,e.id))},
  !L.veiled()&&!e.secret&&!e.locked&&(e.receipt||e.invoice||e.items?.length>0)&&
    {label:'收據卡',icon:'receipt',run:()=>import('./voucher-card.mjs').then(m=>m.openTicket(e))},
  candidate(e)&&{label:'存為範本',icon:'copy',run:()=>editPreset(e)},
  e.type === 'out' && !L.isPoint(e.currency) && { label:'加入物品', icon:'package', run:()=>import('./items.mjs').then(m=>m.addItem(e)) },
  e.type==='out'&&!e.adjust&&!e.bookId&&!e.split&&!L.isPoint(e.currency)&&(e.claim||L.refunded(e.id)<e.amount)&&{label:'報銷申請',icon:'hand-coins',run:()=>import('./dues.mjs').then(m=>m.openClaim(e))},
  e.type === 'out' && L.refunded(e.id) < e.amount && { label: '退款', icon: 'undo-2', run: () => openRefund(e) },
  !e.fixId && !e.settle && !e.refundOf && !e.adjust && !e.bookId && { label: '變成固定收支', icon: 'repeat', run: () => import('./fixed.mjs').then((m) => m.openSub(null, { type: e.type, amount: e.amount, currency: e.currency, category: e.category, account: e.account, to: e.to, title: e.title, start: e.date })) },
  '-', { label: '刪除', icon: 'trash', danger: true, run: () => { if(!L.drop(e))return toast("請先核對訂單配對、退款或報銷紀錄。",{tone:"warn"}); toast(`刪除「${L.nameOf(e)}」`, { undo: true, icon: 'trash' }); } }
].filter(Boolean);
export function Entry({ e, day, year, detail, book, money, account }) {
  const date=L.accountDay(e,account);
  const own = !book && e.bookId && bookOf(e.bookId); if (own && bookShut(own)) return html`<div class="le-row"><button type="button" class="le-row-b" onClick=${() => { location.hash = '#/ledger/book/' + own.id; }}><${CatIcon} c=${{ icon: 'lock', tint: 'gray' }} /><span class="le-row-t"><b>私密帳本</b><small>上鎖了</small></span></button></div>`;
  if (book && book.role === 'view') return html`<div class="le-row is-still"><${CatIcon} c=${iconFor(e)} /><span class="le-row-t"><b translate=${e.title?'no':null}>${L.nameOf(e)}</b><small>${[e.split && splitSay(e), e.note].filter(Boolean).join('・')}</small></span><${Amount} e=${e} whole /></div>`;
  const c = iconFor(e), press = usePress((at) => menu(at, entryMenu(e), { title: L.nameOf(e) }), () => openEntry({ id: e.id })), a = L.accOf(e.account), b = L.accOf(e.to), when = day && (year?date:`${+date.slice(5, 7)}/${+date.slice(8)}`);
  const sub = detail ? [when,detail].filter(Boolean).join('・') : [when, e.type === 'move' ? (a && b ? `${titleOf(a)} → ${titleOf(b)}` : a ? titleOf(a) : b ? titleOf(b) : '') : [!book && e.bookId && bookOf(e.bookId) && titleOf(bookOf(e.bookId)), e.title && c.name, ...(e.categoryPath||[]).filter(x=>x!==e.title), e.shop, !e.split && a && titleOf(a)].filter(Boolean).join('・'), e.split && splitSay(e), ...(e.tags || []).slice(0, 3).map((x) => '#' + x), e.note].filter(Boolean).join('・'), gone = e.type === 'out' ? L.refunded(e.id) : 0;
  return html`<button type="button" class="le-row" ...${press}><${CatIcon} c=${c} /><span class="le-row-t"><b translate=${e.title?'no':null}>${L.nameOf(e)}</b>${sub && html`<small class=${detail?'le-found-detail':null} translate=${detail?'no':null}>${sub}</small>`}</span>${gone > 0 && html`<span class="le-tagb">${gone >= e.amount ? '全退' : '退一部分'}</span>`}${(e.receipt || e.invoice || e.fixId) && html`<${Icon} n=${e.receipt ? 'paperclip' : e.invoice ? 'receipt' : 'repeat'} />`}<${Amount} e=${e} account=${account} money=${money} whole=${!!book} /></button>`;
}

/** 月份切換：左右一個月，點名稱挑別的月份 */
export function MonthNav({ m, go, full, compact }) {
  const now = L.monthKey(), pick = (e) => popover(e.currentTarget, ({ close }) => html`<${Months} m=${m} go=${(x) => { close(); go(x); }} />`, { width: 260 });
  return html`<span class="le-mn"><${IconBtn} n="caret-left" size="s" label="上個月" onClick=${() => go(L.stepMonth(m, -1))} /><button type="button" onClick=${pick}>${compact?m.replace('-','.'):full?`${m.slice(0,4)} 年 ${+m.slice(5)} 月`:L.monthName(m)}</button><${IconBtn} n="caret-right" size="s" label="下個月" disabled=${m >= now} onClick=${() => go(L.stepMonth(m, 1))} /></span>`;
}
function Months({ m, go }) {
  const now = L.monthKey(), [y, setY] = useState(+m.slice(0, 4));
  return html`<div class="le-ms"><header><${IconBtn} n="caret-left" size="s" label="前一年" onClick=${() => setY(y - 1)} /><b>${y}年</b><${IconBtn} n="caret-right" size="s" label="後一年" disabled=${y >= +now.slice(0, 4)} onClick=${() => setY(y + 1)} /></header><div>${Array.from({ length: 12 }, (_, i) => { const k = `${y}-${String(i + 1).padStart(2, '0')}`; return html`<button type="button" key=${k} disabled=${k > now} class=${k === m ? 'is-on' : ''} onClick=${() => go(k)}>${i + 1}月</button>`; })}</div></div>`;
}

/** 預算條：深色是花掉的，小線是照天數今天該到哪裡 */
export const Bar = ({ b, thin }) => { if(b.miss)return null; const p = Math.min(1, b.used / b.amount); return html`<div class=${cx('le-bar', thin && 'is-thin', b.over ? 'is-over' : p > b.pace + 0.12 && 'is-fast')} role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(p * 100)} aria-label="預算用了多少"><i style=${{ width: p * 100 + '%' }} />${b.pace > 0 && b.pace < 1 && html`<u style=${{ left: b.pace * 100 + '%' }} title="今天的位置" />`}</div>`; };
export const budgetSay = (b) => b.miss?'待核對匯率':(b.over ? `超過 ${L.fmt(-b.left)}` : `還剩 ${L.fmt(b.left)}${b.day ? `・一天約 ${L.fmt(b.daily)}` : ''}`);

/** 修改前重讀當期版本，防止舊面板誤記下一期。 */
export function canChangeSub(s){
  if(s?.kind==='sub'&&!s.archived&&L.editable(s)&&store.peek(s.id)===s)return true;
  toast('這期帳單已變動，請重新確認。');
  return false;
}
export async function recordDue(s,{review=false}={}){
  if(!canChangeSub(s))return;
  if(s.service||s.autoBlocked||(s.type!=='move'&&(review||L.possibleCharges()(s).length))){
    if(s.type==='move')return (await import('./fixed.mjs')).openSub(s.id);
    const {payPlan}=await import('./scheduled-form.mjs');
    if(canChangeSub(s))payPlan(s);
    return;
  }
  try{
    const e=L.settle(s.id,{expected:s});
    if(e)toast(`記下「${L.nameOf(s)}」`,{undo:true,icon:'check-circle'});
    else toast('這一次已經記過了');
  }catch(e){toast(e.message);}
}
export function Due({money=L.fmt,review=false,list=L.waitingPlans()}={}) {
  const [n,more]=useMore(list.length,24);
  if(!list.length)return null;
  function skip(s){
    if(!canChangeSub(s))return;
    L.settle(s.id,{skip:true,expected:s});
    toast(`這次不記「${L.nameOf(s)}」`,{undo:true});
  }
  return html`<section class="le-due">${list.slice(0,n).map(s=>html`<div key=${s.id}>
    <${CatIcon} c=${iconFor(s)} />
    <span class="le-row-t"><b>${L.nameOf(s)}</b><small>
      ${review?s.next:s.next===today()?'今天':`${+s.next.slice(5,7)}/${+s.next.slice(8)} `}到期・${money(L.expectedAmount(s),s.currency)}
    </small>${s.autoBlocked&&html`<small>請核對這筆安排</small>`}</span>
    ${!review&&html`<${Btn} size="s" kind="plain" onClick=${()=>skip(s)}>跳過</${Btn}>`}
    <${Btn} size="s" onClick=${()=>recordDue(s,{review})}>${review||s.autoBlocked?'核對':'記下來'}</${Btn}>
  </div>`)}</section>${more}`;
}
