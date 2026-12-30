import {decode} from '../image.mjs';
import {box,rect} from './layout.mjs';
import {surface,release} from './paint.mjs';
import {guard} from './analyse.mjs';
import {uniqueAreas} from './masks.mjs';
import {pattern,search,checkCount} from './pattern.mjs';

const overlap=(p,q)=>p.x<q.x+q.w&&q.x<p.x+p.w&&p.y<q.y+q.h&&q.y<p.y+p.h;
const inside=(p,b)=>p.x>=b.x&&p.y>=b.y&&p.x+p.w<=b.x+b.w&&p.y+p.h<=b.y+b.h;

// 任何既有遮罩下的像素都不參與比對。只暫存目前區塊，離開工具時即停止。
function pixels(g,image,item,x,y,w,h){
  g.fillStyle='#fff';g.fillRect(0,0,w,h);
  g.drawImage(image,x,y,w,h,0,0,w,h);
  g.fillStyle='#1b1e23';
  for(const m of item.masks)g.fillRect(m.x-x,m.y-y,m.w,m.h);
  return g.getImageData(0,0,w,h);
}
async function sample(f,r,live){
  if(r.w<8||r.h<8||r.w>512||r.h>512)throw Error('請框選 8 至 512 像素的頭像、名稱或圖案。');
  if(!inside(r,box(f)))throw Error('請在已裁切的範圍內框選圖案。');
  if(f.masks.some(m=>overlap(m,r)))throw Error('請選擇還沒遮蔽的圖案。');
  return decode(f.blob,image=>{
    guard(live);
    const g=surface(r.w,r.h,true);
    try{return pattern(pixels(g,image,f,r.x,r.y,r.w,r.h));}
    finally{release(g.canvas);}
  });
}
export async function findCopies(doc,index,region,live,progress){
  guard(live);
  const pick=doc.items[index],r=rect(region,pick.width,pick.height);
  const needle=await sample(pick,r,live),areas=[{...r,index,kind:'選取範圍'}];
  let frame=performance.now();
  for(const [i,f] of doc.items.entries()){
    guard(live);
    const source=box(f);
    if(source.w<r.w||source.h<r.h)continue;
    progress('比對圖案 '+(i+1)+' / '+doc.items.length);
    const found=[];
    await decode(f.blob,async image=>{
      guard(live);
      const dx=Math.min(768,source.w-r.w+1),dy=Math.min(384,source.h-r.h+1);
      const g=surface(dx+r.w-1,dy+r.h-1,true);
      try{
        // 相鄰區塊多讀一個圖案的邊緣，包含跨區或貼齊右下角的圖案。
        for(let y=0;y<=source.h-r.h;y+=dy)for(let x=0;x<=source.w-r.w;x+=dx){
          if(performance.now()-frame>=13){
            await new Promise(ok=>setTimeout(ok,0));
            guard(live);frame=performance.now();
          }
          const a=source.x+x,b=source.y+y;
          const w=Math.min(dx+r.w-1,source.w-x),h=Math.min(dy+r.h-1,source.h-y);
          search(pixels(g,image,f,a,b,w,h),needle,found,a,b);
        }
      }finally{release(g.canvas);}
    });
    guard(live);
    for(const {x,y,w,h} of found){
      const hit={x,y,w,h,index:i,kind:'相同圖案'};
      if((i===index&&overlap(hit,r))||f.masks.some(m=>overlap(hit,m)))continue;
      areas.push(hit);
    }
  }
  const candidates=uniqueAreas(doc,areas);
  if(candidates.length<2)throw Error('找不到其他相同大小的圖案，請貼近圖案邊緣框選。');
  checkCount(candidates.length);
  return {candidates,missed:0};
}
