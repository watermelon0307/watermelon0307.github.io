import {textFilter} from './text-filter.mjs';
import { moneyValue } from './calc.mjs';
import {html,useState} from '../../core/lib.mjs';
import {validDate} from './checks.mjs';
import {today} from '../../core/time.mjs';
import {store} from '../../core/store.mjs';
import {titleOf} from '../../core/registry.mjs';
import {Btn,Empty,Field,Input,Seg,Search,Toggle,IconBtn,Icon,confirm,sheet,toast,useMore} from '../../core/ui.mjs';
import {openEntry,AccSelect} from './form.mjs';
import * as L from './data.mjs';
import {presetFields} from './preset-model.mjs';
import {activeTarget,targetOf} from './capture-target.mjs';
import {shut} from './lock.mjs';

const types=[{v:'out',label:'支出'},{v:'in',label:'收入'},{v:'move',label:'轉帳'}];
const usable=o=>!shut()&&o&&!o.secret&&!o.locked&&!o.deletedAt&&L.allowsSuggestions(o.bookId)&&!o.archived&&L.editable(o)&&
  (!o.bookId||store.get(o.bookId)?.solo&&!store.get(o.bookId).archived);
export const candidate=o=>o?.kind==='expense'&&usable(o)&&!L.isPoint(o.currency)&&!o.settle&&!o.claim&&
  !o.refundOf&&!o.reimbursement&&!o.adjust&&!o.split&&!L.feeParent(o);
const personalAccount=id=>{
  const a=L.accOf(id);
  return a?.kind==='account'&&!a.deletedAt&&!a.archived&&!a.closed?a:null;
};
const allowed=(o,bookId)=>usable(o)&&(!bookId||o.bookId===bookId);
const warn=x=>toast(x.message||x,{tone:'warn'});

function prepare(o,day){
  if(!usable(o)||store.peek(o.id)!==o)throw Error('這筆範本已更動，請重新選擇。');
  const v=presetFields(o);
  for(const id of [v.account,v.to]){
    if(id&&!personalAccount(id))throw Error('原帳戶已停用，請先修改範本。');
  }
  const project=store.get(v.projectId);
  if(v.projectId&&(project?.kind!=='project'||project.archived||project.deletedAt))
    throw Error('原專案已停用，請改用其他範本。');
  if(v.type==='move'){
    if(!v.account||!v.to||v.to===v.account||v.currency!==personalAccount(v.account).currency)
      throw Error('請確認轉帳帳戶與幣別。');
  }else if(v.category&&!L.cats(v.type).some(c=>c.id===v.category)){
    v.category=L.guessCat(v.title,v.type,v.bookId);v.categoryPath=null;
  }
  return {...v,date:validDate(day)?day:today()};
}

function launch(o,day){
  try{openEntry(prepare(o,day));}catch(e){warn(e);}
}

export function editPreset(source=null,bookId=source?.bookId,account=null){
  const scope=targetOf(bookId,account);
  if(!activeTarget(scope)||L.veiled()||source&&!usable(source))return;
  return sheet(({close})=>html`<${Edit} source=${source} scope=${scope} close=${close}/>`,
    {title:source?.kind==='moneytemplate'?'修改範本':'存為範本',size:'s',icon:'copy'});
}
function Edit({source,scope,close}){
  const old=source?.kind==='moneytemplate', [title,setTitle]=useState(source?L.nameOf(source):'');
  const [amount,setAmount]=useState(String(source?.amount??'')),[remember,rememberAmount]=useState(!!source?.amount);
  const [type,change]=useState(source?.type||'out'),[account,select]=useState(scope?.projectId?null:source?source.account:scope?.account||L.useAcc()),[to,dest]=useState(source?.to||null);
  const [error,fail]=useState('');
  if(!activeTarget(scope)||L.veiled()||source&&!usable(source))return null;
  const book=store.get(scope?.bookId),move=type==='move',from=personalAccount(account);
  const currency=move?from?.currency:source?.currency||(scope?.bookId?scope.currency:from?.currency)||L.base();
  const save=e=>{
    e.preventDefault();
    fail('');
    try{
      if(!activeTarget(scope)||L.veiled()||source&&(store.peek(source.id)!==source||!usable(source)))throw Error('資料已變更，請重新開啟。');
      if(source&&!old&&!candidate(source))throw Error('請選擇一般的收入、支出或轉帳。');
      if(account&&!from||move&&(!from||!personalAccount(to)||to===account))throw Error('請確認轉帳帳戶與幣別。');
      const value=remember?moneyValue(amount,currency||L.base()):null;
      if(remember&&!(value>0))throw Error('請填寫金額，或關閉「保留金額」。');
      if(scope?.projectId&&(account||move))throw Error('專案帳本無法使用個人帳戶。');
      const v=presetFields({...source,title,account,to,type,currency,bookId:scope?.bookId,
        projectId:scope?.projectId||source?.projectId,amount:value,
        category:source?.category||L.guessCat(title,type,scope?.bookId)});
      if(old)store.update(source.id,v,{label:'修改交易範本'});
      else store.create('moneytemplate',v,{label:'儲存交易範本'});
      close();toast('已存入交易範本',{undo:true});
    }catch(e){fail(e.message);}
  };
  return html`<form class="le-form" onSubmit=${save}>
    ${source?html`<small class="cz-dim">${types.find(t=>t.v===type)?.label} · ${currency}${book?' · '+titleOf(book):''}</small>`:
      html`<${Seg} label="交易類型" block options=${scope?.projectId?types.slice(0,2):types} value=${type} onChange=${change}/>`}
    ${!source&&book&&html`<small class="cz-dim">${titleOf(book)} · ${currency}</small>`}
    <${Field} label="交易名稱"><${Input} auto aria-label="交易名稱" maxlength="60" value=${title} onInput=${setTitle} placeholder="例如：午餐"/></${Field}>
    ${!book?.financeProject&&html`<${Field} row label=${move?'轉出帳戶':'帳戶'}>
      <${AccSelect} value=${account} onChange=${select} not=${move?to:null}/></${Field}>`}
    ${move&&html`<${Field} row label="轉入帳戶"><${AccSelect} label="轉入帳戶" value=${to} not=${account} onChange=${dest}/></${Field}>`}
    <${Field} row label="保留金額"><${Toggle} label="保留金額" on=${remember} onChange=${rememberAmount}/></${Field}>
    ${remember&&html`<${Field} label=${'金額 · '+(currency||L.base())}><${Input} aria-label="範本金額" inputmode="decimal" value=${amount} onInput=${setAmount}/></${Field}>`}
    <p class="cz-dim">收據、備註、對帳編號與匯率不會複製。</p>
    ${error&&html`<p role="alert" class="le-warn">${error}</p>`}
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} type="submit" kind="primary" disabled=${!title.trim()}>儲存範本</${Btn}>
    </footer>
  </form>`;
}

async function drop(o){
  if(!await confirm({title:'移除這個範本？',text:'已記下的交易會保留。',ok:'移除',danger:true}))return;
  if(usable(o)&&store.peek(o.id)===o){
    store.remove(o.id,{label:'移除交易範本'});
    toast('範本已移到回收站',{undo:true});
  }
}
function PresetRow({o,recent,day}){
  const book=store.get(o.bookId),account=personalAccount(o.account);
  const desc=[recent&&o.date,book&&titleOf(book),o.type==='move'?'轉帳':L.catOf(o.category,o.type).name,
    account&&titleOf(account)].filter(Boolean).join(' · ');
  const name=L.nameOf(o);
  return html`<div class="le-row is-line">
    <button type="button" class="le-row-b" aria-label=${(recent?'存為範本':'套用範本')+' · '+name}
      onClick=${()=>recent?editPreset(o):launch(o,day)}>
      <span class="le-row-t"><b translate=${o.title?'no':null}>${name}</b><small>${desc}</small></span>
      <b>${o.amount?L.fmt(o.amount,o.currency):'自填金額'}</b>
      ${recent&&html`<${Icon} n="plus"/>`}
    </button>
    ${!recent&&html`<${IconBtn} n="pencil" label=${'修改範本 · '+name} onClick=${()=>editPreset(o)}/>
      <${IconBtn} n="trash" label=${'移除範本 · '+name} onClick=${()=>drop(o)}/>`}
  </div>`;
}
export function Presets({bookId,account,day}){
  const [q,find]=useState(''),[tab,switchTab]=useState('mine');
  const recent=tab==='recent',match=textFilter(q);
  const list=store.all(recent?'expense':'moneytemplate',{archived:false})
    .filter(o=>allowed(o,bookId)&&(!account||o.account===account)&&(!recent||candidate(o))&&(!match||
      match([L.nameOf(o),o.shop,...(o.tags||[]),o.bookId&&titleOf(store.get(o.bookId))],o.date)))
    .sort((a,b)=>recent?L.byNew(a,b):b.updatedAt.localeCompare(a.updatedAt));
  const [n,more]=useMore(list.length,30);
  if(!activeTarget(targetOf(bookId,account)))return html`<p class="cz-dim">請確認帳本是否可以編輯。</p>`;
  if(L.veiled())return html`<p class="cz-dim">請先解除金額隱藏再查看交易範本。</p>`;
  const selected=account&&personalAccount(account);
  return html`<div class="le-main le-presets">
    <section class="le-card">
      <header><h2>${bookId?'這本帳的範本':selected?'這個帳戶的範本':'常用交易'}</h2>
        <${Btn} icon="plus" onClick=${()=>editPreset(null,bookId,account)}>新增範本</${Btn}>
      </header>
      ${selected&&html`<p translate="no">${titleOf(selected)} · ${selected.currency}</p>`}
      <${Seg} block options=${[{v:'mine',label:'已儲存'},{v:'recent',label:'從舊帳建立'}]} value=${tab} label="交易範本" onChange=${v=>{find('');switchTab(v);}}/>
      <p class="cz-dim">${recent?'選擇個人帳本中的收入、支出或轉帳。':validDate(day)?`套用日期 ${day}`:'點選範本帶入今天的日期，確認金額後再記帳。'}</p>
      <${Search} value=${q} onInput=${find} placeholder="搜尋交易名稱、商家或標籤"/>
      ${list.length?html`<div>${list.slice(0,n).map(o=>html`<${PresetRow} day=${day} key=${o.id} o=${o} recent=${recent}/>`)}${more}</div>`:
        html`<${Empty} icon="copy" title=${match||recent?'找不到符合的紀錄':'還沒有交易範本'}
          action=${!recent&&!match&&html`<${Btn} onClick=${()=>switchTab('recent')}>選擇交易</${Btn}>`}/>`}
    </section>
  </div>`;
}
