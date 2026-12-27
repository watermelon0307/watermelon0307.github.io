import {SharedWishes} from './shared-wishes.mjs';
import {moneyValue} from './calc.mjs';
import {checkedLabel,memberIssue} from './bank-model.mjs';
import {isOwner} from './shared-goals.mjs';
import {openShare,readBook,editRoles} from './book-files.mjs';
export {packBook,cleanBook,mergeBook} from './book-exchange.mjs';
export {readBook};
import {BookCover,BookCoat} from './book-cover.mjs';
import {useSaveCard} from './card-photo.mjs';
import {homePrice} from './short-price.mjs';
import { BookStyle, BookSummary,bookTotals, bookStyles, initialStyle } from './bookprefs.mjs';
import { Currency } from './currency-select.mjs';
// 共同帳本：一起記、各自付了多少、最後誰要給誰。芝芝沒有伺服器，不會自動同步；用檔案交換，同一筆不會重複。
import { html, useState } from '../../core/lib.mjs';
import {settings} from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { today, fmtDate, fmtShort } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { usePane } from '../../core/router.mjs';
import { Search, Btn, IconBtn, Icon, Input, Select, Seg, Field, Toggle, Empty, sheet, menu, confirm, prompt, toast, cx } from '../../core/ui.mjs';
import * as L from './data.mjs';
import * as P from './split.mjs';
import { Face, openSettle } from './share.mjs';
import { Entry } from './parts.mjs';
import { openEntry } from './form.mjs';
import { lock, bookShut, shut, separate, closeBook } from './lock.mjs';
import { openSafe, pass, bookPassword } from './safe.mjs';

const listOf = (id) => L.pick({ book: id }), curOf = (b) => b.currency || L.base(), worthIn = (b) => (e, n) => L.inCur(e, n, curOf(b)), canEdit = (b) => b.role !== 'view';
const total = (b, l) => l.reduce((s, e) => { if (e.type === 'move') return s; const v = L.inCur(e, e.amount, curOf(b)) || 0; return s + (e.refundOf || e.type === 'in' ? -v : v); }, 0);
const netSay = (n,cur,tagged=false)=>{
  if(L.veiled())return '共同帳本';
  const balance=L.round(n,cur);
  const value=tagged?homePrice(Math.abs(balance),cur,false,true):L.fmt(Math.abs(balance),cur);
  return !balance?'都清了':balance>0?`別人要給我 ${value}`:`我要給別人 ${value}`;
};
function coverAmount(b,rows){
  const {spent,miss}=bookTotals(b,rows);
  return miss?'缺少匯率':homePrice(spent,curOf(b),false,true);
}
export const settleLine = (b, x) => `${P.memberName(x.from, b)}要給${P.memberName(x.to, b)}`;

const shelfGroups=[{v:'all',label:'全部'},{v:'solo',label:'個人'},{v:'shared',label:'共同'},{v:'project',label:'專案'}];
const bookGroup=b=>b.financeProject?'project':b.solo?'solo':'shared';
function Bookshelf({books,open}){
  const [search,find]=useState(''),[group,select]=useState('all');
  const q=search.trim().normalize('NFKC').toLowerCase();
  const rows=settings.get('ledger.bookList',false);
  const visible=books.map((b,i)=>({b,i})).filter(({b})=>{
    if(bookShut(b))return !q&&group==='all';
    if(group!=='all'&&group!==bookGroup(b))return false;
    return !q||[b.title,b.currency,...b.members.map(m=>m.name)].some(x=>x?.normalize('NFKC').toLowerCase().includes(q));
  });
  // 批量整理，避免每一本都重新讀完整份交易清單；上鎖的帳本不參與比對。
  const lists=new Map(visible.filter(({b})=>!bookShut(b)).map(({b})=>[b.id,[]]));
  for(const e of store.all('expense',{archived:false})){
    if(e.date&&lists.has(e.bookId)&&L.readable(e))lists.get(e.bookId).push(e);
  }
  return html`<div class="le-main">
    ${(books.length>1||q||group!=='all'||rows)&&html`<div class="le-book-switch">
      <div><${Search} value=${search} onInput=${find} placeholder="找帳本、幣別或成員"/>
        <${IconBtn} n=${rows?'layout-grid':'list'} label=${rows?'顯示封面':'改用清單'}
          onClick=${()=>settings.set('ledger.bookList',rows?undefined:true)}/></div>
      <${Seg} block value=${group} options=${shelfGroups} label="帳本類型" onChange=${select}/>
    </div>`}
    <div class=${cx('le-books',rows&&'is-list')}>
      ${!visible.length&&html`<p class="cz-dim">沒有符合條件的帳本</p>`}
      ${visible.map(({b,i})=>{
        if(bookShut(b))return html`<button type="button" key=${b.id} class="le-card le-book" onClick=${()=>open(b.id)}>
          <header><h2>私密帳本 ${i+1}</h2><${Icon} n="lock"/></header><p class="le-say">上鎖了</p>
        </button>`;
        const all=lists.get(b.id),amount=coverAmount(b,all);
        const caption=b.financeProject?'專案帳本':b.solo?'個人帳本':netSay(P.balances(all,worthIn(b)).net.get(b.me)||0,curOf(b),true);
        if(b.jacket&&!rows)return html`<${BookCover} key=${b.id} book=${b} open=${()=>open(b.id)} amount=${amount} caption=${caption}/>`;
        return html`<button type="button" key=${b.id} class="le-card le-book" onClick=${()=>open(b.id)}>
          <header><h2 class=${'le-bookmark t-'+(b.tint||'matcha')}><${Icon} n=${b.mark||'wallet'}/>${titleOf(b)}</h2>
            ${!rows&&!b.solo&&html`<span class="le-faces">${b.members.slice(0,4).map(m=>html`<${Face} key=${m.id} name=${P.memberName(m.id,b)} size=${26}/>`)}
              ${b.members.length>4&&html`<small>+${b.members.length-4}</small>`}</span>`}
          </header>
          <p class="le-big"><small>${curOf(b)} · 支出</small>${amount}</p>
          <p class="le-say">${caption}</p>
        </button>`;
      })}
    </div>
  </div>`;
}

export function Books() {
  const pane = usePane(), l = P.books(), loose = P.loose((e, n) => L.toBase(e, n)).list, open = (id) => pane.go('#/ledger/book/' + id);
  if (!l.length && !loose.length) return html`<${Empty} face="empty" icon="users" title="還沒有帳本" text="可以自己用，也可以和家人朋友一起分帳。" action=${html`<${Btn} icon="wallet" onClick=${()=>editBook(null,open,true)}>開個人帳本</${Btn}><${Btn} icon="download" onClick=${() => readBook(open)}>匯入別人給的</${Btn}>`} />`;
  return html`<div class="le-main">
    ${l.length>0&&html`<${Bookshelf} books=${l} open=${open}/>`}
    ${loose.length > 0 && html`<section class="le-day"><header><h2>和朋友的分帳</h2></header><div>${loose.map((x) => html`<div class="le-row is-line" key=${x.who}><button type="button" class="le-row-b" onClick=${() => openWith(x.who)}><${Face} name=${x.who} size=${38} /><span class="le-row-t"><b translate="no">${x.who}</b><small>${x.net > 0 ? `要給我 ${L.fmt(x.net)}` : x.net < 0 ? `我要給 ${L.fmt(-x.net)}` : '清了'}・${x.list.length} 筆</small></span></button>${x.net !== 0 && html`<${Btn} size="s" onClick=${() => openSettle(x.net > 0 ? { from: x.who, to: 'me', amount: x.net } : { from: 'me', to: x.who, amount: -x.net })}>還錢</${Btn}>`}</div>`)}</div></section>`}
    <div class="le-acts"><${Btn} icon="wallet" onClick=${()=>editBook(null,open,true)}>開個人帳本</${Btn}><${Btn} kind="plain" icon="download" onClick=${() => readBook(open)}>匯入別人給的</${Btn}></div></div>`;
}
const openWith = (who) => sheet(({ close }) => { const x = P.loose((e, n) => L.toBase(e, n)).list.find((y) => y.who === who); if (!x) return null; return html`<div class="le-one"><section class="le-one-h"><p class="le-big">${L.fmt(Math.abs(x.net))}</p><p class="le-say">${x.net > 0 ? `${who}要給我` : x.net < 0 ? `我要給${who}` : '清了'}</p></section><div class="le-w-l" onClickCapture=${close}>${[...x.list].sort(L.byNew).map((e) => html`<${Entry} key=${e.id} e=${e} day />`)}</div></div>`; }, { title: who, icon: 'user', size: 'm', side: true });

// ── 一本 ──
export function BookPage({ id }) {
  const pane = usePane(), b = store.get(id); if (b?.kind!=='lbook' || b.deletedAt) return html`<${Empty} icon="users" title="找不到這本帳" action=${html`<${Btn} onClick=${() => pane.go('#/ledger/books')}>看全部帳本</${Btn}>`} />`;
  const cur = curOf(b), l = listOf(id), { net, miss } = P.balances(l, worthIn(b)), pay = P.settleUp(net, cur), spent = new Map(), put = new Map(), wide = pane.size === 'wide', edit = canEdit(b), sum = total(b, l);
  for (const e of l) { if (e.type === 'move' || !e.split) continue; const sg = e.type === 'in' ? -1 : 1; for(const [k,n] of P.paymentsOf(e))put.set(k,(put.get(k)||0)+sg*(L.inCur(e,n,cur)||0)); for (const [m, n] of P.sharesOf(e)) spent.set(m, (spent.get(m) || 0) + sg * (L.inCur(e, n, cur) || 0)); }
  const copy = async () => { const t = [`【${titleOf(b)}】共 ${L.plain(sum, cur)}`, ...pay.map((x) => `・${b.members.find((m) => m.id === x.from)?.name || '？'} 給 ${b.members.find((m) => m.id === x.to)?.name || '？'} ${L.plain(x.amount, cur)}`)].join('\n'); await navigator.clipboard?.writeText(t); toast('複製好了，貼給大家就行', { icon: 'check' }); };
  const side = html`<${BookSummary} b=${b} rows=${l} pay=${pay}/><${SharedWishes} b=${b}/>${!b.solo && html`<section class="le-card le-owe"><header><h2>怎麼結清</h2>${pay.length > 0 && html`<${Btn} size="s" kind="plain" icon="copy" onClick=${copy}>複製</${Btn}>`}</header>${pay.map((x, i) => html`<div key=${i}><${Face} name=${P.memberName(x.from, b)} size=${28} /><span>${settleLine(b, x)}</span><b>${L.fmt(x.amount, cur)}</b>${edit && html`<${Btn} size="s" onClick=${() => openSettle({ ...x, bookId: id, currency: cur })}>還了</${Btn}>`}</div>`)}${!pay.length && html`<p class="cz-dim">${l.length ? '都清了。' : '記幾筆之後，這裡會算好誰給誰。'}</p>`}${miss > 0 && html`<p class="cz-dim">有 ${miss} 筆外幣還沒設匯率，沒有算進來。</p>`}</section>
    <section class="le-card"><header><h2>每個人</h2>${isOwner(b) && html`<${Btn} size="s" kind="plain" icon="users" onClick=${()=>editRoles(b)}>權限</${Btn}>`}${isOwner(b) && html`<${Btn} size="s" kind="plain" icon="user-plus" onClick=${() => addMember(b)}>加人</${Btn}>`}</header><ul class="le-mem">${b.members.map((m) => html`<li key=${m.id}><${Face} name=${P.memberName(m.id, b)} size=${30} /><span><b>${P.memberName(m.id, b)}</b><small>付了 ${L.fmt(put.get(m.id) || 0, cur)}・分到 ${L.fmt(spent.get(m.id) || 0, cur)}</small></span></li>`)}</ul></section>`}`;
  const rows = html`<div class="le-main">
    <${BookCover} book=${b} amount=${b.jacket&&coverAmount(b,l)} caption=${b.solo?'個人帳本':'共同帳本'}/>
    ${!b.solo&&html`<section class=${b.jacket?'le-sum le-covered-sum':'le-sum'}>${!b.jacket&&html`<div><p>${titleOf(b)}</p><b>${L.fmt(sum, cur)}</b></div>`}<dl><div><dt>我分到</dt><dd>${L.fmt(spent.get(b.me) || 0, cur)}</dd></div><div><dt>${(net.get(b.me) || 0) < 0 ? '要給別人' : '別人要給我'}</dt><dd>${L.fmt(Math.abs(net.get(b.me) || 0), cur)}</dd></div></dl></section>`}
    <div class="le-acts">${b.financeProject&&html`<${Btn} icon="chart-bar" onClick=${()=>pane.go("#/ledger/costs?id="+b.financeProject)}>專案損益</${Btn}>`}${edit && html`<${Btn} kind="primary" icon="plus" onClick=${() => openEntry({ bookId: id })}>記一筆</${Btn}>`}${!b.solo && html`<${Btn} icon="share" onClick=${() => openShare(id)}>傳給對方</${Btn}><${Btn} icon="download" onClick=${() => readBook()}>匯入更新</${Btn}>`}<${IconBtn} n="dots-three" label="帳本設定" onClick=${(e) => menu(e.currentTarget, [
      {label:'帳本捷徑與 NFC', icon:'nfc',run:()=>import('../living/tag.mjs').then(m=>m.openTag('#/ledger/book/'+id,'帳本捷徑',()=>!shut()&&!!store.get(id)&&!store.get(id).deletedAt&&!bookShut(store.get(id))))},
      !b.solo&&{label:'共用收據',icon:'receipt',run:()=>import('./book-proof-page.mjs').then(m=>m.shareReceipts(b))},
      !b.solo&&isOwner(b)&&{label:'成員權限',icon:'users',run:()=>editRoles(b)},
      edit&&(b.solo||isOwner(b)) && { label: '改帳本', icon: 'pencil-simple', run: () => editBook(id) }, !b.financeProject&&{ label: b.count === false ? '算進我的收支' : '不算進我的收支', icon: 'wallet', run: () => { store.update(id, { count: b.count === false }, { label: '改帳本' }); toast(b.count === false ? '我的份會算進我的收支' : '和我的收支分開', { undo: true }); } }, (separate(id)||b.guard&&lock.value.on)&&{label:'鎖上這本帳',icon:'lock',run:()=>closeBook(id)},
      {label:separate(id)?'更換獨立密碼':'設定獨立密碼',icon:'lock',run:()=>bookPassword(id)},
      separate(id)&&{label:'移除獨立密碼',icon:'lock',run:()=>bookPassword(id,true)},
      !separate(id)&&{ label: '進來要解鎖', icon: 'lock', hint:'使用錢包密碼',checked: !!b.guard, run: () => guard(b) }, '-', { label: '刪除帳本', icon: 'trash', danger: true, run: () => dropBook(b, pane) }].filter(Boolean))} /></div>
    ${!wide && side}${L.byDay(l).map(([d, x]) => html`<section class="le-day" key=${d}><header><h2>${d === today() ? '今天' : fmtDate(d)}</h2></header><div>${x.map((e) => html`<${Entry} key=${e.id} e=${e} book=${b} />`)}</div></section>`)}${!l.length && html`<${Empty} small icon="receipt" title="還沒有紀錄" />`}</div>`;
  return html`${b.role === 'view' && html`<p class="cz-dim">${b.from ? `${b.from}分享的，只能看。` : '只能看。'}</p>`}${wide ? html`<div class="le-two">${rows}<aside>${side}</aside></div>` : rows}`;
}
const guard = async (b) => { if (b.guard) { if (await pass('先確認是你')) { store.update(b.id, { guard: null }, { label: '帳本不鎖了', undo:false }); toast('進來不用解鎖了'); } return; } if (!lock.peek().on) { toast('先設定收支的密碼'); await openSafe(); if (!lock.peek().on) return; } store.update(b.id, { guard: true }, { label: '帳本上鎖', undo:false }); toast('下次進來要再解一次', { icon: 'lock' }); };
const addMember=async b=>{
  if(b.members.length>=40)return toast('每本帳最多 40 位成員。');
  const n=(await prompt({title:'加一個人',placeholder:'名字或稱呼',ok:'加進來',
    validate:v=>memberIssue(v,b.members.map(m=>m.name))}))?.trim();
  if(!n)return;
  if(!L.editable(b)||store.peek(b.id)!==b||!isOwner(b))return toast('帳本已更新，請重新開啟。');
  store.update(b.id,{members:[...b.members,{id:shortId(6),name:n}]},{label:`加了${n}`});
  toast(`加了${n}，之前的帳不會重分`,{undo:true});
};
const dropBook = async (b, pane) => { const l = listOf(b.id); if (!(await confirm({ title: `刪除「${titleOf(b)}」？`, text: l.length ? `裡面的 ${l.length} 筆也會一起移到垃圾桶。` : '', ok: '刪除', danger: true }))) return;
  const entries=new Set(l),now=listOf(b.id);
  if(!L.editable(b)||store.peek(b.id)!==b||now.length!==l.length||now.some(e=>!entries.has(e)))
    return toast('帳本已更新，請重新開啟。');
  store.remove([b.id, ...l.map((e) => e.id)], { label: `刪除帳本「${titleOf(b)}」` }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); pane.go('#/ledger/books'); };


export const editBook = (id, then, solo=false) => sheet(({ close }) => html`<${Edit} solo=${solo} id=${id} then=${then} close=${close} />`, { title: id ? '改帳本' : '開一本', icon: 'users', size: 'm' }).done;
function Edit({ id, then, close, solo: initialSolo }) {
  const b=id&&store.get(id), [personal,setPersonal]=useState(initialSolo), [style,setStyle]=useState(()=>initialStyle(b));
  const solo=b?!!b.solo:personal;
  const [title, setT] = useState(b?.title || ''), [me, setMe] = useState(b ? b.members.find((m) => m.id === b.me)?.name || '' : ''), [mem, setM] = useState(b ? b.members.filter((m) => m.id !== b.me) : [{ id: shortId(6), name: '' }]), [cur, setC] = useState(b?.currency || L.base()), [count, setN] = useState(b?.count !== false), used = b ? new Set(listOf(id).flatMap((e) => [...Object.keys(e.split?.parts || {}), ...Object.keys(e.split?.payments||{}), ...((e.split?.lines||[]).flatMap(l=>l.members)), e.payer, e.settle?.from, e.settle?.to])) : new Set();
  // 切回個人帳本後，先前填的共同成員只留在表單，不可寫進儲存或匯出資料。
  const author=solo&&!b?'我':me.trim(),others=solo?[]:mem.filter(m=>m.name.trim());
  const names=[author,...others.map(m=>m.name.trim())];
  const good=title.trim() && author && (solo||names.length>1) && new Set(names).size===names.length
    && (solo||mem.every(m=>m.name.trim()||!used.has(m.id)));
  const [busy,savePhoto]=useSaveCard(id,'lbook');
  const [jacket,setJacket]=useState(b?.jacket||null);
  for(const w of b?.wishes||[])for(const r of w.logs)used.add(r.who);
  if(shut() || bookShut(b)||b&&!b.solo&&!isOwner(b))return null;
  const save = () => {
    if(!good||busy)return;
    if(b?.wishes?.length&&b.currency!==cur)return toast('有共同願望的帳本不能更換幣別。');
    if(others.length>=40)return toast('每本帳最多 40 位成員。');
    if(b&&!solo&&[...used].some(id=>id&&id!==b.me&&!mem.some(m=>m.id===id&&m.name.trim())))
      return toast('已有分帳或存取紀錄的成員需要保留。');
    const budget=moneyValue(style.budget,cur);
    if(Number.isNaN(budget)||budget<0)return toast('請確認帳本預算');
    try{for(const text of [title,...names])checkedLabel(text);}
    catch(e){return toast(e.message,{tone:'warn'});}
    savePhoto(jacket?.look,look=>{
      if(id&&store.peek(id)!==b)throw Error('帳本已更新，請重新開啟。');
      const mid = b?.me || shortId(6), o = { ...style,jacket:jacket?{...jacket,look}:null, budget: budget||null,solo,...(!solo&&{owner:mid}),title:title.trim(),currency:cur,count:b?.financeProject?false:count, me: mid, members: [{ id: mid, name: author }, ...others.map((m) => ({ id: m.id, name: m.name.trim() }))] }; const x = id ? (store.update(id, o, { label: '改帳本' }), store.peek(id)) : store.create('lbook', o, { label: `開「${o.title}」` }); toast(id ? '改好了' : `開好「${o.title}」`, { undo: true, icon: 'check-circle' }); close(x); then?.(x.id);
    });
  };
  return html`<form class="le-form" onSubmit=${(e) => { e.preventDefault(); save(); }}>
    ${!id&&html`<${Seg} block label="帳本類型" value=${solo?'solo':'shared'}
      options=${[{v:'solo',label:'個人帳本'},{v:'shared',label:'共同帳本'}]}
      onChange=${kind=>setPersonal(kind==='solo')}/>`}
    <${Field} label="名稱"><${Input} auto=${!id} value=${title} maxlength="20" placeholder="例如：家裡、京都五天" onInput=${setT} /></${Field}>${!id && html`<div class="cz-chips">${bookStyles.map(([k,mark,tint]) => html`<button type="button" key=${k} class="cz-chip" onClick=${()=>{setT(k+'帳本');setStyle({...style,mark,tint});}}>${k}</button>`)}</div>`}${!solo && html`<${Field} label="我的名字" hint="別人的手機上會看到這個名字"><${Input} value=${me} maxlength="12" onInput=${setMe} /></${Field}><${Field} label="一起記的人"><div class="le-mems">${mem.map((m, i) => html`<span key=${m.id}><${Input} value=${m.name} maxlength="12" placeholder="名字" aria-label=${`第 ${i + 1} 個人`} onInput=${(name) => setM(mem.map((x) => (x.id === m.id ? { ...x, name } : x)))} />${!used.has(m.id) && mem.length > 1 && html`<${IconBtn} n="x" size="s" label="拿掉這個人" onClick=${() => setM(mem.filter((x) => x.id !== m.id))} />`}</span>`)}<${Btn} size="s" kind="plain" icon="user-plus" onClick=${() => setM([...mem, { id: shortId(6), name: '' }])}>加人</${Btn}></div></${Field}>`}<${Field} row label="用什麼錢算"><${Currency} size="s" label="幣別" value=${cur} onChange=${setC} /></${Field}><${BookCoat} book=${{...b,...style,jacket,title,currency:cur}} change=${setJacket}/><${BookStyle} v=${style} change=${setStyle} cur=${cur}/>${b?.financeProject?html`<p class="cz-dim">專案帳本和個人收支分開計算。</p>`:html`<${Field} row label="算進我的收支" hint="只算我自己那份"><${Toggle} on=${count} label="算進我的收支" onChange=${setN} /></${Field}>`}<footer><span class="sp" /><${Btn} type="submit" kind="primary" busy=${busy} disabled=${!good}>${id ? '儲存' : '開始記'}</${Btn}></footer></form>`;
}
