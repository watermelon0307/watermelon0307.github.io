// 計時可能暫停，以實際完成分鐘計酬。開始、結束僅供比對，不從兩者相減重算工時。
import {dateOf} from '../../core/time.mjs';

export const monthHours=31*24;
const visible=(o,kind)=>o?.kind===kind&&!o.secret&&!o.private&&!o.encrypted&&!o.locked&&!o.deletedAt&&!o.archived;
const label=o=>String(o?.title||'').trim().slice(0,120);
export function workRows(sessions,get,now=Date.now()){
  const rows=[];
  for(const s of sessions){
    if(!visible(s,'session')||!['manual','focus'].includes(s.type)||s.habitId||s.room)continue;
    if(!Number.isInteger(s.minutes)||s.minutes<=0||s.minutes>monthHours*60)continue;
    if(![s.startAt,s.endAt].every(t=>typeof t==='string'&&t.includes('T')))continue;
    const a=Date.parse(s.startAt),b=Date.parse(s.endAt);
    if(!(b>a&&b<=now)||s.minutes>Math.round((b-a)/60000))continue;
    const task=s.taskId&&get(s.taskId);
    if(s.taskId&&!visible(task,'task'))continue;
    if(!['work','code'].includes(s.act)&&s.category!=='work'&&task?.category!=='work')continue;
    const pid=s.projectId||task?.projectId,project=pid&&get(pid);
    if(pid&&!visible(project,'project'))continue;
    if(task?.projectId&&task.projectId!==pid&&!visible(get(task.projectId),'project'))continue;
    rows.push({id:s.id,a,b,day:dateOf(s.startAt),minutes:s.minutes,title:label(s)||label(task),project:label(project)});
  }
  return rows.sort((x,y)=>y.a-x.a);
}

// 比對勾選當下的內容。若資料已被修改、鎖定或刪除，請使用者重選，不悄悄少算一筆。
export function workTotal(rows,picked){
  const chosen=rows.filter(r=>picked.has(r.id)).sort((x,y)=>x.a-y.a);
  const stale=chosen.length!==picked.size||chosen.some(r=>{
    const old=picked.get(r.id);
    return !old||['a','b','minutes','title','project'].some(k=>old[k]!==r[k]);
  });
  if(stale)return {issue:'計時紀錄已變更，請清除後重選。'};
  if(chosen.some((r,i)=>i&&chosen[i-1].b>r.a))return {issue:'選取的時段重疊，請取消重複的時段。'};
  const sum=chosen.reduce((n,r)=>n+r.minutes,0);
  if(sum>monthHours*60)return {issue:'工時超過 744 小時，請分批計算。'};
  return {count:chosen.length,hours:String(Math.floor(sum/60)),minutes:String(sum%60),sum};
}
