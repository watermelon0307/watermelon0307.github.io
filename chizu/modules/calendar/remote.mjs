// 取得預覽與寫入分開。重新查詢、放棄或切換帳號都不會留下半份行事曆。
import { html,useState,useEffect,useRef,useSignalEffect } from '../../core/lib.mjs';
import { Btn,Field,Check,Toggle,List,Row,DateField,sheet,toast } from '../../core/ui.mjs';
import { today,addDays } from '../../core/time.mjs';
import { shell,me } from '../../core/account.mjs';
import { store } from '../../core/store.mjs';
import { occurrences,calTz } from '../../core/agenda.mjs';
import { localOnly } from '../../ai/providers.mjs';
import { readPicker } from '../../connect/read-picker.mjs';
import { providers,period,calendars,entries,normalize,preview } from './remote-model.mjs';
import { taskData } from './draft.mjs';

const phone=()=>{const d=shell()?.YWDevice;return d?.platform==='ios-native'&&d.call?d:null;};
function prior(range){
  return [...occurrences(range.from,range.to,{tz:range.tz,all:true}).map(o=>({
    title:o.event.title,kind:'event',startAt:o.startAt,endAt:o.endAt,allDay:o.allDay,busy:o.event.busy
  })),...store.all('task').filter(x=>x.due>=range.from&&x.due<=range.to)];
}
export const remoteCalendar=()=>sheet(({close})=>html`<${Remote} close=${close}/>`,
  {title:'從其他日曆帶入',icon:'calendar',size:'m'}).done;
function when(e){
  if(e.kind==='task')return [e.due,e.dueTime].filter(Boolean).join(' ');
  const show=v=>v.replace('T',' ').slice(0,16);
  if(e.allDay)return show(e.startAt)+(e.endAt===e.startAt?'':' 至 '+show(e.endAt))+'　全天';
  return show(e.startAt)+' – '+(e.startAt.slice(0,10)===e.endAt.slice(0,10)?show(e.endAt).slice(11):show(e.endAt));
}
function Remote({close}){
  const [from,start]=useState(today()),[to,end]=useState(addDays(today(),13)),[busy,wait]=useState(false),
    [data,show]=useState(null),[choice,select]=useState(new Set()),[conflict,allow]=useState(false),[msg,status]=useState('');
  const owner=useRef(me.peek()),gone=useRef(false);
  useEffect(()=>()=>{gone.current=true;},[]);
  useSignalEffect(()=>{if(me.value!==owner.current)close();});
  let range,problem;
  try{range=period(from,to,calTz());}catch(e){problem=e.message;}
  const plan=()=>data?preview(data.rows,prior(data.range),choice,data.range.tz):[];
  const rows=plan(),n=rows.filter(x=>x.on).length,blocked=rows.some(x=>x.on&&x.overlap);
  const mark=set=>{select(set);allow(false);};
  async function load(origin){
    if(busy||!range)return;
    status('');wait(true);
    try{
      let result;
      if(origin==='remote'){
        if(localOnly())return;
        result=await readPicker({providers,title:'選取一份行事曆',icon:'calendar',action:'授權查看行事曆',
          list:calendars,empty:'沒有可選的行事曆。',allowed:()=>!gone.current&&me.peek()===owner.current,
          description:()=>'允許列出你的行事曆和讀取活動。只列前 100 份，選取後取得 '+from+' 至 '+to+' 的標題、時間、地點和忙碌狀態。',
          select:(s,read,cal)=>entries(s,read,cal,range)});
        if(!result||localOnly())return;
      }else{
        const response=await phone()?.call('agenda.pick',{kind:origin,from,to,timezone:range.tz},{timeout:180000});
        if(response?.cancelled)return;
        if(!response?.ok||!Array.isArray(response.items))throw Error(response?.text||response?.message||'未能讀取。請確認系統權限或改用 ICS 檔。');
        result=response.items;
      }
      if(gone.current||me.peek()!==owner.current)return;
      const d=normalize(result,range);
      if(!d.rows.length)throw Error(d.invalid?'找不到時間與標題完整的項目。':'這個時段沒有可帶入的項目。');
      show({...d,range});
      mark(new Set(d.rows.map((_,i)=>i)));
    }catch(e){status(e.message||'無法讀取。');}finally{wait(false);}
  }
  function save(){
    if(gone.current||me.peek()!==owner.current)return;
    const chosen=plan().filter(x=>x.on);
    if(!chosen.length||(!conflict&&chosen.some(x=>x.overlap)))return;
    store.tx('匯入日程與待辦',()=>{
      for(const {e:{kind,...e}} of chosen){
        const record=kind==='task'?taskData({...e,reminders:[]}):{...e,category:'other',calendarId:'main',reminders:[]};
        store.create(kind,{...record,source:'import'});
      }
    });
    close(chosen.length);toast('已匯入 '+chosen.length+' 筆',{undo:true});
  }
  return html`<div style="display:grid;gap:14px">
    ${!data&&html`
      <p>最多選 31 天。週期行程會逐次列出，匯入後可在本機編輯。</p>
      <${Field} label="開始日"><${DateField} value=${from} clear=${false} onChange=${v=>{start(v);status('');}}/></${Field}>
      <${Field} label="結束日"><${DateField} value=${to} clear=${false} onChange=${v=>{end(v);status('');}}/></${Field}>
      <small>${range?.tz}　${problem||msg}</small>
      ${busy?html`<p role="status">等待選取…</p>`:html`
        ${!localOnly()&&html`<${Btn} kind="primary" icon="calendar" disabled=${!range} onClick=${()=>load('remote')}>Google 或 Outlook</${Btn}>`}
        ${phone()&&html`<${Btn} icon="calendar" disabled=${!range} onClick=${()=>load('event')}>Apple 行事曆</${Btn}>
        <${Btn} icon="check" disabled=${!range} onClick=${()=>load('task')}>Apple 提醒事項</${Btn}>`}
        <${Btn} icon="import" onClick=${()=>{close();import('./layers.mjs').then(m=>m.importFile());}}>選取 ICS 檔案</${Btn}>
        <small class="cz-dim">${localOnly()?'純本機模式已關閉雲端讀取。':''}可在 Mac 從 Apple 行事曆匯出 ICS 檔，餘溫 iOS 原生版另支援直接選取。</small>`}`}
    ${data&&html`
      <p>${from} 至 ${to}　${data.range.tz}</p>
      <small>存到「我的日程」或待辦。不帶入邀請、會議連結或提醒，不會回寫來源。${data.invalid?' 已跳過 '+data.invalid+' 筆內容不完整或超出範圍的資料。':''}</small>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <${Btn} kind="plain" onClick=${()=>{show(null);mark(new Set());}}>重新選擇</${Btn}>
        <${Btn} onClick=${()=>mark(new Set(n?[]:rows.map(x=>x.i)))}>${n?'全部取消':'全選'}</${Btn}>
      </div>
      <${List}>
        ${rows.map(({e,i,on,duplicate,overlap})=>html`<${Row} key=${i} title=${e.title}
          sub=${[duplicate?'已有同名同時段紀錄':overlap?'時段重疊':'',when(e),e.location].filter(Boolean).join(' · ')}
          end=${html`<${Check} label=${'帶入'+e.title} disabled=${duplicate} on=${on}
            onChange=${v=>{const set=new Set(choice);if(v)set.add(i);else set.delete(i);mark(set);}}/>`}/>`)}
      </${List}>
      ${blocked&&html`<${Field} row label="仍要匯入重疊時段"><${Toggle} label="仍要匯入重疊時段" on=${conflict} onChange=${allow}/></${Field}>`}
      <${Btn} kind="primary" disabled=${!n||blocked&&!conflict} onClick=${save}>匯入選取的 ${n} 筆</${Btn}>`}
  </div>`;
}
