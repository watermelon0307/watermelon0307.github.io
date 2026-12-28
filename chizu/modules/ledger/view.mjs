import {Toolbox} from './toolbox.mjs';
import {masked} from './bank-model.mjs';
// 起司錢包。#/ledger 起司錢包、/list 明細、/stats 分析（?v=year 一年、?v=flow 現金流）、/budget 預算與存錢目標、/fixed 固定（?t=sub 訂閱、?t=plan 分期）、/accounts 帳戶、/acc/<id> 一個帳戶、/books 共同帳本、/book/<id> 一本、#/ledger/<id> 直接打開那一筆
import { html, useState, useEffect, useRef, useLayoutEffect, useMemo, signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { me } from '../../core/account.mjs';
import { settings } from '../../core/settings.mjs';
import {walletSyncLabel} from '../sync/wallet-access.mjs';
import { today, addDays, daysOf, startOfWeek, fmtDate, WEEK } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, IconBtn, Chip, Search, Empty, AreaLock, reduced } from '../../core/ui.mjs';
import {areaOf,readState} from '../../core/privacy.mjs';
import { usePlace } from '../../ai/place.mjs';
import * as L from './data.mjs';
import { EntryPages } from './records.mjs';
import { MonthNav, Bar, budgetSay, Due, CatLine } from './parts.mjs';
import { openEntry } from './form.mjs';
import { openCats, openPrefs } from './manage.mjs';
import { Capture, importInvoices, ImportHub } from './capture.mjs';
import { Wallet, sections, homePrice } from './home.mjs';
import { Gate } from './gate.mjs';
import { lock, shut, close as closeLock, bookShut, anySeparate } from './lock.mjs';

import { MoneyBar, MyWallet, themeClass, themeStyle, Links, currentPage } from './navigation.mjs';

import {Presets} from './presets.mjs';
import {shown,tintOf} from './card-face.mjs';
import {screen,action,openAccount,pickStatement,viewImports,exportLedger,receiveNote,openSafe} from './deferred.mjs';

const Invoices=screen(()=>import('./vouchers.mjs'),'Invoices');
const GiftCards=screen(()=>import('./vouchers.mjs'),'GiftCards');
const Orders=screen(()=>import('./orders.mjs'),'Orders');
const Bills=screen(()=>import('./planned.mjs'),'Bills');
const Income=screen(()=>import('./planned.mjs'),'Income');
const Flow=screen(()=>import('./year.mjs'),'Flow');
const editPlan=action(()=>import('./scheduled-form.mjs'),'editPlan');
const BankMatch=screen(()=>import('./bank-match.mjs'),'BankMatch');
const Review=screen(()=>import('./review.mjs'),'Review');
const Credit=screen(()=>import('./credit.mjs'),'Credit');
const BankWallet=screen(()=>import('./bank.mjs'),'BankWallet');
const addBank=action(()=>import('./bank.mjs'),'addBank');
const Dues=screen(()=>import('./dues.mjs'),'Dues');
const Recycle=screen(()=>import('./recycle.mjs'),'Recycle');
const Accounts=screen(()=>import('./accounts.mjs'),'Accounts');
const AccountPage=screen(()=>import('./accounts.mjs'),'AccountPage');
const Books=screen(()=>import('./books.mjs'),'Books');
const BookPage=screen(()=>import('./books.mjs'),'BookPage');
const editBook=action(()=>import('./books.mjs'),'editBook');
const Costs=screen(()=>import('./costs.mjs'),'Costs');
const Gallery=screen(()=>import('./report-gallery.mjs'),'Gallery');
const Desk=screen(()=>import('./desk.mjs'),'Desk');
const Items=screen(()=>import('./items.mjs'),'Items');
const SpendingMap=screen(()=>import('./places.mjs'),'SpendingMap');
const Journal=screen(()=>import('./journal.mjs'),'Journal');
const Funds=screen(()=>import('./funds.mjs'),'Funds');
const editFund=action(()=>import('./funds.mjs'),'editFund');
const openFund=action(()=>import('./funds.mjs'),'openFund');
const openOne=action(()=>import('./subs.mjs'),'openOne');
const Closing=screen(()=>import('./closing.mjs'),'Closing');
const Stats=screen(()=>import('./stats.mjs'),'Stats');
const Budget=screen(()=>import('./budget.mjs'),'Budget');
const Fixed=screen(()=>import('./fixed.mjs'),'Fixed');
const openSub=action(()=>import('./fixed.mjs'),'openSub');
const MoneyWidgets=screen(()=>import('./widget-gallery.mjs'),'MoneyWidgets');
const Audit=screen(()=>import('./audit.mjs'),'Audit');
const Rules=screen(()=>import('./rules.mjs'),'Rules');
const WalletUsage=screen(()=>import('./wallet-usage.mjs'),'WalletUsage');
const Security=screen(()=>import('./security.mjs'),'Security');
const BankRoom=screen(()=>import('./bank-room.mjs'),'BankRoom');

const SUB = { closing:'月度核對',map:'消費地圖',presets:'交易範本',room:'起司銀行',usage:'會員與虹幣',security:'資料與安全',rules:'財務自動化',audit:'操作歷史',invoices:'發票管理',giftcard:'禮品卡與交通卡',orders:'購物管家',bills:'待繳帳單',income:'收入管理',forecast:'未來現金流',toolbox:'工具箱',match:'銀行對帳',review:'待確認帳單',import:'匯入中心', bank:'我的銀行卡',credit:'信用卡帳單', widgets:'錢包小組件', library:'報表庫', dues:'借還與報銷', recycle:'錢包回收站', budget:'預算管理', fixed:'固定收支', books:'我的帳本', funds:'起司存錢罐', journal:'消費手帳', items:'物品管理', costs:'專案成本', desk:'AI 財務工作台' };
const AT = ['list','stats','accounts','me', ...Object.keys(SUB)], KEEP = ['cat', 'acc', 'project', 'tag', 'shop', 'need', 'fixed'];
export default function Ledger(p) { return shut() ? html`<${Page} class=${themeClass()} style=${themeStyle()} title="起司錢包"><${Gate} /></${Page}>` : html`<${Open} ...${p} />`; }
function Open({ path, query }) {
  // 每個錢包窗格各自保存首頁那一行，換身分、重新上鎖或離開錢包即釋放。
  const draft = useMemo(()=>signal(null),[me.value.id,lock.value]);
  const pane = usePane(), page = ['acc','book'].includes(path[0]) ? path[0] : null;
  const keep = Object.fromEntries(KEEP.map(k => [k, query[k]]).filter(([,v]) => v));
  const tab = AT.includes(path[0]) ? path[0] : Object.keys(keep).length ? 'list' : 'home';
  const month = ['journal','presets'].includes(tab) && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(query.day||'') ? L.monthKey(query.day) : query.m;
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') && month <= L.monthKey() && month >= '1000-01' ? month : L.monthKey();
  const at = (t,q={}) => {
    const s = new URLSearchParams(Object.entries({ ...(m !== L.monthKey() && {m}), ...q }).filter(([,x]) => x)).toString();
    return '#/ledger' + (t === 'home' ? '' : '/' + t) + (s ? '?' + s : '');
  };
  const goM = x => pane.go(at(tab,{...keep,m:x===L.monthKey()?null:x,...(['journal','map'].includes(tab) && {book:query.book}),...(tab==='costs' && {id:query.id})}),{replace:true});
  useEffect(() => { const id = path[0]; if (!page && id && !AT.includes(id) && store.has(id)) { const o = store.peek(id); if (o.kind === 'account' || o.kind === 'lbook') { pane.go(`#/ledger/${o.kind === 'account' ? 'acc' : 'book'}/${id}`, { replace: true }); return; } pane.go(o.kind === 'fund' ? '#/ledger/funds' : '#/ledger/list' + (o.date && L.monthKey(o.date) !== L.monthKey() ? '?m=' + L.monthKey(o.date) : ''), { replace: true }); if (o.kind === 'expense') openEntry({ id }); else if (o.kind === 'fund') openFund(id); else if (o.kind === 'sub') (L.asOf(o) === 'fixed' ? openSub : openOne)(id); } if (query.new != null) { pane.go('#/ledger', { replace: true }); openEntry(query.new === 'in' || query.new === 'move' ? { type: query.new } : {}); } }, [path[0], query.new]);
  usePlace({ title: '起司錢包', ids: [] }); const [find, setFind] = useState(false), [q, setQ] = useState(''), veil = settings.get('ledger.veil', false);
  const more = () => [
    { label:'全部工具',icon:'layout-grid',run:()=>pane.go(at('toolbox')) },
    { label:'銀行卡包',icon:'credit-card',run:()=>pane.go(at('bank')) },
    ...sections.map(([t,label,icon,q])=>({label,icon,run:()=>pane.go(at(t,q))})),
    { label:'報表庫', icon:'chart-column', run:()=>pane.go(at('library')) },
    { label:'預算管理', icon:'wallet', run:()=>pane.go(at('budget')) },
    { label:'從收據、對話或通知記帳',icon:'mail',run:()=>receiveNote() },
    { label:'固定收支', icon:'repeat', run:()=>pane.go(at('fixed')) }, '-',
    { label: veil ? '顯示金額' : '遮住金額', icon: veil ? 'eye' : 'eye-off', run: () => settings.set('ledger.veil', veil ? undefined : true) }, (lock.peek().on||anySeparate()) && { label: '現在上鎖', icon: 'lock', run: closeLock }, { label: '隱私與備份', icon: 'shield-check', run: openSafe }, {label:'錢包回收站',icon:'trash',run:()=>pane.go(at('recycle'))}, '-', { label: '分類', icon: 'shapes', run: () => openCats('out') }, { label: '幣別和每月從幾號算', icon: 'sliders-horizontal', run: openPrefs }, { label: '到期提醒', icon: 'bell', run: () => pane.go('#/settings/alerts') }, '-', { label: '匯入帳單', hint: 'CSV、Excel、PDF、JSON', icon: 'upload', run: () => pickStatement() }, { label:'帳單匯入紀錄',icon:'history',run:()=>viewImports() }, { label: '匯入電子發票明細', icon: 'receipt', run: importInvoices }, { label: '匯出', icon: 'download', run: () => exportLedger() }].filter(Boolean);
  const focus=useMemo(()=>['bank','credit','match','costs'].includes(tab)?signal(null):null,[tab,query.id]);
  const bankId=useMemo(()=>tab==='bank'?signal(query.id):null,[tab,query.id]);
  const bookId=page==='book'?path[1]:['journal','map','presets'].includes(tab)?query.book:null;
  const calendar=useMemo(()=>tab==='journal'?signal(null):null,[tab,bookId,m,query.day]);
  const foot=html`<${MoneyBar} calendar=${calendar} tab=${page||tab} at=${at} m=${m} day=${tab==='presets'?query.day:null} account=${page==='acc'?path[1]:!page&&!bookId&&['list','presets'].includes(tab)?keep.acc:null} bookId=${bookId} focus=${focus}/>`;
  if (page) { const source=store.get(path[1]),o=source?.kind===(page==='book'?'lbook':'account')?source:null, lockedBook = page === 'book' && bookShut(o),jacket=page==='book'&&!lockedBook&&!o?.deletedAt&&o?.jacket; return html`<${Page} class=${themeClass(jacket)} style=${themeStyle(jacket)} foot=${!lockedBook&&o&&!o.deletedAt?foot:null} title=${lockedBook?'私密帳本':o && !o.deletedAt ? titleOf(o) : page === 'acc' ? '帳戶' : '共同帳本'} back=${() => pane.go(page === 'acc' ? '#/ledger/accounts' : '#/ledger/books')}>${lockedBook ? html`<${Gate} say="這本帳上鎖了" key=${o.id} bookId=${o.id} />` : page === 'acc' ? html`<${AccountPage} key=${path[1]} id=${path[1]} />` : html`<${BookPage} key=${path[1]} id=${path[1]} />`}</${Page}>`; }
  const search = tab === 'list' || tab === 'home';
  const add = {
    bills:['加費用',()=>editPlan('out')],income:['預計收入',()=>editPlan('in')],
    budget:['記一筆',()=>openEntry()],
    fixed: [({ sub:'加訂閱', plan:'加分期' })[query.t] || '加固定',()=>openSub(null,['sub','plan'].includes(query.t)?{as:query.t}:{})],
    bank:['新增銀行卡',async()=>{
      const item=await addBank();
      if(item?.id)bankId.value=item.id;
    }],
    accounts: ['加帳戶',()=>openAccount()], funds:['加目標',()=>editFund()],
    books:['開一本',()=>editBook(null,id=>pane.go('#/ledger/book/'+id))]
  }[tab];
  const monthly = tab==='closing'||(tab==='map'&&query.span!=='all')||tab==='income'||tab === 'list' || tab === 'budget' || tab === 'journal' || tab === 'costs' || (tab === 'stats' && (!query.v || query.v === 'month'));
  const addLabel = tab==='bank'
    ? html`<span class="le-bank-add-full">${add[0]}</span><span class="le-bank-add-short">新增</span>`
    : add?.[0];
  const actions = html`${search && html`<${IconBtn} n="search" label="找收支" on=${find} onClick=${()=>{setFind(!find);setQ('');}}/>`}
    ${tab==='stats'&&monthly&&html`<${Btn} class="le-page-add le-month-review" size="s" icon="calendar-check" title="月度核對" aria-label="月度核對" onClick=${()=>pane.go(at('closing'))}>月度核對</${Btn}>`}
    ${add && html`<${Btn} kind="primary" icon="plus" class="le-page-add" title=${add[0]} aria-label=${add[0]} onClick=${add[1]}>${addLabel}</${Btn}>`}`;
  const tabs = search && find ? html`<div class="le-find-controls"><${Search} auto value=${q} onInput=${setQ} placeholder="名稱、店家、標籤、備註" /><${Btn} kind="plain" onClick=${()=>{setFind(false);setQ('');}}>取消</${Btn}>
      ${!q.trim()&&html`<small class="cz-dim">用空格組合條件，例如「2026.12 書店」。</small>`}
    </div>` :
    monthly ? html`<${MonthNav} compact=${tab==='closing'} full m=${m} go=${goM} />` : null;
  const main = () => {
    if (search && find && q.trim()) return html`<${Found} q=${q}/>`;
    switch(tab) {
      case 'invoices':return html`<${Invoices} at=${at}/>`;
      case 'giftcard':return html`<${GiftCards}/>`;
      case 'orders':return html`<${Orders} at=${at} query=${query}/>`;
      case 'bills':return html`<${Bills} at=${at} payable=${query.t==='payable'}/>`;
      case 'usage':return html`<${WalletUsage}/>`;
      case 'security':return html`<${Security} at=${at}/>`;
      case 'presets':return html`<${Presets} bookId=${query.book} day=${query.day} account=${!bookId?keep.acc:null}/>`;
      case 'rules':return html`<${Rules} at=${at}/>`;
      case 'audit':return html`<${Audit} at=${at}/>`;
      case 'income':return html`<${Income} at=${at} m=${m}/>`;
      case 'forecast':return html`<${Flow}/>`;
      case 'toolbox':return html`<${Toolbox} at=${at}/>`;
      case 'dues':return html`<${Dues} tab=${query.t}/>`;
      case 'me':return html`<${MyWallet} at=${at} sections=${sections}/>`;
      case 'recycle':return html`<${Recycle}/>`;
      case 'closing': return html`<${Closing} key=${m} m=${m} at=${at}/>`;
      case 'stats': return html`<div class="le-main le-analysis"><${Links} at=${at} label="財務分析" links=${[sections[7],['income','收入管理','banknote'],['forecast','未來現金流','chart-line'],['library','報表庫','chart-column'],sections[6],['budget','預算管理','wallet']]}/><${Stats} m=${m} v=${query.v} y=${query.y} /></div>`;
      case 'budget': return html`<${Budget} m=${m} />`;
      case 'fixed': return html`<${Fixed} t=${query.t} />`;
      case 'match':return html`<${BankMatch} focus=${focus} at=${at} query=${query}/>`;
      case 'review':return html`<${Review} at=${at} query=${query}/>`;
      case 'import':return html`<${ImportHub} at=${at}/>`;
      case 'credit':return html`<${Credit} focus=${focus} at=${at} query=${query}/>`;
      case 'room':return html`<${BankRoom} at=${at}/>`;
      case 'bank':return html`<${BankWallet} bankId=${bankId} focus=${focus} at=${at} query=${query}/>`;
      case 'accounts': return html`<${Accounts} at=${at} />`;
      case 'books': return html`<${Books} />`;
      case 'funds': return html`<${Funds} standalone />`;
      case 'map': return html`<${SpendingMap} m=${m} query=${query} at=${at} />`;
      case 'journal': return html`<${Journal} calendar=${calendar} m=${m} query=${query} at=${at} />`;
      case 'costs': return html`<${Costs} focus=${focus} m=${m} query=${query} at=${at}/>`;
      case 'desk': return html`<${Desk} at=${at}/>`;
      case 'widgets':return html`<${MoneyWidgets} seed=${query.tile}/>`;
      case 'library':return html`<${Gallery} m=${m} at=${at} query=${query}/>`;
      case 'items': return html`<${Items} query=${query} at=${at} />`;
      case 'list': return html`<div class="le-main">
        <nav class="le-links" aria-label="核對帳單">
          ${[['review','待確認','inbox'],['match','銀行對帳','check-circle'],['import','匯入中心','upload']].map(([key,label,icon])=>html`<button type="button" key=${key} onClick=${()=>pane.go(at(key))}><${Icon} n=${icon}/>${label}</button>`)}
        </nav>
        <nav class="le-links" aria-label="帳單工具">
          <button type="button" onClick=${()=>pane.go(at('journal'))}><${Icon} n="calendar-days"/>消費日曆</button>
          <button type="button" onClick=${()=>pane.go(at('orders'))}><${Icon} n="shopping-bag"/>購物訂單</button>
          <button type="button" onClick=${()=>pane.go(at('items'))}><${Icon} n="boxes"/>物品管理</button>
          <button type="button" onClick=${()=>pickStatement()}><${Icon} n="upload"/>匯入帳單</button>
        </nav>
        <${Records} m=${m} keep=${keep} at=${at} /></div>`;
      default: return html`<${Wallet} draft=${draft} m=${m} at=${at} goM=${goM} accounts=${L.accounts().length?html`<${Accs} home at=${at}/>`:null} />`;
    }
  };
  return html`<${Page} key=${tab} class=${themeClass()} style=${themeStyle()} title=${(tab==='fixed'&&query.t==='sub'?'訂閱管家':SUB[tab])||({list:'帳單',stats:'分析',accounts:'資產',me:'我的錢包'})[tab]||'小金庫'} foot=${foot} back=${SUB[tab]?()=>pane.go(at((tab==='review'||tab==='match')&&query.closing===m?'closing':currentPage(tab))):undefined}
    sub=${tab!=='home'&&tab!=='room'&&(!!settings.get('sync.to')||readState(areaOf('money'))!=='off')&&html`<${AreaLock} area="money" locationLabel=${walletSyncLabel()} />`} more=${more} actions=${actions} tabs=${tabs}>${main()}</${Page}>`;
}

// 找的時候不分月份，全部一起找
function Found({ q }) {
  const l = L.pick({ search:q }), t = L.total(l), start=useRef();
  useLayoutEffect(()=>{
    const scroll=start.current?.closest('.cz-pb');
    if(scroll)scroll.scrollTop=0;
  },[q]);
  if (!l.length) return html`<div ref=${start}><${Empty} face="search" icon="search" title="找不到這樣的收支" text="試著少輸入一個詞，或用空格分開店家和品名。" /></div>`;
  const missingAll=t.miss>0&&t.miss===l.filter(e=>e.type!=='move').length;
  return html`<div class="le-main" ref=${start}><div class="le-tags" role="status"><span class="cz-side">${l.length} 筆${missingAll?'':`・支出 ${L.fmt(t.out)}`}${t.in ? `・收入 ${L.fmt(t.in)}` : ''}</span></div>
    ${t.miss>0&&html`<p class="cz-dim" role="status">有 ${t.miss} 筆外幣還沒設匯率，沒有算進來</p>`}
    <${EntryPages} key=${q} list=${l} search=${q}/></div>`;
}
function Records({ m, keep, at }) {
  const pane = usePane(), [from, to] = L.monthSpan(m), all = L.pick({ from, to }), list = L.pick({ from, to, cat: keep.cat, account: keep.acc, project: keep.project, tag: keep.tag, shop: keep.shop, ...(keep.need && { need: keep.need === '1' }), ...(keep.fixed && { fixed: keep.fixed === '1' }), ...(keep.project && { from: undefined, to: undefined }) }), wide = pane.size === 'wide', cats = L.byCat(all).slice(0, 6), any = store.count('expense') > 0, tags = [keep.cat && L.catOf(keep.cat).name, keep.acc && titleOf(L.accOf(keep.acc) || {}), keep.project && titleOf(store.get(keep.project) || {}), keep.tag && '#' + keep.tag, keep.shop, keep.need && (keep.need === '1' ? '必要' : '想要'), keep.fixed && (keep.fixed === '1' ? '固定支出' : '浮動支出')].filter(Boolean);
  const main = html`<div class="le-main">${!tags.length && html`<${Capture} />`}${!tags.length && html`<${Sum} m=${m} list=${all} />`}${!tags.length && html`<${Accs} at=${at} />`}${!tags.length && m === L.monthKey() && html`<${Due} />`}
    ${tags.length > 0 && html`<div class="le-tags">${tags.map((t) => html`<${Chip} key=${t} on onRemove=${() => pane.go(at('list'), { replace: true })}>${t}</${Chip}>`)}${keep.acc && L.accOf(keep.acc) && html`<${Btn} size="s" kind="plain" icon="pencil-simple" onClick=${() => openAccount(keep.acc)}>改帳戶</${Btn}>`}<span class="cz-side">${L.fmt(L.total(list).out)}・${list.length} 筆</span></div>`}
    <${EntryPages} key=${JSON.stringify([m,keep])} list=${list} account=${keep.acc}/>
    ${!list.length && html`<${Empty} face="empty" icon="receipt" title=${any ? (tags.length ? '這個月沒有符合的紀錄' : `${L.monthName(m)}還沒有紀錄`) : '還沒有收支紀錄'} text=${any ? '' : '在上面打「午餐 120」試試看。'} action=${!tags.length && html`<${Btn} kind="primary" icon="plus" onClick=${() => openEntry({ date: m === L.monthKey() ? today() : to })}>記一筆</${Btn}>`} />`}</div>`;
  if (!wide || !all.length) return main;
  return html`<div class="le-two">${main}<aside><${Calendar} from=${from} to=${to} list=${all} /><section class="le-card"><header><h2>花在哪裡</h2><${Btn} size="s" kind="plain" onClick=${() => pane.go(at('stats'))}>看分析</${Btn}></header>${cats.map((g) => html`<${CatLine} key=${g.cat.name} g=${g} top=${cats[0].amount} onClick=${() => pane.go(at('list', { cat: g.cat.id }), { replace: true })} />`)}</section></aside></div>`;
}

function Sum({ m, list }) {
  const pane = usePane(), t = L.total(list), b = L.budgetOf('all', m), now = m === L.monthKey();
  return html`<section class="le-sum"><div><p>${L.monthName(m)}支出</p><b>${L.fmt(t.out)}</b></div><dl><div><dt>收入</dt><dd>${L.fmt(t.in)}</dd></div><div><dt>結餘</dt><dd class=${t.net < 0 ? 'is-neg' : ''}>${L.fmt(t.net)}</dd></div></dl>
    ${b ? html`<button type="button" class="le-sum-b" onClick=${() => pane.go('#/ledger/budget' + (now ? '' : '?m=' + m))}><${Bar} b=${b} /><span>${budgetSay(b)}</span><small>預算 ${L.fmt(b.amount)}</small></button>` : now && list.length > 0 && html`<button type="button" class="le-link" onClick=${() => pane.go('#/ledger/budget')}>設這個月的預算</button>`}
    ${t.miss > 0 && html`<button type="button" class="le-link" onClick=${openPrefs}>有 ${t.miss} 筆外幣還沒設匯率，沒有算進來</button>`}</section>`;
}
function Accs({at,home}){
  const pane=usePane(),list=L.accounts().filter(a=>!L.isPoint(a.currency));
  if(!list.length)return null;
  return html`<section class="le-card le-home-accounts">
    <header><h2>我的帳戶</h2>
      <${Btn} kind="plain" size="s" iconEnd="caret-right" onClick=${()=>pane.go(at('accounts'))}>全部帳戶</${Btn}>
    </header>
    <div class="le-accs" role="group" aria-label="帳戶">${list.slice(0,4).map(a=>{
      const b=L.balance(a),hint=[!a.hide&&!L.veiled()&&masked(a)||L.ACC.find(t=>t.id===a.type)?.name,a.currency!==L.base()&&a.currency].filter(Boolean).join(' · ');
      return html`<button type="button" key=${a.id} class=${'t-'+tintOf(a)} onClick=${()=>pane.go(at('list',{acc:a.id}))}>
        <i><${Icon} n=${L.accIcon(a)}/></i><span translate=${a.title?'no':null}>${titleOf(a)}</span><b class=${b<0&&!a.hide&&!L.veiled()?'is-neg':''}>${home?homePrice(b,a.currency,a.hide,!!a.currency):shown(a,b)}</b><small>${hint}</small>
      </button>`;
    })}</div>
  </section>`;
}
/** 一個月每天花多少：越多越深，點一天跳到那天 */
function Calendar({ from, to, list }) {
  const w = settings.get('week.first', 1), days = daysOf(startOfWeek(from, w), addDays(startOfWeek(to, w), 6)), by = new Map(L.byDay(list.filter((e) => e.type === 'out')).map(([d, l]) => [d, L.total(l).out])), top = Math.max(...by.values(), 1), T = today(), jump = (d) => { const i = L.byDay(list).findIndex(([x]) => x === d); document.querySelectorAll('.le-day')[i]?.scrollIntoView({ behavior: reduced.peek() ? 'auto' : 'smooth', block: 'start' }); };
  return html`<section class="le-card le-cal"><div>${Array.from({ length: 7 }, (_, i) => html`<span key=${i}>${WEEK[(w + i) % 7]}</span>`)}${days.map((d) => { const v = by.get(d) || 0; return d < from || d > to ? html`<i key=${d} />` : html`<button type="button" key=${d} disabled=${!v} class=${d === T ? 'is-today' : ''} style=${{ '--p': v ? 10 + Math.round(Math.sqrt(v / top) * 62) + '%' : '0%' }} aria-label=${`${fmtDate(d)}${v ? '，' + L.fmt(v) : ''}`} title=${v ? L.fmt(v) : ''} onClick=${() => jump(d)}>${+d.slice(8)}</button>`; })}</div></section>`;
}
