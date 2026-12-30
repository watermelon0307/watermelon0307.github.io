// 預覽只繪製可見視窗。匯出逐片繪製，任何時刻都不必建立一張和整份長圖等大的畫布。
import {decode} from '../image.mjs';
import {box} from './layout.mjs';
import {guard} from './analyse.mjs';

const intersects=(r,v)=>r.x+r.w>v.x&&r.y+r.h>v.y&&r.x<v.x+v.w&&r.y<v.y+v.h;
const frameColor='#222528';
function shape(g,x,y,w,h,r){
  g.beginPath();
  if(r>0&&g.roundRect)g.roundRect(x,y,w,h,Math.min(w/2,h/2,r));
  else g.rect(x,y,w,h);
}
function base(g,art,scale){
  const {style:s,left,top,w,h,space,rim}=art;
  g.save();g.resetTransform();g.fillStyle=s.bg;g.fillRect(0,0,g.canvas.width,g.canvas.height);g.restore();
  const ww=art.width-2*space,hh=art.height-2*space;
  const radius=s.frame==='none'?s.radius:s.frame==='desktop'?rim*.78:Math.min(ww,hh)*.077;
  if(s.shadow||rim){
    g.save();
    if(s.shadow){
      const blur=Math.min(space*.55,Math.min(ww,hh)*.025)*scale;
      g.shadowColor='#17130f42';g.shadowBlur=blur;g.shadowOffsetY=blur*.38;
    }
    shape(g,space,space,ww,hh,radius);
    g.fillStyle=rim?frameColor:s.bg;g.fill();g.restore();
  }
  if(s.frame==='desktop'){
    const d=top-space;
    ['#fb7064','#f0c251','#60c185'].forEach((color,i)=>{
      g.fillStyle=color;g.beginPath();g.arc(space+d*(.59+i*.52),space+d*.5,Math.min(d*.15,w/28),0,2*Math.PI);g.fill();
    });
  }
  g.translate(left,top);
  if(!rim&&!s.radius)return;
  shape(g,0,0,w,h,rim?Math.max(0,radius-rim*.8):s.radius);
  g.clip();
  g.fillStyle=s.bg;g.fillRect(0,0,w,h);
}

export function surface(w,h,read=false){
  const c=Object.assign(document.createElement('canvas'),{width:w,height:h});
  const g=c.getContext('2d',{alpha:false,willReadFrequently:read});
  if(!g)throw Error('裝置記憶體不足，請減小輸出尺寸。');
  g.imageSmoothingQuality='high';
  return g;
}
export const release=canvas=>{canvas.width=canvas.height=0;};

function sharpen(g,w,h){
  // 在小區塊上增強文字邊緣。相鄰列沿用原像素，避免產生橫條或反覆放大雜訊。
  const stride=4*w;
  let last;
  for(let y=1;y<h-1;){
    const rows=Math.min(196,h-1-y);
    const data=g.getImageData(0,y-1,w,rows+2),a=data.data,b=a.slice();
    if(last)b.set(last);
    last=b.subarray(rows*stride,(rows+1)*stride);
    for(let k=1;k<=rows;k++)for(let x=1;x<w-1;x++){
      const i=k*stride+x*4;
      for(let c=i;c<i+3;c++){
        const d=4*b[c]-b[c-4]-b[c+4]-b[c-stride]-b[c+stride];
        if(Math.abs(d)>12)a[c]+=Math.max(-28,Math.min(28,d*.19));
      }
    }
    g.putImageData(data,0,y-1,0,1,w,rows);
    y+=rows;
  }
}

function covered(r,scale){
  const left=Math.floor(r.x*scale)-1,top=Math.floor(r.y*scale)-1;
  return {x:left/scale,y:top/scale,w:(Math.ceil((r.x+r.w)*scale)-left+1)/scale,h:(Math.ceil((r.y+r.h)*scale)-top+1)/scale};
}
function mapped(mask,layer){
  const {source:s,full:f}=layer;
  const x=Math.max(s.x,mask.x),y=Math.max(s.y,mask.y);
  const right=Math.min(s.x+s.w,mask.x+mask.w),bottom=Math.min(s.y+s.h,mask.y+mask.h);
  if(x>=right||y>=bottom)return null;
  return {x:f.x+(x-s.x)*f.w/s.w,y:f.y+(y-s.y)*f.h/s.h,w:(right-x)*f.w/s.w,h:(bottom-y)*f.h/s.h,
    sample:{x,y,w:right-x,h:bottom-y}};
}
// 預設使用實色。霧化及馬賽克先將框內縮成小色塊並覆蓋，不把透明遮罩圖層或原始像素放進檔案。
export function maskOver(g,type,r,src,bmp,scale){
  const {x,y,w,h}=covered(r,scale);
  g.save();
  try{
    g.fillStyle='#1b1e23';g.fillRect(x,y,w,h);
    if(!bmp||!['pixel','blur'].includes(type))return;
    const step=Math.max(12,Math.min(src.w,src.h)*.18,Math.max(src.w,src.h)/64);
    const tile=surface(Math.max(1,Math.floor(src.w/step)),Math.max(1,Math.floor(src.h/step)));
    try{
      tile.fillStyle='#fff';tile.fillRect(0,0,tile.canvas.width,tile.canvas.height);
      tile.drawImage(bmp,src.x,src.y,src.w,src.h,0,0,tile.canvas.width,tile.canvas.height);
      g.imageSmoothingEnabled=type==='blur';
      g.drawImage(tile.canvas,x,y,w,h);
    }finally{release(tile.canvas);}
  }finally{g.restore();}
}

function covers(art,viewport){
  const list=[];
  let layer;
  for(let i=0;i<art.layers.length;i++){
    layer=art.layers[i];
    // 接縫移動後，已遮蔽的內容可能改由另一張重複截圖提供。遮罩跟著內容座標而非裁掉的邊走。
    const last=art.layers[i+1]?.index??(art.layers.length+art.skipped.length);
    for(let j=layer.index;j<last;j++){
      const item=j===layer.index?layer.item:art.items[j];
      for(const m of item.masks){
        const r=mapped(m,item===layer.item?layer:{full:layer.full,source:box(item)});
        if(!r||!intersects(r,viewport))continue;
        // 已關聯的遮罩在每張對應圖片上各畫一次，勿將裁掉的聊天標題蓋到另一張的正文。
        if(m.link&&!art.free){
          const c=layer.clip;
          if(!intersects(r,c))continue;
          const x=Math.max(c.x,r.x),y=Math.max(c.y,r.y);
          const w=Math.min(c.x+c.w,r.x+r.w)-x,h=Math.min(c.y+c.h,r.y+r.h)-y;
          list.push({r:{...r,x,y,w,h},item,type:m.type});
        }else list.push({r,item,type:m.type});
      }
    }
  }
  return list;
}

// 接縫只落在輸出像素的邊界，兩側取同一個整數。只對齊裁切線，不挪動重疊內容。
function edged(rect,art,scale){
  const at=(point,origin)=>Math.round((point+origin)*scale)/scale-origin;
  const x=at(rect.x,art.left),y=at(rect.y,art.top);
  return {x,y,w:at(rect.x+rect.w,art.left)-x,h:at(rect.y+rect.h,art.top)-y};
}
export async function paint(g,art,{left=0,top=0,scale=1},live=()=>true){
  const {width:w,height:h}=g.canvas;
  const view={x:(left-2)/scale-art.left,y:(top-2)/scale-art.top,w:(w+4)/scale,h:(h+4)/scale};
  const s=art.style,visible=art.layers.filter(l=>intersects(l.clip,view));
  guard(live);
  g.save();
  try{
    g.setTransform(scale,0,0,scale,-left,-top);
    base(g,art,scale);
    for(const {item,source,full,clip} of visible){
      guard(live);
      await decode(item.blob,image=>{
        guard(live);
        g.save();
        try{
          const radius=s.gap>0||art.free?s.radius:0;
          const c=edged(clip,art,scale);
          if(c.w<=0||c.h<=0)return;
          shape(g,c.x,c.y,c.w,c.h,radius);
          g.clip();
          g.fillStyle='#fff';g.fillRect(c.x,c.y,c.w,c.h);
          // 無交集的圖也需鋪滿最後一列。若兩側都有餘幅，保留原尺寸與一致的縮放相位。
          const f=edged(full,art,scale);
          const x=clip.x===full.x?f.x:full.x,y=clip.y===full.y?f.y:full.y;
          const right=clip.x+clip.w===full.x+full.w?f.x+f.w:full.x+full.w;
          const bottom=clip.y+clip.h===full.y+full.h?f.y+f.h:full.y+full.h;
          g.drawImage(image,source.x,source.y,source.w,source.h,x,y,right-x,bottom-y);
        }finally{g.restore();}
      });
    }
    guard(live);
    if(s.sharp&&scale>=.65)sharpen(g,w,h);
    // 實色最後畫。交疊的模糊區不能蓋回已遮蔽的字。
    const masks=covers(art,view);
    for(const {r,item,type} of masks){
      if(type==='solid')continue;
      guard(live);
      await decode(item.blob,image=>{
        guard(live);
        maskOver(g,type,r,r.sample,image,scale);
      });
    }
    for(const {r,type} of masks)if(type==='solid')maskOver(g,type,r,null,null,scale);
    guard(live);
  }finally{g.restore();}
}
