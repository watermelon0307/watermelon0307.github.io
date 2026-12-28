// 每次回購建立獨立的物品，購買、開封和用完可分三天登記。
import {html,useState} from '../../core/lib.mjs';
import {today} from '../../core/time.mjs';
import {store} from '../../core/store.mjs';
import {Btn,Field,DateField,Search,sheet,toast,useMore} from '../../core/ui.mjs';
import {itemHistory,spanOf,purchased,usageDates} from './item-life.mjs';
import {original,putItem,statusOf,items,isCurrentItem,normalize} from './possessions.mjs';
import {openEntry} from './form.mjs';
import * as L from './data.mjs';

const available=x=>isCurrentItem(x)&&!L.veiled()&&purchased(statusOf(x));

export function UsageFields({v,patch}){
  const active=v.state==='empty';
  return html`<div class="le-life-fields">
    <${Field} row label="開封日"><${DateField} size="s" label="開封日" value=${v.openedOn} onChange=${openedOn=>patch({openedOn})}/></${Field}>
    ${active&&html`<${Field} row label="用完日"><${DateField} size="s" label="用完日" value=${v.finishedOn} clear=${false} onChange=${finishedOn=>patch({finishedOn})}/></${Field}>
      ${(v.rack?.stock>0||v.assessed>0)&&html`<p class="le-warn">用完後會將這件物品的庫存歸零，並從資產移除估值。</p>`}`}
  </div>`;
}
const stale='物品或隱私設定已變動，請重新開啟。';
function Dates({x,end,close}){
  const [v,set]=useState(()=>({...x,state:end?'empty':'owned',
    openedOn:x.openedOn||(!end?today():null),finishedOn:end?x.finishedOn||today():null}));
  const [issue,warn]=useState('');
  if(!available(x))return html`<p role="alert">${stale}</p>`;
  let error;
  try{usageDates(v,today());}catch(e){error=e.message;}
  const span=!error&&spanOf(v,today());
  function save(){
    try{
      if(!available(x))throw Error(stale);
      putItem(v,x);
      close();
      toast(end?'已記錄用完日':'已更新開封日',{undo:true});
    }catch(e){warn(e.message);}
  }
  return html`<div class="le-form">
    <p>${x.title} · 購買日 ${x.date}</p>
    <${UsageFields} v=${v} patch=${p=>{set({...v,...p});warn('');}}/>
    ${(issue||error)?html`<p role="alert" class="le-warn">${issue||error}</p>`:
      span?html`<p>使用 ${span.days} 天${span.daily!=null&&' · '+L.fmt(span.daily,x.currency)+' / 天'}</p>`:
      html`<p class="cz-dim">開封日可留空，填寫後才估算日均成本。</p>`}
    <footer><span class="sp"/><${Btn} kind="primary" disabled=${!!error} onClick=${save}>${end?'確認用完':'儲存日期'}</${Btn}></footer>
  </div>`;
}
const dates=(x,end)=>sheet(({close})=>html`<${Dates} x=${x} end=${end} close=${close}/>`,
  {title:end?'記錄用完':'記錄開封',icon:'calendar',size:'s',privateArea:'money'});

const sameBook=(x,e)=>(x.bookId||null)===(e.bookId||null);
const eligible=(x,e)=>e?.kind==='expense'&&e.type==='out'&&sameBook(x,e)&&e.currency===x.currency&&
  !e.secret&&!e.locked&&!e.adjust&&!L.feeParent(e)&&L.editable(e)&&store.get(e.id)===e;
function Purchases({x,close}){
  const [q,search]=useState('');
  const ready=available(x);
  const linked=new Set(ready?items().map(y=>y.expenseId):[]);
  const rows=ready?L.pick({type:'out',book:x.bookId,search:q}).filter(e=>eligible(x,e)&&!linked.has(e.id)&&L.refunded(e.id)<e.amount):[];
  const key=normalize(x.title);
  const match=e=>normalize(L.nameOf(e)).includes(key)||e.items?.some(i=>normalize(i.name).includes(key));
  if(!q)rows.sort((a,b)=>Number(!!match(b))-Number(!!match(a)));
  const [n,more]=useMore(rows.length,10);
  if(!ready)return html`<p role="alert">${stale}</p>`;
  return html`<div class="le-form le-repeat-picker">
    <strong translate="no">${x.title} · ${x.qty} ${x.unit}</strong>
    <p class="cz-dim">回購會新增一件物品，保留上次的使用紀錄。</p>
    <div class="le-acts">
      <${Btn} kind="primary" icon="plus" onClick=${()=>close('new')}>記一筆支出</${Btn}>
      <${Btn} icon="package" onClick=${()=>close('item')}>只登記物品</${Btn}>
    </div>
    <h3>連結已有支出</h3>
    <${Search} value=${q} onInput=${search} placeholder="搜尋支出或店家"/>
    ${!rows.length&&html`<p class="cz-dim">同帳本、同幣別沒有可連結的支出。</p>`}
    ${rows.slice(0,n).map(e=>html`<button type="button" class="le-pairline" key=${e.id} onClick=${()=>close(e)}>
      <span translate="no">${L.nameOf(e)}<small>${[e.date,e.shop].filter(Boolean).join(' · ')}</small></span>
      <b>${L.fmt(e.amount,e.currency)}</b>
    </button>`)}
    ${more}
  </div>`;
}
async function repeat(x,edit){
  const choice=await sheet(({close})=>html`<${Purchases} x=${x} close=${close}/>`,
    {title:'登記回購',icon:'repeat',size:'s',privateArea:'money'}).done;
  if(!choice||!available(x))return;
  if(choice==='item')return edit();
  let e=choice;
  if(choice==='new'){
    const first=original(x);
    e=await openEntry({type:'out',title:x.title,shop:x.shop,currency:x.currency,
      category:first?.category||L.guessCat(x.title,'out',x.bookId),amount:x.price,tags:x.tags,bookId:x.bookId}).done;
    if(!e)return;
  }
  if(!available(x)||!eligible(x,e)||items().some(y=>y.expenseId===e.id)||L.refunded(e.id)>=e.amount)
    return toast('請回到物品，重新核對帳本、幣別與支出。');
  edit(e);
}

export function ItemLife({x,similar,edit}){
  const state=statusOf(x);
  if(!purchased(state)||L.veiled())return null;
  const end=state==='empty',owned=state==='owned',T=today();
  const h=itemHistory(x,[x,...similar.filter(y=>purchased(statusOf(y)))],T);
  const span=spanOf(x,T);
  const change=available(x),more=h.rows.length>1;
  const number=n=>L.fmt(n,x.currency);
  return html`<section class="le-card le-item-life">
    <header><h2>開封與回購</h2>
      ${change&&html`<${Btn} icon="repeat" size="s" onClick=${()=>repeat(x,edit)}>登記回購</${Btn}>`}
    </header>
    ${(end||x.openedOn)&&html`<div class="le-item-period">
      <span>開封日<b>${x.openedOn||'—'}</b></span>
      <span>${end?'用完日':'今天'}<b>${x.finishedOn||T}</b></span>
    </div>`}
    ${span&&html`<div class="le-item-span"><strong>${span.days} 天</strong>
      ${span.daily!=null&&html`<span>日均成本 ${number(span.daily)}</span>`}</div>`}
    ${more&&html`<dl class="le-pairs">
      <div><dt>同款購入</dt><dd>${h.rows.length} 件</dd></div>
      ${h.total!=null&&html`<div><dt>購入合計</dt><dd>${number(h.total)}</dd></div>`}
      ${h.avgDays!=null&&html`<div><dt>平均用完時間</dt><dd>${h.avgDays} 天</dd></div>`}
      ${h.delta!=null&&html`<div><dt>同規格比上次</dt><dd>${h.delta===0?'相同':(h.delta>0?'+':'−')+number(Math.abs(h.delta))}</dd></div>`}
    </dl>
    <small class="cz-dim">同帳本與幣別，按購入價計算，不扣部分退款。${h.missing>0&&`另有 ${h.missing} 件未填價格。`}</small>`}
    ${(owned||end)&&change&&html`<div class="le-acts">
      ${owned&&html`<${Btn} size="s" icon="calendar" onClick=${()=>dates(x,false)}>${x.openedOn?'修改開封日':'記錄開封'}</${Btn}>`}
      <${Btn} size="s" icon="check" onClick=${()=>dates(x,true)}>${end?'修改使用期間':'記錄用完'}</${Btn}>
    </div>`}
  </section>`;
}
