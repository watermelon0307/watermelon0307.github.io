// 只提供已對應的帳務欄位，不把備註、卡號、原始檔案或整列文字帶到修正視窗。
import {html,useState,useLayoutEffect} from '../../core/lib.mjs';
import {Btn,Field,Input,sheet} from '../../core/ui.mjs';
import {scrubBankText} from './bank-model.mjs';
import {editableColumns,toEntries} from './import-model.mjs';
import * as L from './data.mjs';

const labels={date:'日期',amount:'金額',debit:'支出欄',credit:'收入欄',currency:'幣別',rate:'匯率'};
const money=['amount','debit','credit','rate'];
const safe=s=>scrubBankText(s).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,64);

// 左右兩欄分開的帳單只能使用其中一欄。保留正負號和原檔的小數點格式。
function FixRow({row,map,config,original,signed,patch,active,close}){
  const fields=editableColumns.filter(key=>map[key]>=0&&!(map.amount>=0&&['debit','credit'].includes(key)));
  const start=Object.fromEntries(fields.map(key=>[key,safe(row[map[key]]??'')]));
  const [values,set]=useState(()=>({...start,...patch}));
  const current=active();
  useLayoutEffect(()=>{if(!current)close();},[current]);
  if(!current)return null;
  const delta=Object.fromEntries(fields.filter(k=>values[k].trim()!==start[k]).map(k=>[k,values[k].trim()]));
  let error,entry;
  if(Object.values(delta).some(v=>safe(v)!==v))error='請移除完整卡號、驗證碼或其他敏感資料。';
  else {
    try{
      const result=toEntries([row],map,config,{signed,validateOnly:true,edits:new Map([[0,delta]])});
      error=result.problems[0]?.why;
      entry=result.out[0];
    }catch(e){error=e.message;}
  }
  const label=entry&&(entry.type==='move'?'轉帳':entry.transferHint?'待對帳':entry.refundOf?'退款':entry.type==='in'?'收入':'支出');
  const inherit=entry?.refundOf&&!entry.rate&&original?.currency===entry.currency&&
    original.date<=entry.date&&original.rate>0&&original.rateTo===L.base();
  const change=(k,v)=>set(old=>({...old,[k]:v}));
  const save=()=>{if(!active())return close();if(!error&&entry)close(delta);};
  const invalid=!!error||!entry||!fields.some(k=>values[k].trim()!==(patch?.[k]??start[k]));
  return html`<div class="le-form le-row-fix">
    <p class="cz-dim">只修改這次預覽。原檔不會變更。</p>
    <div class="le-fields">
      ${fields.map(key=>html`<${Field} key=${key} label=${labels[key]}>
        <${Input} aria-label=${labels[key]} value=${values[key]} autocomplete="off" maxlength="64"
          inputmode=${money.includes(key)&&key!=='amount'?'decimal':undefined}
          placeholder=${key==='date'?'YYYY-MM-DD':key==='currency'?'TWD':undefined}
          onInput=${v=>change(key,v)}/>
      </${Field}>`)}
    </div>
    <p class="cz-dim">${map.amount>=0?'金額請保留原本的正負號。':'收入和支出只填其中一欄。'}${config.decimalComma?'目前用逗號表示小數點。':''}</p>
    <div aria-live="polite" class="le-fix-result">
      ${error?html`<p class="le-warn">${error}</p>`:entry&&html`
        <b>${label} ${L.fmt(entry.amount,entry.currency)}${entry.currency!==L.base()&&(entry.rate||inherit?' ≈ '+L.fmt(entry.amount*(entry.rate||original.rate))+' '+L.base()+(inherit?' · 原單匯率':''):' · 未換算')}</b>
        <span>${entry.date}${entry.time?' '+entry.time:''} · ${entry.currency}</span>
      `}
    </div>
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}>
      ${patch&&html`<${Btn} kind="soft" onClick=${()=>close(active()?{}:null)}>還原這列</${Btn}>`}
      <span class="sp"/><${Btn} kind="primary" disabled=${invalid} onClick=${save}>套用到預覽</${Btn}>
    </footer>
  </div>`;
}

export function fixRow(props){
  if(!props.active())return;
  return sheet(({close})=>html`<${FixRow} ...${props} close=${close}/>`,
    {title:'修正這列',sub:props.where,icon:'pencil',size:'m',privateArea:'money'}).done;
}
