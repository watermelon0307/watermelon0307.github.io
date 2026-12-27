import {html,useMemo,useState,useRef,useEffect} from '../../core/lib.mjs';
import {Area,Btn,DateField,Field,Icon,Select,Seg,sheet,toast,Toggle,useMore,pickFiles,confirm} from '../../core/ui.mjs';
import {today,addDays} from '../../core/time.mjs';
import {store} from '../../core/store.mjs';
import {me} from '../../core/account.mjs';
import {isOn} from '../../core/registry.mjs';
import {occurrences,calTz} from '../../core/agenda.mjs';
import {eventData} from './draft.mjs';
import {scanImage} from '../../ai/scan.mjs';
import {readHere} from '../../connect/photo-text.mjs';
import {PrintChoice} from '../../connect/print-choice.mjs';
import {lessons,dayTitle,formatRows,timetableFiles} from './timetable-rows.mjs';
import {makePlan,validRange} from './timetable-plan.mjs';

export function timetable(text,from,to,{interval=1,omitted}={}){
  validRange(from,to);
  const tz=calTz(),existing=occurrences(from,to,{tz});
  return makePlan(text,{from,to,tz,eventData,existing,interval,omitted});
}

function Conflicts({items}){
  const [n,more]=useMore(items.length,40);
  return html`<details><summary>時段重疊 · ${items.length}</summary>
    <div tabIndex="0">${items.slice(0,n).map(c=>html`<p key=${c} translate="no">${c}</p>`)}${more}</div>
  </details>`;
}

function Review({plan,toggle,disabled}){
  if(!plan.review.length)return null;
  return html`<section class="ca-lesson-preview">
    <div class="ca-lesson-summary" aria-live="polite">
      <b>${plan.events.length} 堂課 · ${plan.count} 次</b>
      ${plan.skipped>0&&html`<small>已略過 ${plan.skipped} 次重複課程</small>`}
    </div>
    <div class="ca-lesson-rows">
      ${plan.review.map(r=>{
        const clash=r.clashes.length>0;
        const repeat=r.on&&r.skipped.length&&!r.dates.length;
        return html`<button type="button" key=${r.i} role="checkbox" aria-checked=${String(r.on&&!r.invalid&&!repeat)}
          disabled=${disabled||!!repeat} onClick=${()=>toggle(r.i)}>
          <${Icon} n=${r.on&&!r.invalid&&!repeat?'check-circle':'circle'}/>
          <span><b translate="no">${r.title}</b>${r.location&&html`<small translate="no">${r.location}</small>`}
            <small>${dayTitle(r.day)} · ${r.start}–${r.end}</small>
          </span>
          <small>${r.invalid?'請檢查日期':repeat?'已重複':!r.on?'不匯入':clash?'時段重疊':r.dates.length+' 次'}</small>
        </button>`;
      })}
    </div>
  </section>`;
}

// 檔案、裝置辨識、模型輸出都只用來填草稿。內容、時段和既有行程在儲存前再核對。
function Import({close}){
  const [from,start]=useState(today),[to,end]=useState(()=>addDays(today(),111)),[interval,every]=useState(1);
  const [text,set]=useState(''),[loading,wait]=useState(''),[accepted,allow]=useState(''),[omitted,omit]=useState(()=>new Set());
  const [sheets,load]=useState([]),[name,choose]=useState(''),[issue,warn]=useState('');
  const here=useRef(true),owner=useRef(me.peek().id);
  useEffect(()=>()=>{here.current=false;},[]);
  const active=()=>here.current&&me.peek().id===owner.current&&isOn('calendar')&&globalThis.YWIdn?.isCurrent?.()!==false;
  const canView=me.value.id===owner.current&&isOn('calendar'),tz=calTz();
  let existing=null,rangeError='';
  try{
    validRange(from,to);
    if(canView&&text.trim())existing=occurrences(from,to,{tz});
  }catch(e){rangeError=e.message;}
  // 展開一學年的重複日程有成本。切換確認開關時沿用預覽，儲存時獨立重建。
  const {plan,error}=useMemo(()=>{
    if(!existing)return {error:rangeError};
    try{return {plan:makePlan(text,{from,to,tz,eventData,existing,interval,omitted})};}
    catch(e){return {error:e.message};}
  },[existing,rangeError,from,to,tz,text,interval,omitted]);
  if(!canView)return null;
  const reset=()=>{allow('');warn('');};
  const change=fn=>v=>{fn(v);reset();};
  const edit=value=>{set(value);omit(new Set());reset();};
  const toggle=i=>change(omit)(prev=>{
    const next=new Set(prev);
    if(next.has(i))next.delete(i);else next.add(i);
    return next;
  });
  const bring=async(next,i)=>{
    if(!active())return;
    if(text.trim()&&!await confirm({title:'替換目前的課表草稿？',text:'只更換輸入框，已儲存的日程會保留。',ok:'替換草稿'}))return;
    if(!active())return;
    load(next);choose(String(i));edit(next[i].text);
  };
  async function take(kind){
    if(!active()||loading)return;
    wait(kind);warn('');
    try{
      if(kind==='table'){
        const [file]=await pickFiles({accept:'.xlsx,.csv,.tsv,.txt'});
        if(file&&active())await bring(await timetableFiles(file),0);
        return;
      }
      const [file]=await pickFiles({accept:'image/*'});
      if(!file||!active())return;
      if(file.size>16*1024*1024)throw Error('請選擇 16 MB 以內的課表圖片。');
      if(kind==='local'){
        const raw=await readHere(file,active);
        if(!raw?.trim())throw Error('讀不到完整的課表，請改用表格或文字。');
        await bring([{text:raw}],0);return;
      }
      const result=await scanImage('辨識課表，輸出 {"lessons":[{"weekday":1,"start":"08:00","end":"09:00","title":"課名","location":"教室"}]}。星期一至日為 1 至 7，不要自行推測節次的時間。',{area:'plan',file,active});
      if(!result||!active())return;
      if(!Array.isArray(result.lessons)||!result.lessons.length)throw Error('未讀到課程，請手動輸入。');
      if(result.lessons.length>100)throw Error('每次最多匯入 100 堂課。');
      const lines=result.lessons.map(r=>[r?.weekday,r?.start,r?.end,r?.title,r?.location].map(v=>
        ['string','number'].includes(typeof v)?String(v).replace(/[,，\n\t\r]/g,' '):'').join(',')).join('\n');
      await bring([{text:lines}],0);
    }catch(e){if(active())warn(e.message);}
    finally{if(active())wait('');}
  }
  const ready=p=>!loading&&!!p?.events.length&&!p.errors.length&&(!p.collisions.length||accepted===p.signature);
  function save(){
    if(!active()||!ready(plan))return;
    try{
      const checked=timetable(text,from,to,{interval,omitted});
      if(!ready(checked)||checked.signature!==plan.signature){allow('');warn('行程已變更，請重新核對。');return;}
      store.tx('匯入課表',()=>checked.events.forEach(e=>store.create('event',e)));
      close();toast('已匯入課表',{undo:true});
    }catch(e){warn(e.message);}
  }
  const normalize=()=>{const parsed=lessons(text);if(!parsed.errors.length)edit(formatRows(parsed.rows));};
  return html`<div class="cz-form ca-lessons">
    <div class="ca-lesson-range">
      <${Field} label="第一天"><${DateField} label="第一天" value=${from} clear=${false} onChange=${change(start)}/></${Field}>
      <${Field} label="最後一天"><${DateField} label="最後一天" value=${to} clear=${false} onChange=${change(end)}/></${Field}>
    </div>
    <${Seg} block label="上課週期" value=${interval} options=${[{v:1,label:'每週'},{v:2,label:'每兩週'}]} onChange=${change(every)}/>
    ${interval===2&&html`<small>每門課從範圍內的第一次上課起算。</small>`}
    <div class="cz-chips">
      <${Btn} size="s" icon="upload" busy=${loading==='table'} disabled=${!!loading} onClick=${()=>take('table')}>匯入試算表</${Btn}>
      <${PrintChoice} disabled=${!!loading}><${Btn} size="s" icon="scan" busy=${loading==='local'} disabled=${!!loading} onClick=${()=>take('local')}>裝置辨識</${Btn}></${PrintChoice}>
      <${Btn} size="s" icon="sparkle" busy=${loading==='ai'} disabled=${!!loading} onClick=${()=>take('ai')}>辨識課表圖片</${Btn}>
    </div>
    ${sheets.length>1&&html`<${Field} label="工作表" row><${Select} value=${name} label="工作表"
      options=${sheets.map((s,i)=>({v:String(i),label:s.name}))} onChange=${v=>bring(sheets,Number(v))}/></${Field}>`}
    <${Field} label="每週課表" hint="可貼上試算表，第一列放星期，第一欄填起訖時間。也可以每行填星期、開始、結束、課名、教室。">
      <${Area} label="每週課表" aria-label="每週課表" value=${text} rows=${4} maxlength="160000" disabled=${!!loading} onInput=${edit} placeholder="週一,08:00,08:50,數學,201"/>
    </${Field}>
    ${plan?.grid&&!plan.errors.length&&html`<${Btn} size="s" kind="plain" disabled=${!!loading} onClick=${normalize}>整理成逐行課表</${Btn}>`}
    ${(issue||error)&&html`<p role="alert">${issue||error}</p>`}
    ${plan?.errors.length>0&&html`<p role="alert">請檢查第 ${plan.errors.join('、')} 行的星期、完整起訖時間、課名和日期範圍。</p>`}
    ${plan&&html`<${Review} plan=${plan} toggle=${toggle} disabled=${!!loading}/>`}
    ${plan?.collisions.length>0&&html`<div class="ca-lesson-conflicts">
      <${Conflicts} items=${plan.collisions}/>
      <${Field} row label="仍要匯入重疊的課程"><${Toggle} label="仍要匯入重疊的課程" on=${accepted===plan.signature} onChange=${v=>allow(v?plan.signature:'')}/></${Field}>
    </div>`}
    <${Btn} kind="primary" onClick=${save} disabled=${!ready(plan)}>匯入 ${plan?.events.length || 0} 堂課</${Btn}>
  </div>`;
}
export const openTimetable=()=>sheet(({close})=>html`<${Import} close=${close}/>`,{title:'匯入課表',icon:'calendar',size:'m'});
