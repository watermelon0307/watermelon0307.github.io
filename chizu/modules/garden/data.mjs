import { store } from '../../core/store.mjs';
import { today,addDays,ymd } from '../../core/time.mjs';
import { isOn } from '../../core/registry.mjs';
import { visible } from '../living/util.mjs';
import { plantFields,logFields,care,byDay } from './model.mjs';

export const plants=ctx=>store.all('plant',{archived:false}).filter(o=>visible(o,ctx));
export const records=ctx=>{
  const ids=new Set(plants(ctx).map(p=>p.id));
  return store.all('plantlog',{archived:false}).filter(x=>ids.has(x.plantId)&&visible(x,ctx)).sort(byDay);
};
export function getPlant(id,ctx){
  const p=plants(ctx).find(x=>x.id===id);
  if(!p)throw Error('找不到植物，或目前沒有讀取權限。');
  return p;
}
export const logsOf=(plant,ctx)=>records(ctx).filter(e=>e.plantId===plant.id);
function check(current,version) {
  if(version!=null&&current?.version!==version)throw Error('紀錄已變動，請重新開啟後再修改。');
}
export function savePlant(id,fields,version,ctx){
  const old=id?getPlant(id,ctx):null;
  check(old,version);
  const next=plantFields({...old,...fields},today(),plants(ctx),id);
  if(!id)return store.create('plant',next,{label:'新植物 · '+next.title});
  if(old.since!==next.since&&logsOf(old).some(x=>x.date<next.since))throw Error('已有更早的照護紀錄，請核對入手日期。');
  store.update(id,next,{label:'修改植物 · '+next.title});
  return store.peek(id);
}
export function saveLog(id,plantId,raw,version,ctx){
  const p=getPlant(plantId,ctx);
  const x=logFields(raw,p,today());
  if(!id)return store.create('plantlog',x,{label:x.title});
  const current=store.peek(id);
  if(!visible(current,ctx)||current.kind!=='plantlog'||current.plantId!==p.id)throw Error('找不到照護紀錄。');
  check(current,version);
  store.update(id,x,{label:'修改'+x.title});
  return store.peek(id);
}
export function saveBatch(ids,raw,ctx) {
  // 先核對整批再寫入，錯一盆不會只存到前半。
  if(!ids.length||ids.length>200)throw Error('請選 1 至 200 盆植物。');
  const existing=records(ctx);
  const rows=[...new Set(ids)].map(id=>{
    const p=getPlant(id,ctx), x=logFields(raw,p,today());
    if(existing.some(e=>e.plantId===id&&e.date===x.date&&e.action===x.action))throw Error(p.title+' 當天已有同類紀錄。請取消勾選，或到個別檔案補記。');
    return x;
  });
  store.tx('批量照護 '+rows.length+' 盆',()=>{for(const x of rows)store.create('plantlog',x);});
  return rows;
}
export function status(T=today(),ctx){
  const by=new Map();
  for(const r of records(ctx)){
    if(!by.has(r.plantId))by.set(r.plantId,[]);
    by.get(r.plantId).push(r);
  }
  return plants(ctx).map(p=>({p,...care(p,by.get(p.id)||[],T)})).sort((a,b)=>(a.days??Infinity)-(b.days??Infinity)||a.p.title.localeCompare(b.p.title));
}
export const dueText=(x)=>x.low?'土壤濕度偏低':x.days==null?'未設定檢查間隔':x.days<0?'超過 '+(-x.days)+' 天未檢查':x.days===0?'今天檢查':x.days===1?'明天檢查':x.due+' 檢查';
export function reminders({from,to}){
  if(!isOn('garden'))return [];
  const T=ymd(new Date(from)),results=[];
  for(const x of status(T)){
    const {p}=x;
    if(!p.remind||!x.due)continue;
    // 不累積過去漏掉的提醒；只排最近一次。實際確認後，才繼續下一輪。
    let date=x.due<T?T:x.due;
    if(date===T&&Date.parse(date+'T'+p.time+':00')<from)date=addDays(date,1);
    const at=Date.parse(date+'T'+p.time+':00');
    if(at>=from&&at<=to)results.push({key:'plant:'+p.id+':'+x.due,at,title:'檢查「'+p.title+'」的盆土',
      body:x.low?'最近的土壤讀值偏低，請先確認盆土。':'摸摸表土，檢查排水再決定是否澆水。',
      icon:'plant',tone:'matcha',open:'#/garden/'+p.id});
  }
  return results;
}
