// 銀行卡包只管理本機帳戶，不對銀行發送指令。
import {html,useRef,useState,useLayoutEffect} from '../../core/lib.mjs';
import {settings} from '../../core/settings.mjs';
import {usePane} from '../../core/router.mjs';
import {Btn,Icon,IconBtn,Select,Seg,Empty,reduced} from '../../core/ui.mjs';
import {fmtShort} from '../../core/time.mjs';
import {openAccount,openCheck,openOrder} from './accounts.mjs';
import {useQuickFocus} from './capture-target.mjs';
import {openEntry} from './form.mjs';
import {homePrice} from './short-price.mjs';
import {Cover,tintOf} from './card-face.mjs';
import {openCard} from './card-editor.mjs';
import {isBank,cardType,bankLabel,linkedId} from './bank-model.mjs';
import {Entry} from './parts.mjs';
import * as L from './data.mjs';
import {tr} from '../../core/lang.mjs';

const bankTypes=[{v:'cards',label:'滑動卡片'},{v:'stack',label:'卡疊'},{v:'list',label:'列表'}];
const cardsByBank=(list)=>{
  const groups=new Map();
  for(const a of list){
    const id=linkedId(a);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(a);
  }
  return [...groups.values()];
};
const forAccount=a=>import('./io.mjs').then(m=>m.importCSV(null,{account:a.id}));
export const addBank=()=>openAccount(null,{type:'bank'});

export function AccountLine({a,open,active}){
  return html`<button type="button" class=${'le-accline t-'+tintOf(a)} aria-current=${active?'true':null} onClick=${open}>
    <i><${Icon} n=${L.accIcon(a)}/></i><span><b translate="no">${a.title}</b>
      <small>${[isBank(a)?L.veiled()?cardType(a):bankLabel(a,tr):L.ACC.find(t=>t.id===a.type)?.name,a.currency,a.group].filter(Boolean).join(' · ')}</small>
    </span><strong>${homePrice(L.balance(a),a.currency,a.hide,!!a.currency)}</strong><${Icon} n="caret-right"/>
  </button>`;
}
function Cards({groups,index,select,at,edit}){
  const r=useRef(),timer=useRef(),pending=useRef(null),active=useRef(index);
  const follow=useRef(false),[passing,preview]=useState(-1);
  const count=groups.length;
  const stop=()=>{clearTimeout(timer.current);pending.current=null;};
  const left=(el,i)=>el.children[i].offsetLeft-el.children[0].offsetLeft;
  function align(i,smooth=false){
    const el=r.current;
    stop();
    preview(-1);
    if(!el?.children[i])return;
    const x=left(el,i);
    if(!smooth||reduced.peek()){el.scrollLeft=x;return;}
    // WebKit 在平滑滑動的中間也會停頓。選取以目標為準，只有手勢能接手。
    pending.current=x;
    el.scrollTo({left:x,behavior:'smooth'});
    timer.current=setTimeout(()=>{
      if(pending.current===x&&r.current===el){pending.current=null;el.scrollLeft=x;}
    },800);
  }
  function choose(next,keyboard=false){
    // inert 會讓舊卡上的鍵盤焦點掉到頁面。只有焦點在卡內時才隨它移動。
    const el=r.current,focused=el.ownerDocument.activeElement;
    follow.current=keyboard||el.contains(focused);
    if(el.contains(focused))focused.blur();
    active.current=next;
    select(next);
  }
  function jump(next,keyboard=false){
    if(next<0||next>=count)return;
    const adjacent=Math.abs(next-active.current)===1;
    if(next!==active.current)choose(next,keyboard);
    // 鍵盤可以在前一次動畫尚未到位時連續換卡，讓選取和焦點同一幀對齊。
    align(next,adjacent&&!keyboard);
  }
  function keys(e){
    if(count<2||e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    const i=active.current;
    const next={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:count-1}[e.key];
    if(!Number.isInteger(next))return;
    e.preventDefault();
    jump(next,true);
  }
  const scroll=()=>{
    const el=r.current;
    if(!el?.children[1])return;
    if(pending.current!==null){
      if(Math.abs(el.scrollLeft-pending.current)<1.5)stop();
      return;
    }
    clearTimeout(timer.current);
    const gap=left(el,1);
    if(gap<=0)return;
    const i=Math.max(0,Math.min(el.children.length-1,Math.round(el.scrollLeft/gap)));
    // 快速滑過多張時先畫可見範圍，停下後再切換帳單。
    if(count>3)preview(i===active.current?-1:i);
    timer.current=setTimeout(()=>{
      if(r.current!==el)return;
      preview(-1);
      if(i!==active.current)choose(i);
    },125);
  };
  useLayoutEffect(()=>{
    active.current=index;
    align(index);
    const el=r.current;
    let width=el.clientWidth;
    const resize=()=>{
      if(width===el.clientWidth)return;
      width=el.clientWidth;
      align(active.current);
    };
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;
    observer?.observe(el);
    window.addEventListener('resize',resize);
    return ()=>{observer?.disconnect();window.removeEventListener('resize',resize);stop();};
  },[count]);
  useLayoutEffect(()=>{
    if(index!==active.current){active.current=index;align(index);}
    if(follow.current){
      follow.current=false;
      const button=r.current.children[index]?.querySelector('button');
      if(!button)return;
      const doc=button.ownerDocument;
      button.focus({preventScroll:true});
      // WebKit 有時要到下一幀才會解除 inert。若使用者已移走焦點，不搶回來。
      const previous=doc.activeElement;
      if(previous===button)return;
      const next=requestAnimationFrame(()=>{
        if(active.current===index&&button.isConnected&&doc.activeElement===previous)
          button.focus({preventScroll:true});
      });
      return ()=>cancelAnimationFrame(next);
    }
  },[index]);
  // 手勢只接手按鈕的平滑動畫，不取消原生滑動結束時的選取。
  const takeOver=()=>{if(pending.current!==null){stop();scroll();}};
  return html`<div class="le-carousel" role="region" aria-label="我的銀行卡" onKeyDown=${keys}>
    <div class="le-card-track" ref=${r} onScroll=${scroll} onPointerDown=${takeOver} onWheel=${takeOver} onTouchStart=${takeOver}>
      ${groups.map((g,i)=>{
        const card=i===index?at:g[0];
        // 每個位置仍參與原生滑動吸附，只有當前與相鄰卡片取圖、算餘額。
        const near=Math.abs(i-index)<=1||passing>=0&&Math.abs(i-passing)<=1;
        return html`<div class="le-acc-h" key=${linkedId(g[0])} aria-hidden=${i!==index||undefined}
          inert=${i!==index||undefined}>${near&&html`<${Cover} a=${card} big open=${()=>edit(card.id)}/>`}</div>`;
      })}
    </div>
    ${count>1&&html`<div class="le-bank-pager" role="group" aria-label="切換銀行卡">
      <${IconBtn} n="caret-left" label="上一張卡" disabled=${index===0} onClick=${()=>jump(index-1)}/>
      ${count<=8?groups.map((g,i)=>html`<button type="button" class="le-card-dot" key=${g[0].id} aria-label=${'第 '+(i+1)+' 張卡'}
        aria-current=${i===index?'true':null} onClick=${()=>jump(i)}><i/></button>`):html`<small>${index+1} / ${count}</small>`}
      <${IconBtn} n="caret-right" label="下一張卡" disabled=${index===count-1} onClick=${()=>jump(index+1)}/>
    </div>`}
  </div>`;
}
// 一個位置對應一張實體卡。同卡的其他幣別在下方切換，不重複佔位置。
// 每次最多讀四張卡面。展開的那張才需計算餘額，設計卡面與滑動模式共用編輯器。
function CardStack({groups,index,select,at,edit}){
  const stack=useRef(),follow=useRef(null);
  const size=4,start=Math.floor(index/size)*size,end=Math.min(start+size,groups.length);
  useLayoutEffect(()=>{
    const next=follow.current;
    follow.current=null;
    if(next!==index)return;
    const el=stack.current?.children[index-start];
    el?.focus({preventScroll:true});
    el?.scrollIntoView({block:'nearest',inline:'nearest'});
  },[index]);
  function keys(e,i){
    if(e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    const target={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:groups.length-1}[e.key];
    if(!Number.isInteger(target))return;
    e.preventDefault();
    if(target<0||target>=groups.length)return;
    if(target===index){stack.current.children[index-start]?.focus();return;}
    follow.current=target;
    select(target);
  }
  return html`<div class="le-bank-stack">
    <div ref=${stack} role="group" aria-label="切換銀行卡" class=${reduced.value?'le-deck is-still':'le-deck'}>
      ${groups.slice(start,end).map((g,pos)=>{
        const i=start+pos,active=i===index,card=active?at:g[0];
        return html`<button type="button" class="le-acc-h" key=${linkedId(g[0])}
          aria-current=${active?'true':null} onKeyDown=${e=>keys(e,i)}
          onClick=${()=>active?edit(card.id):select(i)}>
          <${Cover} a=${card} big folded=${!active}/>
        </button>`;
      })}
    </div>
    ${groups.length>size&&html`<div class="le-bank-pager" role="group" aria-label="我的銀行卡">
      <${IconBtn} n="caret-left" label="上一頁" disabled=${!start} onClick=${()=>select(start-size)}/>
      <small aria-live="polite">${start+1}–${end} / ${groups.length}</small>
      <${IconBtn} n="caret-right" label="下一頁" disabled=${end>=groups.length} onClick=${()=>select(end)}/>
    </div>`}
  </div>`;
}
function MoreCurrencies({a,select,compact}){
  const family=L.accounts().filter(c=>linkedId(c)===linkedId(a));
  const add=async()=>{
    const currency=['USD','JPY','EUR','TWD','CNY','HKD'].find(c=>!family.some(x=>x.currency===c));
    const item=await openAccount(null,{type:a.type,cardGroup:linkedId(a),title:a.title,group:a.group,bank:a.bank,look:a.look,
      currency:currency||L.base(),close:a.close,due:a.due});
    if(item?.id)select(item.id);
  };
  const design=html`<${Btn} size="s" kind="plain" icon="image" onClick=${()=>openCard(a.id)}>設計卡面</${Btn}>`;
  const title=compact?a.bank?.issuer&&a.bank.issuer!==a.title&&a.bank.issuer:a.title;
  const row=title||family.length>1;
  return html`${row&&html`<header><h2 translate=${title?'no':null}>${title||'同卡幣別'}</h2>${design}</header>`}<div class="le-wallet-cur">
    ${family.length>1?html`<${Select} size="s" label="同卡切換幣別" value=${a.id}
      options=${family.map(x=>({v:x.id,label:x.currency+' · '+L.curOf(x.currency).name}))} onChange=${select}/>`:
      row?html`<span>${L.curOf(a.currency).name}</span>`:design}
    <${Btn} kind="plain" icon="plus" size="s" onClick=${add}>同卡加幣別</${Btn}>
  </div>`;
}
export function BankWallet({at,bankId,focus:quick}){
  const pane=usePane(),go=(key,params)=>pane.go(at(key,params)),list=L.accounts().filter(isBank),groups=cardsByBank(list);
  const focus=bankId.value,pick=id=>{bankId.value=id;},a=list.find(x=>x.id===focus)||list[0],index=groups.findIndex(g=>g.includes(a));
  useQuickFocus(quick,a?.id);
  const saved=settings.get('ledger.bankMode','cards'),veil=L.veiled();
  const mode=bankTypes.some(item=>item.v===saved)?saved:'cards';
  const ShowCards=mode==='stack'?CardStack:Cards;
  if(!a)return html`<div class="le-main"><${Empty} icon="credit-card" title="收好你的第一張卡"
    text="為已有的卡片設定名稱、尾號和餘額。無需提供完整卡號，也不會連接銀行。"/></div>`;
  const bill=L.billOf(a),rows=L.pick({account:a.id}),flagged=rows.filter(e=>e.reviewFlag);
  const jump=key=>()=>go(key,{id:a.id});
  const details=html`<section class="le-card le-bank-detail" aria-live="polite">
        <${MoreCurrencies} a=${a} select=${pick} compact=${mode==='cards'}/>
        <nav class="le-links" aria-label="銀行卡操作">
          ${[['交易明細','receipt',()=>go('acc/'+a.id)],['匯入帳單','upload',()=>forAccount(a)],
            ['調整餘額','sliders-horizontal',()=>openCheck(a.id)],['卡片設定','settings',()=>openAccount(a.id)]].map(([label,icon,run])=>
            html`<button type="button" key=${label} onClick=${run}><${Icon} n=${icon}/><span>${label}</span></button>`)}
        </nav>
        <div class="le-acts">
          <${Btn} icon="arrow-right-left" onClick=${()=>openEntry({account:a.id,currency:a.currency,type:'move'})}>轉帳</${Btn}>
          <${Btn} icon="check-circle" onClick=${jump('match')}>銀行對帳</${Btn}>
          ${a.type==='card'&&html`<${Btn} icon="credit-card" onClick=${jump('credit')}>信用卡帳單</${Btn}>`}
        </div>
        <small class="cz-dim">資料只依記帳與手動匯入更新，未連接銀行。</small>
      </section>`;
  return html`<div class="le-bank-page">
    <div class="le-main">
      <div class="le-bank-head">
        <${Seg} size="s" label="銀行卡檢視" value=${mode} options=${bankTypes} onChange=${v=>settings.set('ledger.bankMode',v)}/>
        <span class="sp"/>
        <${IconBtn} n=${veil?'eye-off':'eye'} label=${veil?'顯示金額':'遮住金額'} onClick=${()=>settings.set('ledger.veil',veil?undefined:true)}/>
        ${list.length>1&&html`<${IconBtn} n="dots-six-vertical" label="卡片排序" onClick=${openOrder}/>`}
      </div>
      ${mode==='list'?html`<section class="le-card le-bank-list">
        ${list.map(row=>html`<${AccountLine} key=${row.id} a=${row} active=${a.id===row.id} open=${()=>pick(row.id)}/>`)}
      </section>`:html`<${ShowCards} groups=${groups} index=${index} select=${i=>{if(i!==index)pick(groups[i][0].id);}} at=${a} edit=${openCard}/>`}
      ${mode==='cards'&&details}
    </div>
    <aside class="le-main">
      ${mode!=='cards'&&details}
      ${bill&&html`<button type="button" class="le-card le-due-summary" onClick=${jump('credit')}>
        <span>本期待還 · ${bill.due?fmtShort(bill.due)+' 前':'未設定繳款日'}</span>
        <strong>${a.hide?'••••':L.fmt(bill.left,a.currency)}</strong>
        <small>未出帳 ${a.hide?'••••':L.fmt(bill.fresh,a.currency)}</small>
      </button>`}
      ${flagged.length>0&&html`<button class="le-line-b" type="button" onClick=${jump('match')}><${Icon} n="flag"/>
        <span>有 ${flagged.length} 筆交易需要核對</span><${Icon} n="caret-right"/></button>`}
      <section class="le-card le-day">
        <header><h2>近期交易</h2><${Btn} kind="plain" size="s" onClick=${()=>go('list',{acc:a.id})}>全部紀錄</${Btn}></header>
        ${rows.slice(0,7).map(e=>html`<${Entry} key=${e.id} e=${e} account=${a.id} day/>`)}
        ${!rows.length&&html`<p class="cz-dim">還沒有交易，匯入帳單或記一筆就能開始核對。</p>`}
      </section>
    </aside>
  </div>`;
}
