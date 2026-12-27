import {html,useState,useRef} from '../../core/lib.mjs';
import {today} from '../../core/time.mjs';
import {me} from '../../core/account.mjs';
import {store} from '../../core/store.mjs';
import {Area,Btn,Field,Icon,Select,sheet,toast} from '../../core/ui.mjs';
import {editable,veiled} from '../ledger/data.mjs';
import {couriers,findCourier,parseParcel} from './parcel-model.mjs';

const options=couriers.map(x=>({v:x.id,label:x.name,sub:new URL(x.url).hostname}));
const canUse=(source,owner)=>!veiled()&&me.value.id===owner&&source&&source===store.get(source.id)&&editable(source);
function Site({v,apply,close}){
  const [pick,choose]=useState(findCourier(v.carrier)?.id||'');
  const target=couriers.find(x=>x.id===pick);
  return html`<div class="le-form le-parcel">
    <${Field} label="物流商官網">
      <${Select} label="選擇查件網站" value=${pick} options=${options} placeholder="選擇物流商" onChange=${choose}/>
    </${Field}>
    ${target&&html`<div class="le-parcel-box">
      <strong translate="no">${target.name}</strong>
      <span lang="en" translate="no">${new URL(target.url).hostname}</span>
      <a class="cz-btn is-primary" href=${target.url} target="_blank" rel="noreferrer noopener" referrerpolicy="no-referrer">
        <${Icon} n="arrow-up-right"/>前往官網查件
      </a>
    </div>`}
    <p class="cz-dim">請在物流商官網輸入完整單號。芝芝不會代填或傳送包裹資料。</p>
    <footer><${Btn} onClick=${()=>close()}>關閉</${Btn}><span class="sp"/>
      ${target&&v.carrier!==target.name&&html`<${Btn} onClick=${()=>apply({carrier:target.name})}>帶入物流商</${Btn}>`}
    </footer>
  </div>`;
}
function Notice({v,apply,close}){
  const [raw,type]=useState(''),[result,show]=useState(null);
  const read=()=>{
    const day=today();
    const parsed=parseParcel(raw,v,day);
    if(!parsed.problem)type('');
    show({...parsed,day});
  };
  if(!result?.next)return html`<div class="le-form le-parcel">
    <${Field} label="物流通知" hint="在本機辨識，不保存通知原文。">
      <${Area} auto value=${raw} onInput=${text=>{type(text);show(null);}} aria-label="物流通知"
        maxlength="4097" autocomplete="off" spellcheck="false" rows=${5} placeholder="貼上單件包裹的配送、到貨或取件訊息"/>
    </${Field}>
    ${result?.problem&&html`<p class="le-warn" role="alert">${result.problem}</p>`}
    <p class="cz-dim">先移除姓名、電話、地址與取件密碼。通知裡的連結不會開啟。</p>
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} kind="primary" onClick=${read} disabled=${!raw.trim()}>預覽進度</${Btn}></footer>
  </div>`;
  const {next,carrier,number,matched,unclear,past,day}=result;
  const load=()=>{
    if(day!==today()){show({problem:'日期已變更，請重新貼上。'});return;}
    apply(next);
  };
  return html`<div class="le-form le-parcel">
    <div class="le-parcel-box">
      <small>物流進度</small>
      <strong>${v.state} <${Icon} n="arrow-right"/> ${next.state}</strong>
      ${carrier&&html`<span translate="no">${carrier}</span>`}
      ${number&&html`<span>${matched?'末碼相符':'單號末碼'} <b translate="no">${number}</b></span>`}
      ${next.eta?html`<span>${next.state==='待取件'?'取件期限':'預計到貨日'} <b>${next.eta}</b></span>`:
        next.eta===null&&v.eta?html`<span>將清除原日期</span>`:null}
    </div>
    ${!matched&&html`<p class="cz-dim">無法比對單號，請確認是同一件包裹。</p>`}
    ${unclear&&html`<p class="le-warn">日期不明，請手動確認。</p>`}
    ${past&&html`<p class="le-warn">通知日期已過，請核對最新進度。</p>`}
    <p class="cz-dim">帶入後仍可編輯，儲存表單才會更新。付款和退款紀錄不變。</p>
    <footer><${Btn} onClick=${()=>show(null)}>重新貼上</${Btn}><span class="sp"/>
      <${Btn} kind="primary" onClick=${load}>帶入表單</${Btn}></footer>
  </div>`;
}
function Guard({v,mode,source,owner,patch,close}){
  if(!canUse(source,owner))return html`<p class="cz-dim">資料或權限已變動，請重新開啟。</p>`;
  const apply=value=>{
    if(!canUse(source,owner))return toast('資料或權限已變動，請重新開啟。');
    patch(value);close();
  };
  const Panel=mode==='site'?Site:Notice;
  return html`<${Panel} v=${v} apply=${apply} close=${close}/>`;
}
export function ParcelTools({source,v,patch}){
  const owner=useRef(me.peek().id);
  if(!canUse(source,owner.current))return null;
  const open=mode=>{
    if(!canUse(source,owner.current))return;
    sheet(({close})=>html`<${Guard} mode=${mode} owner=${owner.current} source=${source} v=${v} patch=${patch} close=${close}/>`,
      {title:mode==='site'?'官網查件':'貼上物流通知',icon:'truck',size:'s',privateArea:'money'});
  };
  return html`<div class="le-parcel-actions">
    <${Btn} size="s" icon="clipboard" onClick=${()=>open('paste')}>貼上物流通知</${Btn}>
    <${Btn} size="s" icon="arrow-up-right" onClick=${()=>open('site')}>官網查件</${Btn}>
  </div>`;
}
