import {newId} from '../../../core/id.mjs';
import {box,pairKey} from './layout.mjs';

// 在來源圖片上保存關聯的遮罩。切到自由排列、還原整張或改變排序時，第二次出現的內容也要遮住。
// 只跟隨已比對的區段，不根據手調的接縫推測新的位置。
function across(area,source,target,hit,axis,dir){
  const vertical=axis==='y',length=vertical?'h':'w',other=vertical?'x':'y',cross=vertical?'w':'h';
  const start=Math.max(0,area[axis]-source[axis]);
  const end=Math.min(source[length],area[axis]+area[length]-source[axis]);
  const left=Math.max(0,area[other]-source[other]);
  const right=Math.min(source[cross],area[other]+area[cross]-source[other]);
  if(left>=right||start>=end)return [];
  const spans=[],fixed=area.fixed;
  const part=(min,max,offset,bar)=>{
    if(fixed!=null&&fixed!==bar&&!hit.duplicate)return;
    const a=Math.max(start,min,min-offset),b=Math.min(end,max,target[length]-(source[length]-max)-offset);
    if(b>a)spans.push({[axis]:target[axis]+a+offset,[length]:b-a,[other]:target[other]+left,[cross]:right-left,
      fixed:hit.duplicate?fixed:bar});
  };
  if(hit.duplicate)part(0,source[length],0);
  else{
    const {top=0,bottom=0,offset}=hit;
    if(!Number.isInteger(offset))return [];
    // 固定的標題及輸入框與中間的捲動內容分開換算。
    if(top)part(0,top,0,true);
    part(top,source[length]-bottom,-dir*offset,false);
    if(bottom)part(source[length]-bottom,source[length],0,true);
  }
  return spans;
}

export function addMasks(doc,areas,type){
  const {axis,items,guesses}=doc;
  const added=items.map(()=>[]);
  for(const {index,x,y,w,h} of areas){
    const link=newId('cover'),origin=items[index].id;
    const put=(i,r)=>added[i].push({x:r.x,y:r.y,w:r.w,h:r.h,type,link,origin});
    const region={x,y,w,h};
    put(index,region);
    for(const dir of [-1,1]){
      let spans=[region];
      for(let i=index;items[i+dir]&&spans.length;i+=dir){
        const k=Math.min(i,i+dir),a=items[k],b=items[k+1];
        const hit=guesses[pairKey(a,b,axis)];
        if(!hit?.matched)break;
        const from=box(items[i]),to=box(items[i+dir]);
        spans=spans.flatMap(r=>across(r,from,to,hit,axis,dir));
        for(const r of spans)put(i+dir,r);
      }
    }
  }
  return {...doc,items:items.map((it,i)=>added[i].length?{...it,masks:[...it.masks,...added[i]]}:it)};
}
export function removeMask(doc,item){
  const recent=item.masks.slice().reverse().find(m=>!m.origin||m.origin===item.id)||item.masks.at(-1);
  if(!recent)return doc;
  return {...doc,items:doc.items.map(f=>{
    const masks=f.masks.filter(m=>recent.link?m.link!==recent.link:m!==recent);
    return masks.length===f.masks.length?f:{...f,masks};
  })};
}
