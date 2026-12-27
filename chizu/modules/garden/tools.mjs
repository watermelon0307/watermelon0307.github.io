import { today } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { result } from '../living/util.mjs';
import { plants,records,getPlant,status,savePlant,saveLog,dueText,logsOf } from './data.mjs';
import { week,guide,plantFields,act,logFields } from './model.mjs';
const pick=(o,names)=>Object.fromEntries(names.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
const fields=['title','species','type','location','interval','since','note'];
const ref=o=>'#/garden/'+o.id;
function prepare(name,args,ctx){
  const t=today(),l=plants(ctx);
  if(name==='add_plant'){
    const v=plantFields(pick(args,[...fields,'parentId']),t,l);
    return {v,title:v.title,sub:[v.species,v.location,v.note].filter(Boolean).join(' · ')};
  }
  const p=getPlant(args.id,ctx);
  if(name==='update_plant'){
    const patch=pick(args,fields);
    if(!Object.keys(patch).length)throw Error('請指定要調整的欄位。');
    const v=plantFields({...p,...patch},t,l,p.id);
    return {p,v,title:p.title,sub:Object.keys(patch).map(k=>String(v[k])).join(' · ')};
  }
  if(name!=='record_plant_care')throw Error('不認得這個花園功能');
  const v=logFields(pick(args,['action','date','note','moisture','humidity','temperature','height','pot','medium','feed']),p,t);
  if(['water','feed','repot'].includes(v.action)&&logsOf(p,ctx).some(o=>o.action===v.action&&o.date===v.date))
    throw Error('當天已有同類照護紀錄，請到花園核對。');
  return {v,p,title:v.title,sub:[v.date,v.note,v.feed,v.pot,v.medium].filter(Boolean).join(' · ')};
}
export function preview(name,args,ctx={}){
  const {title,sub}=prepare(name,args,ctx);
  return {text:name==='add_plant'?'登記植物':name==='update_plant'?'修改植物檔案':'記下照護',items:[{title,sub,icon:'plant'}]};
}
export function run(name,args={},ctx={}){
  const T=today();
  if(name==='list_plants'){
    const q=String(args.query||'').toLowerCase();
    const hits=status(T,ctx).filter(x=>(!args.dueOnly||x.ready)&&[x.p.title,x.p.location,x.p.species].join(' ').toLowerCase().includes(q));
    return result(hits.map(x=>({...pick(x.p,['id','title','species','location','interval']),next:x.due,lastWater:x.water?.date||null,status:dueText(x)})),'#/garden',x=>x.title+' · '+x.status);
  }
  if(name==='plant_history'){
    const p=getPlant(args.id,ctx);
    const list=logsOf(p,ctx).filter(o=>!args.action||o.action===args.action);
    return result(list.map(o=>pick(o,['date','action','note','soil','height','moisture','pot','medium','feed'])),ref(p),o=>[o.date,act(o.action)?.name,o.note].filter(Boolean).join(' · '));
  }
  if(name==='get_plant_care'){
    const p=getPlant(args.id,ctx),x=status(T,ctx).find(t=>t.p.id===p.id);
    return {message:[p.title,dueText(x),...guide(p,x)].join('\n'),open:ref(p)};
  }
  if(name==='garden_week'){
    const w=week(records(ctx),T,settings.get('week.first',1));
    return {message:[w.from+' – '+T+' 照顧了 '+w.plants+' 盆',...w.counts.map(o=>o.name+' '+o.n+' 次'),'需要檢查 '+status(T,ctx).filter(x=>x.ready).length+' 盆'].join('\n'),open:'#/garden?view=week'};
  }
  const {v,p}=prepare(name,args,ctx);
  if(name==='record_plant_care'){
    const e=saveLog(null,p.id,v,null,ctx);
    return {message:'已記下'+e.title,open:ref(p),id:e.id};
  }
  const saved=savePlant(p?.id,v,p?.version,ctx);
  return {message:(p?'已修改':'已新增')+saved.title,id:saved.id,open:ref(saved)};
}
