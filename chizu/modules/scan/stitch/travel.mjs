import {connection} from './layout.mjs';

// 以捲動位移而非錄影時間排出閱讀方向。只有每一段都能對上時，才先試著略過中間的回捲。
export function route(frames,distances){
  const reverse=distances.filter(d=>d<0).length>distances.filter(d=>d>0).length;
  const fallback=reverse?frames.slice().reverse():frames;
  if(frames.length<3||distances.length!==frames.length-1||distances.some(d=>!Number.isInteger(d)||!d))return {primary:fallback};
  let x=0,lo=0,hi=0;
  const steps=[{x,frame:frames[0]}];
  for(const [i,d] of distances.entries()){
    x+=d;
    if(x>=lo&&x<=hi)continue;
    steps.push({x,frame:frames[i+1]});
    hi=Math.max(hi,x);lo=Math.min(lo,x);
  }
  steps.sort((a,b)=>a.x-b.x);
  if(steps.length===frames.length&&steps.every((s,i)=>s.frame===fallback[i]))return {primary:fallback};
  const offsets=steps.slice(1).map((s,i)=>s.x-steps[i].x);
  return {primary:steps.map(s=>s.frame),offsets,fallback};
}

// 重新用實際截出的圖核對接縫，避免畫面跳轉或壓縮誤差把不同頁面誤當成重複。
export function consistent(doc,start,record){
  if(!record?.offsets)return true;
  if(doc.axis!==record.axis)return false;
  return record.offsets.every((d,i)=>{
    const hit=connection(doc,start+i,record.axis).guess;
    return hit?.matched&&!hit.duplicate&&Math.abs(hit.offset-d)<=2;
  });
}
export async function movement(a,b,axis,test){
  let best=null,still=0,checked=0;
  for(const key of axis?[axis]:['y','x']){
    const prev=a[key],next=b[key];
    if(!prev||!next)continue;
    checked++;
    const options={chat:key==='y',video:true};
    const forward=await test(prev,next,options);
    if(forward.duplicate){still++;continue;}
    const hit=forward.matched?forward:await test(next,prev,options);
    if(!hit.matched||!hit.offset)continue;
    if(!best||hit.score>best.score)best={axis:key,score:hit.score,delta:forward.matched?hit.offset:-hit.offset};
  }
  if(!checked)throw Error('這段影片無法自動比對，請改用擷取畫面。');
  return best||{still:still===checked};
}
