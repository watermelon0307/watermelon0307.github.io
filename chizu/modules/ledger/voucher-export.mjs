// 原圖、交易備註和付款帳戶不進 CSV。一次只處理已選範圍內的一個帳本。
import {html,useMemo,useState} from '../../core/lib.mjs';
import {Btn,Select,Check,sheet,download} from '../../core/ui.mjs';
import {store} from '../../core/store.mjs';
import {me} from '../../core/account.mjs';
import {toDelimited} from '../../calc/delimited.mjs';
import {receiptsOf,voucherTable} from './voucher-model.mjs';
import {editable,veiled} from './data.mjs';

const fresh=e=>editable(e)&&!e.locked&&!e.secret&&!e.archived&&store.get(e.id)===e;
export function voucherExport(records){
  if(veiled()||!records.length)return;
  const owner=me.peek().id,entries=records.filter(fresh);
  return sheet(({close})=>html`<${ExportSheet} entries=${entries} owner=${owner} close=${close}/>`,
    {title:'匯出品項 CSV',icon:'download',size:'m',privateArea:'money'}).done;
}
function ExportSheet({entries,owner,close}){
  const books=useMemo(()=>[...new Set(entries.map(e=>e.bookId||''))].sort((a,b)=>a?b?0:1:b?-1:0),[entries]);
  const [book,set]=useState(books[0]||''),[number,include]=useState(false);
  const live=()=>owner===me.value.id&&!veiled()&&entries.length&&entries.every(fresh);
  if(!live())return html`<p role="alert">資料已變更或無匯出權限，請重新選擇。</p>`;
  const selected=entries.filter(e=>(e.bookId||'')===book);
  const cards=receiptsOf(selected);
  const count=selected.reduce((sum,e)=>sum+Math.max(1,e.items?.length||0),0);
  // 試算表列數太多會佔滿手機記憶體。先縮小選取範圍，避免截斷收據。
  if(count>50000)return html`<p role="alert">品項超過 50,000 列，請先依日期或商家縮小範圍。</p>`;
  const records=voucherTable(cards,number);
  const preview=records.slice(1,4).map(row=>Object.fromEntries(records[0].map((field,i)=>[field,row[i]])));
  function save(){
    if(!live()||!preview.length)return;
    download('\uFEFF'+toDelimited(records,',',{guard:true}),'收據品項-'+cards[0].first.date+'.csv','text/csv;charset=utf-8');
    close();
  }
  return html`<div class="le-main le-slip-export">
    <${Select} label="匯出帳本" options=${books.map(v=>({v,label:v?store.get(v)?.title:'個人帳本'}))} value=${book}
      onChange=${v=>{set(v);include(false);}}/>
    <p>${cards.length} 張收據 · ${records.length-1} 列</p>
    <small class="cz-dim">清單包括日期、時間、店家、收支、幣別、品項和金額。單據總額只列在每張的第一行。</small>
    ${selected.some(e=>e.invoice)&&html`<div class="le-acts"><${Check} label="包含發票號碼" on=${number} onChange=${include}/><span>包含發票號碼</span></div>`}
    <div class="le-slip-history">
      <b>預覽前 ${preview.length} 列</b>
      ${preview.map(row=>html`<p>
        <span translate="no">${row.日期}<b>${row.店家} ${row.發票號碼}</b></span>
        <span translate="no">${row.品名} ${row.數量?' × '+row.數量:''}<b>${row.幣別} ${row.明細小計||row.單據總額||'—'}</b></span>
      </p>`)}
    </div>
    <div class="le-acts"><${Btn} onClick=${()=>close()}>取消</${Btn}>
      <${Btn} icon="download" kind="primary" onClick=${save}>下載 CSV</${Btn}>
    </div>
  </div>`;
}
