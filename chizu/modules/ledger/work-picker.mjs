import {textFilter} from './text-filter.mjs';
import {html,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {isOn} from '../../core/registry.mjs';
import {me} from '../../core/account.mjs';
import {today,addDays,fmtShort,fmtDuration,dateOf,timeOf} from '../../core/time.mjs';
import {Btn,DateField,Field,Icon,Search,sheet} from '../../core/ui.mjs';
import {shut} from './lock.mjs';
import {workRows,workTotal} from './work-hours.mjs';

const available=owner=>!shut()&&owner===me.value.id&&isOn('ledger')&&isOn('focus');
const sessions=()=>workRows(store.all('session',{archived:false}),id=>{
  const o=store.get(id);
  return isOn(o?.kind==='task'?'tasks':'projects')?o:null;
});
const shortDay=d=>d.slice(0,4)===today().slice(0,4)?fmtShort(d):d;
const clock=row=>shortDay(row.day)+' · '+timeOf(row.a)+'–'+(dateOf(row.b)===row.day?'':shortDay(dateOf(row.b))+' ')+timeOf(row.b);

function Picker({owner,apply,close}){
  const [from,setFrom]=useState(()=>addDays(today(),-6)),[to,setTo]=useState(today),[q,search]=useState('');
  const [picked,select]=useState(()=>new Map()),[limit,more]=useState(20);
  if(!available(owner))return null;
  const rows=sessions(),summary=workTotal(rows,picked);
  const match=textFilter(q);
  const list=rows.filter(r=>r.day>=from&&r.day<=to&&(!match||match([r.title,r.project],r.day)));
  const hidden=picked.size-list.filter(r=>picked.has(r.id)).length;
  const toggle=r=>select(prev=>{
    const next=new Map(prev);
    if(next.has(r.id))next.delete(r.id);else next.set(r.id,r);
    return next;
  });
  const use=()=>{
    if(!available(owner))return;
    const now=workTotal(sessions(),picked);
    if(!now.sum||now.issue)return;
    apply({hours:now.hours,minutes:now.minutes,count:now.count});close();
  };
  return html`<div class="le-form le-work-picker">
    <p class="cz-dim">只列出已完成的個人工作和程式計時，按開始日篩選。只帶入合計工時，不會複製標題或備註。</p>
    <div class="le-bank-pair">
      <${Field} label="開始日"><${DateField} label="開始日" value=${from} clear=${false} onChange=${setFrom}/></${Field}>
      <${Field} label="結束日"><${DateField} label="結束日" value=${to} clear=${false} onChange=${setTo}/></${Field}>
    </div>
    <${Search} value=${q} placeholder="搜尋工作或專案" onInput=${search}/>
    <div class="le-card le-work-sessions">
      ${from>to?html`<p role="alert">結束日不能早於開始日。</p>`:!list.length?html`<p class="cz-dim">這裡會顯示符合條件的工作計時。</p>`:list.slice(0,limit).map(r=>html`
        <button type="button" key=${r.id} class="le-row" role="checkbox" aria-checked=${picked.has(r.id)} onClick=${()=>toggle(r)}>
          <${Icon} n=${picked.has(r.id)?'check-circle':'circle'}/>
          <span class="le-row-t"><b translate=${r.title?'no':null}>${r.title||'工作'}</b>
            ${r.project&&html`<small translate="no">${r.project}</small>`}<small>${clock(r)}</small></span>
          <b>${fmtDuration(r.minutes)}</b>
        </button>`)}
      ${limit<list.length&&html`<${Btn} size="s" onClick=${()=>more(limit+40)}>顯示更多</${Btn}>`}
    </div>
    <div aria-live="polite">
      <b>已選 ${picked.size} 段${summary.sum?' · '+fmtDuration(summary.sum):''}</b>
      ${hidden>0&&!summary.issue&&html`<p class="cz-dim">含篩選外的 ${hidden} 段</p>`}
      ${summary.issue&&html`<p role="alert">${summary.issue}</p>`}
    </div>
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}>
      <${Btn} kind="plain" disabled=${!picked.size} onClick=${()=>select(new Map())}>清除</${Btn}>
      <span class="sp"/><${Btn} kind="primary" disabled=${!summary.sum||from>to} onClick=${use}>帶入工時</${Btn}>
    </footer>
  </div>`;
}

export function pickHours(owner,apply){
  if(!available(owner))return;
  return sheet(({close})=>html`<${Picker} owner=${owner} apply=${apply} close=${close}/>`,
    {title:'選取工作計時',icon:'clock',privateArea:'money',size:'m'});
}
