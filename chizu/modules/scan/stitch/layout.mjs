// 來源長寬、裁切與遮罩採用圖片原始像素。拼接結果不持有畫布，預覽和每片輸出共用這份幾何。
export const MODES=['smart','vertical','horizontal','free'];
export const TYPES=['solid','pixel','blur'];
export const FRAMES=['none','phone','tablet','desktop'];
export const MAX_FILES=80,MAX_BYTES=192000000;
export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,Math.round(+n)||0));
export const blank=()=>({
  mode:'smart',chat:false,items:[],joins:{},guesses:{},axis:'y',style:{
    bg:'#ffffff',gap:0,pad:0,radius:0,shadow:false,frame:'none',sharp:false
  }
});
export function ensure(items){
  if(items.length>MAX_FILES)throw Error('一次最多拼接 80 張圖片。');
  if(items.reduce((s,f)=>s+f.blob.size,0)>MAX_BYTES)throw Error('圖片合計超過 192 MB，請分批拼接。');
  return items;
}
export function box(item){
  return item.crop||{x:0,y:0,w:item.width,h:item.height};
}
export function rect(r,width,height){
  const x=clamp(r.x,0,width-1),y=clamp(r.y,0,height-1);
  return {x,y,w:clamp(r.w,1,width-x),h:clamp(r.h,1,height-y)};
}
export function replace(doc,id,fn){
  return {...doc,items:doc.items.map(item=>item.id===id?fn(item):item)};
}
export function reorder(doc,from,to){
  if(from===to||!doc.items[from]||!doc.items[to])return doc;
  const items=doc.items.slice();
  items.splice(to,0,items.splice(from,1)[0]);
  return {...doc,items};
}
export function imageKey(item){
  const {x,y,w,h}=box(item);
  return [item.id,x,y,w,h].join('.');
}
export function axisOf(doc){
  return doc.mode==='smart'?doc.axis:doc.mode==='horizontal'?'x':'y';
}
export function pairKey(a,b,axis){
  return axis+':'+imageKey(a)+'-'+imageKey(b);
}
export function connection(doc,i,axis=axisOf(doc)){
  const a=doc.items[i],b=doc.items[i+1];
  const pair=pairKey(a,b,axis),key=doc.mode+':'+pair,vertical=axis==='y';
  const size=f=>vertical?box(f).h:box(f).w;
  const lengthA=size(a),lengthB=size(b);
  const guess=doc.guesses[pair],manual=doc.joins[key];
  const auto=doc.mode==='smart'&&guess?.matched;
  const pick=manual||(auto?guess:null);
  const tail=clamp(pick?.tail,0,lengthA-1),head=clamp(pick?.head,0,lengthB-1);
  return {tail,head,key,guess,manual:!!manual,duplicate:!!pick?.duplicate,lengthA,lengthB,vertical};
}
export function changeJoin(doc,i,entry){
  const {key,guess,manual}=connection(doc,i);
  const auto=doc.mode==='smart'&&guess?.matched?guess:null;
  const same=(a,b)=>(a?.head||0)===(b?.head||0)&&(a?.tail||0)===(b?.tail||0)&&!!a?.duplicate===!!b?.duplicate;
  const reset=!entry||same(entry,auto)&&!!auto;
  if(reset?!manual:manual&&same(doc.joins[key],entry))return doc;
  const joins={...doc.joins};
  if(reset)delete joins[key];else joins[key]=entry;
  return {...doc,joins};
}
export function scaled(item,target,vertical){
  const source=box(item),length=vertical?source.h:source.w;
  const size=Math.max(1,Math.round(length*target/(vertical?source.w:source.h)));
  return {source,size,length,item};
}
function stack(doc){
  const {items}=doc,axis=axisOf(doc),v=axis==='y';
  const target=Math.max(1,...items.map(f=>v?box(f).w:box(f).h));
  const layers=[],joints=[],skipped=[];
  let cursor=0,extra=0;
  for(let i=0;i<items.length;i++){
    const img=scaled(items[i],target,v),{length,size}=img;
    const before=i?connection(doc,i-1,axis):null,after=i+1<items.length?connection(doc,i,axis):null;
    if(before?.duplicate){
      skipped.push(i);
      continue;
    }
    // 完全相同的連拍不佔高度。下一段接縫仍從最後一張相同的畫面算起。
    let end=after,k=i;
    while(end?.duplicate){
      k++;
      end=k+1<items.length?connection(doc,k,axis):null;
    }
    const start=clamp((before?.head||0)*size/length+extra,0,size-1);
    const requested=clamp(size-(end?.tail||0)*size/length,1,size);
    const stop=Math.max(requested,start+1);
    // 連拍只捲動幾列時，下一個低對比接縫可能落在上一個之前。
    // 把界線往後移的量也交給下一張，維持已確認的捲動位移。
    extra=end?.guess?.matched&&!end.manual?stop-requested:0;
    if(i)cursor+=doc.style.gap;
    const span=stop-start;
    const clip=v?{x:0,y:cursor,w:target,h:span}:{x:cursor,y:0,w:span,h:target};
    const full=v?{x:0,y:cursor-start,w:target,h:size}:{x:cursor-start,y:0,w:size,h:target};
    layers.push({item:img.item,index:i,source:img.source,full,clip});
    cursor+=span;
    if(end)joints.push({index:k,at:cursor});
  }
  return {w:v?target:cursor,h:v?cursor:target,layers,joints,skipped};
}
export function freeBox(item){
  const {w,h}=box(item);
  const f=item.free||{x:0,y:0,w};
  const width=clamp(f.w,Math.min(16,w),Math.max(w*4,8192));
  return {x:clamp(f.x,-500000,500000),y:clamp(f.y,-500000,500000),w:width,h:Math.max(1,Math.round(width*h/w))};
}
function floating({items}){
  const list=items.map(freeBox);
  const x=Math.min(...list.map(f=>f.x)),y=Math.min(...list.map(f=>f.y));
  const layers=list.map((r,i)=>{
    const full={...r,x:r.x-x,y:r.y-y};
    return {item:items[i],index:i,full,clip:full,source:box(items[i])};
  });
  const w=Math.max(...list.map(f=>f.x+f.w))-x,h=Math.max(...list.map(f=>f.y+f.h))-y;
  return {layers,x,y,w,h,joints:[],skipped:[]};
}
export function arrange(doc,kind='down',keep=false){
  const base=Math.max(1,...doc.items.map(item=>box(item).w));
  let col=0,row=0,tall=0;
  const items=doc.items.map(item=>{
    if(keep&&item.free){
      const r=freeBox(item);
      row=Math.max(row,r.y+r.h+doc.style.gap);
      return item;
    }
    if(kind==='grid'&&col>=2){row+=tall+doc.style.gap;tall=0;col=0;}
    const free={x:col*(base+doc.style.gap),y:row,w:base};
    const next={...item,free};
    const h=freeBox(next).h;
    if(kind==='down')row+=h+doc.style.gap;
    else{col++;tall=Math.max(tall,h);}
    return next;
  });
  return {...doc,items,mode:'free'};
}
export function dimensions(doc){
  const art=doc.items.length?(doc.mode==='free'?floating(doc):stack(doc)):
    {w:0,h:0,layers:[],joints:[],skipped:[]};
  const {frame,pad,shadow}=doc.style;
  const base=Math.min(3500,art.w,art.h),rim=frame==='none'?0:Math.max(2,Math.round(base*(frame==='tablet'?.05:.026)));
  const space=pad+(shadow?Math.max(4,Math.ceil(base*.032)):0);
  const left=space+rim,top=space+(frame==='desktop'?Math.max(18,Math.round(base*.069)):rim);
  const bottom=space+rim;
  const width=art.w+2*left,height=art.h+top+bottom;
  return {...art,items:doc.items,free:doc.mode==='free',left,top,width,height,space,rim,style:doc.style};
}

// 遮罩、底色、銳化不改變切點對應的像素。即使輸出尺寸相同，換圖、改裁切、
// 排序或改接縫後也要逐層核對。只比對座標和 Blob 引用，不讀取圖片。
export function sameLayout(before,after){
  if(before.items.length!==after.items.length||!before.items.every((item,i)=>{
    const next=after.items[i];
    return item===next||item.blob===next.blob&&imageKey(item)===imageKey(next);
  }))return false;
  const a=dimensions(before),b=dimensions(after);
  const same=(r,s)=>r.x===s.x&&r.y===s.y&&r.w===s.w&&r.h===s.h;
  return a.width===b.width&&a.height===b.height&&a.left===b.left&&a.top===b.top&&
    a.layers.length===b.layers.length&&a.layers.every(({index,full,clip},i)=>{
      const layer=b.layers[i];
      return layer.index===index&&same(full,layer.full)&&same(clip,layer.clip);
    });
}

// 每一步只儲存幾何狀態和不可變 Blob 的引用，不複製圖片、不把每一幀拖曳加入歷史。
export const history=(doc=blank(),saved=null)=>({doc,past:null,future:null,saved,dirty:false});
export function move(state,op){
  const {doc,past,future,saved}=state;
  if(op==='undo')return past?{...state,doc:past.doc,past:past.next,future:{doc,next:future},dirty:past.doc!==saved}:state;
  if(op==='redo')return future?{...state,doc:future.doc,past:{doc,next:past},future:future.next,dirty:future.doc!==saved}:state;
  return op===doc?state:{...state,doc:op,past:{doc,next:past},future:null,dirty:op!==saved};
}
