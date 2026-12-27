import { html,useState,useEffect } from '../../core/lib.mjs';
import { Btn,Select,Field,Input,Icon,toast,sheet,loadCSS } from '../../core/ui.mjs';
import { shortId } from '../../core/id.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { isOn } from '../../core/registry.mjs';
import { Actions,Form,Line,error } from '../living/common.mjs';
import { current } from './data.mjs';
import * as L from '../ledger/data.mjs';
import { books } from '../ledger/split.mjs';
import { bookTotals } from '../ledger/bookprefs.mjs';
import { bookShut,shut,ready } from '../ledger/lock.mjs';
import { Currency } from '../ledger/currency-select.mjs';

const styles=()=>loadCSS(new URL('../ledger/style.css',import.meta.url).href);
const key=t=>'travel.book.'+t.id;
const eligible=()=>books().filter(x=>!x.locked&&!x.secret&&!bookShut(x));
const bookFor=t=>!shut()&&isOn('ledger')&&eligible().find(x=>x.id===settings.get(key(t)));
const bind=(t,id)=>settings.set(key(t),id||null);

function Setup({t,close}){
  const [id,choose]=useState(()=>bookFor(t)?.id||'new');
  const [title,name]=useState(t.title+' · 旅行帳本'),[limit,change]=useState(''),[currency,set]=useState(L.base);
  if(shut()||!isOn('ledger'))return html`<p>請先開啟並解鎖起司錢包。</p>`;
  const options=[{v:'new',label:'建立個人旅行帳本'},...eligible().map(b=>({v:b.id,label:b.title,sub:b.currency+(b.solo?' · 個人':' · 共同帳本')})),{v:'',label:'不連結帳本'}];
  function submit(){
    current(t.id,t.version);
    if(shut()||!isOn('ledger'))throw Error('請先解鎖起司錢包。');
    let saved=id;
    if(id==='new'){
      if(!title.trim())throw Error('請填帳本名稱。');
      if(limit&&(!/^\d+(\.\d+)?$/.test(limit)||!Number.isSafeInteger(Math.round(Number(limit)*1000))||L.round(+limit,currency)<=0))throw Error('請輸入有效的預算。');
      const me=shortId(6);
      saved=store.create('lbook',{title:title.trim(),currency,budget:L.round(+limit,currency)||null,solo:true,count:true,cycle:'all',
        mark:'plane',tint:'sea',favorites:['trip','move','food'],me,members:[{id:me,name:'我'}]},{label:'開一本旅行帳本'}).id;
    }else if(id&&!eligible().some(b=>b.id===id))throw Error('這本帳目前無法讀取。');
    bind(t,saved);close();toast(saved?'已連結旅行帳本':'已解除連結，帳本和紀錄仍保留。');
  }
  return html`<${Form} commit=${submit}>
    <${Field} label="帳本"><${Select} label="帳本" options=${options} value=${id} onChange=${choose}/></${Field}>
    ${id==='new'?html`
      <${Field} label="帳本名稱"><${Input} aria-label="帳本名稱" value=${title} onInput=${name} maxlength="100"/></${Field}>
      <${Field} row label="統計幣別"><${Currency} value=${currency} onChange=${set}/></${Field}>
      <${Field} label=${'旅費預算 · '+currency}><${Input} value=${limit} placeholder="選填" aria-label="旅費預算" inputmode="decimal" onInput=${change}/></${Field}>
      <small>整本統計。收入和支出也會算進個人收支，可到錢包調整。</small>`:
      html`<small>只在這台裝置連結。更換或解除連結會保留帳本，行程和票券不會分享給帳本成員。</small>`}
    <${Actions} valid=${id!=='new'||!!title.trim()} close=${close} ok=${id==='new'?'建立並連結':id?'連結帳本':'解除連結'}/>
  </${Form}>`;
}
async function setup(t){
  try{await Promise.all([ready,styles()]);sheet(({close})=>html`<${Setup} t=${t} close=${close}/>`,{title:'旅行帳本',icon:'wallet',size:'m'});}
  catch(e){error(e);}
}
export async function spend(t,stop,entry){
  try{
    const [{openEntry}]=await Promise.all([import('../ledger/form.mjs'),ready,styles()]);
    current(t.id);
    if(shut())throw Error('請先解鎖起司錢包。');
    const b=bookFor(t);
    if(!b)return setup(t);
    if(b.role==='view')throw Error('這本帳僅供查看。');
    const date=stop?.date||today();
    return await openEntry(entry?{id:entry.id}:{date,bookId:b.id,currency:b.currency,
      title:stop?.title||'',category:stop?.type==='用餐'?'food':stop?.type==='交通'?'move':'trip'});
  }catch(e){error(e);}
}
export function Wallet({t,go}){
  const [ok,set]=useState(false);
  useEffect(()=>{let live=true;ready.then(()=>live&&set(true));return()=>{live=false;};},[]);
  if(!ok)return null;
  if(!isOn('ledger'))return html`<section class="lv-card">請先到應用開啟起司錢包。</section>`;
  const b=bookFor(t);
  if(shut()||(!b&&settings.get(key(t))))return html`<section class="lv-card">
    <h2>旅行帳本目前無法查看</h2><small>請先確認錢包和帳本都已解鎖。</small>
    <div class="lv-row"><${Btn} icon="wallet" onClick=${()=>go('#/ledger')}>起司錢包</${Btn}>
      ${!shut()&&html`<${Btn} onClick=${()=>setup(t)}>重新選擇</${Btn}>`}</div>
  </section>`;
  if(!b)return html`<section class="lv-intro">
    <${Icon} n="wallet" size=${30}/><h2>這趟旅行花了多少？</h2>
    <p>預訂機票到回家後的退款，都能放進同一本帳。也可以連結已有的共同帳本。</p>
    <div><${Btn} icon="plus" kind="primary" onClick=${()=>setup(t)}>設定旅行帳本</${Btn}></div>
  </section>`;
  const rows=L.pick({book:b.id}),info=bookTotals({...b,cycle:'all'},rows),fmt=n=>L.fmt(n,b.currency);
  return html`<div class="lv-grid">
    <section class="lv-intro">
      <div class="lv-row"><small>${b.currency} · ${b.solo?'個人':'全員'} · 整本累計</small><span class="sp"/>
        <${Btn} size="s" kind="plain" icon="pencil" onClick=${()=>setup(t)}>切換</${Btn}></div>
      <h2>${b.title}</h2><div class="lv-stat"><span>支出<strong>${fmt(info.spent)}</strong></span>
        ${b.budget>0&&html`<span>預算餘額<strong>${fmt(info.left)}</strong></span>`}
      </div>
      ${info.miss>0&&html`<p class="lv-warn">還有 ${info.miss} 筆缺少匯率，尚未列入。</p>`}
      <div class="lv-row">${b.role!=='view'&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>spend(t)}>記下旅費</${Btn}>`}
        <${Btn} icon="wallet" onClick=${()=>go('#/ledger/book/'+b.id)}>打開帳本</${Btn}>
      </div>
    </section>
    <section class="lv-card"><h2>最近帳單</h2>
      <div class="lv-list">${rows.slice(0,12).map(x=>html`<${Line} key=${x.id} title=${L.nameOf(x)}
        sub=${x.date+' · '+x.currency} icon="receipt" onClick=${()=>b.role==='view'?go('#/ledger/book/'+b.id):spend(t,null,x)}>
        <b>${x.type==='out'?'−':x.type==='in'?'+':''}${L.fmt(x.amount,x.currency)}</b>
      </${Line}>`)}</div>${!rows.length&&html`<small>還沒有記下的旅費。</small>`}
    </section>
  </div>`;
}
