import {html,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {today} from '../../core/time.mjs';
import {Field,Btn,Input,Select,Seg,DateField,Toggle,sheet,toast} from '../../core/ui.mjs';
import {useGallery} from './receipt-photo.mjs';
import {Photos} from './journal.mjs';
import {moneyValue} from './calc.mjs';
import {Currency} from './currency-select.mjs';
import {ParcelTools} from '../things/parcel-tools.mjs';
import {delivery} from '../things/model.mjs';
import {accountList} from './scheduled.mjs';
import {shut} from './lock.mjs';
import * as O from './order-data.mjs';
import * as L from './data.mjs';

const options=words=>words.map(v=>({v,label:v}));
const describe=(o)=>o.percent?o.discount+'% 折扣':'折抵 '+L.fmt(o.discount,o.currency);
export const couponText=c=>[describe(c),c.threshold?'滿 '+L.fmt(c.threshold,c.currency):'無門檻',c.shop||'不限店家'].join(' · ');

function Editor({mode,old,close}){
  const gallery=useGallery();
  const coupon=mode==='coupon',logistics=mode==='logistics',pay=mode==='pay',locked=!!old?.expenseId&&!logistics;
  const [v,set]=useState(()=>{
    if(logistics)return {...old.shipment,service:old.service||'無',review:old.review,serviceNote:old.serviceNote||''};
    if(pay)return {date:today(),account:accountList().find(x=>x.currency===old.currency)?.id||null};
    return old||{currency:L.base(),date:today(),qty:'1',unit:'件',photos:[],category:'shop',payable:false};
  });
  const [issue,warn]=useState(''),[record,pick]=useState(null),[match,choose]=useState(false);
  if(shut()||old&&!L.editable(old))return null;
  if(old&&L.veiled())return html`<p class="cz-dim">請先顯示金額，再修改訂單或優惠券。</p>`;
  if(old&&store.get(old.id)!==old)return html`<p class="le-warn" role="alert">項目已變更，請重新開啟。</p>`;
  const patch=x=>{warn('');set(prev=>({...prev,...x}));};
  const field=(key,name,numeric=false,extra={})=>html`<${Field} label=${name}>
    <${Input} aria-label=${name} value=${v[key]??''} inputmode=${numeric?'decimal':'text'} maxlength=${numeric?15:60} onInput=${val=>patch({[key]:val})} ...${extra}/>
  </${Field}>`;
  const day=(key,name,clear=true)=>html`<${Field} row label=${name}><${DateField} label=${name} value=${v[key]} clear=${clear} onChange=${d=>patch({[key]:d})}/></${Field}>`;
  const select=(key,name,options)=>html`<${Field} label=${name}><${Select} label=${name} value=${v[key]||''} options=${options} onChange=${x=>patch({[key]:x})}/></${Field}>`;
  const currency=html`<${Field} label="幣別"><${Currency} label="幣別" value=${v.currency} onChange=${c=>patch({currency:c,couponId:null})}/></${Field}>`;
  const note=field('note','備註',false,{maxlength:500});
  const submit=e=>{
    e.preventDefault();
    return gallery.store(v.photos,photos=>{
    try{
      if(coupon)O.saveCoupon(v,old);
      else if(logistics)O.updateDelivery(old,v);
      else if(pay){
        if(match&&!record)return warn('請先選一筆已有的交易。');
        O.pay(old,match?{record}:v);
      }else O.saveOrder({...v,photos},old);
      close();toast(coupon?'已儲存優惠券':logistics?'已更新物流和售後':pay?match?'已配對交易':'已登記付款':'已儲存訂單',{undo:true});
    }catch(err){warn(err.message);return false;}
    });
  };
  let body;
  if(coupon){
    body=html`
      ${field('title','優惠券名稱')}${field('shop','限定商家',false,{placeholder:'留空代表不限店家'})}
      <${Seg} label="優惠方式" block options=${[{v:false,label:'固定金額'},{v:true,label:'百分比'}]} value=${!!v.percent} onChange=${percent=>patch({percent})}/>
      <div class="le-bank-pair">${field('discount',v.percent?'折扣百分比':'折抵金額',true,{placeholder:v.percent?'八折填 20':''})}${currency}</div>
      ${field('threshold','最低消費',true,{placeholder:'無門檻可留空'})}${day('expires','到期日')}${note}
      <${Field} row label="已在別處使用"><${Toggle} label="已在別處使用" on=${!!v.used} onChange=${used=>patch({used})}/></${Field}>`;
  }else if(logistics){
    body=html`
      <${ParcelTools} source=${old} v=${v} patch=${patch}/>
      ${select('state','物流狀態',options(delivery))}
      ${field('carrier','物流商')}${field('number','物流編號末碼',false,{maxlength:10})}
      ${day('eta',v.state==='待取件'?'取件期限':'預計到貨日')}${field('pickup','取件地點')}
      ${select('service','售後狀態',options(O.services))}
      ${v.service!=='無'&&html`${day('review','下次追蹤')}${field('serviceNote','售後備註',false,{maxlength:500})}`}
      <p class="cz-dim">依商家或物流商資料手動更新。標記退貨不會更動已入帳的金額，收到款項後再登記退款。</p>`;
  }else if(pay){
    const ready=O.candidates(old);
    body=html`
      <p>${old.title} · ${L.fmt(old.amount,old.currency)}</p>
      ${ready.length>0&&html`<${Seg} label="付款方式" block options=${[{v:false,label:'新增支出'},{v:true,label:'配對既有交易'}]} value=${match} onChange=${choose}/>
        <small>找到 ${ready.length} 筆同幣別、同金額的支出。已經記過的請使用配對。</small>`}
      ${match?html`<div class="le-main">${ready.map(e=>html`
        <button type="button" key=${e.id} aria-pressed=${record===e} class="le-match-choice" onClick=${()=>pick(e)}>
          <span>${L.nameOf(e)}<small>${e.date} · ${L.accOf(e.account)?.title||'未指定帳戶'}</small></span>
          <b>${L.fmt(e.amount,e.currency)}</b></button>`)}</div>`:html`
        ${select('account','付款帳戶',[{v:'',label:'不指定帳戶'},...accountList().filter(a=>a.currency===old.currency).map(x=>({v:x.id,label:x.title}))])}
        ${day('date','實際付款日',false)}
        ${old.photos.length>0&&select('receipt','附上訂單照片作為收據',[{v:'',label:'不附上'},...old.photos.map((id,i)=>({v:id,label:'相簿第 '+(i+1)+' 張'}))])}
      `}
      <p class="cz-dim">只記錄已完成的付款，不會向商家付款或要求銀行扣款。</p>`;
  }else{
    const deals=O.offers(v,old),c=deals.find(x=>x.id===v.couponId),gross=moneyValue(v.gross,v.currency);
    body=html`
      ${field('title','商品名稱',false,{maxlength:80})}
      ${field('shop','商家',false,{disabled:locked&&!!v.couponId})}
      ${locked?html`<p>${v.date} · 實付 ${L.fmt(v.amount,v.currency)} · 已連結交易</p>`:html`
        <div class="le-bank-pair">${field('gross','訂單原價',true)}${currency}</div>
        ${day('date','下單日期',false)}
        ${(deals.length>0||v.couponId)&&select('couponId','優惠券',[{v:'',label:'不使用'},...deals.map(x=>({v:x.id,label:x.title+' · '+describe(x)}))])}
        ${Number.isNaN(gross)&&html`<p class="le-warn" role="alert">請核對金額和幣別的小數位數</p>`}
        ${c&&gross>0&&html`<p class="cz-dim">${couponText(c)} · 折後 ${L.fmt(gross-O.discount(c,gross),v.currency)}</p>`}
        ${day('due','付款期限')}
        <${Field} row label="列為應付款" hint="自淨資產扣除，有期限時也列入現金流。付款後只保留實際交易。">
          <${Toggle} label="列為應付款" on=${!!v.payable} onChange=${payable=>patch({payable})}/>
        </${Field}>
        ${select('category','支出分類',L.cats().map(x=>({v:x.id,label:x.name,icon:x.icon})))}
      `}
      <div class="le-bank-pair">${field('qty','數量或容量',true)}${field('unit','單位',false,{maxlength:12})}</div>
      ${field('number','訂單編號末碼',false,{maxlength:10})}
      ${day('returnBy','退貨期限')}${day('warranty','保固期限')}${note}
      <${Field} label="訂單照片與憑證" hint="請先遮住完整卡號、驗證碼和其他銀行資料。">
        <${Photos} ids=${v.photos||[]} onLoad=${gallery.onLoad} change=${photos=>patch({photos})}/>
      </${Field}>`;
  }
  return html`<form class="le-form le-order-form" onSubmit=${submit}>
    ${body}
    ${issue&&html`<p role="alert">${issue}</p>`}
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} type="submit" kind="primary" disabled=${gallery.busy||match&&!record}>${pay?match?'確認配對':'確認已付款':coupon?'儲存優惠券':logistics?'儲存狀態':'儲存訂單'}</${Btn}></footer>
  </form>`;
}

const edit=(mode,title,old)=>!shut()&&sheet(({close})=>html`<${Editor} mode=${mode} old=${old} close=${close}/>`,{title,size:'m',privateArea:'money'});
export const editOrder=o=>edit('order',o?'編輯訂單':'新增訂單',o);
export const editCoupon=c=>edit('coupon',c?'編輯優惠券':'新增優惠券',c);
export const editShipping=o=>edit('logistics','物流與售後',o);
export const payOrder=o=>edit('pay','登記訂單付款',o);
