import {html,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {today,fmtShort} from '../../core/time.mjs';
import {usePane} from '../../core/router.mjs';
import {Btn,Icon,Img,Empty,Search,Seg,Select,toast,confirm,useMore} from '../../core/ui.mjs';
import {photoSheet} from './journal.mjs';
import {openRefund} from './share.mjs';
import {openEntry} from './form.mjs';
import {editCoupon,editOrder,payOrder,editShipping,couponText} from './order-forms.mjs';
import {normalize,items} from './possessions.mjs';
import * as O from './order-data.mjs';
import * as L from './data.mjs';

const noteAction=(go,msg)=>{
  try{go();toast(msg,{undo:true});}catch(e){toast(e.message,{tone:'warn'});}
};
const subtitle=o=>[o.date,o.shop,o.number&&'末碼 '+o.number].filter(Boolean).join(' · ');
const info=o=>O.outstanding(o)?o.due&&'付款期限 '+fmtShort(o.due):
  O.activeService(o)?o.review&&'追蹤 '+fmtShort(o.review):
  O.isOpen(o)&&o.shipment.eta?(o.shipment.state==='待取件'?'取件期限 ':'預計 ')+fmtShort(o.shipment.eta):'';
const match=(o,q)=>!q||[o.title,o.shop,o.note,o.number,o.shipment?.number,o.shipment?.carrier].some(x=>normalize(x).includes(normalize(q)));

function Coupons({go}){
  const [q,set]=useState(''),[mode,pick]=useState('');
  const all=O.coupons(),orders=O.orders(),list=all.filter(c=>match(c,q)&&(!mode||O.couponStatus(c,orders)===mode));
  const [n,more]=useMore(list.length,30);
  const remove=async c=>{
    if(await confirm({title:'移除優惠券？',text:c.title,ok:'移到回收站'})&&L.editable(c)&&!O.usedBy(c)&&store.peek(c.id)===c)
      noteAction(()=>store.remove(c.id,{label:'移除優惠券'}),'已移除優惠券');
  };
  return html`<div class="le-main">
    <div class="le-acts">
      <${Select} size="s" label="優惠券狀態" value=${mode} options=${[{v:'',label:'全部狀態'},...['可使用','已保留','已使用','已過期'].map(v=>({v,label:v}))]} onChange=${pick}/>
      <span class="sp"/><${Btn} icon="plus" kind="primary" onClick=${()=>editCoupon()}>新增優惠券</${Btn}>
    </div>
    ${all.length>0&&html`<${Search} value=${q} onInput=${set} placeholder="名稱、店家或備註"/>`}
    ${!list.length&&html`<${Empty} icon="ticket" title=${all.length?'沒有符合的券':'還沒有優惠券'} text="保存可用金額、商家和期限，建立訂單時再選擇是否折抵。"/>`}
    <div class="le-order-grid">
      ${list.slice(0,n).map(c=>{
        const state=O.couponStatus(c,orders),o=O.usedBy(c,orders);
        return html`<article class="le-card le-ticket" key=${c.id}>
          <header><h2>${c.title}</h2><span class="le-tagb">${state}</span></header>
          <b>${couponText(c)}</b><small>${c.expires?c.expires+' 到期':'無期限'} ${c.note}</small>
          <div class="le-acts">
            ${o?html`<${Btn} size="s" icon="shopping-bag" onClick=${()=>go('orders',{id:o.id})}>查看對應訂單</${Btn}>`:html`
              <${Btn} kind="plain" size="s" onClick=${()=>remove(c)}>移除</${Btn}><span class="sp"/>
              <${Btn} size="s" icon="pencil-simple" onClick=${()=>editCoupon(c)}>編輯優惠券</${Btn}>`}
          </div>
        </article>`;
      })}
    </div>${more}
  </div>`;
}
function OrderDetail({o,go}){
  const e=O.paid(o),back=e?L.refunded(e.id):0,x=items().find(item=>item.id===o.itemId||item.expenseId&&item.expenseId===o.expenseId);
  const c=o.couponId&&store.get(o.couponId),remaining=e?L.round(e.amount-back,e.currency):0,ship=o.shipment;
  const cancel=async()=>{
    const name=o.cancelled?'恢復訂單':'取消訂單';
    if(await confirm({title:name+'？',text:'只會更新本機狀態。請另行在原商家處理購物訂單。',ok:name}))
      noteAction(()=>O.cancel(o),name+'紀錄已儲存');
  };
  const unlink=async()=>{
    if(await confirm({title:'解除付款配對？',text:'原支出仍會保留，請在核對後再選擇交易。這張訂單暫時不列為應付款。',ok:'解除配對'}))
      noteAction(()=>O.unlink(o),'已解除配對');
  };
  const archive=async()=>{
    if(await confirm({title:'移除已取消的訂單？',text:'可以從回收站復原。',ok:'移除訂單'})&&L.editable(o)&&store.peek(o.id)===o){
      store.remove(o.id,{label:'移除訂單'});go('orders');toast('訂單已移到回收站',{undo:true});
    }
  };
  return html`<div class="le-main le-order-detail">
    <div class="le-acts">
      <${Btn} size="s" icon="caret-left" onClick=${()=>go('orders')}>我的訂單</${Btn}>
      <span class="sp"/><${Btn} size="s" icon="pencil-simple" onClick=${()=>editOrder(o)}>編輯訂單</${Btn}>
    </div>
    <div class="le-planned">
      <div class="le-main">
        <section class="le-card">
          <header><h2>${o.title}</h2><span class="le-tagb">${O.stage(o)}</span></header>
          <small>${subtitle(o)}</small><p class="le-big">${L.fmt(o.amount,o.currency)}</p>
          <dl class="le-pairs">
            <div><dt>規格</dt><dd>${o.qty} ${o.unit}</dd></div>
            ${c&&html`<div><dt>${c.title}</dt><dd>−${L.fmt(o.discount,o.currency)}</dd></div>`}
            ${O.outstanding(o)&&o.due&&html`<div><dt>付款期限</dt><dd>${o.due}</dd></div>`}
            ${o.returnBy&&html`<div><dt>退貨期限</dt><dd>${o.returnBy}</dd></div>`}
            ${o.warranty&&html`<div><dt>保固期限</dt><dd>${o.warranty}</dd></div>`}
            ${e&&html`<div><dt>付款日</dt><dd>${e.date}</dd></div>
              <div><dt>付款帳戶</dt><dd>${L.accOf(e.account)?.title||'未指定'}</dd></div>`}
            ${back>0&&html`<div><dt>已退款</dt><dd>${L.fmt(back,o.currency)}</dd></div>
              <div><dt>實際支出</dt><dd>${L.fmt(remaining,o.currency)}</dd></div>`}
          </dl>
          ${o.note&&html`<p>${o.note}</p>`}
          ${O.outstanding(o)&&o.payable&&html`<small>已列為應付款</small>`}
          <div class="le-acts">
            ${!o.expenseId&&html`<${Btn} kind="plain" onClick=${cancel}>${o.cancelled?'恢復訂單':'取消訂單'}</${Btn}>`}
            ${o.cancelled&&html`<${Btn} kind="plain" onClick=${archive}>移除訂單</${Btn}>`}
            ${O.outstanding(o)&&html`<${Btn} kind="primary" icon="check" onClick=${()=>payOrder(o)}>登記付款</${Btn}>`}
            ${e&&html`<${Btn} icon="receipt" size="s" onClick=${()=>openEntry({id:e.id})}>查看付款</${Btn}>
              ${remaining>0&&html`<${Btn} icon="undo-2" size="s" onClick=${()=>openRefund(e)}>登記退款</${Btn}>`}
              ${!x&&!back&&!e.claim&&html`<${Btn} kind="plain" size="s" onClick=${unlink}>解除配對</${Btn}>`}`}
            ${!e&&o.expenseId&&html`<${Btn} onClick=${()=>go('recycle')}>從回收站核對付款</${Btn}>`}
          </div>
        </section>
        ${!L.veiled()&&(o.photos.length>0||e?.receipt)&&html`<section class="le-card"><h2>照片與收據</h2>
          <div class="le-gallery">${[...new Set([...o.photos,e?.receipt].filter(Boolean))].map(id=>html`
            <button type="button" key=${id} onClick=${()=>photoSheet(id,'訂單憑證',()=>L.readable(store.get(o.id)))}><${Img} id=${id} alt="訂單憑證"/></button>`)}</div>
        </section>`}
      </div>
      <div class="le-main">
        ${e&&html`<section class="le-card">
          <header><h2>物流與售後</h2><${Btn} size="s" onClick=${()=>editShipping(o)}>更新狀態</${Btn}></header>
          <b>${[ship.state,ship.carrier,ship.number&&'末碼 '+ship.number].filter(Boolean).join(' · ')}</b>
          <small>${[ship.eta&&(ship.state==='待取件'?'取件期限 ':'預計到貨日 ')+ship.eta,ship.pickup,o.service!=='無'&&o.service,o.review&&'追蹤 '+o.review].filter(Boolean).join(' · ')}</small>
          ${o.serviceNote&&html`<p>${o.serviceNote}</p>`}
          <small>按「更新狀態」可貼上通知或前往官網查件。</small>
          ${x?html`<${Btn} onClick=${()=>go('items',{id:x.id})}>查看物品</${Btn}>`:
           ship.state==='已收件'&&remaining>0&&html`<${Btn} icon="package" onClick=${()=>noteAction(()=>O.register(o),'已加入物品庫')}>加入物品庫</${Btn}>`}
        </section>`}
        <section class="le-card"><h2>訂單歷程</h2>
          ${[...o.history].reverse().map((h,i)=>html`<div class="le-review-check" key=${i}><small>${h.date}</small><span>${h.msg}</span></div>`)}
        </section>
      </div>
    </div>
  </div>`;
}

export function Orders({at,query}){
  const pane=usePane(),go=(tab,args)=>pane.go(at(tab,args));
  const [q,set]=useState(''),[filter,pick]=useState('all'),list=O.orders(),o=list.find(x=>x.id===query.id);
  const where={
    all:()=>true,pay:O.outstanding,send:x=>O.isOpen(x)&&O.stage(x)!=='已退款',
    service:x=>O.activeService(x)||['已退款','部分退款'].includes(O.stage(x)),done:x=>O.stage(x)==='已收件'
  };
  const shown=list.filter(o=>where[filter](o)&&match(o,q));
  const [n,more]=useMore(shown.length,36),coupon=query.t==='coupon';
  if(o)return html`<${OrderDetail} key=${o.id} o=${o} go=${go}/>`;
  const soon=O.upcoming(today(),7);
  return html`<div class="le-main le-orders">
    <${Seg} label="購物管理" block options=${[{v:'order',label:'我的訂單'},{v:'coupon',label:'優惠券錢包'}]}
      value=${coupon?'coupon':'order'} onChange=${t=>go('orders',t==='coupon'?{t}:{})}/>
    ${coupon?html`<${Coupons} go=${go}/>`:html`
      <div class="le-acts">
        <${Select} size="s" label="訂單篩選" value=${filter} onChange=${pick} options=${
          [['all','全部'],['pay','待付款'],['send','待收貨'],['done','已收件'],['service','售後與退款']].map(([v,label])=>({v,label:label+' · '+list.filter(where[v]).length}))}/>
        <span class="sp"/><${Btn} icon="plus" kind="primary" onClick=${()=>editOrder()}>新增訂單</${Btn}>
      </div>
      ${list.length>0&&html`<${Search} value=${q} onInput=${set} placeholder="商品、商家或物流編號末碼"/>`}
      ${soon.length>0&&!q&&filter==='all'&&html`<section class="le-card le-ticket-due">
        <header><h2>接下來七天</h2><small>${soon.length} 項</small></header>
        ${soon.slice(0,5).map(({o,date,label})=>html`<button type="button" key=${o.id+label}
          onClick=${()=>go('orders',o.kind==='moneycoupon'?{t:'coupon'}:{id:o.id})}>
          <span>${o.title} · ${label}</span><b>${fmtShort(date)}</b></button>`)}
      </section>`}
      ${!shown.length&&html`<${Empty} icon="shopping-bag" title=${list.length?'沒有符合的訂單':'還沒有購物訂單'}
        text="可先記待付款，再配對帳單、追蹤收貨日期與退款。"/>`}
      <div class="le-order-grid">
      ${shown.slice(0,n).map(x=>html`
        <button class="le-card le-order-tile" type="button" key=${x.id} onClick=${()=>go('orders',{id:x.id})}>
          <header><span class="le-tagb">${O.stage(x)}</span><small>${info(x)}</small></header>
          <div class="le-draft-title">
            ${!L.veiled()&&x.photos[0]?html`<${Img} id=${x.photos[0]} alt=""/>`:html`<span class="le-ci t-cheese"><${Icon} n="package"/></span>`}
            <div><strong>${x.title}</strong><small>${subtitle(x)}</small></div><b>${L.fmt(x.amount,x.currency)}</b>
          </div>
        </button>`)}
      </div>
      ${more}
      <div class="le-acts"><${Btn} icon="boxes" size="s" onClick=${()=>go('items')}>物品管理</${Btn}>
        <${Btn} size="s" icon="heart" onClick=${()=>go('items',{t:'wish'})}>願望清單</${Btn}></div>
    `}
  </div>`;
}
