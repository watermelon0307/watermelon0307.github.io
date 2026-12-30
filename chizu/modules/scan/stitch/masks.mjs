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

function spread(doc,area,put){
  const {axis,items,guesses}=doc;
  const {index,x,y,w,h}=area,region={x,y,w,h};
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
const position=(i,r)=>[i,r.x,r.y,r.w,r.h].join(':');

// 同一個圖案跨越好幾張截圖時，核對清單只顯示一次。分開的訊息即使頭像相同也能各自選取。
export function uniqueAreas(doc,areas){
  const included=new Set();
  return areas.filter(area=>{
    if(included.has(position(area.index,area)))return false;
    spread(doc,area,(i,r)=>included.add(position(i,r)));
    return true;
  });
}
export function addMasks(doc,areas,type){
  const {items}=doc;
  const added=items.map(()=>[]);
  for(const area of areas){
    const link=newId('cover'),origin=items[area.index].id;
    spread(doc,area,(i,{x,y,w,h})=>added[i].push({x,y,w,h,type,link,origin}));
  }
  return {...doc,items:items.map((it,i)=>added[i].length?{...it,masks:[...it.masks,...added[i]]}:it)};
}
const related=(a,b)=>a.link?a.link===b.link:a===b;
export function removeMask(doc,item,selected){
  const recent=selected||item.masks.findLast(m=>!m.origin||m.origin===item.id)||item.masks.at(-1);
  if(!recent)return doc;
  return {...doc,items:doc.items.map(f=>{
    const masks=f.masks.filter(m=>!related(recent,m));
    return masks.length===f.masks.length?f:{...f,masks};
  })};
}
export function groups(doc){
  const all=new Map();
  doc.items.forEach(({id,masks},index)=>{
    for(const mask of masks){
      const key=mask.link||mask,entry=all.get(key);
      if(!entry)all.set(key,{index,mask,parts:1});
      else{
        entry.parts++;
        if(mask.origin===id)Object.assign(entry,{index,mask});
      }
    }
  });
  return [...all.values()];
}

export function revise(doc,{index,mask},area,type){
  if(!doc.items[index]?.masks.includes(mask))return doc;
  if(position(index,area)===position(index,mask)){
    if(mask.type===type)return doc;
    return {...doc,items:doc.items.map(item=>({...item,
      masks:item.masks.map(m=>related(mask,m)?{...m,type}:m)
    }))};
  }
  // 裁切、重排或刪圖會改變關聯。只有目前仍能逐一比對的舊框會跟著編輯。
  // 已失去對應位置的副本保留為獨立遮罩，免得編輯某一張時把另一張隱私露出來。
  const known=new Set();
  spread(doc,{...mask,index},(i,r)=>known.add(position(i,r)));
  const items=doc.items.map((f,i)=>{
    if(!f.masks.some(m=>related(mask,m)))return f;
    return {...f,masks:f.masks.flatMap(m=>{
      if(!related(mask,m))return [m];
      if(known.has(position(i,m)))return [];
      return [{...m,origin:f.id,link:newId('cover')}];
    })};
  });
  return addMasks({...doc,items},[{...area,index}],type);
}

// 手動拼接之後才找出相鄰圖片時，延伸原有的遮罩；任何已經遮住的舊框都不能自動縮小。
export function extendMasks(doc){
  if(!doc.items.some(f=>f.masks.length))return doc;
  const additions=doc.items.map(()=>[]);
  const known=doc.items.map((f,i)=>new Set(f.masks.map(m=>m.link+':'+position(i,m))));
  for(const {mask,index} of groups(doc)){
    const {type,link,origin}=mask;
    if(!link)continue;
    spread(doc,{...mask,index},(i,{x,y,w,h})=>{
      const key=link+':'+position(i,{x,y,w,h});
      if(known[i].has(key))return;
      additions[i].push({x,y,w,h,type,link,origin});
      known[i].add(key);
    });
  }
  if(!additions.some(a=>a.length))return doc;
  return {...doc,items:doc.items.map((f,i)=>additions[i].length?{...f,masks:[...f.masks,...additions[i]]}:f)};
}
