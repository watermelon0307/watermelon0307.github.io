import {ItemLife,UsageFields} from './life-panel.mjs';
import {repeatFields,spanOf} from './item-life.mjs';
import { PriceWatch } from './price-watch.mjs';
import { priceHistory } from './price-history.mjs';
import { DateCopy } from './handoff.mjs';
import { isOn } from '../../core/registry.mjs';
import { RackFields,More } from '../things/form.mjs';
import { Currency } from './currency-select.mjs';
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtDate, addDays } from '../../core/time.mjs';
import { Btn, Icon, Img, Field, Area, Input, Search, Select, Seg, DateField, TagField, Empty, sheet, toast } from '../../core/ui.mjs';
import {useGallery} from './receipt-photo.mjs';
import { photoSheet, Photos } from './journal.mjs';
import { openRefund } from './share.mjs';
import { openEntry } from './form.mjs';
import { shut } from './lock.mjs';
import * as L from './data.mjs';
import * as P from './possessions.mjs';

const price=x=>x.price==null?'未填金額':L.fmt(x.price,x.currency);
const describe=x=>[x.shop,x.date,x.unit && `${x.qty} ${x.unit}`].filter(Boolean).join(' · ');
const fromEntry=e=>({title:e.title||e.shop||L.nameOf(e),date:e.date,shop:e.shop,price:e.amount,currency:e.currency,expenseId:e.id,bookId:e.bookId,tags:e.tags,state:'owned'});
export const addItem=(entry,then)=>editItem({entry,then});
export function editItem({item,entry,wish,then,clothes,repeat,product}={}) {
  if(shut()||entry&&!L.editable(entry)||item&&!P.isCurrentItem(item))return;
  if(L.veiled())return toast('請先顯示金額，再編輯物品。');
  return sheet(({close})=>html`<${ItemForm} item=${item} product=${product} repeat=${repeat} entry=${entry} wish=${wish} clothes=${clothes} done=${x=>{close();then?.(x);}}/>`,
    {title:repeat?'登記回購':item?'修改物品':wish?'加入願望清單':'加入物品',icon:'package',size:'m',privateArea:'money'}).done;
}

function ItemForm({ item, entry, wish, clothes, repeat, product, done }) {
  const gallery=useGallery();
  const [v,set]=useState(()=>({title:'',qty:'1',unit:'件',currency:L.base(),photos:[],date:today(),state:wish?'wish':'owned',revisit:wish?addDays(today(),7):null,...(repeat&&repeatFields(repeat)),...(entry?fromEntry(entry):{}),...(entry&&product&&{title:product.title,qty:product.qty,price:product.price}),...(repeat&&{title:repeat.title}),...(clothes&&{rack:{group:'服飾'}}),...item}));
  const [error,err]=useState('');
  const changed=()=>!L.editable(v)||L.veiled()||item&&!P.isCurrentItem(item)||repeat&&!P.isCurrentItem(repeat)||
    entry&&(store.get(entry.id)!==entry||entry.locked||entry.secret||!L.editable(entry))||
    repeat&&entry&&(P.items().some(y=>y.expenseId===entry.id)||L.refunded(entry.id)>=entry.amount);
  if(changed())
    return html`<p role="alert">物品或隱私設定已變動，請重新開啟。</p>`;
  const update=patch=>{err('');set(x=>({...x,...patch}));};
  const setKey=k=>x=>update({[k]:x});
  const input=(k,label,money=false,opts={})=>html`<${Field} label=${label}><${Input} aria-label=${label} value=${v[k]??''} onInput=${setKey(k)} inputmode=${money?'decimal':'text'} maxlength=${money?undefined:80} ...${opts}/></${Field}>`;
  const date=(k,label)=>html`<${Field} row label=${label}><${DateField} size="s" label=${label} clear=${k!=='date'} value=${v[k]} onChange=${setKey(k)}/></${Field}>`;
  const submit=()=>gallery.store(v.photos,photos=>{
    try {
      if(changed())throw Error('物品或隱私設定已變動，請重新開啟。');
      const saved=P.putItem({...v,photos},item);
      done(saved);toast(item?'物品已更新':'已加入物品管理',{undo:true});
    }catch(e){err(e.message);return false;}
  });
  const other=v.title&&P.sameName(v.title,item?.id), source=P.original(v);
  return html`<form class="le-form le-item-form" onSubmit=${e=>{e.preventDefault();submit();}}>
    ${input('title','物品名稱',false,{auto:true,placeholder:'例如 隨身耳機'})}
    ${other.length>0 && html`<p class="cz-dim">有 ${other.length} 件同名物品，最近一筆是 ${other[0].date} · ${price(other[0])}</p>`}
    ${source && html`<p class="cz-dim">原始交易 · ${L.nameOf(source)} · ${L.fmt(source.amount,source.currency)}。物品金額可分開填，不會再記一筆。</p>`}
    ${source?.items?.length>0 && html`<${Field} label="從收據選品項"><div class="cz-chips">${source.items.map((i,n)=>html`<button class="cz-chip" key=${n} type="button" onClick=${()=>update({title:i.name,price:i.amount,qty:i.n||1})}>${i.name} · ${L.fmt(i.amount,source.currency)}</button>`)}</div></${Field}>`}
    <${Field} row label="狀態"><${Select} size="s" label="狀態" options=${P.states} value=${v.state} onChange=${state=>update({state,...(state==='empty'&&!v.finishedOn&&{finishedOn:today()})})}/></${Field}>
    <div class="le-fields">
      ${input('price',v.state==='wish'?'期望價格':'購買金額',true)}
      <${Field} label="幣別"><${Currency} label="幣別" value=${v.currency} onChange=${setKey('currency')}/></${Field}>
      ${input('qty','數量或容量',true)}${input('unit','單位',false,{maxlength:12})}
    </div>
    ${input('shop','商家',false,{maxlength:60})}
    ${v.state==='wish'?date('revisit','回顧日期'):html`${date('date','購買日期')}${date('warranty','保固期限')}${date('returnBy','退貨期限')}`}
    ${v.state==='empty'&&html`<${UsageFields} v=${v} patch=${update}/>`}
    ${v.state==='owned'&&html`<details class="le-life-extra"><summary>開封日${v.openedOn&&' · '+v.openedOn}</summary>
      <${UsageFields} v=${v} patch=${update}/></details>`}
    ${v.state==='owned'&&!v.bookId&&html`${input('assessed','目前估值',true,{placeholder:'選填，列入實物資產'})}
      <small>填寫目前估計總價值，留空不計入淨資產。請勿與其他帳戶重複登記。</small>`}
    ${v.state==='sold' && html`${date('soldAt','出售日期')}${input('sale','出售金額',true)}`}
    ${['requested','processing'].includes(v.state) && date('review','追蹤退款')}
    ${['sold','requested','processing','refunded'].includes(v.state) && html`<p class="cz-dim">狀態只供追蹤。退款或出售款項請另外確認入帳。</p>`}
    ${(isOn('things')||isOn('wardrobe'))&&html`<${RackFields} v=${v.rack||{}} unit=${v.unit} change=${setKey('rack')} expand=${clothes}/>`}
    <${Field} label="標籤"><${TagField} tagSource=${()=>L.tagRecords(v.bookId,P.items())} value=${v.tags||[]} onChange=${setKey('tags')}/></${Field}>
    <${Field} label="物品照片"><${Photos} ids=${v.photos||[]} onLoad=${gallery.onLoad} change=${setKey('photos')}/></${Field}>
    <${Field} label="備註"><${Area} rows=${2} value=${v.note||''} onInput=${setKey('note')} maxlength="2000"/></${Field}>
    ${error && html`<p role="alert" class="is-neg">${error}</p>`}
    <footer><span class="sp"/><${Btn} type="submit" kind="primary" disabled=${gallery.busy||!v.title.trim()}>儲存物品</${Btn}></footer>
  </form>`;
}

function Use({ x,close }) {
  const [date,set]=useState(today()), [note,write]=useState('');
  if (!P.isCurrentItem(x)||L.veiled())return null;
  const save=()=>{
    try { P.logUse(x.id,date,note,x); close(); toast('記下這次使用',{undo:true}); }
    catch(e) {toast(e.message,{tone:'warn'});}
  };
  return html`<div class="le-form">
    <${Field} row label="使用日"><${DateField} value=${date} onChange=${set} clear=${false} label="使用日"/></${Field}>
    <${Field} label="使用心得"><${Area} value=${note} onInput=${write} maxlength="500"/></${Field}>
    <footer><span class="sp"/><${Btn} kind="primary" onClick=${save}>儲存紀錄</${Btn}></footer>
  </div>`;
}

function Detail({ x,go }) {
  const state=P.statusOf(x), e=P.original(x), usage=P.usageOf(x), similar=P.sameName(x.title,x.id);
  const pane=usePane();
  const edit=P.isCurrentItem(x),visible=!L.veiled();
  const sale=x.saleId&&store.get(x.saleId);
  const sell=async()=>{
    if(sale||!L.editable(x)||store.peek(x.id)!==x)return;
    const saved=await openEntry({type:'in',amount:x.sale,title:'出售 '+x.title,currency:x.currency,date:x.soldAt,category:'side'}).done;
    if(saved?.type==='in'&&!saved.refundOf&&saved.amount===x.sale&&saved.date===x.soldAt&&saved.currency===x.currency&&
       L.editable(x)&&L.readable(saved)&&store.peek(x.id)===x){
      store.update(x.id,{saleId:saved.id},{label:'連結物品出售收入'});
      toast('出售收入已連結到物品');
    }
  };
  const drop=()=>{if(!P.isCurrentItem(x))return;store.remove(x.id,{label:'移除物品'});go();toast('已移除物品，原始交易照常保留',{undo:true});};
  const buy=async()=>{
    if(!P.isCurrentItem(x)||L.veiled())return;
    const saved=await openEntry({title:x.title,shop:x.shop,amount:x.price,currency:x.currency,tags:x.tags,category:L.guessCat(x.title)}).done;
    if(saved?.kind==='expense' && saved.type==='out' && L.editable(saved) && P.isCurrentItem(x)){
      store.update(x.id,{...fromEntry(saved),state:'owned',revisit:null},{label:'從願望清單移到我的物品'});
      toast('購買紀錄已連到物品',{undo:true});
    }
  };
  return html`<div class="le-main">
    <div class="le-acts"><${Btn} kind="plain" icon="caret-left" onClick=${()=>go()}>我的物品</${Btn}><span class="sp"/>
      ${edit&&html`<${Btn} icon="pencil-simple" onClick=${()=>editItem({item:x})}>修改物品</${Btn}>`}</div>
    <div class="le-panels">
      <div class="le-main">
        <section class="le-card le-item-detail">
          <header><h2>${x.title}</h2><span class="le-tagb">${P.stateLabel(state)}</span></header>
          ${!L.veiled()&&x.photos?.length>0 && html`<div class="le-gallery">${x.photos.map(id=>html`<button type="button" key=${id} onClick=${()=>photoSheet(id,'物品照片',()=>L.readable(x))}><${Img} id=${id} alt="物品照片"/></button>`)}</div>`}
          <p class="le-big">${price(x)}</p><p class="cz-dim">${describe(x)}</p>
          <dl class="le-pairs">
            ${P.unitOf(x)!=null && x.unit && html`<div><dt>每${x.unit}</dt><dd>${L.fmt(P.unitOf(x),x.currency)}</dd></div>`}
            ${[['warranty','保固期限'],['returnBy','退貨期限'],['review','追蹤退款'],['revisit','回顧日期'],['soldAt','出售日期']].map(([k,label])=>x[k]&&html`<div key=${k}><dt>${label}</dt><dd>${x[k]} ${k!=='soldAt'&&html`<${DateCopy} source=${x} date=${x[k]} label=${label}/>`}</dd></div>`)}
            ${x.sale!=null&&html`<div><dt>出售金額</dt><dd>${L.fmt(x.sale,x.currency)}</dd></div>`}
          </dl>
          <p>${x.note}</p><p class="cz-dim">${x.tags?.map(t=>'#'+t).join(' ')}</p>
          ${state==='owned'&&x.assessed>0&&html`<p>已計入實物資產 ${L.fmt(x.assessed,x.currency)}</p>`}
          ${x.assessments?.length>0&&html`<details><summary>估值歷程</summary>
            ${[...x.assessments].reverse().map((v,i)=>html`<div key=${i} class="le-pairline"><span>${v.date}</span><b>${v.amount?L.fmt(v.amount,v.currency):'移出資產'}</b></div>`)}
          </details>`}
          ${x.orderId&&L.readable(store.get(x.orderId))&&html`<${Btn} icon="shopping-bag" onClick=${()=>pane.go('#/ledger/orders?id='+x.orderId)}>原始訂單</${Btn}>`}
          ${state==='sold'&&x.sale>0&&(sale?L.readable(sale)&&html`<${Btn} onClick=${()=>openEntry({id:sale.id})}>查看出售收入</${Btn}>`:
            visible&&edit&&html`<${Btn} kind="primary" onClick=${sell}>登記出售收入</${Btn}>`)}
          ${state==='wish'&&visible&&edit&&html`<${Btn} kind="primary" icon="receipt" onClick=${buy}>買到了，記一筆</${Btn}>`}
          ${e && html`<p>原始交易 · ${L.nameOf(e)} · ${L.fmt(e.amount,e.currency)}${L.refunded(e.id)>0 ? ` · 已退 ${L.fmt(L.refunded(e.id),e.currency)}`:''}</p>
            <div class="le-acts">
              ${L.editable(e)&&html`<${Btn} icon="receipt" onClick=${()=>openEntry({id:e.id})}>看原本那筆</${Btn}>`}
              ${e.receipt&&!L.veiled()&&html`<${Btn} icon="image" onClick=${()=>photoSheet(e.receipt,'收據',()=>L.readable(e))}>看收據</${Btn}>`}
              ${L.editable(e)&&L.refunded(e.id)<e.amount && html`<${Btn} icon="undo-2" onClick=${()=>openRefund(e)}>登記退款</${Btn}>`}
            </div>`}
          ${!e && x.expenseId && html`<p class="cz-dim">原始交易已移除或無法讀取。</p>`}
        </section>
        <${ItemLife} x=${x} similar=${similar} edit=${entry=>editItem({entry,repeat:x,then:go})}/>
      </div>
      <div class="le-main">
        <${PriceWatch} x=${x}/>
        ${state==='owned'&&isOn('things')&&html`<${More} x=${x} state=${state}/>`}
        <section class="le-card"><header><h2>使用日誌</h2>${state==='owned'&&edit&&visible&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>sheet(({close})=>html`<${Use} x=${x} close=${close}/>`,{title:'記一次使用',size:'s'})}>記一次使用</${Btn}>`}</header>
          <p class="cz-dim">使用 ${x.uses.length} 次${usage==null?'':` · 每次約 ${L.fmt(usage,x.currency)}`}</p>
          ${x.uses.map((log,i)=>html`<div key=${i} class="le-pairline"><span>${log.date}　${log.note}</span>${edit&&html`<${Btn} size="s" kind="plain" onClick=${()=>{if(!P.isCurrentItem(x))return;store.update(x.id,{uses:x.uses.filter((_,j)=>i!==j)},{label:'移除使用紀錄'});toast('已移除使用紀錄',{undo:true});}}>移除</${Btn}>`}</div>`).reverse()}
        </section>
        ${similar.length>0&&html`<section class="le-card"><h2>同名物品比價</h2>
          ${[x,...similar].map(y=>html`<button type="button" key=${y.id} class="le-pairline" onClick=${()=>go(y)}><span>${describe(y)}</span><b>${price(y)}${y.unit&&y.qty>1&&y.price!=null?` · 每${y.unit} ${L.fmt(P.unitOf(y),y.currency)}`:''}</b></button>`)}
        </section>`}
      </div>
    </div>
    ${edit&&html`<div><${Btn} kind="plain" icon="trash" onClick=${drop}>移除物品</${Btn}></div>`}
  </div>`;
}

function PriceBadge({x}){
  if(L.veiled()||!x.quotes?.length)return null;
  const {last,alert}=priceHistory(x);
  if(!last)return null;
  return html`<small class="le-price-flag">最新 ${L.fmt(last.amount,x.currency)}${alert&&' · '+alert}</small>`;
}
export function Items({ query,at }) {
  const pane=usePane(), [q,set]=useState(''), tab=['owned','wish','refund','sold','warranty','price','assets','empty'].includes(query.t)?query.t:'all', change=t=>pane.go(at('items',{t:t==='all'?null:t}),{replace:true}), all=P.items(), item=all.find(x=>x.id===query.id);
  const go=x=>pane.go(at('items',{id:x?.id,t:tab==='all'?null:tab}),{replace:true});
  if(item)return html`<${Detail} key=${item.id} x=${item} go=${go}/>`;
  const list=all.filter(x=>[x.title,x.shop,x.note,x.rack?.spot,x.rack?.group,x.shipment?.carrier,...(x.tags||[])].some(s=>P.normalize(s).includes(P.normalize(q))) &&
    (tab==='all'||(tab==='assets'?x.assessed>0&&P.statusOf(x)==='owned':tab==='warranty'?!!x.warranty:tab==='price'?x.price!=null||x.quotes?.length>0:tab==='refund'?['requested','processing','refunded'].includes(P.statusOf(x)):P.statusOf(x)===tab)));
  if(tab==='empty')list.sort((a,b)=>b.finishedOn.localeCompare(a.finishedOn));
  if(tab==='warranty')list.sort((a,b)=>a.warranty.localeCompare(b.warranty));
  if(tab==='price')list.sort((a,b)=>P.normalize(a.title).localeCompare(P.normalize(b.title))||b.date.localeCompare(a.date));
  const due=all.flatMap(x=>P.reminders(x)).sort((a,b)=>a.date.localeCompare(b.date));
  return html`<div class="le-main">
    <div class="le-acts">
      <${Btn} kind="primary" icon="plus" onClick=${()=>editItem({then:go})}>加入物品</${Btn}>
      <${Btn} icon="heart" onClick=${()=>editItem({wish:true,then:go})}>加入願望清單</${Btn}>
      ${isOn('things')&&html`<${Btn} icon="cube" onClick=${()=>pane.go('#/things?tab=case')}>3D 收藏櫃</${Btn}>
        <${Btn} icon="package" onClick=${()=>pane.go('#/things')}>收納盒</${Btn}>`}
    </div>
    ${due.length>0 && html`<section class="le-card"><h2>接下來兩週</h2>${due.map(d=>html`<button type="button" class="le-pairline" key=${d.id+d.label} onClick=${()=>go(d)}><span>${d.title} · ${d.label}</span><b>${fmtDate(d.date)}</b></button>`)}</section>`}
    ${all.length>0 && html`<div class="le-acts"><${Search} value=${q} onInput=${set} placeholder="名稱、店家或標籤"/><${Select} label="物品狀態" size="s" value=${tab} onChange=${change}
      options=${[{v:'all',label:'全部'},{v:'owned',label:'使用中'},{v:'empty',label:'已用完'},{v:'wish',label:'願望清單'},{v:'refund',label:'退款'},{v:'sold',label:'已出售'},{v:'warranty',label:'保固管理'},{v:'price',label:'價格紀錄'},{v:'assets',label:'實物資產'}]}/></div>`}
    ${tab==='price'&&html`<p class="cz-dim">依物品名稱排列。點選物品可記錄報價，追蹤同一規格的價格變化。</p>`}
    ${list.length?html`<div class="le-shelf">${list.map(x=>html`<button type="button" class="le-card" key=${x.id} onClick=${()=>go(x)}>
      ${!L.veiled()&&x.photos?.length?html`<${Img} id=${x.photos[0]} alt=""/>`:html`<${Icon} n=${x.state==='wish'?'heart':'package'}/>`}
      <span class="le-row-t"><b>${x.title}</b><small>${tab==='warranty'?(x.warranty<today()?'已到期 ':'保固到 ')+x.warranty:P.stateLabel(P.statusOf(x))+' · '+(x.finishedOn||x.date)}</small>
        ${tab==='empty'&&x.openedOn&&html`<small>使用 ${spanOf(x,today())?.days} 天</small>`}
        <${PriceBadge} x=${x}/>
        ${tab==='price'&&html`<small>${x.shop&&x.shop+' · '}${x.qty} ${x.unit}${P.unitOf(x)!=null?' · 每'+(x.unit||'件')+L.fmt(P.unitOf(x),x.currency):''}</small>`}</span>
      <strong>${x.quotes?.length>0&&x.price!=null&&tab!=='assets'&&(x.state==='wish'?'期望 ':'購入 ')}${tab==='assets'?L.fmt(x.assessed,x.currency):price(x)}</strong>
    </button>`)}</div>`:html`<${Empty} icon="package" title=${all.length?'沒有符合的物品':'還沒有物品'} text="可以從一筆支出加入物品，保留購買價格和收據連結。" action=${html`<${Btn} onClick=${()=>pane.go(at('list'))}>查看交易</${Btn}>`}/>`}
  </div>`;
}
