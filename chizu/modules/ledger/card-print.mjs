import {dimensions,frame,aspect} from './card-frame.mjs';
import {height,radius,bevel} from './card-solid.mjs';

// 只將設計面送進立體預覽。照片依相同的取景座標重新繪製，不截取有金額或帳號的介面。
const h=800,w=Math.round(h*aspect),r=h*(radius-bevel)/(height-bevel*2);
const colors={
  cheese:['#ffedb8','#ffbd49','#844213','#502408'],
  caramel:['#f9e4c8','#da9961','#6d361d','#472015'],
  matcha:['#d5f2d7','#87c9a5','#175741','#09392d'],
  sea:['#d3e8ff','#88b9f5','#13446e','#122e50'],
  taro:['#e9e3ff','#b5a7ea','#56447e','#32244e'],
  strawberry:['#ffe2df','#f4a1aa','#923d50','#5e283d'],
  cocoa:['#f0dcd6','#bb917f','#633c2c','#3e221b'],
  gray:['#edf0f4','#b6c0ce','#464e63','#232c3b']
};
export const palette=tint=>colors[tint]||colors.cheese;

function blank(){
  const cv=document.createElement('canvas');
  cv.width=w;cv.height=h;
  const g=cv.getContext('2d');
  g.imageSmoothingEnabled=true;
  g.imageSmoothingQuality='high';
  return g;
}
function border(g,n=0){
  const x=w-n,y=h-n,s=r*(1-n/(h*.5));
  g.beginPath();g.moveTo(n+s,n);g.lineTo(x-s,n);
  g.arcTo(x,n,x,n+s,s);g.lineTo(x,y-s);g.arcTo(x,y,x-s,y,s);
  g.lineTo(n+s,y);g.arcTo(n,y,n,y-s,s);g.lineTo(n,n+s);g.arcTo(n,n,n+s,n,s);g.closePath();
}
function gradient(g,x1,y1,x2,y2,...tones){
  const pat=g.createLinearGradient(x1,y1,x2,y2);
  tones.forEach((c,i)=>pat.addColorStop(i/(tones.length-1),c));
  return pat;
}
function base(g,tones){
  g.fillStyle=gradient(g,0,0,w,h,...tones);
  g.fillRect(0,0,w,h);
}
function sparkle(g,x,y,d){
  g.beginPath();g.moveTo(x-d,y);
  g.quadraticCurveTo(x,y,x,y-d);g.quadraticCurveTo(x,y,x+d,y);
  g.quadraticCurveTo(x,y,x,y+d);g.quadraticCurveTo(x,y,x-d,y);g.fill();
}
function plain(g,p,tint){
  const [a,b]=palette(tint);
  base(g,[a,b]);
  g.save();g.globalAlpha=.25;g.fillStyle='#fff';
  if(p==='stripe'){
    g.rotate(Math.PI/4);
    for(let i=0;i<w+h;i+=74)g.fillRect(i,-w,31,2*w);
  }else if(p==='dot'){
    for(let x=23;x<w;x+=60)for(let y=23;y<h;y+=60){
      g.beginPath();g.arc(x,y,9,0,Math.PI*2);g.fill();
    }
  }
  g.restore();
}

// 奶油底、起司圓孔和相紙邊框為圖案的一部分。帳戶文字、晶片和卡號不進入輸出。
function mount(g,left,top,width,height){
  base(g,['#fff5d6','#ffdc88','#efad4e']);
  for(const [u,v,size] of [[94,10,13],[82,20,5],[83,94,9.5],[4,78,17],[19,35,6.3]]){
    const x=w*u/100,y=h*v/100,r=h*size/100;
    const hole=g.createRadialGradient(x+.2*r,y+.31*r,0,x+.04*r,y+.14*r,r*1.12);
    hole.addColorStop(0,'#ffdf9326');hole.addColorStop(.6,'#f7b74559');
    hole.addColorStop(.9,'#cf781559');hole.addColorStop(1,'#92440c70');
    g.fillStyle=hole;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
    g.lineWidth=3;g.strokeStyle=gradient(g,x,y-r,x,y+r,'#ea950f20','#fff4bc61','#fff4c8ed');g.stroke();
  }
  g.fillStyle='#fff7d9cf';
  for(const [x,y,s] of [[133,192,34],[184,169,13],[453,87,22],[1117,510,26],[1158,469,13],[336,687,23]]){
    sparkle(g,x,y,s);
  }
  const mat=h*.018;
  g.save();g.fillStyle='#fffbec';
  g.shadowColor='#67360055';g.shadowOffsetY=12;g.shadowBlur=34;
  g.fillRect(left-mat,top-mat,width+2*mat,height+2*mat);
  g.restore();
}

export function paintPhoto(g,img,look){
  const actual={...look,ratio:img.naturalWidth/img.naturalHeight};
  const {width,height,left,top}=dimensions(actual,w,h);
  const {turn=0,mirror}=frame(actual);
  const a=turn%2?height:width,b=turn%2?width:height;
  g.save();
  if(actual.framed===true)mount(g,left,top,width,height);
  g.translate(left+width/2,top+height/2);
  if(mirror)g.scale(-1,1);
  g.rotate(Math.PI/2*turn);
  g.drawImage(img,-a/2,-b/2,a,b);
  g.restore();
}
function mark(g){
  // 日期、名稱和金額都不印在模型上。
  g.save();g.translate(w/2,640);g.fillStyle=gradient(g,-240,0,240,0,'#da984d','#ffdd8e','#fff2be','#f8dc9d','#cea05a');
  g.font='600 34px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
  Array.from('CHEESE MONEY').forEach((ch,i)=>g.fillText(ch,(i-5.5)*37,0));
  sparkle(g,259,0,12);sparkle(g,-259,0,12);
  g.restore();
}

// 背面燙金環和浮雕共用同一個中心，字樣保持在浮雕的下方。
function reverse(tint){
  const g=blank(),[,,a,b]=palette(tint);
  border(g);g.clip();
  base(g,[a,b,a]);
  g.lineWidth=1.4;
  g.strokeStyle=gradient(g,10,20,w,h,'#fad48d','#ffd67977','#fdce7644','#fff2ab88','#ffe1a7');
  for(const [x,y,dir] of [[-110,760,1],[w+110,40,-1]]){
    g.save();g.translate(x,y);g.rotate(dir*.49);g.scale(1,1.24);
    for(let i=0;i<27;i++){
      g.globalAlpha=.24;
      g.beginPath();g.ellipse(i*dir*1.2,-i*4,280+i*10,310+i*16,0,0,Math.PI*2);g.stroke();
    }
    g.restore();
  }
  border(g,27);g.stroke();border(g,36);g.stroke();
  g.save();g.translate(w/2,342);
  g.strokeStyle=g.fillStyle=gradient(g,-145,-145,145,145,'#e9b460','#fff0ac','#ca8d3d','#f9d88c');
  for(const z of [189,198]){
    g.beginPath();g.arc(0,0,z,0,Math.PI*2);g.stroke();
  }
  for(let i=0;i<8;i++){
    g.rotate(Math.PI/4);
    sparkle(g,226,0,i%2?15:8);
  }
  g.restore();mark(g);
  return g.canvas;
}

export async function makeFace(look){
  const g=blank();
  g.save();border(g);g.clip();
  const hasImage=look.source instanceof Blob;
  if(hasImage||look.art>=0){
    const image=new Image();
    const url=hasImage?URL.createObjectURL(look.source):
      new URL(look.art>=4?'./chizu-cards.webp':'./covers.webp',import.meta.url).href;
    try{
      image.src=url;
      await image.decode();
      if(hasImage)paintPhoto(g,image,look);
      else{
        const x=image.naturalWidth/2,y=image.naturalHeight/2,n=look.art%4;
        g.drawImage(image,n%2*x+2,Math.floor(n/2)*y+2,x-4,y-4,0,0,w,h);
      }
    }finally{if(hasImage)URL.revokeObjectURL(url);}
  }else plain(g,look.pat,look.tint);
  g.restore();
  return g.canvas;
}

export async function makePrints(look){
  return [await makeFace(look),reverse(look.tint)];
}

export function printFile(canvas){
  return new Promise((resolve,reject)=>canvas.toBlob(
    data=>data?resolve(data):reject(Error('無法輸出卡面')),'image/png'));
}
