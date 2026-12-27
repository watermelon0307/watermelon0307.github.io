import { localTz } from '../../core/time.mjs';
import { result } from '../living/util.mjs';
import { gaps,clock,tripInfo,lists,stopInfo } from './model.mjs';
import { trips,current,path,saveTrip,putStops,putPack } from './data.mjs';

function prepare(name,a,ctx){
  if(name==='create_trip'){
    const x=tripInfo({title:a.title,destination:a.destination,from:a.from,to:a.to,timezone:a.timezone||localTz()});
    return {show:x.title+' · '+x.from+' – '+x.to+' · '+x.timezone,apply:()=>saveTrip(null,x)};
  }
  const t=current(a.id,null,ctx);
  if(name==='add_trip_stop'){
    const x=stopInfo(t,a,'draft');
    const warn=gaps([...t.stops,x]).has(x.id)?' · 時間重疊':'';
    return {show:[t.title,x.date,clock(x),x.title,x.location].filter(Boolean).join(' · ')+warn,
      apply:()=>putStops(t,[{...x,id:null}],ctx)};
  }
  const rows=name==='add_trip_packing'?lists(a.items,a.group):t.pack.filter(x=>x.title===a.title).map(x=>({...x,done:a.done}));
  if(!rows.length)throw Error('找不到指定行李。');
  return {show:t.title+' · '+rows.map(x=>x.title+' × '+x.qty+(x.done?'（已收拾）':'（待收拾）')).join('、'),apply:()=>putPack(t,rows,ctx)};
}
export const preview=(name,a,ctx)=>({text:'更新旅程',items:[{title:prepare(name,a,ctx).show,icon:'suitcase-rolling'}]});
export function run(name,a,ctx){
  if(name==='list_trips'){
    const q=String(a.query||'').toLowerCase();
    const all=trips(ctx).filter(t=>(t.title+' '+t.destination).toLowerCase().includes(q))
      .map(({id,title,from,to,destination,timezone})=>({id,title,from,to,destination,timezone}));
    return result(all,'#/travel',t=>t.title+' · '+t.from+' – '+t.to+' '+t.destination);
  }
  if(name==='trip_itinerary'){
    const t=current(a.id,null,ctx),busy=gaps(t.stops);
    return result(t.stops.filter(s=>!a.date||a.date===s.date).map(({note,...s})=>({...s,conflict:busy.has(s.id)})),
      path(t),s=>s.date+' '+clock(s)+' '+s.title+' '+s.location+(s.conflict?' · 時間重疊':''));
  }
  if(name==='trip_packing'){
    const t=current(a.id,null,ctx);
    return result(t.pack.filter(x=>!a.pending||!x.done),path(t,'pack'),x=>(x.done?'已收拾':'待收拾')+' · '+x.title+' × '+x.qty);
  }
  const {show,apply}=prepare(name,a,ctx),updated=apply();
  return {message:'已儲存 '+show,ids:[updated.id],open:path(updated,name.includes('pack')?'pack':'')};
}
