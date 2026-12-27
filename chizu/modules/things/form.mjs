import { html,useState } from '../../core/lib.mjs';
import { Btn,Field,Input,Area,DateField,Check,sheet,toast,confirm } from '../../core/ui.mjs';
import { Actions,Form,select,run } from '../living/common.mjs';
import { groups,garments,wash,seasons,delivery,low,openPackage } from './model.mjs';
import { adjust,ship,goods,arrange,saveOutfit,wardrobe,outfits,wearOutfit } from './data.mjs';
import {ParcelTools} from './parcel-tools.mjs';
import {openQuote} from '../ledger/price-watch.mjs';

const text=(v,key,label,patch,ph,max=80,decimal=false)=>html`<${Field} label=${label}>
  <${Input} value=${v[key]??''} aria-label=${label} maxlength=${max} placeholder=${ph} inputmode=${decimal?'decimal':'text'} onInput=${s=>patch({[key]:s})}/>
</${Field}>`;
const pick=(v,key,label,options,patch)=>select(label,options,v[key]||options[0],value=>patch({[key]:value}));
const date=(v,key,label,patch)=>html`<${Field} row label=${label}><${DateField} label=${label} value=${v[key]} onChange=${d=>patch({[key]:d})}/></${Field}>`;
export function RackFields({v,change,unit,expand=false,inline=false}){
  const patch=p=>change({group:'日用品',...v,...p,...(p.group==='服飾'&&{stock:null,min:null,expires:null})});
  const fields=html`<div class="lv-stack">
    ${text(v,'spot','收納位置',patch,'書櫃第二層或玄關左側')}
    ${pick(v,'group','物品類別',groups,patch)}
    ${v.group==='服飾'?html`
      ${pick(v,'garment','服飾分類',garments,patch)}
      <div class="lv-pair">${text(v,'hue','顏色',patch,'米白',32)}${text(v,'size','尺寸',patch,'M',20)}</div>
      ${pick(v,'season','適合季節',seasons,patch)}
      ${pick(v,'wash','洗滌狀態',wash,patch)}
      ${text(v,'care','洗護備註',patch,'平放晾乾',220)}
    `:html`<div class="lv-pair">${text(v,'stock','目前庫存',patch,unit||'選填',14,true)}${text(v,'min','補貨門檻',patch,'選填',14,true)}</div>
      ${date(v,'expires','用品效期',patch)}
      <small>庫存與購買數量分開記。達到或低於門檻時會出現在補貨清單。</small>`}
  </div>`;
  return inline?fields:html`<details open=${expand||undefined} class="le-pref"><summary>收納、庫存與衣櫃</summary>${fields}</details>`;
}
function ItemEditor({x,type,close}){
  const [v,set]=useState(()=>type==='package'?x.shipment||{state:delivery[0]}:type==='rack'?x.rack||{group:'日用品'}:{use:'取用',qty:'1'});
  const patch=p=>set(a=>({...a,...p}));
  if(!goods().some(a=>a.id===x.id))return html`<p>物品已上鎖或移除。</p>`;
  function commit(){
    if(type==='rack')arrange(x,v);
    if(type==='stock'){
      if(!(Number(v.qty)>0))throw Error('請填入大於零的數量。');
      adjust(x,(v.use==='取用'?-1:1)*Number(v.qty),v.note||v.use);
    }
    if(type==='package')ship(x,v);
    close();toast('已儲存',{undo:true});
  }
  const clear=async()=>{
    if(!await confirm({title:'移除包裹資料？',text:'物品與交易仍會保留。',danger:true,ok:'移除'}))return;
    run(()=>{ship(x,null);close();toast('已移除包裹資料',{undo:true});});
  };
  return html`<${Form} commit=${commit}>
    <b>${x.title}</b>
    ${type==='rack'&&html`<${RackFields} v=${v} unit=${x.unit} change=${set} inline/>`}
    ${type==='stock'&&html`
      <p>目前有 ${x.rack.stock} ${x.unit}</p>
      ${pick(v,'use','庫存異動',['取用','補貨'],patch)}
      ${text(v,'qty','異動數量',patch,x.unit,14,true)}
      ${text(v,'note','異動備註',patch,'選填',120)}
      <small>僅調整庫存。購買費用請另外記帳。</small>
      ${x.stockLog?.length>0&&html`<details><summary>庫存紀錄</summary>
        <div class="lv-list">${[...x.stockLog].reverse().map(row=>html`<small>${row.date} · ${row.note}　${row.from??'—'} → ${row.to??'—'}</small>`)}</div></details>`}`}
    ${type==='package'&&html`
      <${ParcelTools} source=${x} v=${v} patch=${patch}/>
      ${text(v,'carrier','物流商',patch,'貨運或超商',40)}
      ${text(v,'number','包裹單號',patch,'選填')}
      ${pick(v,'state','物流進度',delivery,patch)}
      ${date(v,'eta',v.state==='待取件'?'取件截止':'預計到貨日',patch)}
      ${text(v,'pickup','取件地點',patch,'選填')}
      <small>依自己更新的狀態和日期提醒，不會傳送單號或登入物流平台。</small>
      ${x.shipment?.history?.length>0&&html`<div class="lv-list">${[...x.shipment.history].reverse().map(h=>html`<small>${h.date} · ${h.state}</small>`)}</div>`}
    `}
    <${Actions} close=${close} ok=${({package:'儲存包裹',stock:'確認異動',rack:'儲存收納'})[type]}>
      ${type==='package'&&x.shipment&&html`<${Btn} kind="plain" onClick=${clear}>移除包裹</${Btn}>`}
    </${Actions}>
  </${Form}>`;
}
export const editor=(x,type='rack')=>type==='quote'?openQuote(x).done:sheet(({close})=>html`<${ItemEditor} x=${x} type=${type} close=${close}/>`,
  {title:({package:'包裹管理',stock:'取用與補貨',rack:'收納設定'})[type],size:'m',privateArea:'money'}).done;
export function More({x,state}){
  const r=x.rack,s=x.shipment;
  return html`<section class="le-card">
    ${state==='owned'&&html`
      <header><h2>收納盒</h2><${Btn} size="s" icon="pencil-simple" onClick=${()=>editor(x)}>收納設定</${Btn}></header>
      ${r&&html`<p>${[r.spot,r.group,r.garment,r.wash,r.expires&&'效期 '+r.expires].filter(Boolean).join(' · ')}</p>`}
      ${r?.stock!=null&&html`<div class="le-pairline"><span>剩 ${r.stock} ${x.unit} ${low(x)?'· 待補貨':''}</span>
        <${Btn} size="s" onClick=${()=>editor(x,'stock')}>取用與補貨</${Btn}></div>`}
      <div class="le-pairline"><span>${s?[s.state,s.carrier,openPackage(x)&&s.eta].filter(Boolean).join(' · '):'包裹與到貨日期'}</span>
        <${Btn} size="s" icon="truck" onClick=${()=>editor(x,'package')}>包裹管理</${Btn}></div>
    `}
  </section>`;
}
function Ensemble({old,close}){
  const all=wardrobe(),[v,set]=useState(()=>old||{title:'',season:'四季',items:[],note:'',date:null});
  const patch=p=>set(o=>({...o,...p}));
  if(!all.length||old&&!outfits().some(x=>x.id===old.id))return html`<p>請先確認已解鎖衣物。</p>`;
  const submit=()=>{
    saveOutfit(old,v);close(true);toast('已儲存穿搭',{undo:true});
  };
  return html`<${Form} commit=${submit}>
    ${text(v,'title','穿搭名稱',patch,'週末出門')}
    ${pick(v,'season','適合季節',seasons,patch)}
    ${date(v,'date','預計穿著日',patch)}
    <div class="lv-list">${all.map(x=>html`<div key=${x.id} class="lv-line">
      <${Check} label=${x.title} on=${v.items.includes(x.id)} onChange=${on=>patch({items:on?[...v.items,x.id]:v.items.filter(id=>id!==x.id)})}/>
      <b>${x.title}</b><span class="sp"/><small>${x.rack.garment} · ${x.rack.wash}</small>
    </div>`)}</div>
    ${v.items.some(id=>!all.some(x=>x.id===id))&&html`<${Btn} onClick=${()=>patch({items:v.items.filter(id=>all.some(x=>x.id===id))})}>移除已停用的衣物</${Btn}>`}
    <${Field} label="備註"><${Area} value=${v.note} onInput=${note=>patch({note})}/></${Field}>
    <${Actions} old=${old} close=${close} valid=${!!v.title.trim()&&!!v.items.length} ok="儲存穿搭"/>
  </${Form}>`;
}
export const ensemble=old=>sheet(({close})=>html`<${Ensemble} old=${old} close=${close}/>`,
  {title:old?'編輯穿搭':'新增穿搭',icon:'coat-hanger',size:'m'}).done;
export async function wear(x){
  if(!await confirm({title:'今天穿了「'+x.title+'」？',text:'一併記入所選衣物的使用日誌，每天每套只記一次。',ok:'記下穿搭'}))return;
  run(()=>{wearOutfit(x);toast('已記入 '+x.items.length+' 件衣物的使用日誌',{undo:true});});
}
