import * as T from '../../../vendor/three/three.min.js';
import { html,useState,useEffect,useRef } from '../../core/lib.mjs';
import { Btn,IconBtn } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { stage,orbit } from '../living/orbit.mjs';
import { Line } from '../living/common.mjs';

const photo=x=>x.photos?.find(s=>/^blob_[0-9A-Z]{26}$/.test(s));
const colors=['#d3e9e0','#eddfcf','#ebe1ef','#d3e7f1','#f4e8c0','#f0d9d7'];
function thumbnail(x,color,index,loaded){
  const cv=document.createElement('canvas');cv.width=320;cv.height=384;
  const c=cv.getContext('2d');
  const texture=new T.CanvasTexture(cv);texture.colorSpace=T.SRGBColorSpace;
  function draw(img){
    c.fillStyle='#fffdf4';c.fillRect(0,0,320,384);
    c.fillStyle=color;c.fillRect(16,16,288,282);
    if(img){
      const side=Math.min(img.width,img.height);
      c.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,16,16,288,282);
    }else{
      c.fillStyle='#ffffffae';c.beginPath();c.arc(160,155,86,0,2*Math.PI);c.fill();
      c.fillStyle='#645c53';c.font='500 90px sans-serif';c.textAlign='center';
      c.fillText(Array.from(x.title)[0]||String(index+1),160,188,150);
    }
    c.font='500 34px sans-serif';c.textAlign='center';c.fillStyle='#443c34';
    const chars=Array.from(x.title);
    c.fillText(chars.slice(0,9).join('')+(chars.length>9?'…':''),160,352,285);
    texture.needsUpdate=true;
  }
  draw(null);
  let finished=false;
  const id=photo(x);
  if(id)blobs.url(id).then(src=>{
    if(finished||!src)return;
    const img=new Image();
    img.onload=()=>{if(!finished){draw(img);loaded();}};img.src=src;
  }).catch(()=>{});
  return {texture,dispose(){finished=true;texture.dispose();}};
}
function room(canvas,items,open){
  const app=stage(canvas),{world,scene}=app,mats=new Map(),prints=[];
  const cube=new T.BoxGeometry(),face=new T.PlaneGeometry(),leg=new T.CylinderGeometry(1,1,1,16);
  let control;
  function shape(geom,x,y,z,w,h,d,color,id){
    if(!mats.has(color))mats.set(color,typeof color==='string'?new T.MeshStandardMaterial({color,roughness:.82}):new T.MeshBasicMaterial({map:color}));
    const m=new T.Mesh(geom,mats.get(color));m.position.set(x,y,z);m.scale.set(w,h,d);
    m.userData.id=id;world.add(m);return m;
  }
  const wood='#b78151',light='#e1b98e',liner='#e6cfb0';
  const n=3,width=5.55;
  for(const x of [-2.48,2.48])for(const z of [-.45,.45])shape(leg,x,.17,z,.12,.34,.12,wood);
  shape(cube,0,2.95,-.61,width,5.3,.09,liner);
  for(const x of [-width/2,width/2])shape(cube,x,2.96,0,.16,5.47,1.36,wood);
  for(let i=0;i<4;i++){
    const y=.36+i*1.77;
    shape(cube,0,y,0,width+.24,.115,1.44,light);
    shape(cube,0,y,.71,width+.24,.1,.075,wood);
    if(!i)continue;
    for(let j=0;j<3;j++){
      const idx=(n-i)*3+j,x=(j-1)*1.76,item=items[idx];
      if(!item)continue;
      const base=y-1.77+.06,shade=colors[idx%colors.length];
      const print=thumbnail(item,shade,idx,()=>control?.refresh());prints.push(print);
      shape(cube,x,base+.069,.08,1.38,.138,.63,'#987052',item.id);
      shape(cube,x,base+.077,.4,1.38,.115,.04,shade,item.id);
      shape(cube,x,base+.86,0,1.24,1.48,.16,'#936748',item.id);
      shape(cube,x,base+.86,.074,1.23,1.47,.08,'#c79561',item.id);
      shape(face,x,base+.86,.117,1.14,1.36,1,print.texture,item.id);
    }
  }
  scene.add(new T.HemisphereLight(0xfffaf0,0xe2d6c6,1.96));
  const main=new T.DirectionalLight(0xfff5e7,2.24);main.position.set(-3,7,5);scene.add(main);
  const back=new T.DirectionalLight(0xf2faff,1.15);back.position.set(4,2,-3);scene.add(back);
  control=orbit(canvas,app,{target:new T.Vector3(0,2.9,0),horizontal:6.85,vertical:6.85,yaw:.21,pitch:.17,minTilt:-.12,maxTilt:.7,
    lookup:hit=>hit.object.userData.id,open:id=>open(items.find(x=>x.id===id)),
    release(){[cube,face,leg,...mats.values(),...prints].forEach(o=>o.dispose());}});
  return control;
}
export default function Cabinet({items,open}){
  const [pos,move]=useState(0),[fallback,fail]=useState(false),el=useRef(),scene=useRef();
  const page=Math.min(pos,Math.floor((items.length-1)/9)),list=items.slice(page*9,page*9+9);
  const key=list.map(x=>x.id+'-'+x.version).join('_');
  useEffect(()=>{
    if(fallback||!el.current)return;
    const canvas=el.current,lost=()=>fail(true);
    try{
      scene.current=room(canvas,list,open);canvas.dataset.ready='1';
      canvas.addEventListener('webglcontextlost',lost);
      return()=>{canvas.removeEventListener('webglcontextlost',lost);scene.current.dispose();scene.current=null;};
    }catch{fail(true);}
  },[key,fallback]);
  return html`<div class="lv-grid">
    <section class="lv-card"><header><h2>我的收藏櫃</h2><small>${page*9+1} – ${page*9+list.length} / ${items.length} 件</small></header>
      ${fallback?html`<p>這台裝置無法顯示 3D，可從清單查看照片和物品。</p>`:html`
        <canvas class="th-stage" ref=${el} aria-label="3D 收藏櫃" tabindex="0" onKeyDown=${e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();scene.current?.rotate(e.key==='ArrowRight'?.18:-.18);}}}/>
        <div class="lv-row th-bar">
          <${IconBtn} n="caret-left" label="向左旋轉" onClick=${()=>scene.current?.rotate(-.3)}/>
          <${IconBtn} n="caret-right" label="向右旋轉" onClick=${()=>scene.current?.rotate(.3)}/>
          <${Btn} kind="plain" size="s" onClick=${()=>scene.current?.reset()}>重設視角</${Btn}>
          <${IconBtn} n="minus" label="縮小" onClick=${()=>scene.current?.zoom(-.15)}/>
          <${IconBtn} n="plus" label="放大" onClick=${()=>scene.current?.zoom(.15)}/>
        </div><small>拖曳旋轉，點選相框查看購入資料。沒有照片時會顯示物品首字。</small>
      `}
      ${items.length>9&&html`<div class="lv-row th-bar">
        <${Btn} disabled=${!page} onClick=${()=>move(page-1)}>上一櫃</${Btn}>
        <${Btn} disabled=${page*9+9>=items.length} onClick=${()=>move(page+1)}>下一櫃</${Btn}>
      </div>`}
    </section>
    <section class="lv-card"><h2>櫃內物品</h2><div class="lv-list">
      ${list.map(x=>html`<${Line} key=${x.id} title=${x.title} sub=${x.rack?.spot||x.date} cover=${photo(x)} icon="package" onClick=${()=>open(x)}/>`)}
    </div></section>
  </div>`;
}
