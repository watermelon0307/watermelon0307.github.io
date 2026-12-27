import {html,useEffect,useLayoutEffect,useRef,useState} from '../../core/lib.mjs';
import {Btn,Area,Check,Field,sheet,toast,useMore} from '../../core/ui.mjs';
import {readHere} from '../../connect/photo-text.mjs';
import {PrintChoice} from '../../connect/print-choice.mjs';
import {pdfPicture} from '../../connect/pdf-read.mjs';
import {usePhotoURL} from './receipt-photo.mjs';
import {readBillPDF} from './pdf-lines.mjs';
import {readRows,billTable,reasons} from './pdf-table.mjs';
import {veiled} from './data.mjs';

function usePage(active,close){
  const ctl=useRef(new AbortController());
  const signal=ctl.current.signal;
  const live=()=>!signal.aborted&&active()&&!veiled();
  const valid=live();
  useLayoutEffect(()=>{
    if(!valid){ctl.current.abort();close();}
    return ()=>ctl.current.abort();
  },[valid]);
  return {signal,live,valid};
}
const pageName=n=>'第 '+n+' 頁';
const sample='2026/12/06 書店 129 支出';
const line=([d,t,n,k,c])=>[d,t,c?c+' '+n:n,k==='轉帳轉入'?'收入':k==='轉帳轉出'?'支出':k].join(' ');
const manualRows=text=>readRows(text.split(/\r?\n/).map(s=>s.normalize('NFKC').trim()).filter(Boolean).map(text=>[{text}]));
function Page({file,record,active,close,apply}){
  const {signal,live,valid}=usePage(active,close);
  const [page,put]=useState(null),[zoom,scale]=useState(false),[warning,warn]=useState('');
  const [text,set]=useState(record.extra.map(line).join('\n')),[busy,wait]=useState(false);
  const url=usePhotoURL(page);
  const raw=manualRows(text),count=text.split(/\r?\n/).filter(s=>s.trim()).length,bad=count-raw.rows.length;
  useEffect(()=>{
    if(!live())return;
    pdfPicture(file,record.page,{signal}).then(b=>{if(live())put(b);})
      .catch(()=>{if(live())warn('這一頁無法顯示，仍可手動補列。');});
  },[]);
  if(!valid)return null;
  async function detect(){
    if(!live()||!page||busy)return;
    wait(true);warn('');
    try{
      const result=await readHere(page,live);
      if(!live())return;
      if(!result||result.length>50000)throw Error();
      // 只把可明確辨認的交易放進編輯框。頁首身分資訊、密碼與其他原文不回填。
      const rows=manualRows(result).rows.map(line);
      if(!rows.length)throw Error();
      set(rows.join('\n'));
      warn('已帶入裝置讀到的交易，請對照原頁再套用。');
    }catch{if(live())warn('無法確認日期和金額，請參照原頁自行輸入。');}
    finally{if(live())wait(false);}
  }
  return html`<div class="le-form le-pdf-detail">
    ${url?html`<div class=${zoom?'le-pdf-page is-large':'le-pdf-page'} tabIndex="0" role="region" aria-label="帳單原頁">
      <img src=${url} alt=${pageName(record.page)} draggable="false"/></div>
      <div class="le-design-row">
        <${Btn} kind="plain" size="s" onClick=${()=>scale(!zoom)}>${zoom?'符合寬度':'放大原頁'}</${Btn}>
        ${!record.rows.length&&html`<${PrintChoice} disabled=${busy}><${Btn} kind="soft" icon="scan-line" size="s"
          disabled=${busy||!!text.trim()} onClick=${detect}>${busy?'處理中…':'裝置讀字'}</${Btn}></${PrintChoice}>`}
      </div>`:!warning&&html`<p role="status">正在讀取原頁…</p>`}
    ${warning&&html`<p role="status">${warning}</p>`}
    ${record.rows.length>0&&html`<details><summary>已讀取 ${record.rows.length} 筆</summary>
      ${record.rows.slice(0,100).map(r=>html`<p translate="no">${line(r)}</p>`)}
      ${record.rows.length>100&&html`<p>先顯示前 100 筆。其餘可在匯入預覽核對。</p>`}
    </details>`}
    ${record.problems.length>0&&html`<div class="le-warn">${record.problems.slice(0,8).map(p=>html`<p>第 ${p.line} 列 · ${reasons[p.reason]}</p>`)}
      ${record.problems.length>8&&html`<p>另有 ${record.problems.length-8} 列</p>`}</div>`}
    <${Field} label="補上交易" hint="每行一筆，請略過帳戶餘額與卡號。">
      <${Area} value=${text} onInput=${set} disabled=${busy} placeholder=${sample} rows=${3} maxLength=${50000}
        spellcheck=${false} autocorrect="off" autocomplete="off" aria-label="補上交易"/>
    </${Field}>
    ${bad>0&&html`<p role="alert">有 ${bad} 列無法判讀。請依範例修改，金額前加 + 代表收入。<br/>${sample}</p>`}
    <footer>
      <${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} kind="primary" disabled=${bad>0||busy} onClick=${()=>{
        if(live()){apply(raw.rows);close();}
      }}>${count?'套用 '+raw.rows.length+' 筆':'返回清單'}</${Btn}>
    </footer>
  </div>`;
}

function Picker({file,active,close}){
  const {live,signal,valid}=usePage(active,close);
  const [status,progress]=useState('正在讀取 PDF…'),[pages,update]=useState([]),[error,warn]=useState('');
  const [limit,more]=useMore(pages.length,15);
  useEffect(()=>{
    if(!live())return;
    readBillPDF(file,{signal,progress:(n,total)=>{if(live())progress('讀取頁面 '+n+' / '+total);}})
      .then(data=>{
        if(!live())return;
        if(!data.length)throw Error('這份 PDF 沒有頁面。');
        update(data.map(p=>({...p,on:p.rows.length>0,extra:[]})));
      }).catch(e=>{
        if(live())warn(e.message&&/[一-鿿]/.test(e.message)?e.message:'無法讀取 PDF，請確認檔案完整。');
      });
  },[]);
  if(!valid)return null;
  const patch=(record,v)=>update(all=>all.map(p=>record===p?{...p,...v}:p));
  const inspect=record=>sheet(({close})=>html`<${Page} file=${file} active=${live} record=${record} close=${close}
    apply=${extra=>patch(record,{extra,on:extra.length>0||record.on&&!!record.rows.length})}/>`,
    {title:pageName(record.page),size:'m',privateArea:'money',icon:'receipt'});
  const selected=pages.filter(p=>p.on),total=selected.reduce((n,p)=>n+p.rows.length+p.extra.length,0);
  const skipped=pages.reduce((n,p)=>n+p.problems.length,0);
  const submit=()=>{
    if(!live()||!total)return;
    const data=billTable(selected.map(p=>({...p,rows:p.rows.concat(p.extra)})));
    if(data.length>50001)return toast('最多匯入 50,000 筆，請分成幾份再試。',{tone:'warn'});
    close(data);
  };
  return html`<div class="le-form le-pdf-select">
    ${error?html`<p role="alert">${error}</p>`:!pages.length?html`<p role="status">${status}</p>`:html`
      <header>
        <strong role="status">共 ${pages.length} 頁 · 已選 ${total} 筆</strong>
        <p>只在本機讀取。請逐頁核對，原始 PDF 不會附在交易上。</p>
        ${skipped>0&&html`<p class="le-warn">有 ${skipped} 列未帶入，可查看原頁補上。</p>`}
      </header>
      ${pages.length>1&&html`<div class="le-hold">
        <${Btn} size="s" onClick=${()=>update(pages.map(p=>({...p,on:!!(p.rows.length||p.extra.length)})))}>全選交易頁</${Btn}>
        <${Btn} kind="plain" size="s" onClick=${()=>update(pages.map(p=>({...p,on:false})))}>取消全選</${Btn}>
      </div>`}
      <div>${pages.slice(0,limit).map(p=>html`<section class="le-pdf-line" key=${p.page}>
        <${Check} on=${p.on} label=${'匯入'+pageName(p.page)} disabled=${!p.rows.length&&!p.extra.length}
          onChange=${on=>patch(p,{on:on&&!!(p.rows.length||p.extra.length)})}/>
        <div><b>${pageName(p.page)}</b>
          <small>${p.rows.length?p.rows.length+' 筆交易':p.empty?'無文字層':'沒有明確交易'}
            ${p.extra.length>0&&' · 補上 '+p.extra.length+' 筆'}</small>
          ${p.problems.length>0&&html`<small class="le-warn">${p.problems.length} 列未帶入</small>`}
        </div>
        <${Btn} size="s" kind="soft" onClick=${()=>inspect(p)}>查看原頁</${Btn}>
      </section>`)}${more}</div>`}
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      ${pages.length>0&&html`<${Btn} kind="primary" disabled=${!total} onClick=${submit}>預覽交易</${Btn}>`}
    </footer>
  </div>`;
}
export function openPDFPicker(file,active){
  if(!active())return;
  if(veiled())return toast('請先顯示金額再讀取 PDF。');
  return sheet(({close})=>html`<${Picker} file=${file} active=${active} close=${close}/>`,
    {title:'選擇帳單頁面',icon:'receipt',privateArea:'money',size:'m'});
}
