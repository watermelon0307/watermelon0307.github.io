import {unlinked,sameCurrency} from './unlinked.mjs';
import {openAssign} from './deferred.mjs';
import {homePrice} from './short-price.mjs';
import {netPosition} from './position.mjs';
import {BankFields} from './bank-fields.mjs';
import {isBank,bankType,linkedId,masked} from './bank-model.mjs';
import { DateCopy } from './handoff.mjs';
import { Snapshots, PositionGroups } from './assets.mjs';
import { bookShut, shut } from './lock.mjs';
import { Currency } from './currency-select.mjs';
// 帳戶：淨值、分組、封面、對帳、以前的餘額、信用卡帳單、點數。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, addMonths, diffDays, fmtDate, fmtShort } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { coins } from '../../core/account.mjs';
import { Cover, shown, tintOf } from './card-face.mjs';
export { Cover, shown, tintOf, illustration, TINTS } from './card-face.mjs';
import { CardEditor, openCard } from './card-editor.mjs';
import { useSaveCard } from './card-photo.mjs';
import { Btn, IconBtn, Icon, DateField, Input, Check, Select, Seg, Field, Toggle, Options, Empty, sheet, menu, confirm, toast, useSort, moveIn, cx } from '../../core/ui.mjs';
import { LineChart } from '../../charts/index.mjs';
import * as L from './data.mjs';
import * as P from './split.mjs';
import {moneyValue} from './calc.mjs';
import {currentDay} from './rollover.mjs';
import {atAccount} from './account-dates.mjs';
import { Entry, MonthNav } from './parts.mjs';
import { EditSession, openEntry } from './form.mjs';

const kindName = (a) => L.ACC.find((x) => x.id === a.type)?.name || '', cur = (a) => a.currency || L.base();
/** 每天結束時的餘額。先算好起點再往後加，不用每天重算 */
export function track(a, from, to) {
  let v = L.balance(a, addDays(from, -1));
  const d=new Map(),c=cur(a);
  for(const e of atAccount(store.all('expense'),a.id)){
    const date=L.accountDay(e,a.id);
    if(date<from||date>to||!L.readable(e)||!L.paidByMe(e))continue;
    const n=L.accountDelta(e,a);
    if(n!=null)d.set(date,(d.get(date)||0)+n);
  }
  const out = [], days = diffDays(from, to), step = Math.max(1, Math.round(days / 90)); for (let i = 0; i <= days; i++) { const k = addDays(from, i); v += d.get(k) || 0; if ((days - i) % step === 0) out.push({ date: k, value: L.round(v, c) }); } return out;
}
function signedDelta(e,a){
  if(a.hide||L.veiled())return '••••';
  const delta=L.accountDelta(e,a);
  return delta==null?'待核對匯率':(delta>0?'+':delta<0?'−':'')+L.fmt(Math.abs(delta),cur(a));
}
function firstDay(list){
  let first=today();
  const all=store.all('expense');
  for(const a of list)for(const e of atAccount(all,a.id)){
    const day=L.accountDay(e,a.id);
    if(day<first&&L.readable(e))first=day;
  }
  return first;
}

function AssetTabs({at}) {
  const pane=usePane();
  return html`<nav class="le-links le-asset-links" aria-label="資產工具">
    ${[['bills','待繳帳單','calendar-clock'],['funds','存錢罐','piggy-bank'],['fixed','訂閱','repeat',{t:'sub'}],['fixed','分期','calendar-days',{t:'plan'}],['dues','借還與報銷','hand-coins']].map(([tab,name,icon,q])=>html`<button type="button" key=${name} onClick=${()=>pane.go(at(tab,q))}><${Icon} n=${icon}/><span>${name}</span></button>`)}
  </nav>`;
}
export {netPosition,bookDue} from './position.mjs';
export function Accounts({at}) {
  const pane = usePane(), all = L.accounts(true), on = all.filter((a) => !a.closed), money = on.filter((a) => !L.isPoint(a.currency)), pts = on.filter((a) => L.isPoint(a.currency)), off = all.filter((a) => a.closed), position=netPosition(), {owe,worth:w}=position, veil = L.veiled(), stacked=settings.get('ledger.stack',true);
  const tabs=html`<${AssetTabs} at=${at}/>`;
  const G = new Map(); for (const a of money) { const g = a.group || { card: '信用卡', due: '借貸' }[a.type] || '現金與存款'; G.set(g, [...(G.get(g) || []), a]); } const order = ['現金與存款', '信用卡', '借貸'], names = [...G.keys()].sort((x, y) => (order.indexOf(x) + 1 || 1.5) - (order.indexOf(y) + 1 || 1.5));
  const count=unlinked().length;
  const link=count>0&&html`<button type="button" class="le-assign-start" onClick=${()=>openAssign()}>
    <${Icon} n="wallet"/><span><b>補上帳戶</b><small>${count} 筆收支未列入帳戶餘額</small></span><${Icon} n="caret-right"/>
  </button>`;
  const wallet=html`<${Btn} size="s" icon="credit-card" onClick=${()=>pane.go(at('bank'))}>銀行卡包</${Btn}>`;
  if (!all.length&&!position.physical.length&&!position.orders.length&&!w.plus&&!w.minus) return html`<div class="le-main">${tabs}${wallet}${link}<${Empty} face="empty" icon="wallet" title="還沒有帳戶" text="分開記現金、銀行和信用卡，就知道每一邊還有多少。" />${store.all("assetshot",{archived:false}).length>0&&html`<${Snapshots}/>`}</div>`;
  const start = firstDay(money), long = diffDays(start, today()) > 27, line = long && (() => { const from = start > addMonths(today(), -6) ? start : addMonths(today(), -6), m = new Map(); for (const a of money) { const r = L.toBase({ currency: a.currency }, 1); if (r == null) continue; for (const p of track(a, from, today())) m.set(p.date, (m.get(p.date) || 0) + p.value * r); } return [...m].map(([date, value]) => ({ date, value: Math.round(value) })); })();
  const tile = (a) => html`<button type="button" key=${a.id} data-id=${a.id} class="le-tile" onClick=${() => pane.go('#/ledger/acc/' + a.id)}><${Cover} a=${a} summary /></button>`;
  return html`<div class="le-assets"><div class="le-main le-asset-summary"><section class="le-card le-worth"><header><h2>${L.missingEntries()?'可見交易淨值':'淨資產'} <span class="le-base-code" lang="en">${L.base()}</span></h2><${IconBtn} n=${veil ? 'eye-off' : 'eye'} label=${veil ? '顯示金額' : '遮住金額'} on=${veil} onClick=${() => settings.set('ledger.veil', veil ? undefined : true)} /></header><p class=${cx('le-big', w.n < 0 && 'is-neg')}>${homePrice(w.n)}</p><dl class="le-dl is-row"><div><dt>資產</dt><dd>${homePrice(w.plus)}</dd></div><div><dt>負債</dt><dd>${homePrice(w.minus)}</dd></div></dl>${line && !veil && html`<${LineChart} data=${line} x="date" series=${[{ key: 'value', name: '帳戶加起來', color: 'cheese' }]} area height=${150} valueLabels="none" table=${false} bare />`}${w.miss > 0 && html`<p class="cz-dim">有 ${w.miss} 筆資產或分帳缺少匯率，沒有算進來。</p>`}</section>
    ${tabs}
    <div class="le-acts">
      ${wallet}
      <${Btn} size="s" kind="plain" icon="cube" onClick=${()=>pane.go(at('room'))}>起司銀行</${Btn}>
      ${money.length>1 && html`<${Btn} kind="plain" icon="arrow-right-left" onClick=${() => openEntry({ type: 'move' })}>轉帳</${Btn}>`}
      ${on.length>1 && html`<${Btn} kind="plain" onClick=${openOrder}>排順序</${Btn}>`}
    </div>
    ${link}
    <div class="le-desktop-snaps"><${PositionGroups} position=${position}/><${Snapshots}/></div></div>
    <div class="le-main le-pile">
    ${money.length>0&&html`<div class="le-asset-heading"><h2>我的錢包</h2>
      <${Seg} label="錢包排列" value=${stacked?'stack':'group'} options=${[{v:'stack',label:'卡疊'},{v:'group',label:'分組'}]} size="s" onChange=${v=>settings.set('ledger.stack',v==='stack')}/>
    </div>`}
    ${stacked ? html`<div class="le-stack">${money.map(tile)}</div>` : names.map((g) => { const l = G.get(g), s = l.reduce((n, a) => n + (L.toBase({ currency: a.currency }, L.balance(a)) || 0), 0); return html`<section key=${g} class="le-grp"><header><h2>${g}</h2><span>${l.some((a) => a.hide) ? '' : homePrice(s)}</span></header><div class="le-tiles">${l.map(tile)}</div></section>`; })}
    ${owe.list.length > 0 && html`<section class="le-grp"><header><h2>分帳</h2><span>${L.fmt(owe.list.reduce((n, x) => n + x.net, 0))}</span></header><button type="button" class="le-line-b" onClick=${() => pane.go('#/ledger/books')}><${Icon} n="hand-coins" /><span>${[owe.list.some((x) => x.net > 0) && `別人要給我 ${L.fmt(owe.list.filter((x) => x.net > 0).reduce((n, x) => n + x.net, 0))}`, owe.list.some((x) => x.net < 0) && `我要給別人 ${L.fmt(-owe.list.filter((x) => x.net < 0).reduce((n, x) => n + x.net, 0))}`].filter(Boolean).join('・')}</span><${Icon} n="caret-right" /></button></section>`}
    ${(pts.length > 0 || coins.value != null) && html`<section class="le-grp"><header><h2>點數</h2><span>不算進淨值</span></header><div class="le-tiles">${coins.value != null && html`<span class="le-tile is-still"><span class="le-cov t-cheese"><span class="le-cov-h"><${Icon} n="coins" /><b>虹幣</b></span><span class="le-cov-n"><small>餘溫帳號</small><em>${veil ? '••••' : Number(coins.value).toLocaleString('en-US')}</em></span></span></span>`}${pts.map(tile)}</div></section>`}
    ${off.length > 0 && html`<details class="le-old"><summary>封存的 ${off.length} 個</summary><div class="le-tiles">${off.map(tile)}</div></details>`}</div></div>`;
}
// 共同帳本裡，換成主要幣別後別人欠我的
export const openOrder = () => sheet(() => { const l = L.accounts(true), r = useRef(); useSort(r, { onSort: ({ id, index }) => store.tx('排帳戶', () => moveIn(l, id, index).forEach((a, i) => store.update(a.id, { order: i }))) }); return html`<div class="cz-list le-ord" data-list="acc" ref=${r}>${l.map((a) => html`<div key=${a.id} data-id=${a.id}><${Icon} n="dots-six-vertical" /><${Icon} n=${L.accIcon(a)} /><span translate="no">${titleOf(a)}</span></div>`)}</div>`; }, { title: '排順序', sub: '按住拖曳', size: 's' });

// ── 一個帳戶 ──
export function AccountPage({ id }) {
  const pane = usePane(), a = store.get(id), [span, setSpan] = useState(90), [m, setM] = useState(L.monthKey()); if (a?.kind!=='account'||a.deletedAt) return html`<${Empty} icon="wallet" title="找不到這個帳戶" action=${html`<${Btn} onClick=${() => pane.go('#/ledger/accounts')}>看全部帳戶</${Btn}>`} />`;
  const [from, to] = L.monthSpan(m), list = L.pick({ from, to, account: id }), T = today(), born = firstDay([a]), bill = L.billOf(a), last = a.checks?.at(-1), wide = pane.size === 'wide', beg = born > addDays(T, -span) ? born : addDays(T, -span), seen = diffDays(born, T) > 6 && !a.hide && !L.veiled(), flow = list.reduce((s, e) => { const n=L.accountDelta(e,a)||0;if(n>0)s.in+=n;else s.out-=n; return s; }, { in: 0, out: 0 });
  const side = html`<div class="le-main"><div class="le-acc-h"><${Cover} a=${a} big open=${()=>openCard(id)} />${L.balanceInfo(a).miss>0&&html`<p class="le-warn">${L.incompleteBalance}</p>`}${L.missingEntries(id)&&html`<p class="cz-dim">僅顯示可見交易的餘額。解鎖相關帳本後才能核對實際餘額。</p>`}<div class="le-acts"><${Btn} kind="primary" icon="plus" onClick=${() => openEntry({ account: id, currency: a.currency })}>記一筆</${Btn}>${!L.isPoint(a.currency) && html`<${Btn} icon="arrow-right-left" onClick=${() => openEntry({ type: 'move', account: id })}>轉帳</${Btn}>`}<${Btn} icon="check-circle" onClick=${() => openCheck(id)}>對帳</${Btn}><${Btn} kind="plain" icon="pencil-simple" onClick=${() => openAccount(id)}>改帳戶</${Btn}><${Btn} kind="plain" icon="image" onClick=${()=>openCard(id)}>設計卡面</${Btn}>${isBank(a)&&html`<${Btn} kind="plain" icon="credit-card" onClick=${()=>pane.go('#/ledger/bank?id='+a.id)}>銀行卡包</${Btn}>`}</div></div>
    ${bill && html`<section class="le-card"><header><h2>信用卡帳單</h2>${bill.left>0&&html`<${DateCopy} source=${a} date=${bill.due} label="信用卡繳款"/>`}<span class="cz-side">${bill.left ? `${fmtShort(bill.last)} 結帳` : `下次 ${fmtShort(bill.next)} 結帳`}</span></header><p class="le-big">${a.hide ? '••••' : L.fmt(bill.left, cur(a))}</p><p class="le-say">${bill.left ? (bill.due ? (bill.due < T ? `${fmtShort(bill.due)} 是繳款日，已經過了` : `${fmtShort(bill.due)} 前繳`) : '這期還沒繳') : bill.owed ? '這期繳清了' : '這期沒有要繳的'}${bill.fresh ? `・之後又刷了 ${a.hide ? '••••' : L.fmt(bill.fresh, cur(a))}` : ''}</p>${a.limit > 0 && !a.hide && !L.veiled() && html`<div class="le-bar is-thin" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(Math.min(1, bill.now / a.limit) * 100)} aria-label="額度用了多少"><i style=${{ width: Math.min(1, bill.now / a.limit) * 100 + '%' }} /></div><p class="cz-dim">額度 ${L.fmt(a.limit, cur(a))}</p>`}<${Btn} size="s" icon="receipt" onClick=${()=>pane.go('#/ledger/credit?id='+a.id)}>歷史帳單與抵扣</${Btn}>${bill.left > 0 && html`<div class="le-acts"><${Btn} icon="landmark" onClick=${() => openEntry({ type: 'move', to: id, account: L.accounts().find((x) => x.type === 'bank')?.id || null, amount: bill.left, currency: a.currency, title: '繳卡費' })}>繳卡費</${Btn}></div>`}</section>`}
    ${seen && html`<section class="le-card"><header><h2>以前的餘額</h2><${Seg} size="s" label="看多久" value=${span} options=${[{ v: 30, label: '一個月' }, { v: 90, label: '三個月' }, { v: 365, label: '一年' }]} onChange=${setSpan} /></header><${LineChart} data=${track(a, beg, T)} x="date" series=${[{ key: 'value', name: '餘額', color: tintOf(a) === 'gray' ? 'sea' : tintOf(a) }]} area height=${180} valueLabels="none" table=${false} bare /></section>`}
    ${last && html`<p class="cz-dim">${fmtShort(last.at)} 對過帳${last.diff ? `，補了 ${a.hide ? '••••' : L.fmt(Math.abs(last.diff), cur(a))}` : '，剛好對上'}。</p>`}</div>`;
  const rows = html`<div class="le-main"><div class="le-tags"><span class="cz-side">${[flow.in && `收進 ${L.fmt(flow.in, cur(a))}`, flow.out && `付出 ${L.fmt(flow.out, cur(a))}`].filter(Boolean).join('・')}</span><${MonthNav} m=${m} go=${setM} /></div>${L.byDay(list,id).map(([d, l]) => html`<section class="le-day" key=${d}><header><h2>${d === T ? '今天' : fmtDate(d)}</h2></header><div>${l.map((e) => html`<${Entry} key=${e.id} e=${e} account=${id} />`)}</div></section>`)}${!list.length && html`<p class="le-nil">${L.monthName(m)}這個帳戶沒有進出。</p>`}</div>`;
  return html`<div class=${wide ? 'le-two is-acc' : 'le-main'}>${wide ? html`${rows}<aside>${side}</aside>` : html`${side}${rows}`}</div>`;
}

// ── 新增、修改 ──
export const openAccount = (id, first) => sheet(({ close }) => html`<${EditSession} view=${Form} id=${id} first=${first} close=${close} />`, { title: id ? '改帳戶' : '加帳戶', icon: 'wallet', size: 'm',privateArea:'money' }).done;
const GROUPS = ['日常', '儲蓄', '家用', '旅行','專案'];
function Form({ id, first = {}, close, reload }) {
  const a = id ? store.get(id) : null, [v, setV] = useState({ type: a?.type || first.type || 'cash', currency: a?.currency || first.currency || L.base(), bank:{issuer:'',last4:'',kind:'debit',remind:3,...(a?.bank||first.bank)}, closed: !!a?.closed, group: a?.group || first.group || '', look: a?.look || first.look || {}, hide: !!a?.hide, expires:a?.expires||null, limit: a?.limit || '', close: a?.close || first.close || 0, due: a?.due || first.due || 0 }), [title, setT] = useState(a?.title || first.title || (first.type ? '' : '現金')), [named, setNamed] = useState(!!a), [now, setNow] = useState(a ? String(L.balance(a)) : ''), [unit, setU] = useState(L.isPoint(a?.currency) ? a.currency.slice(3) : '點'), r = useRef(), up = (p) => setV((x) => ({ ...x, ...p })), point = v.type === 'point', n = moneyValue(now,point?"pt:"+unit:v.currency)??(id?NaN:0), [take, setTake] = useState(false);
  const loose=!id&&!first.fromAssign&&!point&&!v.hide&&v.type!=='due'&&!L.veiled()?
    unlinked().filter(e=>sameCurrency(e,v.currency)).length:0;
  const info=a&&L.balanceInfo(a),original=useRef(a),startBalance=useRef(info?.amount||0);
  const limit=v.type==='card'?moneyValue(v.limit,v.currency):null;
  const valid=Number.isFinite(n)&&!(limit<0||Number.isNaN(limit))&&(!id||Math.abs(n-startBalance.current)<=1e12);
  const linked=!!(first.cardGroup||a?.cardGroup);
  const [busy,commit]=useSaveCard(id),[loading,setLoading]=useState(false);
  if(shut())return null;
  if(id&&L.veiled())return html`<p class="cz-dim">請先顯示金額，再修改帳戶。</p>`;
  if(id&&(!a||a.deletedAt||a.kind!=='account'))return html`<p class="cz-dim">找不到帳戶。</p>`;
  const changed=id&&(a!==original.current||info.amount!==startBalance.current);
  const conflict=changed&&html`<div class="le-future-info" role="alert">
    ${a!==original.current?'帳戶已更新，請重新開啟。':'餘額已變動，請重新開啟帳戶再儲存。'}
    <${Btn} kind="plain" size="s" onClick=${reload}>載入新版</${Btn}></div>`;
  if(changed&&a.hide&&!v.hide)return conflict;
  if(id&&L.missingEntries(id))return html`<p class="cz-dim">含上鎖交易，請先解鎖相關帳本再編輯或校正餘額。</p>`;
  const save = look => {
    if(!title.trim()||!valid||id&&L.veiled())return;
    if(id&&L.balance(store.peek(id))!==startBalance.current)throw Error('餘額已變動，請重新開啟帳戶再儲存。');
    const c=point?'pt:'+(unit.trim()||'點'):L.isPoint(v.currency)?L.base():v.currency;
    if(first.cardGroup&&(!isBank(first)||first.type!==v.type))throw Error('請保留原來的卡片種類。');
    let x;
    store.tx(id?'修改帳戶':'新增帳戶',()=>{
      x=L.saveAcc(id,{title,type:v.type,currency:c,closed:v.closed,group:v.group.trim()||null,look,hide:v.hide,
        bank:bankType(v.type)?v.bank:null,...(first.cardGroup&&{cardGroup:first.cardGroup}),
        expires:['point','giftcard','transit'].includes(v.type)?v.expires:null,limit:limit||null,
        close:v.type==='card'?+v.close||null:null,due:v.type==='card'?+v.due||null:null,now:n});
    });
    close(x);
    // 補帳戶是另一筆交易。不要在確認後還留著可單獨移除帳戶的上一個提示。
    if(loose&&take){
      const step=store.lastTx;
      openAssign(x.id).then(count=>{
        if(count==null&&!shut()&&store.peek(x.id)===x&&store.lastTx===step)
          toast('加好「'+title.trim()+'」',{undo:step,icon:'check-circle'});
      });
    }else if(!first.fromAssign)toast(id?'改好了':'加好「'+title.trim()+'」',{undo:true,icon:'check-circle'});
  };
  const drop = async () => {
    if(changed)return toast('帳戶已更新，請重新開啟。');
    const attached=()=>store.where('expense',e=>e.account===id||e.to===id);
    const before=new Set(attached()),c=before.size; if (await confirm({ title: `刪除「${a.title}」？`, text: c ? `有 ${c} 筆記在這裡，帳會留著，只是不再屬於這個帳戶。也可以改成封存。` : '', ok: '刪除', danger: true })) {
      const now=attached();
      if(shut()||L.missingEntries(id)||store.peek(id)!==original.current||now.length!==c||now.some(e=>!before.has(e)))
        return toast('帳戶已更新，請重新開啟。');
      store.remove(id, { label: `刪除帳戶「${a.title}」` }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); close(); location.hash = '#/ledger/accounts'; } };
  const days = [{ v: 0, label: '不設' }, ...Array.from({ length: 31 }, (_, i) => ({ v: i + 1, label: `${i + 1} 號` }))];
  return html`<form class="le-form" onSubmit=${(e) => { e.preventDefault(); if(!loading&&title.trim()&&valid)commit(v.look,save); }}>
    ${conflict}
    <${Options} label="種類" cols=${4} value=${v.type} options=${L.ACC.map((x) => ({ v: x.id, label: x.name, icon: x.icon }))} onChange=${(type) => { if(linked)return;up({ type,bank:{...v.bank,kind:type==='card'?'credit':type==='save'?'term':'debit'} }); if (!named) setT(L.ACC.find((x) => x.id === type).name); }} /><${Field} label=${v.type === 'due' ? '和誰' : '名稱'}><${Input} inputRef=${r} aria-label="帳戶名稱" value=${title} onInput=${(t) => { setNamed(true); setT(t); }} maxlength="20" /></${Field}>
    <${BankFields} v=${v} up=${up} linked=${linked} choose=${name=>{if(!named)setT(name.slice(0,20));}}/>
    ${!v.hide&&html`<${Field} label=${v.type === 'card' ? '現在欠多少（欠款寫負的）' : v.type === 'due' ? '對方欠我多少（我欠的寫負的）' : '現在有多少'} hint=${info?.miss?L.incompleteBalance:id ? '調整金額時會新增今天的餘額校正紀錄' : ''}><${Input} disabled=${!!info?.miss} aria-label=${v.type==="card"?"現在欠多少":v.type==="due"?"對方欠我多少":"現在有多少"} value=${now} onInput=${setNow} inputmode="text" placeholder="0" /></${Field}>`}
    ${!valid&&html`<p class="le-warn" role="alert">${limit<0||Number.isNaN(limit)?'請核對信用額度。':'請核對餘額、幣別小數位數或算式。'}</p>`}
    ${v.hide&&n!==startBalance.current&&html`<p class="le-warn">${valid?'隱藏後仍會儲存剛輸入的餘額。':'請顯示餘額後再核對。'}
      <button type="button" class="le-link" onClick=${()=>setNow(String(startBalance.current))}>恢復原餘額</button></p>`}
    ${point ? html`<${Field} row label="單位" hint="和真的錢分開算"><${Input} class="le-in-s" value=${unit} onInput=${setU} maxlength="6" aria-label="單位" /></${Field}>` : html`<${Field} row label="幣別"><${Currency} size="s" label="幣別" value=${L.isPoint(v.currency) ? L.base() : v.currency} onChange=${(currency) => up({ currency })} /></${Field}>`}
    ${['point','giftcard','transit'].includes(v.type) && html`<${Field} row label="到期日"><${DateField} label="到期日" size="s" value=${v.expires} onChange=${expires=>up({expires})}/></${Field}>`}
    ${v.type === 'card' && html`<${Field} row label="結帳日"><${Select} size="s" label="結帳日" value=${v.close} options=${days} onChange=${(x) => up({ close: x })} /></${Field}><${Field} row label="繳款日"><${Select} size="s" label="繳款日" value=${v.due} options=${days} onChange=${(x) => up({ due: x })} /></${Field}><${Field} row label="信用額度"><${Input} class="le-in-s" inputmode="decimal" value=${v.limit} placeholder="可以不寫" aria-label="信用額度" onInput=${(x) => up({ limit: x })} /></${Field}>`}
    <${Field} row label="分組"><span class="le-line"><${Input} class="le-in-s" value=${v.group} onInput=${(group) => up({ group })} maxlength="10" placeholder="照種類" aria-label="分組" /><${IconBtn} n="caret-down" size="s" label="選分組" onClick=${(e) => menu(e.currentTarget, [{ label: '照種類', checked: !v.group, run: () => up({ group: '' }) }, ...[...new Set([...L.groupsOf(), ...GROUPS])].map((g) => ({ label: g, checked: g === v.group, run: () => up({ group: g }) }))])} /></span></${Field}>
    <${CardEditor} a=${{...a,id:id||'none',title:title||'帳戶',type:v.type,bank:bankType(v.type)?v.bank:null,look:v.look,hide:v.hide,currency:point?'pt:'+unit:v.currency}}
      amount=${Number.isFinite(n)?n:0} change=${look=>up({look})} loading=${loading} setLoading=${setLoading}/>
    <${Field} row label="藏起餘額" hint="這個帳戶的數字不顯示"><${Toggle} on=${v.hide} label="藏起餘額" onChange=${(hide) => up({ hide })} /></${Field}>${loose > 0 && html`<${Field} row label="新增後挑選舊帳" hint=${loose+' 筆同幣別的個人收支'}><${Toggle} on=${take} label="新增後挑選舊帳" onChange=${setTake} /></${Field}>`}${id && html`<${Field} row label="封存" hint="不用了，但帳還留著"><${Toggle} on=${v.closed} label="封存" onChange=${(closed) => up({ closed })} /></${Field}>`}
    <footer>${id && html`<${Btn} kind="plain" icon="trash" onClick=${drop}>刪除</${Btn}>`}<span class="sp" /><${Btn} type="submit" kind="primary" disabled=${busy||loading||!title.trim() || !valid}>${id ? '儲存' : '加進來'}</${Btn}></footer></form>`;
}
// ── 對帳 ── 填實際的數字，一筆一筆打勾；還有差就補一筆調整，不算收入也不算支出
export const openCheck = (id) => sheet(({ close }) => html`<${Reconcile} id=${id} close=${close} />`, { title: '對帳', sub: titleOf(store.peek(id)), icon: 'check-circle', size: 'm',privateArea:'money' }).done;
function Reconcile({id,close}){
  const a=store.get(id);
  if(!a||a.deletedAt||a.closed||a.archived)return html`<p class="cz-dim">帳戶已停用。</p>`;
  if(L.veiled()||a.hide)return html`<p class="cz-dim">請先顯示帳戶餘額，再對帳。</p>`;
  if(L.missingEntries(id))return html`<p class="cz-dim">含上鎖交易，請先解鎖相關帳本再對帳。</p>`;
  const info=L.balanceInfo(a);
  if(info.miss)return html`<p class="cz-dim">${L.incompleteBalance}</p>`;
  return html`<${BalanceCheck} a=${a} have=${info.amount} close=${close}/>`;
}
function BalanceCheck({a,have,close}){
  const {id}=a,last=a.checks?.at(-1),c=cur(a),day=currentDay();
  const [real,setR]=useState(''),[ok,setOk]=useState(()=>new Set());
  const flip=k=>setOk(s=>{const n=new Set(s);n.has(k)?n.delete(k):n.add(k);return n;});
  const want=moneyValue(real,c),diff=Number.isFinite(want)?L.round(want-have,c):null;
  const gap=diff!=null&&Math.abs(diff)<=1e12?diff:null;
  const current=()=>L.pick({account:id,from:last?.at||addDays(day,-31)});
  const list=current(),before=useRef({a,have,day,list});
  const changed=rows=>{
    const prev=before.current;
    return prev.a!==a||prev.have!==have||prev.day!==day||rows.length!==prev.list.length||rows.some((e,i)=>e!==prev.list[i]);
  };
  const stale='帳戶或交易已變動，請重新對帳。';
  if(changed(list))return html`<p class="le-warn" role="alert">${stale}</p>`;
  const done=()=>{
    if(gap==null||L.veiled()||a.hide||L.missingEntries(id))return;
    const actual=L.balanceInfo(a);
    if(day!==today()||store.peek(id)!==a||actual.miss||actual.amount!==have||changed(current()))return toast(stale);
    store.tx(`對帳「${titleOf(a)}」`,()=>{
      for(const e of list)if(ok.has(e.id)&&L.editable(e))store.update(e.id,{reviewFlag:false,checked:{...e.checked,[id]:day}});
      if(gap)store.create('expense',{type:'move',amount:Math.abs(gap),currency:c,account:gap<0?id:null,
        to:gap>0?id:null,date:day,title:'對帳調整',note:'',adjust:true});
      store.update(id,{checks:[...(a.checks||[]),{at:day,real:want,diff:gap}].slice(-36)});
    });
    toast(gap?`補了 ${L.fmt(Math.abs(gap),c)}`:'剛好對上',{undo:true,icon:'check-circle'});close();
  };
  const label=a.type==='card'?'卡片上實際欠多少（寫負的）':'實際有多少';
  return html`<form class="le-form" onSubmit=${e=>{e.preventDefault();done();}}>
    <${Field} label=${label}><${Input} auto aria-label=${label} value=${real} onInput=${setR} inputmode="text" placeholder=${String(have)}/></${Field}>
    ${real.trim()&&gap==null&&html`<p class="le-warn" role="alert">請核對餘額、幣別小數位數或算式。</p>`}
    <dl class="le-dl"><div><dt>這裡記的</dt><dd>${L.fmt(have,c)}</dd></div>
      ${gap!=null&&html`<div class=${gap?'is-gap':''}><dt>${gap?(gap>0?'實際多出':'實際少了'):'剛好對上'}</dt><dd>${gap?L.fmt(Math.abs(gap),c):''}</dd></div>`}
    </dl>
    ${list.length > 0 && html`<section class="le-ck"><header><b>${last ? `${fmtShort(last.at)} 對帳之後的` : '最近一個月的'}</b><span class="cz-side">${ok.size} / ${list.length}</span></header><ul>${list.map((e) => html`<li key=${e.id} class=${ok.has(e.id) ? 'is-ok' : ''}><${Check} on=${ok.has(e.id)} label=${`對過「${L.nameOf(e)}」`} onChange=${() => flip(e.id)} /><span><b translate=${e.title?'no':null}>${L.nameOf(e)}</b><small>${fmtShort(L.accountDay(e,id))}</small></span><em>${signedDelta(e,a)}</em></li>`)}</ul></section>`}
    <footer>${gap ? html`<${Btn} icon="plus" onClick=${() => openEntry({ account: id, currency: a.currency, amount: Math.abs(gap), type: gap > 0 ? 'in' : 'out' })}>補記漏掉的</${Btn}>` : ''}<span class="sp" /><${Btn} type="submit" kind="primary" disabled=${gap == null}>${gap ? '補一筆調整' : '對完了'}</${Btn}></footer></form>`;
}
