// 選擇來源 → 查看文字 → 逐筆確認。沒有背景讀信、通知監聽或聊天紀錄掃描。
import { html, useState, useLayoutEffect } from '../../core/lib.mjs';
import { Area, Btn, Field, Seg, sheet, toast, pickFiles, loadCSS } from '../../core/ui.mjs';
import { isOn } from '../../core/registry.mjs';
import { me } from '../../core/account.mjs';
import { localOnly } from '../../ai/providers.mjs';
import { readPicker } from '../../connect/read-picker.mjs';
import { mailProviders,receiptLetters,openReceiptLetter } from './letters.mjs';
import { today } from '../../core/time.mjs';
import { shut, ready } from './lock.mjs';
import { readMail, maxMail, receiptRow } from './receipt-inbox.mjs';
import { readEntries,dateProblem } from './read.mjs';
import {NoticePicker} from './notice-picker.mjs';
import {notificationRow} from './notice-model.mjs';
import { openBatch } from './capture.mjs';
import * as L from './data.mjs';

export async function incoming(text='',source='mail',beforePreview=()=>true){
  const owner=me.peek().id;
  await ready;
  if(owner!==me.peek().id||!beforePreview())return;
  if(shut())return toast('請先解鎖起司錢包。');
  if(L.veiled())return toast('金額已隱藏，請先在錢包顯示金額。');
  await loadCSS(new URL('./style.css',import.meta.url).href);
  if(owner!==me.peek().id||L.veiled()||!beforePreview())return;
  // 分享入口展示後會移除原始暫存，beforePreview 只檢查到開啟為止。
  // 之後以同一份狀態保護原文、授權選擇器與交易預覽，包括其他分頁的遮蔽操作。
  const pending=new AbortController(),enabled=isOn('ledger');
  const allowed=()=>!pending.signal.aborted&&owner===me.value.id&&!L.veiled()&&(!enabled||isOn('ledger'));
  const layer=sheet(({close})=>html`<${Inbox} initial=${source} initialText=${text} allowed=${allowed}
    signal=${pending.signal} close=${close}/>`,{title:'從文字記帳',icon:'receipt',size:'m',privateArea:'money'});
  layer.done.then(()=>pending.abort());
  return layer;
}
const sources=[{v:'mail',label:'電子收據'},{v:'chat',label:'聊天內容'},{v:'notice',label:'付款通知'}];
function Inbox({initial,initialText,allowed,signal,close}) {
  const [source,choose]=useState(initial), [text,write]=useState(initialText.slice(0,16000)), [msg,status]=useState(''),[busy,wait]=useState(false);
  const hidden=!allowed();
  useLayoutEffect(()=>{if(hidden)close(null);},[hidden]);
  if(hidden)return null;
  const pick=async()=>{
    if(!allowed()||busy)return;
    wait(true);status('');
    try{
      const [file]=await pickFiles({accept:'.eml,message/rfc822,.txt,text/plain'});
      if(!allowed()||!file)return;
      if(file.size>maxMail)throw Error('請選 4 MB 以內的檔案。');
      const body=/\.eml$/i.test(file.name)||file.type==='message/rfc822'?readMail(new Uint8Array(await file.arrayBuffer())):await file.text();
      if(allowed()){write(body.slice(0,16000));if(body.length>16000)status('只顯示前 16,000 字。');}
    }catch(e){status(e.message||'無法讀取。請改貼收據文字。');}
    finally{wait(false);}
  };
  async function fromMailbox(){
    if(busy||!allowed()||localOnly())return;
    wait(true);status('');
    try{
      const body=await readPicker({title:'選擇電子收據',icon:'mail',providers:mailProviders,action:'授權並列出收據',
        description:s=>'需允許讀取整個信箱。本次只列出'+(s.provider==='google'?'近 90 天':'')+'最多 10 封主旨符合收據、發票或付款成功的郵件。點選後讀取該封內文，略過附件與圖片。',
        list:receiptLetters,empty:'沒有符合的郵件，可另選郵件檔。',select:openReceiptLetter,allowed});
      if(body&&allowed()&&!localOnly()){
        write(body.slice(0,16000));status(body.length>16000?'只顯示前 16,000 字。請核對是否完整。':'已結束連線。儲存前請核對收據和金額。');
      }
    }finally{wait(false);}
  }
  const review=async()=>{
    if(!allowed()||busy)return;
    let rows=[],totals;
    if(source==='chat'){
      if(text.length>2400){status('請選取 2,400 字以內的對話，分段確認。');return;}
      const invalid=dateProblem(text);
      if(invalid){status(invalid);return;}
      ({rows,totals}=readEntries(text));
    }else{
      const receipt=source==='notice'?notificationRow(text,L.base()):receiptRow(text,L.base());
      if(!receipt){status('沒有找到明確的已付款總額。請核對是否為待付款或退款，或改用手動記帳。');return;}
      rows=[{...receipt,category:L.guessCat(receipt.title,'out'),date:receipt.date||today()}];
    }
    rows=rows.filter(x=>x.amount>0);
    if(!rows.length){status('沒有找到可記帳的交易。請核對日期、用途與金額。');return;}
    if(rows.length>60){status('一次最多核對 60 筆。請縮小選取範圍或匯入帳單。');return;}
    const done=await openBatch(rows,{signal,totals,origin:source,title:'核對 '+rows.length+' 筆交易',say:'未標示日期時使用今天。請先核對日期、金額和帳戶。',preview:true});
    if(done)close(done);
  };
  return html`<div class="le-main le-incoming">
    <${Seg} label="文字來源" value=${source} options=${sources} onChange=${v=>{choose(v);status('');}}/>
    <p class="cz-dim">${source==='mail'?'選一封收據或貼上內文。金額在本機辨識，原文不隨交易儲存。':source==='notice'?'可貼上付款成功的通知，請先移除驗證碼、帳號與卡號。':'選取需要記帳的句子。原文不會隨交易儲存。'}</p>
    ${source==='mail'&&html`<div class="le-acts"><${Btn} icon="mail" disabled=${busy} onClick=${pick}>選擇 EML 或 TXT</${Btn}>
      ${!localOnly()&&html`<${Btn} icon="link" disabled=${busy} onClick=${fromMailbox}>Gmail 或 Outlook</${Btn}>`}</div>`}
    ${source==='notice'&&html`<${NoticePicker} close=${close}/>`}
    <${Field} label="待核對文字">
      <${Area} rows=${6} aria-label="待核對文字" maxlength="16000" value=${text} onInput=${v=>{write(v);status('');}}
        placeholder=${source==='chat'?'午餐 120，搭車 45':source==='notice'?'支付成功 NT$ 120':'商家：文具店　實付金額：NT$ 120'}/>
    </${Field}>
    ${msg&&html`<p role="status">${msg}</p>`}
    <div class="le-acts"><${Btn} kind="plain" onClick=${()=>{write('');status('');}}>清空</${Btn}>
      <span class="sp"/><${Btn} kind="primary" disabled=${busy||!text.trim()} onClick=${review}>預覽帳單</${Btn}></div>
  </div>`;
}
