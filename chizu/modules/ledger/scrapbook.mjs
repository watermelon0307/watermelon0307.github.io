// 手帳拼貼只處理自行選取的照片。原圖留著，筆畫、去背與位置確認後另存為新圖。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, IconBtn, Field, Seg, pickFiles, sheet, toast } from '../../core/ui.mjs';
import { shrink } from '../../core/image.mjs';
import { shut } from './lock.mjs';
import { clearEdges } from './cutout.mjs';

const W=960,H=720;
const colors=[['茶褐','#524138'],['霧綠','#408671'],['蜂蜜','#e5a029'],['珊瑚','#d76565'],['藍莓','#6462a8']];
const modes=[{v:'place',label:'排版'},{v:'pen',label:'手寫'},{v:'stamp',label:'貼紙'}];
const stamps=[['cheese','起司'],['star','星星'],['heart','愛心']];
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const paper=document=>Object.assign(document.createElement('canvas'),{width:W,height:H});
function stamp(ctx,kind) {
  ctx.lineJoin='round';ctx.lineWidth=7;
  ctx.strokeStyle='#fffdf7';
  const path=kind==='heart'?'M0 50C-120 -23 -30 -82 0 -30C30 -82 120 -23 0 50Z':
    kind==='star'?'M0 -57L18 -18L57 -13L28 17L34 54L0 36L-34 54L-28 17L-57 -13L-18 -18Z':
    'M-55 38L-55 -1Q-55 -8 -50 -11L29 -44Q53 -33 56 -2L56 38Z';
  if(kind==='cheese')ctx.fillStyle='#f9cb62';
  const p=new Path2D(path);
  ctx.fill(p);ctx.stroke(p);
  if(kind==='cheese'){
    ctx.strokeStyle='#cc922c';ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-50,0);ctx.lineTo(52,0);ctx.stroke();
  }
}

function paint(canvas,items,selected=-1) {
  const ctx=canvas?.getContext('2d');if(!ctx)return;
  ctx.fillStyle='#fffcf3';ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#eee5d1';
  for(let y=24;y<H;y+=32)for(let x=24;x<W;x+=32)ctx.fillRect(x,y,3,3);
  items.forEach((item,i)=>{
    ctx.save();ctx.translate(item.x,item.y);
    ctx.rotate(item.rotation*Math.PI/180);ctx.scale(item.scale,item.scale);
    if(item.type==='ink'){
      const pts=item.points;
      ctx.lineWidth=item.width;ctx.strokeStyle=item.color;ctx.lineJoin='round';ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(...pts[0]);
      if(pts.length===1)ctx.lineTo(pts[0][0]+.5,pts[0][1]);
      for(let k=1;k<pts.length;k++)ctx.lineTo(...pts[k]);
      ctx.stroke();
    }else{
      const {w,h}=item;
      if(item.type==='photo'){
        ctx.save();ctx.shadowOffsetY=6;ctx.shadowBlur=14;ctx.shadowColor='#37291526';
        if(!item.cut){
          ctx.fillStyle='#fff';ctx.fillRect(-w/2-12,-h/2-12,w+24,h+40);
          ctx.shadowColor='transparent';
        }
        ctx.drawImage(item.cut?item.sticker:item.image,-w/2,-h/2,w,h);
        ctx.restore();
      }else{ctx.fillStyle=item.color;stamp(ctx,item.type);}
      if(i===selected){
        ctx.setLineDash([12,8]);ctx.strokeStyle='#186c58';ctx.lineWidth=3/item.scale;
        ctx.strokeRect(-w/2-16,-h/2-16,w+32,h+32);
      }
    }
    ctx.restore();
  });
}
const at=(x,y)=>({scale:1,x,y,rotation:0});
function within(el,x,y){
  if(el.type==='ink')return false;
  const theta=-el.rotation*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
  const a=(x-el.x)/el.scale,b=(y-el.y)/el.scale;
  return Math.abs(c*a-s*b)<el.w/2+16&&Math.abs(s*a+c*b)<el.h/2+16;
}
function Paper({close,accept}){
  const canvas=useRef(), active=useRef(), past=useRef([]), alive=useRef(true);
  const [list,set]=useState([]),[sel,select]=useState(-1),[mode,tool]=useState('place'),[color,ink]=useState(colors[0][1]);
  const [mark,sticker]=useState('cheese'),[busy,wait]=useState(false),[width,thickness]=useState(6);
  const el=list[sel], selected=mode==='place'?sel:-1;
  const photos=useRef(new Set());
  useEffect(()=>()=>{alive.current=false;for(const b of photos.current)b.close?.();},[]);
  useEffect(()=>{paint(canvas.current,list,selected);},[list,selected]);
  const change=(next,pick=-1)=>{
    const keep=[...past.current.slice(-31),list];
    for(const img of photos.current)if(![next,...keep].some(arr=>arr.some(x=>x.image===img))) {img.close?.();photos.current.delete(img);}
    past.current=keep;set(next);select(pick);
  };
  const add=x=>{if(list.length>=240)return toast('已放滿這張紙，請另開一張。');change([...list,x],list.length);};
  const update=o=>change(list.map((x,i)=>i===sel?{...x,...o}:x),sel);
  const point=e=>{
    const b=canvas.current.getBoundingClientRect();
    return [Math.round(clamp((e.clientX-b.left)*W/b.width,0,W)),Math.round(clamp((e.clientY-b.top)*H/b.height,0,H))];
  };
  function start(e) {
    if(active.current||busy||e.button>0||shut())return;
    const [x,y]=point(e);
    if(mode==='stamp'){add({...at(x,y),type:mark,color,w:122,h:122});return;}
    let i=list.length-1;
    if(mode==='place'){
      while(i>=0&&!within(list[i],x,y))i--;
      select(i);if(i<0)return;
    }
    canvas.current.setPointerCapture(e.pointerId);
    active.current={pointer:e.pointerId,i,x,y,points:[[x,y]]};
  }
  function move(e,finish=false){
    const a=active.current;
    if(!a||a.pointer!==e.pointerId)return;
    const [x,y]=point(e);
    if(mode==='pen'){
      const last=a.points.at(-1);
      if(Math.hypot(last[0]-x,last[1]-y)>2&&a.points.length<3000)a.points.push([x,y]);
      const item={...at(0,0),type:'ink',points:a.points,color,width};
      if(finish)add(item);
      else paint(canvas.current,[...list,item]);
    }else {
      const hit=list[a.i];
      const part={...hit,x:clamp(hit.x+x-a.x,0,W),y:clamp(hit.y+y-a.y,0,H)};
      const next=list.map((v,i)=>i===a.i?part:v);
      if(finish&&(x!==a.x||y!==a.y))change(next,a.i);
      else paint(canvas.current,next,a.i);
    }
    if(finish)active.current=null;
  }
  function cancel(){active.current=null;paint(canvas.current,list,selected);}
  async function photo(){
    if(list.filter(a=>a.type==='photo').length>=8)return toast('一張拼貼最多放 8 張照片。');
    const [file]=await pickFiles({accept:'image/*'});
    if(!file||!alive.current||shut())return;
    wait(true);
    try{
      const {blob}=await shrink(file,960);
      const img=await createImageBitmap(blob);
      if(!alive.current||shut()){img.close();return;}
      photos.current.add(img);
      const ratio=Math.min(590/img.width,490/img.height);
      add({...at(W/2,H/2),type:'photo',w:Math.round(img.width*ratio),h:Math.round(img.height*ratio),image:img,cut:false});
      tool('place');
    }catch{toast('照片無法讀取，請換一張。',{tone:'warn'});}
    finally{if(alive.current)wait(false);}
  }
  function removeBg(){
    if(!el||el.type!=='photo')return;
    if(el.sticker)return update({cut:!el.cut});
    const c=paper(document);c.width=el.image.width;c.height=el.image.height;
    const ctx=c.getContext('2d');ctx.drawImage(el.image,0,0);
    const d=ctx.getImageData(0,0,c.width,c.height);
    if(!clearEdges(d))return toast('這張照片的背景不夠單純，請換一張或保留原圖。');
    ctx.putImageData(d,0,0);update({sticker:c,cut:true});
  }
  async function save(){
    if(shut()||busy||!list.length)return;
    wait(true);
    try{
      const c=paper(document);paint(c,list);
      const data=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      if(!data)throw Error();
      if(!alive.current||shut())return;
      accept(data);close();
    }catch{toast('沒有存下手帳拼貼，請確認裝置空間。',{tone:'bad'});}
    finally{if(alive.current)wait(false);}
  }
  if(shut())return null;
  return html`<div class="le-scrap le-main">
    <div class="le-acts"><${Seg} size="s" label="工具" value=${mode} options=${modes} onChange=${tool}/><span class="sp"/>
      <${Btn} size="s" icon="image" onClick=${photo} disabled=${busy}>加照片</${Btn}></div>
    <canvas ref=${canvas} width=${W} height=${H} aria-label="手帳畫紙" onPointerDown=${start} onPointerMove=${e=>move(e)} onPointerUp=${e=>move(e,true)} onPointerCancel=${cancel}></canvas>
    ${mode==='place'?el&&el.type!=='ink'?html`<div>
      <${Field} row label="大小"><input type="range" aria-label="大小" min=".25" max="3" step=".05" value=${el.scale} onInput=${e=>update({scale:+e.currentTarget.value})}/></${Field}>
      <${Field} row label="角度"><input type="range" aria-label="角度" min="-180" max="180" step="1" value=${el.rotation} onInput=${e=>update({rotation:+e.currentTarget.value})}/></${Field}>
      <div class="le-acts"><${Btn} size="s" onClick=${()=>change([...list.filter(a=>a!==el),el],list.length-1)}>移到最上層</${Btn}>
        ${el.type==='photo'&&html`<${Btn} size="s" onClick=${removeBg}>${el.cut?'還原背景':'去除純色背景'}</${Btn}>`}
        <${IconBtn} n="trash" label="拿掉選取的圖" onClick=${()=>change(list.filter(a=>a!==el))}/></div>
    </div>`:html`<p class="cz-dim">選擇照片或貼紙後可拖曳、旋轉和縮放。也可以直接在紙上手寫。</p>`:html`
      <div class="le-acts">
        ${colors.map(([name,c])=>html`<button type="button" class="le-dot" key=${c} style=${{backgroundColor:c}} aria-label=${name} aria-pressed=${color===c} onClick=${()=>ink(c)}></button>`)}
        <span class="sp"/>${mode==='pen'?html`<input type="range" aria-label="筆寬" min="2" max="22" value=${width} onInput=${e=>thickness(+e.currentTarget.value)}/>`:
          stamps.map(([id,name])=>html`<${IconBtn} n=${id} label=${name} key=${id} on=${mark===id} onClick=${()=>sticker(id)}/>`)}
      </div><p class="cz-dim">${mode==='pen'?'用手指、觸控筆或滑鼠書寫。':'輕點畫紙放上貼紙，切回排版可調整位置。'}</p>`}
    <footer class="le-acts"><${Btn} disabled=${busy||!past.current.length} onClick=${()=>{set(past.current.pop());select(-1);}} icon="arrow-counter-clockwise">復原</${Btn}><span class="sp"/>
      <${Btn} kind="primary" disabled=${busy||!list.length} onClick=${save}>加入手帳</${Btn}></footer>
  </div>`;
}
export const openPaper=accept=>sheet(({close})=>html`<${Paper} close=${close} accept=${accept}/>`,{title:'手寫與拼貼',icon:'paintbrush',size:'m'});
