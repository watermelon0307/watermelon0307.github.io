// 使用者選擇要複製的欄位才建立獨立日程或筆記，不在公開物件留下回指錢包的識別碼。
import { html, useState } from '../../core/lib.mjs';
import { isOn } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { calTz, occurrencesOn } from '../../core/agenda.mjs';
import { Btn, Field, Input, Select, Area, Toggle, Img, sheet, toast } from '../../core/ui.mjs';
import { day } from './checks.mjs';
import { lineOf,details } from './journal-lines.mjs';
import { allowed } from './report-access.mjs';
import * as L from './data.mjs';

function current(o){
  if(!o?.id||L.veiled())return false;
  const x=store.get(o.id);
  return x?.kind===o.kind&&x.version===o.version&&allowed(x)&&L.readable(x);
}
export const canSchedule=(source,date)=>isOn('calendar')&&!!date&&current(source);
export function deadline(source,date,label){
  if(!canSchedule(source,date))return null;
  try{day(date);}catch{return null;}
  return sheet(({close})=>html`<${Schedule} source=${source} date=${date} label=${label} close=${close}/>`,
    {title:'加入芝芝日程',icon:'calendar-days',size:'s'}).done;
}
export function DateCopy({source,date,label='繳費',title='加入日程'}){
  if(!canSchedule(source,date))return null;
  return html`<${Btn} size="s" kind="plain" icon="calendar-days" onClick=${()=>deadline(source,date,label)}>${title}</${Btn}>`;
}
function Schedule({source,date,label,close}){
  const [name,set]=useState(label),[offset,remind]=useState('none');
  if(!isOn('calendar')||!current(source))return html`<p>原始資料已變更或無法讀取。</p>`;
  const title=name.trim();
  const exists=()=>occurrencesOn(date,{all:true}).some(o=>o.event.title===title);
  const duplicate=exists();
  function add(){
    if(!current(source)||!isOn('calendar')||!title||exists())return;
    const x=store.create('event',{
      title,startAt:date,endAt:date,allDay:true,busy:'free',timezone:calTz(),category:'life',
      reminders:offset==='none'?[]:[{offsetMinutes:Number(offset),channel:'notification'}]
    },{label:'加入日程'});
    close();
    toast('已加入日程',{icon:'calendar-days',undo:true,action:{label:'查看',run:()=>{location.hash='#/calendar/'+date+'/'+x.id;}}});
  }
  return html`<form class="le-form" onSubmit=${e=>{e.preventDefault();add();}}>
    <p>${date} · 全天</p>
    <${Field} label="日程標題"><${Input} value=${name} maxlength="100" onInput=${set}/></${Field}>
    <div class="le-acts">
      <${Btn} size="s" onClick=${()=>set(label)}>只用事項</${Btn}>
      <${Btn} size="s" onClick=${()=>set((label+' · '+source.title).slice(0,100))}>帶入名稱</${Btn}>
    </div>
    <${Field} row label="日曆提醒">
      <${Select} label="日曆提醒" value=${offset} onChange=${remind}
        options=${[{v:'none',label:'不另提醒'},{v:'0',label:'當天'},{v:'1440',label:'前一天'},{v:'4320',label:'前三天'},{v:'10080',label:'前一週'}]}/>
    </${Field}>
    <p class="cz-dim">只加入這一次。日程會獨立顯示以上標題和日期，錢包上鎖、改期或取消訂閱後也會保留。通知依裝置設定發送。</p>
    ${duplicate&&html`<p role="status">當天已有同名日程，請修改標題或回到日程查看。</p>`}
    <footer><${Btn} onClick=${()=>close()}>取消</${Btn}><span class="sp"/><${Btn} kind="primary" type="submit" disabled=${!title||duplicate}>確認加入</${Btn}></footer>
  </form>`;
}

export function dayNotes(date,rows,page){
  if(!isOn('notes')||L.veiled())return;
  const safe=rows.filter(e=>current(e)&&(!e.bookId||store.get(e.bookId)?.solo));
  return sheet(({close})=>html`<${NoteCopy} date=${date} rows=${safe} page=${page} close=${close}/>`,
    {title:'複製到芝芝筆記',icon:'notebook-pen',size:'m'}).done;
}
function NoteCopy({date,rows,page,close}){
  const [heading,name]=useState(date+' 消費手帳'),[memo,edit]=useState(page?.caption||'');
  const [chosen,pick]=useState([]),[amounts,numbers]=useState(false),[busy,wait]=useState(false);
  const receipts=rows.filter(e=>e.receipt?.startsWith('blob_'));
  const fresh=()=>isOn('notes')&&!L.veiled()&&(!page||current(page))&&rows.every(current);
  if(!fresh())return html`<p>資料已經變更或上鎖，請重新開啟手帳。</p>`;
  const lines=rows.map(e=>[L.nameOf(e),amounts?L.fmt(e.amount,e.currency):'',details(lineOf(page,e))].filter(Boolean).join(' · '));
  const text=[memo.trim(),...lines].filter(Boolean).join('\n');
  const images=receipts.filter(e=>chosen.includes(e.id));
  async function save(){
    if(!fresh()||busy||!heading.trim()||(!text&&!images.length))return;
    wait(true);
    try{
      const [{makeNote},{newBlock}]=await Promise.all([import('../notes/data.mjs'),import('../../fmt/blocks.mjs')]);
      if(!fresh())throw Error('請重新確認要複製的內容。');
      const blocks=text?text.split('\n').map(content=>newBlock('paragraph',{content})):[];
      for(const e of images)blocks.push(newBlock('image',{blobId:e.receipt,caption:L.nameOf(e)+' · 收據'}));
      const x=makeNote({title:heading.trim(),blocks,tags:['消費手帳']},{label:'複製手帳到筆記'});
      close();
      toast('已新增一篇筆記',{undo:true,action:{label:'查看',run:()=>{location.hash='#/notes/'+x.id;}}});
    }catch(e){toast(e.message,{tone:'warn'});wait(false);}
  }
  return html`<div class="le-form">
    <${Field} label="筆記標題"><${Input} value=${heading} maxlength="100" onInput=${name}/></${Field}>
    <${Field} label="當日心得"><${Area} value=${memo} rows=${3} onInput=${edit}/></${Field}>
    ${rows.length>0&&html`<${Field} row label="顯示交易金額"><${Toggle} label="顯示交易金額" on=${amounts} onChange=${numbers}/></${Field}>`}
    ${lines.length>0&&html`<pre class="le-report">${lines.join('\n')}</pre>`}
    ${receipts.map(e=>html`<div class="le-pairline" key=${e.id}>
      <${Img} id=${e.receipt} alt="收據預覽" style=${{width:44,height:52,objectFit:'contain'}}/>
      <span>${L.nameOf(e)}收據</span>
      <${Toggle} label=${'附上'+L.nameOf(e)+'收據'} on=${chosen.includes(e.id)} onChange=${on=>pick(on?[...chosen,e.id]:chosen.filter(id=>id!==e.id))}/>
    </div>`)}
    <p class="cz-dim">上方文字與勾選的收據會成為一篇獨立筆記，可在芝芝搜尋。錢包上鎖後筆記仍然可見。共同帳本的交易不會複製。</p>
    <footer><${Btn} onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
      <${Btn} busy=${busy} disabled=${!heading.trim()||(!text&&!images.length)} kind="primary" onClick=${save}>確認建立筆記</${Btn}></footer>
  </div>`;
}
